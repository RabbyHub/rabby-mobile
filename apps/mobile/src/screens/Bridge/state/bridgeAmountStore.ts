import { createStore } from 'zustand/vanilla';

import type { PendingSliderGesture } from '@/screens/Swap/hooks/pendingSlider';
import { areQuoteAmountsEqual } from '@/screens/SwapBridge/state/quoteAmount';
import { bridgeAmountControl } from './bridgeAmountControl';

export type BridgeAmountSource = 'slider' | 'input' | 'external';

export type BridgeAmountActions = {
  beginSlider: () => void;
  /**
   * A slider gesture finished before the from token (balance) was ready: keep
   * the position and replay the commit once the token arrives. Without this the
   * gesture is simply lost and never turns into a quote. It is scoped to the
   * token it was made on so it can never be replayed onto a different one.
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

export type BridgeAmountState = {
  draft: string;
  committed: string;
  source: BridgeAmountSource;
  isDragging: boolean;
  /** Slider position waiting for the from token to become available. */
  pendingSlider: PendingSliderGesture | null;
  isMax: boolean;
  passGasPrice: boolean;
  actions: BridgeAmountActions;
};

const INPUT_COMMIT_DELAY_MS = 300;

export function createBridgeAmountStore() {
  let commitTimer: ReturnType<typeof setTimeout> | null = null;
  const clearCommitTimer = () => {
    if (commitTimer) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
  };

  return createStore<BridgeAmountState>()((set, get) => ({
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
        bridgeAmountControl.value = slider;
        set({
          draft,
          source: 'input',
          isDragging: false,
          pendingSlider: null,
          isMax: false,
          passGasPrice: false,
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
          source: 'slider',
          isDragging: false,
          pendingSlider: null,
          isMax,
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
        bridgeAmountControl.value = 0;
        set({
          draft: '',
          committed: '',
          source: 'external',
          isDragging: false,
          pendingSlider: null,
          isMax: false,
          passGasPrice: false,
        });
      },
    },
  }));
}
