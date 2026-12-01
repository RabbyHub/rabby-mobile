import type { TokenDetailWithPriceCurve } from '@rabby-wallet/rabby-api/dist/types';
import { openapi } from '@/core/request';
import { atom, useAtom } from 'jotai';
import chunk from 'lodash/chunk';
import { useCallback, useMemo, useRef, useState } from 'react';
import { getWatchlistTopCache } from '../cache';
import { getDisplayUserTokenSettings } from '@/hooks/useTokenSettings';

export const watchlistTokensAtom = atom<TokenDetailWithPriceCurve[]>(
  getWatchlistTopCache(),
);

export const useWatchlistTokens = (onBeforeRefresh?: () => void) => {
  const [data, setData] = useAtom(watchlistTokensAtom);
  const [loading, setLoading] = useState(false);
  // token级别缓存，key为chainId:tokenId
  const cacheRef = useRef<Map<string, TokenDetailWithPriceCurve>>(new Map());
  const noData = useMemo(() => data.length === 0, [data]);

  const getWatchlistTokens = useCallback(
    async (force = false) => {
      try {
        const { pinedQueue = [] } = await getDisplayUserTokenSettings();
        if (noData && pinedQueue.length > 0) {
          setLoading(true);
        }
        // 生成所有token的key
        const allKeys = pinedQueue
          .filter(t => t.chainId && t.tokenId)
          .map(i => `${i.chainId}:${i.tokenId}`);
        let needFetchKeys = allKeys;
        if (!force) {
          needFetchKeys = allKeys.filter(key => !cacheRef.current.has(key));
        }
        if (force || needFetchKeys.length > 0) {
          onBeforeRefresh?.();
        }
        // 分批请求未缓存的token
        let newTokenDetails: TokenDetailWithPriceCurve[] = [];
        for (const batchKeys of chunk(needFetchKeys, 50)) {
          const batchDetails = await openapi.getTokensDetailByUuids(batchKeys);
          // 更新缓存
          batchDetails.forEach(token => {
            const key = `${token.chain}:${token.id}`;
            cacheRef.current.set(key, token);
          });
          newTokenDetails = [...newTokenDetails, ...batchDetails];
        }
        // force时，清理缓存并重新填充
        if (force) {
          cacheRef.current.clear();
          newTokenDetails.forEach(token => {
            const key = `${token.chain}:${token.id}`;
            cacheRef.current.set(key, token);
          });
        }
        // 返回顺序与pinedQueue一致的完整token列表
        const result = allKeys
          .map(key => cacheRef.current.get(key))
          .filter(Boolean) as TokenDetailWithPriceCurve[];
        setLoading(false);
        return result;
      } catch (error) {
        console.error('getWatchlistTokens error', error);
        setLoading(false);
        return [];
      }
    },
    [noData, onBeforeRefresh],
  );

  const handleFetchTokens = useCallback(
    (force = false) => {
      return getWatchlistTokens(force).then(setData);
    },
    [getWatchlistTokens, setData],
  );

  return {
    data,
    handleFetchTokens,
    loading,
  };
};
