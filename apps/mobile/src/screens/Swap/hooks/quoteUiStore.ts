import { createStore } from 'zustand/vanilla';
import { useSyncExternalStore } from 'react';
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
  bestQuoteDex: string;
  countdown: { startedAt: number; deadline: number } | null;
  autoSuggestSlippage: string;
  latestQuoteBtnText: string;
};

export function createSwapQuoteUiStore() {
  return createStore<SwapQuoteUiState>()(() => ({
    quoteList: [],
    quoteLoading: false,
    quoteRequestFinished: true,
    quoteRequestId: 0,
    activeProvider: undefined,
    bestQuoteDex: '',
    countdown: null,
    autoSuggestSlippage: '',
    latestQuoteBtnText: '',
  }));
}

export type SwapQuoteUiStore = ReturnType<typeof createSwapQuoteUiStore>;

export function updateQuoteList(
  store: SwapQuoteUiStore,
  next: TDexQuoteData[] | ((current: TDexQuoteData[]) => TDexQuoteData[]),
) {
  store.setState(state => ({
    quoteList: typeof next === 'function' ? next(state.quoteList) : next,
  }));
}

/**
 * Full snapshot subscription. Used only as the temporary bridge while the
 * quote-driven UI is moved into leaves; new consumers should subscribe to the
 * narrow selector they actually render.
 */
export function useSwapQuoteUiState(store: SwapQuoteUiStore) {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/**
 * Narrow selector subscription. Prefer this over `useSwapQuoteUiState`: the
 * full snapshot re-renders the caller on every quote batch.
 */
export function useSwapQuoteUiSelector<T>(
  store: SwapQuoteUiStore,
  selector: (state: SwapQuoteUiState) => T,
) {
  return useStore(store, selector);
}
