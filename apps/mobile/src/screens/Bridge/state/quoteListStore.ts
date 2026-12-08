import { createStore } from 'zustand/vanilla';

import type { SelectedBridgeQuote } from '../types';

/**
 * Bridge quote rows change on every aggregator response; keeping them in page
 * state re-rendered the whole screen per batch. Only the quote list and the
 * derived flags subscribe to this store.
 */
export type BridgeQuoteListState = {
  quoteList: SelectedBridgeQuote[];
  countdown: { startedAt: number; deadline: number } | null;
};

export function createBridgeQuoteListStore() {
  return createStore<BridgeQuoteListState>()(() => ({
    quoteList: [],
    countdown: null,
  }));
}

export type BridgeQuoteListStore = ReturnType<
  typeof createBridgeQuoteListStore
>;
