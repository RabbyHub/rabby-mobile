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

/**
 * `quoteDisplayLoading` from the old hook: a request is in flight and the
 * selected quote is not displayable yet.
 */
export function useBridgeQuoteDisplayLoading(
  quoteStore: BridgeQuoteListStore,
  args: QuoteDisplayArgs,
) {
  return useStore(quoteStore, state => {
    const busy = state.quoteLoading || state.pending || args.sliderPending;
    if (!busy) {
      return false;
    }
    if (!args.toToken) {
      return true;
    }
    const { fromToken, amount, selectedBridgeQuote } = args;
    if (
      !selectedBridgeQuote ||
      state.selectedQuoteRequestId !== state.requestId
    ) {
      return true;
    }
    const selectedLoaded = state.quoteList.some(
      quote => !quote.loading && isSameBridgeQuote(quote, selectedBridgeQuote),
    );
    const canDisplay =
      selectedLoaded &&
      canDisplayBridgeQuoteBeforeAllQuotesLoaded({
        quote: selectedBridgeQuote,
        fromToken,
        toToken: args.toToken,
        amount,
      });
    return !canDisplay;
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
) {
  const quoteLoading = useBridgeQuoteDisplayLoading(quoteStore, args);
  const buildingTxs = useStore(buildStore, state => state.loading);
  const hasBuiltTxs = useStore(
    buildStore,
    state => !!state.txs && state.txs.length > 0,
  );
  return (
    quoteLoading ||
    buildingTxs ||
    (!!args.selectedBridgeQuote &&
      args.canUseMiniTx &&
      !args.inSufficient &&
      !hasBuiltTxs)
  );
}
