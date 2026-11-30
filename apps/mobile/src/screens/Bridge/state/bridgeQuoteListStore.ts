import { createStore } from 'zustand/vanilla';

import { useScopedActivityStore } from '@/hooks/storeActivity/useActivityStore';
import type { SelectedBridgeQuote } from '../types';

type BridgeQuoteListState = {
  list: SelectedBridgeQuote[];
  setList: (
    update:
      | SelectedBridgeQuote[]
      | ((list: SelectedBridgeQuote[]) => SelectedBridgeQuote[]),
  ) => void;
};

export const createBridgeQuoteListStore = () =>
  createStore<BridgeQuoteListState>()(set => ({
    list: [],
    setList: update =>
      set(state => ({
        list: typeof update === 'function' ? update(state.list) : update,
      })),
  }));

export type BridgeQuoteListStore = ReturnType<
  typeof createBridgeQuoteListStore
>;

export function useBridgeQuoteList(
  active: boolean,
  store: BridgeQuoteListStore,
) {
  return useScopedActivityStore(active, store, state => state.list, Object.is, {
    storeLabel: 'bridge-quote-list',
  });
}
