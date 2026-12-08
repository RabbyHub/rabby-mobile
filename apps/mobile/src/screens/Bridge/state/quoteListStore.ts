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
  /** Best quote identity of the latest request (leaf-only, drives the tag). */
  bestQuoteId: { bridgeId: string; aggregatorId: string } | undefined;
  /**
   * True while the current quote request is in flight.
   *
   * This used to live in `useAsyncFn` inside the page hook, so every request
   * produced two page-level renders (start + settle). Only the loading leaves
   * need it, so it lives in the same store as the quote rows.
   */
  quoteLoading: boolean;
  /**
   * True from the moment the amount changes until the request settles. Drives
   * the "request finished" gate used to pick the final best quote.
   */
  pending: boolean;
  /**
   * Monotonic id of the latest quote request. Consumed by stale-response
   * guards; it must not be page state because it changes twice per request.
   */
  requestId: number;
};

export function createBridgeQuoteListStore() {
  return createStore<BridgeQuoteListState>()(() => ({
    quoteList: [],
    countdown: null,
    bestQuoteId: undefined,
    quoteLoading: false,
    pending: false,
    requestId: 0,
  }));
}

export type BridgeQuoteListStore = ReturnType<
  typeof createBridgeQuoteListStore
>;

/** Whether a quote request is still loading (used by leaf subscribers). */
export const selectBridgeQuoteLoading = (state: BridgeQuoteListState) =>
  state.quoteLoading || state.pending;

/** Whether the quote list has at least one row. */
export const selectHasQuoteList = (state: BridgeQuoteListState) =>
  state.quoteList.length > 0;
