import { useEffect, useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { chaintable } from '@/core/chaintable';
import { appendByTokenKey, toMemeMarketItem } from './market';
import type { MemeMarketItem } from './types';

const SEARCH_DEBOUNCE_MS = 300;

type SearchResult = {
  symbol: string;
  chainId: string | null;
  items: MemeMarketItem[];
  page: number;
  hasMore: boolean;
};

const EMPTY_ITEMS: MemeMarketItem[] = [];
const INITIAL_RESULT: SearchResult = {
  symbol: '',
  chainId: null,
  items: EMPTY_ITEMS,
  page: 0,
  hasMore: false,
};

export const useMemeSearch = (
  keyword: string,
  enabled: boolean,
  /** the market's chain filter; null searches every chain */
  chainId: string | null,
) => {
  const symbol = enabled ? keyword.trim() : '';
  const [result, setResult] = useState<SearchResult>(INITIAL_RESULT);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    loadingMoreRef.current = false;
    if (!symbol) {
      // leaving search: the next search must not start from these results
      setResult(INITIAL_RESULT);
      return;
    }
    const timer = setTimeout(() => {
      chaintable
        .getMemeTokenList({ symbol, page: 1, chainId })
        .then(res => {
          if (requestId === requestIdRef.current) {
            setResult({
              symbol,
              chainId,
              items: res.tokens.map(toMemeMarketItem),
              page: res.page,
              hasMore: res.has_more,
            });
          }
        })
        .catch(() => {
          if (requestId === requestIdRef.current) {
            setResult({ ...INITIAL_RESULT, symbol, chainId, page: 1 });
          }
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [symbol, chainId]);

  // A result only counts for the keyword and chain it was fetched with.
  const current =
    symbol && result.symbol === symbol && result.chainId === chainId
      ? result
      : null;

  const loadMore = useMemoizedFn(() => {
    if (!current || !current.hasMore || loadingMoreRef.current) {
      return;
    }
    const requestId = requestIdRef.current;
    loadingMoreRef.current = true;
    chaintable
      .getMemeTokenList({
        symbol: current.symbol,
        page: current.page + 1,
        chainId: current.chainId,
      })
      .then(res => {
        if (requestId === requestIdRef.current) {
          setResult(prev =>
            prev.symbol === current.symbol && prev.chainId === current.chainId
              ? {
                  ...prev,
                  items: appendByTokenKey(
                    prev.items,
                    res.tokens.map(toMemeMarketItem),
                  ),
                  page: res.page,
                  hasMore: res.has_more,
                }
              : prev,
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (requestId === requestIdRef.current) {
          loadingMoreRef.current = false;
        }
      });
  });

  // While the next keyword is debounced / loading, keep showing the previous results
  // only if they belong to the active chain filter.
  const shown =
    symbol && result.symbol && result.chainId === chainId ? result : null;

  return {
    items: shown ? shown.items : EMPTY_ITEMS,
    hasMore: current ? current.hasMore : false,
    loading: !!symbol && !shown,
    loadMore,
  };
};
