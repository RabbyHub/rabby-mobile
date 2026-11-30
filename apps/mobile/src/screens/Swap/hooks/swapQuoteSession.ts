import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';

import { createStore } from 'zustand/vanilla';
import { useScopedActivityStore } from '@/hooks/storeActivity/useActivityStore';

import {
  hasPendingSwapAmountInput,
  type SwapFormStore,
} from '@/screens/SwapBridge/state/swapFormStore';
import type { QuoteProvider, TDexQuoteData } from './quote';
import {
  canDisplaySwapProviderBeforeAllQuotesLoaded,
  canDisplaySwapQuoteBeforeAllQuotesLoaded,
  createSwapQuoteProvider,
  getBestSwapQuote,
  getSwapProviderScore,
} from './quoteSelection';
import { getQuotePollingResumeDelay } from '@/utils/quotePolling';
import { mergeSwapQuoteBatch } from './quoteResultBatch';

export type SwapQuoteStoreState = {
  quoteList: TDexQuoteData[];
  /** Waiting for the first displayable quote in the current round. */
  quoteLoading: boolean;
  quoteRequestFinished: boolean;
  quoteRequestId: number;
  activeProvider?: QuoteProvider;
  bestQuoteDex: string;
  countdown: { startedAt: number; deadline: number } | null;
};

type SwapQuoteSelectionContext = {
  canUpdateActiveProvider: boolean;
  payToken?: TokenItem;
  receiveToken?: TokenItem;
  payAmount: string;
  inSufficient: boolean;
};

const REFRESH_INTERVAL = 20_000;

export function createSwapQuoteSession(onRefresh: () => void) {
  const store = createStore<SwapQuoteStoreState>()(() => ({
    quoteList: [],
    quoteLoading: false,
    quoteRequestFinished: true,
    quoteRequestId: 0,
    bestQuoteDex: '',
    countdown: null,
  }));
  let selectionContext: SwapQuoteSelectionContext = {
    canUpdateActiveProvider: false,
    payAmount: '',
    inSufficient: false,
  };
  let requestTimer: ReturnType<typeof setTimeout> | undefined;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  let flushFrame: number | undefined;
  let paused = false;
  const pending = new Map<string, TDexQuoteData>();
  const isCurrent = (id: number) => id === store.getState().quoteRequestId;

  function clearRefresh() {
    clearTimeout(refreshTimer);
    if (store.getState().countdown) store.setState({ countdown: null });
  }

  function fireRefresh() {
    if (paused || !store.getState().countdown) return;
    clearRefresh();
    onRefresh();
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    const startedAt = Date.now();
    store.setState({
      countdown: { startedAt, deadline: startedAt + REFRESH_INTERVAL },
    });
    if (!paused) refreshTimer = setTimeout(fireRefresh, REFRESH_INTERVAL);
  }

  function setRefreshPaused(next: boolean) {
    if (paused === next) return;
    paused = next;
    clearTimeout(refreshTimer);
    const delay = getQuotePollingResumeDelay({
      deadline: store.getState().countdown?.deadline,
    });
    if (paused || delay === null) return;
    if (delay === 0) fireRefresh();
    else refreshTimer = setTimeout(fireRefresh, delay);
  }

  function hasCurrentRow(provider: QuoteProvider) {
    return store
      .getState()
      .quoteList.some(
        row =>
          !row.loading &&
          row.name === provider.name &&
          row.data === provider.quote &&
          row.preExecResult === provider.preExecResult,
      );
  }

  function setProvider(next: React.SetStateAction<QuoteProvider | undefined>) {
    const provider =
      typeof next === 'function' ? next(store.getState().activeProvider) : next;
    if (provider && !hasCurrentRow(provider)) return;
    store.setState({ activeProvider: provider });
    if (provider) scheduleRefresh();
    else clearRefresh();
  }

  function recomputeSelectedProvider() {
    const context = selectionContext;
    if (!context.canUpdateActiveProvider || !context.receiveToken?.id) {
      return;
    }
    const receiveToken = context.receiveToken;

    const state = store.getState();
    const selectableQuoteList = state.quoteRequestFinished
      ? state.quoteList
      : state.quoteList.filter(quote =>
          canDisplaySwapQuoteBeforeAllQuotesLoaded({
            quote,
            payToken: context.payToken,
            payAmount: context.payAmount,
            receiveToken,
          }),
        );

    const best = getBestSwapQuote({
      quoteList: selectableQuoteList,
      receiveToken,
      inSufficient: context.inSufficient,
    });

    if (!best) {
      // A manually chosen quote with a failed gas estimate can still be valid.
      // It remains selectable only while its actual row belongs to this round.
      if (state.activeProvider && !hasCurrentRow(state.activeProvider)) {
        setProvider(undefined);
      }
      return;
    }

    const updates: Partial<SwapQuoteStoreState> = {};
    if (state.quoteLoading) {
      updates.quoteLoading = false;
    }
    if (state.bestQuoteDex !== best.quote.name) {
      updates.bestQuoteDex = best.quote.name;
    }

    const currentProvider = state.activeProvider;
    const currentProviderScore = currentProvider
      ? getSwapProviderScore({
          provider: currentProvider,
          receiveToken,
          inSufficient: context.inSufficient,
        })
      : null;
    const currentEntry = currentProvider && hasCurrentRow(currentProvider);
    const keepCurrent =
      currentProvider &&
      currentEntry &&
      ((currentProvider.manualClick &&
        (state.quoteRequestFinished ||
          canDisplaySwapProviderBeforeAllQuotesLoaded({
            provider: currentProvider,
            payToken: context.payToken,
            payAmount: context.payAmount,
            receiveToken,
          }))) ||
        (currentProviderScore && !best.score.gt(currentProviderScore)));
    if (keepCurrent) {
      if (Object.keys(updates).length) store.setState(updates);
      return;
    }
    store.setState({
      ...updates,
      activeProvider: createSwapQuoteProvider({
        quote: best.quote,
        receiveToken,
      }),
    });
    scheduleRefresh();
  }

  function flush(id: number) {
    if (!isCurrent(id)) return;
    if (flushFrame !== undefined) cancelAnimationFrame(flushFrame);
    flushFrame = undefined;
    if (!pending.size) return;
    const updates = Array.from(pending.values());
    pending.clear();
    store.setState(state => ({
      quoteList: mergeSwapQuoteBatch(state.quoteList, updates),
    }));
    recomputeSelectedProvider();
  }

  function pushQuote(id: number, quote: TDexQuoteData) {
    if (!isCurrent(id)) return;
    pending.set(quote.name, quote);
    if (flushFrame === undefined) {
      flushFrame = requestAnimationFrame(() => flush(id));
    }
  }

  function beginCycle(willRequest: boolean) {
    clearTimeout(requestTimer);
    clearTimeout(refreshTimer);
    if (flushFrame !== undefined) cancelAnimationFrame(flushFrame);
    flushFrame = undefined;
    pending.clear();
    const id = store.getState().quoteRequestId + 1;
    store.setState({
      quoteRequestId: id,
      quoteList: [],
      quoteLoading: willRequest,
      quoteRequestFinished: !willRequest,
      bestQuoteDex: '',
      activeProvider: undefined,
      countdown: null,
    });
    return id;
  }

  function finishCycle(id: number) {
    if (!isCurrent(id)) return;
    flush(id);
    if (!isCurrent(id)) return;
    store.setState({ quoteRequestFinished: true, quoteLoading: false });
    recomputeSelectedProvider();
  }

  function scheduleRequest(
    id: number,
    request: (id: number) => Promise<void>,
    delay: number,
  ) {
    clearTimeout(requestTimer);
    const run = () => {
      if (!isCurrent(id)) return;
      request(id).catch(error => {
        console.error('swap quote request failed', error);
        finishCycle(id);
      });
    };
    if (delay > 0) requestTimer = setTimeout(run, delay);
    else run();
  }

  return {
    store,
    getQuoteListLength: () => store.getState().quoteList.length,
    isCurrent,
    beginCycle,
    finishCycle,
    scheduleRequest,
    pushQuote,
    clearRefresh,
    setRefreshPaused,
    setProvider,
    setSelectionContext(context: SwapQuoteSelectionContext) {
      selectionContext = context;
      recomputeSelectedProvider();
    },
  };
}

export type SwapQuoteSession = ReturnType<typeof createSwapQuoteSession>;

export function useSwapQuoteList(
  active: boolean,
  formStore: SwapFormStore,
  quoteStore: SwapQuoteSession['store'],
) {
  const pendingInput = useScopedActivityStore(
    active,
    formStore,
    hasPendingSwapAmountInput,
    Object.is,
    { storeLabel: 'swap-quote-input' },
  );
  const list = useScopedActivityStore(
    active,
    quoteStore,
    state => state.quoteList,
    Object.is,
    { storeLabel: 'swap-quote-list' },
  );
  return pendingInput ? [] : list;
}
