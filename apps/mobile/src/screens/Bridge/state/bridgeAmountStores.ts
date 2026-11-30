import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  createSwapFormStore,
  type SwapFormState,
} from '@/screens/SwapBridge/state/swapFormStore';

import { bridgeAmountControl } from './bridgeAmountControl';

export const bridgeAmountStore = createSwapFormStore(bridgeAmountControl);

export function useBridgeAmount<T>(
  selector: (state: SwapFormState) => T,
  equality: (left: T, right: T) => boolean = Object.is,
) {
  return useActivityStore(bridgeAmountStore, selector, equality, {
    storeLabel: 'bridge-amount',
  });
}
