import {
  ARB_USDC_TOKEN_ID,
  ARB_USDC_TOKEN_SERVER_CHAIN,
  HYPE_USDC_TOKEN_ID,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import { apisPerps } from '@/core/apis';
import { openapi } from '@/core/request';
import type { Account } from '@/core/startupServices/preference';
import useTokenList, {
  buildTokenEntityId,
  EMPTY_TOKEN_ENTITY_IDS,
  type ITokenItem,
  type TokenEntityId,
  tokenEntityResourceStore,
  useTokenIndexStore,
} from '@/store/tokens';
import { tokenItemToITokenItem } from '@/utils/token';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useRequest } from 'ahooks';
import { useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/shallow';
import { getPerpsWalletTokenUsdValue } from './walletFundingMath';

export type PerpsWalletFundingTokenRow = {
  tokenId: TokenEntityId;
  token: ITokenItem;
  usdValue: number;
};

export const usePerpsWalletDepositTokens = ({
  account,
  enabled,
  perpsBalance,
}: {
  account?: Account | null;
  enabled: boolean;
  perpsBalance: number;
}) => {
  const address = account?.address;
  const normalizedAddress = address?.toLowerCase() || '';

  useEffect(() => {
    if (!enabled || !address) {
      return;
    }
    useTokenIndexStore
      .getState()
      .syncFromTokenListMap(useTokenList.getState().tokenListMap, [address]);
    useTokenList.getState().getTokenList(address, true);
  }, [enabled, address]);

  const { data: directUsdcTokens } = useRequest(
    async () => {
      if (!address) {
        return null;
      }
      const [arbRes, hypeRes] = await Promise.all([
        openapi
          .getToken(address, ARB_USDC_TOKEN_SERVER_CHAIN, ARB_USDC_TOKEN_ID)
          .catch(() => null),
        openapi
          .getToken(address, HYPE_USDC_TOKEN_SERVER_CHAIN, HYPE_USDC_TOKEN_ID)
          .catch(() => null),
      ]);
      const arbUsdc = arbRes ? tokenItemToITokenItem(arbRes, '') : null;
      const hypeUsdc = hypeRes ? tokenItemToITokenItem(hypeRes, '') : null;
      const toUpsert = [arbUsdc, hypeUsdc].filter(
        (item): item is ITokenItem => !!item,
      );
      if (toUpsert.length) {
        tokenEntityResourceStore.upsertTokens(toUpsert);
      }
      return { arbUsdc, hypeUsdc };
    },
    {
      ready: enabled && !!address,
      refreshDeps: [enabled, address],
    },
  );

  const { data: isNewAccount = false } = useRequest(
    async () => {
      if (!address || perpsBalance > 0) {
        return false;
      }
      try {
        const sdk = apisPerps.getPerpsSDK();
        const res = await sdk.info.getUserRole(address);
        return res?.role === 'missing';
      } catch {
        return false;
      }
    },
    {
      ready: enabled && !!address,
      refreshDeps: [enabled, address, perpsBalance > 0],
    },
  );

  const tokenIds = useTokenIndexStore(
    useShallow(state => {
      if (!enabled || !normalizedAddress) {
        return EMPTY_TOKEN_ENTITY_IDS;
      }
      return state.addressTokenIds[normalizedAddress] || EMPTY_TOKEN_ENTITY_IDS;
    }),
  );

  const tokenVersions = tokenEntityResourceStore.useStore(
    useShallow(state => {
      if (!enabled || !tokenIds.length) {
        return '';
      }
      return tokenIds
        .map(tokenId => state.metaMap[tokenId]?.version || 0)
        .join(',');
    }),
  );

  const walletTokenRows = useMemo<PerpsWalletFundingTokenRow[]>(() => {
    if (!enabled || !normalizedAddress) {
      return [];
    }
    const items: ITokenItem[] = [];
    for (const tokenId of tokenIds) {
      const token = tokenEntityResourceStore.getValue(tokenId);
      if (token?.is_core && getPerpsWalletTokenUsdValue(token) > 0) {
        items.push(token);
      }
    }

    const upsertDirectIfPositive = (directToken?: ITokenItem | null) => {
      if (!directToken || getPerpsWalletTokenUsdValue(directToken) <= 0) {
        return;
      }
      const existingIdx = items.findIndex(
        item =>
          item.chain === directToken.chain &&
          isSameAddress(item.id, directToken.id),
      );
      if (existingIdx >= 0) {
        items[existingIdx] = directToken;
      } else {
        items.push(directToken);
      }
    };

    upsertDirectIfPositive(directUsdcTokens?.arbUsdc);
    upsertDirectIfPositive(directUsdcTokens?.hypeUsdc);

    return items
      .map(token => ({
        tokenId: buildTokenEntityId(token),
        token,
        usdValue: getPerpsWalletTokenUsdValue(token),
      }))
      .sort((a, b) => b.usdValue - a.usdValue);
    // tokenVersions invalidates memo when resource store entries update in place
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, normalizedAddress, tokenIds, tokenVersions, directUsdcTokens]);

  return {
    walletTokenRows,
    isNewAccount,
  };
};
