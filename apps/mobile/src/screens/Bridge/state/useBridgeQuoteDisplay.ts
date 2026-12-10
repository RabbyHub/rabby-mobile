import { useStore } from 'zustand';

import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import type { SelectedBridgeQuote } from '../types';
import {
  canDisplayBridgeQuoteBeforeAllQuotesLoaded,
  isSameBridgeQuote,
} from '../utils/bridgeQuote';
import type { BridgeBuildTxStore } from './buildTxStore';
import type { BridgeQuoteListStore } from './quoteListStore';

export type QuoteDisplayArgs = {
  /** Slider drag state, which is itself transient and local to the page. */
  sliderPending: boolean;
  fromToken?: TokenItem;
  toToken?: TokenItem;
  amount: string;
  selectedBridgeQuote?: SelectedBridgeQuote;
  /** Mini-sign accounts hide the quote result until the tx is built. */
  canUseMiniTx: boolean;
  inSufficient: boolean;
};

type DisplayLoadingCacheEntry = {
  quoteLoading: boolean;
  pending: boolean;
  requestId: number;
  selectedQuoteRequestId: number;
  quoteList: BridgeQuoteListStore extends { getState: () => infer S }
    ? S extends { quoteList: infer L }
      ? L
      : never
    : never;
  sliderPending: boolean;
  fromToken?: TokenItem;
  toToken?: TokenItem;
  amount: string;
  selectedBridgeQuote?: SelectedBridgeQuote;
  result: boolean;
};

const displayLoadingCache = new WeakMap<
  BridgeQuoteListStore,
  DisplayLoadingCacheEntry
>();

/**
 * `quoteDisplayLoading` from the old hook: a request is in flight and the
 * selected quote is not displayable yet.
 */
export function useBridgeQuoteDisplayLoading(
  quoteStore: BridgeQuoteListStore,
  args: QuoteDisplayArgs,
  enabled = true,
) {
  return useStore(quoteStore, state => {
    if (!enabled) {
      return false;
    }
    const cached = displayLoadingCache.get(quoteStore);
    if (
      cached &&
      cached.quoteLoading === state.quoteLoading &&
      cached.pending === state.pending &&
      cached.requestId === state.requestId &&
      cached.selectedQuoteRequestId === state.selectedQuoteRequestId &&
      cached.quoteList === state.quoteList &&
      cached.sliderPending === args.sliderPending &&
      cached.fromToken === args.fromToken &&
      cached.toToken === args.toToken &&
      cached.amount === args.amount &&
      cached.selectedBridgeQuote === args.selectedBridgeQuote
    ) {
      return cached.result;
    }
    const busy = state.quoteLoading || state.pending || args.sliderPending;
    let result = false;
    if (busy) {
      if (!args.toToken) {
        result = true;
      } else if (
        !args.selectedBridgeQuote ||
        state.selectedQuoteRequestId !== state.requestId
      ) {
        result = true;
      } else {
        const selectedLoaded = state.quoteList.some(
          quote =>
            !quote.loading &&
            isSameBridgeQuote(quote, args.selectedBridgeQuote!),
        );
        result = !(
          selectedLoaded &&
          canDisplayBridgeQuoteBeforeAllQuotesLoaded({
            quote: args.selectedBridgeQuote,
            fromToken: args.fromToken,
            toToken: args.toToken,
            amount: args.amount,
          })
        );
      }
    }
    displayLoadingCache.set(quoteStore, {
      quoteLoading: state.quoteLoading,
      pending: state.pending,
      requestId: state.requestId,
      selectedQuoteRequestId: state.selectedQuoteRequestId,
      quoteList: state.quoteList,
      sliderPending: args.sliderPending,
      fromToken: args.fromToken,
      toToken: args.toToken,
      amount: args.amount,
      selectedBridgeQuote: args.selectedBridgeQuote,
      result,
    });
    return result;
  });
}

/**
 * The `quoteLoading` the page used to pass to leaves: quote display loading,
 * plus the tx-build loading for mini-sign accounts.
 */
export function useBridgeSelectedQuoteValueLoading(
  quoteStore: BridgeQuoteListStore,
  buildStore: BridgeBuildTxStore,
  args: QuoteDisplayArgs,
  enabled = true,
) {
  const quoteLoading = useBridgeQuoteDisplayLoading(quoteStore, args, enabled);
  const buildingTxs = useStore(buildStore, state =>
    enabled ? state.loading : false,
  );
  const hasBuiltTxs = useStore(buildStore, state =>
    enabled ? !!state.txs && state.txs.length > 0 : false,
  );
  if (!enabled) {
    return false;
  }
  return (
    quoteLoading ||
    buildingTxs ||
    (!!args.selectedBridgeQuote &&
      args.canUseMiniTx &&
      !args.inSufficient &&
      !hasBuiltTxs)
  );
}
