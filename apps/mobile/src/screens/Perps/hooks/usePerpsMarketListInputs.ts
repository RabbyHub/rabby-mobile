import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

import type { PerpsMarketListEntry } from './groupPerpsMarkets';

// Price ticks do not change rank, category membership or search results.
// Each mounted row reads its own current display values from marketDataMap.
const sameListInputs = (
  left: PerpsMarketListEntry[],
  right: PerpsMarketListEntry[],
) =>
  left === right ||
  (left.length === right.length &&
    left.every((item, index) => {
      const next = right[index]!;
      return (
        item === next ||
        (item.name === next.name &&
          item.categoryId === next.categoryId &&
          item.dayNtlVlm === next.dayNtlVlm &&
          item.displayName === next.displayName &&
          item.quoteAsset === next.quoteAsset)
      );
    }));

export const usePerpsMarketListInputs = () => {
  const marketData = useActivityStore(
    perpsStore,
    (s): PerpsMarketListEntry[] => s.marketData,
    sameListInputs,
  );
  const favoriteMarkets = useActivityStore(perpsStore, s => s.favoriteMarkets);
  const backendCategories = useActivityStore(perpsStore, s => s.categories);
  return { marketData, favoriteMarkets, backendCategories };
};
