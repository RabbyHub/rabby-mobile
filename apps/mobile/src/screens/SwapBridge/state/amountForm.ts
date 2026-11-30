import { createContext, useContext } from 'react';
import { makeMutable } from 'react-native-reanimated';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { createSwapFormStore, type SwapFormState } from './swapFormStore';

export function createAmountForm() {
  const control = makeMutable(0);
  return { control, store: createSwapFormStore(control) };
}

const AmountFormContext = createContext<ReturnType<
  typeof createAmountForm
> | null>(null);
export const AmountFormProvider = AmountFormContext.Provider;

export function useAmountForm() {
  const form = useContext(AmountFormContext);
  if (!form) throw new Error('Missing AmountFormProvider');
  return form;
}

export function useAmountFormValue<T>(selector: (state: SwapFormState) => T) {
  return useActivityStore(useAmountForm().store, selector, Object.is, {
    storeLabel: 'swap-bridge-amount',
  });
}
