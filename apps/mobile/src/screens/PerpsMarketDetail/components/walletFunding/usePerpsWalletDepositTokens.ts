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
import { useRequest } from 'ahooks';
import { useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/shallow';
import {
  getPerpsWalletTokenUsdValue,
  isPerpsDirectDepositToken,
} from './walletFundingMath';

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

  const directUsdcTokenIds = useMemo<TokenEntityId[]>(() => {
    if (!enabled || !normalizedAddress) {
      return EMPTY_TOKEN_ENTITY_IDS;
    }
    return [
      buildTokenEntityId({
        owner_addr: normalizedAddress,
        chain: ARB_USDC_TOKEN_SERVER_CHAIN,
        id: ARB_USDC_TOKEN_ID,
      }),
      buildTokenEntityId({
        owner_addr: normalizedAddress,
        chain: HYPE_USDC_TOKEN_SERVER_CHAIN,
        id: HYPE_USDC_TOKEN_ID,
      }),
    ];
  }, [enabled, normalizedAddress]);

  useRequest(
    async () => {
      if (!address || !normalizedAddress) {
        return null;
      }
      const initialMetaMap = tokenEntityResourceStore.getState().metaMap;
      const initialVersions = new Map<TokenEntityId, number>(
        directUsdcTokenIds.map(id => [id, initialMetaMap[id]?.version || 0]),
      );
      const [arbRes, hypeRes] = await Promise.all([
        openapi
          .getToken(address, ARB_USDC_TOKEN_SERVER_CHAIN, ARB_USDC_TOKEN_ID)
          .catch(() => null),
        openapi
          .getToken(address, HYPE_USDC_TOKEN_SERVER_CHAIN, HYPE_USDC_TOKEN_ID)
          .catch(() => null),
      ]);
      const candidates = [
        arbRes ? tokenItemToITokenItem(arbRes, normalizedAddress) : null,
        hypeRes ? tokenItemToITokenItem(hypeRes, normalizedAddress) : null,
      ].filter((item): item is ITokenItem => !!item);

      // Avoid overwriting newer account-scoped balances observed while the
      // direct-token request was in flight.
      const metaMap = tokenEntityResourceStore.getState().metaMap;
      const toUpsert = candidates.filter(token => {
        const tokenId = buildTokenEntityId(token);
        const initialVersion = initialVersions.get(tokenId) || 0;
        const currentVersion = metaMap[tokenId]?.version || 0;
        return currentVersion <= initialVersion;
      });
      if (toUpsert.length) {
        tokenEntityResourceStore.upsertTokens(toUpsert);
      }
      return null;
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

  const allTokenIds = useMemo<TokenEntityId[]>(() => {
    if (!enabled || !normalizedAddress) {
      return EMPTY_TOKEN_ENTITY_IDS;
    }
    const merged = new Set<TokenEntityId>(tokenIds);
    for (const id of directUsdcTokenIds) {
      merged.add(id);
    }
    return Array.from(merged);
  }, [enabled, normalizedAddress, tokenIds, directUsdcTokenIds]);

  const tokenVersions = tokenEntityResourceStore.useStore(
    useShallow(state => {
      if (!enabled || !allTokenIds.length) {
        return '';
      }
      return allTokenIds
        .map(tokenId => state.metaMap[tokenId]?.version || 0)
        .join(',');
    }),
  );

  const walletTokenRows = useMemo<PerpsWalletFundingTokenRow[]>(() => {
    if (!enabled || !normalizedAddress) {
      return [];
    }
    const items: ITokenItem[] = [];
    for (const tokenId of allTokenIds) {
      const token = tokenEntityResourceStore.getValue(tokenId);
      if (
        token &&
        (token.is_core || isPerpsDirectDepositToken(token)) &&
        getPerpsWalletTokenUsdValue(token) > 0
      ) {
        items.push(token);
      }
    }

    return items
      .map(token => ({
        tokenId: buildTokenEntityId(token),
        token,
        usdValue: getPerpsWalletTokenUsdValue(token),
      }))
      .sort((a, b) => b.usdValue - a.usdValue);
    // tokenVersions invalidates memo when resource store entries update in place
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, normalizedAddress, allTokenIds, tokenVersions]);

  return {
    walletTokenRows,
    isNewAccount,
  };
};
