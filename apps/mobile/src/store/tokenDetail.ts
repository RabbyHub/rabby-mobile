import { apiCustomTestnet } from '@/core/apis/customTestnet';
import { openapi } from '@/core/request';
import { zCreate } from '@/core/utils/reexports';
import { patchSingleToken } from '@/databases/sync/token';
import type { ITokenItem } from '@/types/assets';
import { findChainByServerID } from '@/utils/chain';
import { customTestnetTokenToTokenItem } from '@/utils/token';
import { mergeTokenSecurityFields } from '@/utils/tokenSecurityFlags';

export type TokenDetailBalanceStatus = 'ready' | 'loading' | 'unavailable';

export type TokenDetailInfoScope = {
  address?: string;
  chain: string;
  tokenId: string;
  isCustomTestnetToken: boolean;
};

export type TokenDetailInfoRecord = {
  tokenInfo?: ITokenItem;
  failed: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  updatedAt: number;
};

type TokenDetailInfoState = {
  infoByKey: Record<string, TokenDetailInfoRecord>;
};

const EMPTY_RECORD: TokenDetailInfoRecord = {
  failed: false,
  status: 'idle',
  updatedAt: 0,
};

/**
 * A screen can be opened from a token row that knows who the account is before
 * the route exists. Keep the fetched token info keyed by that scope so the
 * screen can subscribe to a ready record instead of starting over.
 */
export const tokenDetailInfoStore = zCreate<TokenDetailInfoState>(() => ({
  infoByKey: {},
}));

const inFlightInfoRequests = new Map<string, Promise<ITokenItem | undefined>>();

export function getTokenDetailRequestKey({
  address,
  chain,
  tokenId,
  isCustomTestnetToken,
}: TokenDetailInfoScope) {
  return JSON.stringify([
    address?.toLowerCase(),
    chain,
    tokenId,
    isCustomTestnetToken,
  ]);
}

// History/search entry points deliberately pass amount: 0 as a placeholder.
// Asset-list entries pass their real cached amount and should keep rendering
// it while the authoritative refresh runs in the background.
export function getTokenDetailBalanceStatus({
  needUseCacheToken,
  hasTokenInfo,
  initialLoading,
  routeTokenAmount,
}: {
  needUseCacheToken: boolean;
  hasTokenInfo: boolean;
  initialLoading: boolean;
  routeTokenAmount?: number;
}): TokenDetailBalanceStatus {
  if (!needUseCacheToken || hasTokenInfo) {
    return 'ready';
  }
  if (Number(routeTokenAmount) > 0) {
    return 'ready';
  }
  return initialLoading ? 'loading' : 'unavailable';
}

function updateRecord(
  requestKey: string,
  next: Partial<TokenDetailInfoRecord>,
) {
  tokenDetailInfoStore.setState(state => {
    const previous = state.infoByKey[requestKey] ?? EMPTY_RECORD;
    return {
      infoByKey: {
        ...state.infoByKey,
        [requestKey]: {
          ...previous,
          ...next,
        },
      },
    };
  });
}

async function requestTokenDetailInfo(
  scope: TokenDetailInfoScope,
  baseToken: ITokenItem,
): Promise<ITokenItem | undefined> {
  const address = scope.address;
  if (!address) {
    return undefined;
  }

  if (scope.isCustomTestnetToken) {
    const chainItem = findChainByServerID(scope.chain);
    if (!chainItem) {
      return baseToken;
    }

    const res = await apiCustomTestnet.getCustomTestnetToken({
      chainId: chainItem.id,
      address,
      tokenId: scope.tokenId,
    });
    const tokenItem = customTestnetTokenToTokenItem(res);

    return {
      ...baseToken,
      ...tokenItem,
      owner_addr: address,
      usd_value: 0,
      cex_ids: [],
    } as ITokenItem;
  }

  const res = await openapi.getToken(address, scope.chain, scope.tokenId);
  void patchSingleToken(address, res);

  return {
    ...baseToken,
    amount: res?.amount,
    price_24h_change: res?.price_24h_change,
    usd_value: res?.usd_value,
    price: res?.price,
    ...mergeTokenSecurityFields(baseToken, res),
  } as ITokenItem;
}

/**
 * Ensure the token info for a scope is fetched or already in flight and return
 * the request promise. When `maxAgeMs` is set, a record fetched within that
 * window is reused so a prefetch on Home press is not immediately duplicated
 * by the screen's mount/focus refresh.
 */
export function ensureTokenDetailInfo(
  input: TokenDetailInfoScope & { baseToken: ITokenItem },
  options: { maxAgeMs?: number } = {},
): Promise<ITokenItem | undefined> {
  const { baseToken, ...scope } = input;
  const requestKey = getTokenDetailRequestKey(scope);

  if (!scope.address) {
    return Promise.resolve(undefined);
  }

  const existingRecord = tokenDetailInfoStore.getState().infoByKey[requestKey];
  const maxAgeMs = options.maxAgeMs ?? 0;
  if (
    existingRecord?.tokenInfo &&
    maxAgeMs > 0 &&
    Date.now() - existingRecord.updatedAt < maxAgeMs
  ) {
    return Promise.resolve(existingRecord.tokenInfo);
  }

  const existingRequest = inFlightInfoRequests.get(requestKey);
  if (existingRequest) {
    return existingRequest;
  }

  updateRecord(requestKey, { failed: false, status: 'loading' });

  let request!: Promise<ITokenItem | undefined>;
  request = (async () => {
    try {
      const tokenInfo = await requestTokenDetailInfo(scope, baseToken);
      if (tokenInfo) {
        updateRecord(requestKey, {
          tokenInfo,
          failed: false,
          status: 'ready',
          updatedAt: Date.now(),
        });
      }
      return tokenInfo;
    } catch {
      updateRecord(requestKey, { failed: true, status: 'error' });
      return undefined;
    } finally {
      if (inFlightInfoRequests.get(requestKey) === request) {
        inFlightInfoRequests.delete(requestKey);
      }
    }
  })();

  inFlightInfoRequests.set(requestKey, request);
  return request;
}

export function prefetchTokenDetailInfo(
  input: TokenDetailInfoScope & { baseToken: ITokenItem },
) {
  return ensureTokenDetailInfo(input, { maxAgeMs: 0 });
}

export function refreshTokenDetailInfo(
  input: TokenDetailInfoScope & { baseToken: ITokenItem },
) {
  return ensureTokenDetailInfo(input, { maxAgeMs: 0 });
}

export function getTokenDetailInfoRecord(
  requestKey: string,
): TokenDetailInfoRecord | undefined {
  return tokenDetailInfoStore.getState().infoByKey[requestKey];
}

export function resetTokenDetailInfoStoreForTests() {
  inFlightInfoRequests.clear();
  tokenDetailInfoStore.setState({ infoByKey: {} });
}
