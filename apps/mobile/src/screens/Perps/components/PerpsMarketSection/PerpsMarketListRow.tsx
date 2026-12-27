import React, { useCallback } from 'react';
import { perpsStore, type MarketData } from '@/hooks/perps/usePerpsStore';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { PerpsMarketItem } from './PerpsMarketItem';

const sameVisibleMarket = (a?: MarketData, b?: MarketData) =>
  a === b ||
  (!!a &&
    !!b &&
    a.name === b.name &&
    a.displayName === b.displayName &&
    a.markPx === b.markPx &&
    a.prevDayPx === b.prevDayPx &&
    a.dayNtlVlm === b.dayNtlVlm &&
    a.maxLeverage === b.maxLeverage &&
    a.logoUrl === b.logoUrl &&
    a.quoteAsset === b.quoteAsset &&
    a.dexId === b.dexId);

export const PerpsMarketListRow = React.memo(function PerpsMarketListRow({
  name,
  rank,
  onSelect,
}: {
  name: string;
  rank?: number;
  onSelect: (coin: string) => void;
}) {
  const item = useActivityStore(
    perpsStore,
    s => s.marketDataMap[name],
    sameVisibleMarket,
  );
  const onPress = useCallback(() => onSelect(name), [name, onSelect]);
  return item ? (
    <PerpsMarketItem item={item} rank={rank} onPress={onPress} />
  ) : null;
});
