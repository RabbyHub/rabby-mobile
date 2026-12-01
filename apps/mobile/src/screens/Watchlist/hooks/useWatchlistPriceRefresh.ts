import { openapi } from '@/core/request';
import type { ViewToken } from 'react-native';
import type { TokenDetailWithPriceCurve } from '@rabby-wallet/rabby-api/dist/types';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef } from 'react';
import { useSetAtom } from 'jotai';

import { marketRealtimePriceAtom } from '../../Market/atom';

export const useWatchlistPriceRefresh = (hasTokens: boolean) => {
  const setMarketRealtimePrice = useSetAtom(marketRealtimePriceAtom);
  const isScreenFocused = useIsFocused();
  const visibleUuidsRef = useRef<string[]>([]);
  const refreshLockRef = useRef(false);

  useEffect(() => {
    if (!isScreenFocused || !hasTokens) {
      return;
    }

    const timer = setInterval(() => {
      const visibleUuids = visibleUuidsRef.current;

      if (!visibleUuids.length || refreshLockRef.current) {
        return;
      }

      refreshLockRef.current = true;
      openapi
        .getTokenPriceList({ uuids: visibleUuids })
        .then(priceMap => {
          setMarketRealtimePrice(prev => ({
            ...prev,
            ...priceMap,
          }));
        })
        .catch(error => {
          console.error('watchlist refresh visible token prices error', error);
        })
        .finally(() => {
          refreshLockRef.current = false;
        });
    }, 5000);

    return () => {
      clearInterval(timer);
    };
  }, [hasTokens, isScreenFocused, setMarketRealtimePrice]);

  return useCallback(
    ({
      viewableItems,
    }: {
      viewableItems: ViewToken<TokenDetailWithPriceCurve>[];
    }) => {
      visibleUuidsRef.current = viewableItems.map(
        ({ item }) => `${item.chain}:${item.id}`,
      );
    },
    [],
  );
};
