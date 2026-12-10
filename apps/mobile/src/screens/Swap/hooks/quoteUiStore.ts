import { createStore } from 'zustand/vanilla';

import type { TDexQuoteData } from './quote';

/**
 * High-frequency quote UI state.
 *
 * Keeping quote rows, loading flags and countdown in a scene-scoped vanilla
 * store avoids reconciling the whole page on every aggregator response or timer
 * tick while keeping leaf subscribers narrow.
 */
export type SwapQuoteUiState = {
  quoteList: TDexQuoteData[];
  quoteLoading: boolean;
  quoteRequestFinished: boolean;
  bestQuoteDex: string;
  countdown: { startedAt: number; deadline: number } | null;
};

export function createSwapQuoteUiStore() {
  return createStore<SwapQuoteUiState>()(() => ({
    quoteList: [],
    quoteLoading: false,
    quoteRequestFinished: true,
    bestQuoteDex: '',
    countdown: null,
  }));
}

export type SwapQuoteUiStore = ReturnType<typeof createSwapQuoteUiStore>;

export function updateQuoteList(
  store: SwapQuoteUiStore,
  next: TDexQuoteData[] | ((current: TDexQuoteData[]) => TDexQuoteData[]),
) {
  store.setState(state => {
    const nextList = typeof next === 'function' ? next(state.quoteList) : next;
    if (state.quoteList.length === 0 && nextList.length === 0) {
      return state;
    }
    return { quoteList: nextList };
  });
}
