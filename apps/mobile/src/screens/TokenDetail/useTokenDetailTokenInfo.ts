import { useCallback, useEffect } from 'react';

import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import type { ITokenItem } from '@/store/tokens';
import {
  ensureTokenDetailInfo,
  getTokenDetailBalanceStatus,
  getTokenDetailRequestKey,
  refreshTokenDetailInfo,
  retainTokenDetailInfo,
  tokenDetailInfoStore,
} from '@/store/tokenDetail';

export {
  getTokenDetailBalanceStatus,
  getTokenDetailRequestKey,
  type TokenDetailBalanceStatus,
} from '@/store/tokenDetail';

// A prefetch triggered by the Home token press normally finishes during the
// native push transition. Reuse it for a short window so the screen's first
// mount/focus refresh does not immediately issue a duplicate request.
export const TOKEN_DETAIL_INFO_REUSE_MS = 3000;

export function useTokenDetailTokenInfo({
  address,
  token,
  isCustomTestnetToken = false,
  needUseCacheToken = false,
  enabled = true,
}: {
  address?: string;
  token: ITokenItem;
  isCustomTestnetToken?: boolean;
  needUseCacheToken?: boolean;
  enabled?: boolean;
}) {
  const requestKey = getTokenDetailRequestKey({
    address,
    chain: token.chain,
    tokenId: token.id,
    isCustomTestnetToken,
  });
  const record = useActivityStore(
    tokenDetailInfoStore,
    state => state.infoByKey[requestKey],
    Object.is,
    { storeLabel: 'token-detail-info' },
  );
  const tokenInfo = record?.tokenInfo;
  const initialLoading = !tokenInfo && !record?.failed;
  const balanceStatus = getTokenDetailBalanceStatus({
    needUseCacheToken,
    hasTokenInfo: !!tokenInfo,
    initialLoading,
    routeTokenAmount: token.amount,
  });

  useEffect(() => retainTokenDetailInfo(requestKey), [requestKey]);

  useEffect(() => {
    if (!address || !enabled) {
      return;
    }
    void ensureTokenDetailInfo(
      {
        address,
        chain: token.chain,
        tokenId: token.id,
        isCustomTestnetToken,
        baseToken: token,
      },
      { maxAgeMs: TOKEN_DETAIL_INFO_REUSE_MS },
    );
    // The scope key covers address/chain/token; token is only a merge base.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, enabled, token.chain, token.id, isCustomTestnetToken]);

  const refreshAsync = useCallback(async () => {
    if (!address) {
      return undefined;
    }
    return refreshTokenDetailInfo({
      address,
      chain: token.chain,
      tokenId: token.id,
      isCustomTestnetToken,
      baseToken: token,
    });
  }, [address, token, isCustomTestnetToken]);

  return {
    tokenInfo,
    initialLoading,
    balanceStatus,
    refreshAsync,
  };
}
