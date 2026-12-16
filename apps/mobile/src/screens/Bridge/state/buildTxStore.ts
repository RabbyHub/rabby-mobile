import { createStore } from 'zustand/vanilla';

import type { buildBridgeToken } from '../hooks/bridge';

/**
 * Result of `buildBridgeToken` for the currently selected quote.
 *
 * `useRequest` kept this in page state, so every auto pre-exec produced
 * page-level renders (loading start/end + data). It is leaf/effect data: only
 * the mini-sign prefetch and the submit path consume it.
 */
export type BridgeBuiltTxs = Awaited<ReturnType<typeof buildBridgeToken>>;

export type BridgeBuildTxState = {
  txs: BridgeBuiltTxs | undefined;
  loading: boolean;
};

export function createBridgeBuildTxStore() {
  return createStore<BridgeBuildTxState>()(() => ({
    txs: undefined,
    loading: false,
  }));
}

export type BridgeBuildTxStore = ReturnType<typeof createBridgeBuildTxStore>;
