import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';

import type { QuoteProvider, TDexQuoteData } from './quote';

/**
 * High-frequency quote UI state.
 *
 * The swap screen used to keep every quote-driving field in page-level React
 * state, so each quote batch (and every loading/countdown flip) reconciled the
 * whole 2k-line page. These values now live in a scene-scoped vanilla store:
 * only the leaves that actually display them subscribe, while controllers read
 * snapshots through `getState()`/`subscribe()`.
 */
export type SwapQuoteUiState = {
  quoteList: TDexQuoteData[];
  quoteLoading: boolean;
  quoteRequestFinished: boolean;
  quoteRequestId: number;
  activeProvider?: QuoteProvider;
  activeProviderRequestId: number;
  bestQuoteDex: string;
  countdown: { startedAt: number; deadline: number } | null;
  autoSuggestSlippage: string;
};

export function createSwapQuoteUiStore() {
  return createStore<SwapQuoteUiState>()(() => ({
    quoteList: [],
    quoteLoading: false,
    quoteRequestFinished: true,
    quoteRequestId: 0,
    activeProvider: undefined,
    activeProviderRequestId: 0,
    bestQuoteDex: '',
    countdown: null,
    autoSuggestSlippage: '',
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

/**
 * Narrow selector subscription.
 */
export function useSwapQuoteUiSelector<T>(
  store: SwapQuoteUiStore,
  selector: (state: SwapQuoteUiState) => T,
) {
  return useStore(store, selector);
}
