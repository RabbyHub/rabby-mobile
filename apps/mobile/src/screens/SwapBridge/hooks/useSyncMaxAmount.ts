import { useLayoutEffect } from 'react';

import type { SwapFormState } from '../state/swapFormStore';
import type { SliderAmountResult } from '../state/swapFormMath';

type MaxAmountState = Pick<
  SwapFormState,
  'isMax' | 'committed' | 'passGasPrice' | 'actions'
>;

export function useSyncMaxAmount(
  active: boolean,
  getForm: () => MaxAmountState,
  resolveAmount: (percentage: number) => SliderAmountResult | null,
) {
  useLayoutEffect(() => {
    const form = getForm();
    if (!active || !form.isMax) {
      return;
    }
    const max = resolveAmount(100);
    if (
      max &&
      (max.amount !== form.committed || max.useGasPrice !== form.passGasPrice)
    ) {
      form.actions.endSlider({
        draft: max.amount,
        passGasPrice: max.useGasPrice,
        isMax: true,
      });
    }
  }, [active, getForm, resolveAmount]);
}
