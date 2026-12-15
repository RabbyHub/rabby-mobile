import { RootNames } from '@/constant/layout';
import { naviReplace } from '@/utils/navigation';

/** Swaps the open Market Detail for another market instead of stacking it. */
export const replacePerpsMarketDetail = (market: string) => {
  naviReplace(RootNames.StackTransaction, {
    screen: RootNames.PerpsMarketDetail,
    params: {
      market,
      fromSource: 'marketDetail',
      showOpenPosition: false,
      direction: 'Long',
    },
  });
};
