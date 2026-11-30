import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

import { createSwapFormStore, type SwapFormState } from './swapFormStore';

export const swapFormStore = createSwapFormStore();

export function useSwapForm<T>(
  selector: (state: SwapFormState) => T,
  equality: (left: T, right: T) => boolean = Object.is,
) {
  return useActivityStore(swapFormStore, selector, equality, {
    storeLabel: 'swap-form',
  });
}
