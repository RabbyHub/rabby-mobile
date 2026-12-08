import { createStore } from 'zustand/vanilla';

import type { buildDexSwap } from '../hooks/swap';

/** Built swap txs, kept out of page state (see the Bridge build store). */
export type SwapBuiltTxs = Awaited<ReturnType<typeof buildDexSwap>>;

export type SwapBuildTxState = {
  txs: SwapBuiltTxs | undefined;
  loading: boolean;
};

export function createSwapBuildTxStore() {
  return createStore<SwapBuildTxState>()(() => ({
    txs: undefined,
    loading: false,
  }));
}

export type SwapBuildTxStore = ReturnType<typeof createSwapBuildTxStore>;
