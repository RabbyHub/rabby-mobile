import { createStore } from 'zustand/vanilla';

import type { PendingSliderGesture } from '@/screens/Swap/hooks/pendingSlider';
import { areQuoteAmountsEqual } from './quoteAmount';
import { swapAmountControl } from './swapAmountControl';

export type SwapAmountSource = 'slider' | 'input' | 'external';

export type SwapFormActions = {
  beginSlider: () => void;
  /**
   * A slider gesture made before the pay token (or its balance) is loaded is
   * remembered and replayed once that same token's balance exists. It is scoped
   * to the token it was made on so it can never be replayed onto a different
   * (possibly funded) token.
   */
  deferSlider: (pending: PendingSliderGesture) => void;
  clearPendingSlider: () => void;
  setAmountFromInput: (input: { draft: string; slider: number }) => void;
  endSlider: (input: {
    draft: string;
    isMax: boolean;
    passGasPrice?: boolean;
  }) => void;
  commitAmount: () => void;
  resetAmount: () => void;
};

export type SwapFormState = {
  /** High-frequency display value (slider / input). */
  draft: string;
  /** Low-frequency business value (quote / fee / button / build). */
  committed: string;
  source: SwapAmountSource;
  isDragging: boolean;
  pendingSlider: PendingSliderGesture | null;
  isMax: boolean;
  passGasPrice: boolean;
  actions: SwapFormActions;
};

export function hasPendingSwapAmountInput(state: SwapFormState) {
  return (
    state.source === 'input' &&
    !areQuoteAmountsEqual(state.draft, state.committed)
  );
}

const INPUT_COMMIT_DELAY_MS = 300;

// A newly committed keyboard edit has already waited for the input debounce.
export function getQuoteRequestDelay(
  form: SwapFormState,
  previousAmount: string,
  delay = INPUT_COMMIT_DELAY_MS,
) {
  return form.source === 'input' && form.committed !== previousAmount
    ? Math.max(0, delay - INPUT_COMMIT_DELAY_MS)
    : delay;
}

export function createSwapFormStore(
  control: { value: number } = swapAmountControl,
) {
  let commitTimer: ReturnType<typeof setTimeout> | null = null;
  const clearCommitTimer = () => {
    if (commitTimer) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
  };

  return createStore<SwapFormState>()((set, get) => ({
    draft: '',
    committed: '',
    source: 'external',
    isDragging: false,
    pendingSlider: null,
    isMax: false,
    passGasPrice: false,
    actions: {
      beginSlider: () => {
        clearCommitTimer();
        set({
          source: 'slider',
          isDragging: true,
          isMax: false,
          pendingSlider: null,
        });
      },
      deferSlider: pending => {
        clearCommitTimer();
        set({
          draft: '',
          committed: '',
          isMax: false,
          passGasPrice: false,
          source: 'slider',
          isDragging: false,
          pendingSlider: pending,
        });
      },
      clearPendingSlider: () => set({ pendingSlider: null }),
      setAmountFromInput: ({ draft, slider }) => {
        clearCommitTimer();
        control.value = slider;
        set({
          draft,
          passGasPrice: false,
          isMax: false,
          source: 'input',
          isDragging: false,
          pendingSlider: null,
        });
        commitTimer = setTimeout(() => {
          commitTimer = null;
          get().actions.commitAmount();
        }, INPUT_COMMIT_DELAY_MS);
      },
      endSlider: ({ draft, isMax, passGasPrice }) => {
        clearCommitTimer();
        set(state => ({
          draft,
          committed: draft,
          isMax,
          source: 'slider',
          isDragging: false,
          pendingSlider: null,
          passGasPrice: passGasPrice ?? state.passGasPrice,
        }));
      },
      commitAmount: () => {
        clearCommitTimer();
        const { draft, committed } = get();
        if (!areQuoteAmountsEqual(draft, committed)) {
          set({ committed: draft });
        }
      },
      resetAmount: () => {
        clearCommitTimer();
        control.value = 0;
        set({
          draft: '',
          committed: '',
          isMax: false,
          source: 'external',
          isDragging: false,
          pendingSlider: null,
          passGasPrice: false,
        });
      },
    },
  }));
}
