import { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import { atom, useSetAtom, useStore } from 'jotai';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { refreshIdAtom } from './atom';
import { openapi } from '@/core/request';
import { useAsyncInitializeChainList } from '@/hooks/useChain';
import {
  getChainDefaultToken,
  getDefaultSwapToTokenItem,
  SWAP_SUPPORT_CHAINS,
} from '@/constant/swap';
import { addressUtils } from '@rabby-wallet/base-utils';
import { useSwapSettings } from './settings';
import type { QuoteProvider, TDexQuoteData } from './quote';
import { useQuoteMethods } from './quote';
import { formatTokenAmountInput } from '@/utils/number';
import { isTokenMarketClosed } from '@/utils/token';
import { useDebounceFn, useMemoizedFn } from 'ahooks';
import { findChainByEnum } from '@/utils/chain';
import { getSwapAutoSlippageValue, useSlippageStore } from './slippage';
import { useLowCreditState } from '../components/LowCreditModal';
import { apiProvider } from '@/core/apis';
import { getGasTokenBalance } from '@/core/apis/transactions';
import { getSwapGasReserveGasLimit, isSwapWrapToken } from '../utils';
import { RequestRateLimiter } from './rateLimit';
import { createSwapQuoteUiStore, updateQuoteList } from './quoteUiStore';
import { useFocusEffect } from '@react-navigation/native';
import { eventBus, EVENTS } from '@/utils/events';
import type { Account } from '@/core/startupServices/preference';
import type { TokenItemMaybeWithOwner } from '@/databases/hooks/token';
import { useAutoSlippageEffect } from './autoSlippageEffect';
import { useClearMiniGasStateEffect } from '@/hooks/miniSignGasStore';
import {
  getQuotePollingResumeDelay,
  shouldScheduleQuotePolling,
} from '@/utils/quotePolling';
import { isGasAccountDepositFlowActive } from '@/screens/GasAccount/utils/depositFlowRuntime';
import { isTempoChain } from '@/utils/tempo';
import {
  useSelectedToken,
  type SelectedTokenOptions,
} from '@/screens/SwapBridge/hooks/useSelectedToken';
import { useAmountSlider } from '@/screens/SwapBridge/hooks/useAmountSlider';
import {
  shouldApplyInitialChainFallback,
  type PersistedSwapSelectionStatus,
} from './initialSelection';
import { useSwapService } from '../swapServiceDependencies';
import { mergeSwapQuoteBatch } from './quoteResultBatch';
import { useSceneActiveAsync } from '@/screens/SwapBridge/hooks/useSceneActiveAsync';
import { getRabbyFeeInfo } from './fee';
import { resolveSwapChainTokens } from './swapChainTokens';

const SWAP_QUOTE_REFRESH_INTERVAL = 1000 * 20;
const EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO = 0.03;

const { isSameAddress } = addressUtils;

const tokenRefreshIdAtom = atom(0);
const useSetTokenRefreshId = () => useSetAtom(tokenRefreshIdAtom);

export const getSwapQuoteScore = ({
  quote,
  receiveToken,
  inSufficient,
  sortIncludeGasFee = true,
}: {
  quote: TDexQuoteData;
  receiveToken: TokenItem;
  inSufficient: boolean;
  sortIncludeGasFee?: boolean;
}) => {
  if (
    quote.loading ||
    !quote.data?.toTokenAmount ||
    !quote.preExecResult?.isSdkPass
  ) {
    return null;
  }

  const receiveTokenAmount = new BigNumber(quote.data.toTokenAmount).div(
    10 ** (quote.data.toTokenDecimals || receiveToken.decimals),
  );

  if (inSufficient || !receiveToken.price || !sortIncludeGasFee) {
    return receiveTokenAmount;
  }

  return receiveTokenAmount
    .times(receiveToken.price)
    .minus(quote.preExecResult.gasUsdValue || 0);
};

const getSwapProviderScore = ({
  provider,
  receiveToken,
  inSufficient,
}: {
  provider: QuoteProvider;
  receiveToken: TokenItem;
  inSufficient: boolean;
}) => {
  if (!provider.quote?.toTokenAmount || !provider.preExecResult?.isSdkPass) {
    return null;
  }

  const receiveTokenAmount = new BigNumber(provider.quote.toTokenAmount).div(
    10 ** (provider.quote.toTokenDecimals || receiveToken.decimals),
  );

  if (inSufficient || !receiveToken.price) {
    return receiveTokenAmount;
  }

  return receiveTokenAmount
    .times(receiveToken.price)
    .minus(provider.preExecResult.gasUsdValue || 0);
};

const getTokenUsdValue = ({
  token,
  amount,
}: {
  token?: TokenItem;
  amount: string;
}) => new BigNumber(amount || 0).times(token?.price || 0);

const getSwapQuoteToTokenUsdValue = ({
  quote,
  receiveToken,
}: {
  quote: TDexQuoteData;
  receiveToken: TokenItem;
}) => {
  if (!quote.data?.toTokenAmount) {
    return new BigNumber(0);
  }

  return new BigNumber(quote.data.toTokenAmount)
    .div(
      new BigNumber(10).pow(
        quote.data.toTokenDecimals || receiveToken.decimals,
      ),
    )
    .times(receiveToken.price || 0);
};

const getSwapProviderToTokenUsdValue = ({
  provider,
  receiveToken,
}: {
  provider: QuoteProvider;
  receiveToken: TokenItem;
}) => {
  if (!provider.quote?.toTokenAmount) {
    return new BigNumber(0);
  }

  return new BigNumber(provider.quote.toTokenAmount)
    .div(
      new BigNumber(10).pow(
        provider.quote.toTokenDecimals || receiveToken.decimals,
      ),
    )
    .times(receiveToken.price || 0);
};

const canDisplayEarlyQuoteByUsdValue = ({
  fromToken,
  fromAmount,
  toUsdValue,
}: {
  fromToken?: TokenItem;
  fromAmount: string;
  toUsdValue: BigNumber;
}) => {
  const fromUsdValue = getTokenUsdValue({
    token: fromToken,
    amount: fromAmount,
  });

  if (!fromUsdValue.gt(0)) {
    return true;
  }

  return toUsdValue.gte(
    fromUsdValue.times(EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO),
  );
};

const canDisplaySwapQuoteBeforeAllQuotesLoaded = ({
  quote,
  payToken,
  payAmount,
  receiveToken,
}: {
  quote: TDexQuoteData;
  payToken?: TokenItem;
  payAmount: string;
  receiveToken: TokenItem;
}) =>
  canDisplayEarlyQuoteByUsdValue({
    fromToken: payToken,
    fromAmount: payAmount,
    toUsdValue: getSwapQuoteToTokenUsdValue({ quote, receiveToken }),
  });

const canDisplaySwapProviderBeforeAllQuotesLoaded = ({
  provider,
  payToken,
  payAmount,
  receiveToken,
}: {
  provider: QuoteProvider;
  payToken?: TokenItem;
  payAmount: string;
  receiveToken: TokenItem;
}) =>
  canDisplayEarlyQuoteByUsdValue({
    fromToken: payToken,
    fromAmount: payAmount,
    toUsdValue: getSwapProviderToTokenUsdValue({ provider, receiveToken }),
  });

const getBestSwapQuote = ({
  quoteList,
  receiveToken,
  inSufficient,
}: {
  quoteList: TDexQuoteData[];
  receiveToken: TokenItem;
  inSufficient: boolean;
}) => {
  return quoteList.reduce<
    | {
        quote: TDexQuoteData;
        score: BigNumber;
      }
    | undefined
  >((best, quote) => {
    const score = getSwapQuoteScore({ quote, receiveToken, inSufficient });
    if (!score) {
      return best;
    }

    if (!best || score.gt(best.score)) {
      return { quote, score };
    }

    return best;
  }, undefined);
};

const createSwapQuoteProvider = ({
  quote,
  receiveToken,
}: {
  quote: TDexQuoteData;
  receiveToken: TokenItem;
}): QuoteProvider => {
  const { preExecResult } = quote;

  return {
    name: quote.name,
    quote: quote.data,
    preExecResult: quote.preExecResult,
    gasPrice: preExecResult?.gasPrice,
    shouldApproveToken: !!preExecResult?.shouldApproveToken,
    shouldTwoStepApprove: !!preExecResult?.shouldTwoStepApprove,
    error: !preExecResult,
    halfBetterRate: '',
    quoteWarning: undefined,
    actualReceiveAmount:
      new BigNumber(quote.data?.toTokenAmount || 0)
        .div(10 ** (quote.data?.toTokenDecimals || receiveToken.decimals))
        .toString() || '',
    gasUsd: preExecResult?.gasUsd,
  };
};

/** 加载 Swap 所选代币，并记录加载失败的原因。 */
function useSwapToken(options: SelectedTokenOptions) {
  const selection = useSelectedToken(options);
  const { token, error } = selection;
  const { active, chain } = options;
  useEffect(() => {
    if (active && error) {
      console.error('token info error', chain, token?.symbol, token?.id, error);
    }
  }, [chain, active, error, token?.id, token?.symbol]);
  return selection;
}

const useSlippage = () => {
  const { slippage: slippageState, setSlippage } = useSlippageStore();
  const slippage = useMemo(() => slippageState || '0.1', [slippageState]);
  const [slippageChanged, setSlippageChanged] = useState(false);

  const [isSlippageLow, isSlippageHigh] = useMemo(() => {
    return [
      slippageState?.trim() !== '' && Number(slippageState || 0) < 0.1,
      slippageState?.trim() !== '' && Number(slippageState || 0) > 10,
    ];
  }, [slippageState]);

  return {
    slippageChanged,
    setSlippageChanged,
    slippageState,
    slippage,
    setSlippage,
    isSlippageLow,
    isSlippageHigh,
  };
};

export const useTokenPair = ({
  account,
  active = true,
  tabSelected = true,
}: {
  account: Account;
  active?: boolean;
  tabSelected?: boolean;
}) => {
  const swapService = useSwapService();
  const userAddress = account?.address;

  const resetAmount = useMemoizedFn(() => {
    resetSlider();
    setPayAmount('');
  });
  const jotaiStore = useStore();
  const setTokenRefreshId = useSetTokenRefreshId();
  const setRefreshId = useSetAtom(refreshIdAtom);

  const [quotesListVisible, setQuotesListVisible] = useState(false);

  const {
    initialSelectedChain,
    defaultSelectedFromToken,
    defaultSelectedToToken,
  } = useMemo(
    () => ({
      initialSelectedChain: swapService.getSelectedChain() ?? null,
      defaultSelectedFromToken: swapService.getSelectedFromToken(),
      defaultSelectedToToken: swapService.getSelectedToToken(),
    }),
    [swapService],
  );
  const persistedSwapSelectionStatus: PersistedSwapSelectionStatus = 'ready';
  const [initialChainFromList, setInitialChainFromList] =
    useState<CHAINS_ENUM | null>(null);
  const [chain, setChain] = useState(initialSelectedChain || CHAINS_ENUM.ETH);
  const hasExplicitSwapSelectionRef = useRef(false);
  const hasAppliedInitialChainFallbackRef = useRef(false);

  const markExplicitSwapSelection = useCallback(() => {
    hasExplicitSwapSelectionRef.current = true;
  }, []);

  const handleChain = useCallback(
    (
      c: CHAINS_ENUM,
      options: {
        markExplicitSelection?: boolean;
        persist?: boolean;
      } = {},
    ) => {
      if (options.markExplicitSelection) {
        markExplicitSwapSelection();
      }
      if (options.persist !== false) {
        swapService.setSelectedChain(c);
      }
      setChain(c);
    },
    [markExplicitSwapSelection, swapService],
  );

  const chainInfo = useMemo(() => findChainByEnum(chain)!, [chain]);

  const [payAmount, setPayAmount] = useState('');
  const [quoteUiStore] = useState(createSwapQuoteUiStore);
  const setQuotesList = useMemoizedFn(
    (next: TDexQuoteData[] | ((current: TDexQuoteData[]) => TDexQuoteData[])) =>
      updateQuoteList(quoteUiStore, next),
  );

  const { autoSlippage, setAutoSlippage } = useSlippageStore();

  const {
    slippageChanged,
    setSlippageChanged,
    slippageState,
    slippage,
    setSlippage,
    isSlippageHigh,
    isSlippageLow,
  } = useSlippage();

  const setOriActiveProvider = useMemoizedFn(
    (
      next:
        | QuoteProvider
        | undefined
        | ((previous: QuoteProvider | undefined) => QuoteProvider | undefined),
    ) => {
      const state = quoteUiStore.getState();
      const value =
        typeof next === 'function' ? next(state.activeProvider) : next;
      if (value === state.activeProvider) {
        return;
      }
      quoteUiStore.setState({ activeProvider: value });
    },
  );

  const expiredTimer = useRef<NodeJS.Timeout>(undefined);
  const autoQuoteRefreshDeadlineRef = useRef<number | null>(null);
  const setQuoteRefreshCountdown = useMemoizedFn(
    (next: { startedAt: number; deadline: number } | null) =>
      quoteUiStore.setState({ countdown: next }),
  );
  const autoQuoteRefreshPausedRef = useRef(false);
  const reloadTxRefreshPausedRef = useRef(false);
  const enableRefreshRef = useRef(false);

  const stopExpiredTimer = useCallback(() => {
    if (expiredTimer.current) {
      clearTimeout(expiredTimer.current);
      expiredTimer.current = undefined;
    }
  }, []);

  const clearExpiredTimer = useCallback(() => {
    stopExpiredTimer();
    autoQuoteRefreshDeadlineRef.current = null;
    setQuoteRefreshCountdown(null);
  }, [setQuoteRefreshCountdown, stopExpiredTimer]);

  const runScheduledQuoteRefresh = useCallback(() => {
    expiredTimer.current = undefined;

    if (autoQuoteRefreshPausedRef.current) {
      return;
    }

    autoQuoteRefreshDeadlineRef.current = null;
    setQuoteRefreshCountdown(null);
    if (
      shouldScheduleQuotePolling({
        enabled: enableRefreshRef.current,
        paused: false,
      })
    ) {
      setRefreshId(e => e + 1);
    }
  }, [setQuoteRefreshCountdown, setRefreshId]);

  const scheduleQuoteRefresh = useCallback(
    (delay: number) => {
      stopExpiredTimer();
      const startedAt = Date.now();
      const deadline = startedAt + delay;
      autoQuoteRefreshDeadlineRef.current = deadline;
      setQuoteRefreshCountdown({ startedAt, deadline });

      if (autoQuoteRefreshPausedRef.current) {
        return;
      }

      expiredTimer.current = setTimeout(runScheduledQuoteRefresh, delay);
    },
    [runScheduledQuoteRefresh, setQuoteRefreshCountdown, stopExpiredTimer],
  );

  const resumeQuoteRefresh = useCallback(() => {
    const delay = getQuotePollingResumeDelay({
      deadline: autoQuoteRefreshDeadlineRef.current,
    });

    if (delay === null) {
      return;
    }

    if (delay <= 0) {
      runScheduledQuoteRefresh();
      return;
    }

    stopExpiredTimer();
    expiredTimer.current = setTimeout(runScheduledQuoteRefresh, delay);
  }, [runScheduledQuoteRefresh, stopExpiredTimer]);

  const setAutoQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      if (autoQuoteRefreshPausedRef.current === paused) {
        return;
      }

      autoQuoteRefreshPausedRef.current = paused;
      if (paused) {
        stopExpiredTimer();
        return;
      }

      resumeQuoteRefresh();
    },
    [resumeQuoteRefresh, stopExpiredTimer],
  );

  const setReloadTxRefreshPaused = useCallback((paused: boolean) => {
    reloadTxRefreshPausedRef.current = paused;
  }, []);

  useEffect(() => {
    return () => {
      stopExpiredTimer();
      autoQuoteRefreshDeadlineRef.current = null;
    };
  }, [stopExpiredTimer]);

  const setActiveProvider: React.Dispatch<
    React.SetStateAction<QuoteProvider | undefined>
  > = useCallback(
    p => {
      const current = quoteUiStore.getState().activeProvider;
      const next = typeof p === 'function' ? p(current) : p;
      enableRefreshRef.current = !!next;
      if (next === current) {
        return;
      }
      clearExpiredTimer();
      setOriActiveProvider(next);
      scheduleQuoteRefresh(SWAP_QUOTE_REFRESH_INTERVAL);
    },
    [
      clearExpiredTimer,
      quoteUiStore,
      scheduleQuoteRefresh,
      setOriActiveProvider,
    ],
  );

  const tokenOptions = {
    userAddress,
    chain,
    active,
    // Refresh imperatively through the atom so a quote-cycle token refresh does
    // not subscribe the page component to the atom.
    refreshId: 0,
    refreshIdAtom: tokenRefreshIdAtom,
  };
  const pay = useSwapToken({
    ...tokenOptions,
    initialToken: defaultSelectedFromToken || getChainDefaultToken(chain),
  });
  const receive = useSwapToken({
    ...tokenOptions,
    initialToken: defaultSelectedToToken,
  });
  const {
    token: payToken,
    selectToken: selectPayToken,
    balanceOwner: payBalanceOwner,
  } = pay;
  const {
    token: receiveToken,
    selectToken: _setReceiveToken,
    balanceOwner: receiveBalanceOwner,
  } = receive;
  const setPayToken = useMemoizedFn(
    (next?: TokenItemMaybeWithOwner, owner?: string) => {
      cancelSlider();
      selectPayToken(next, owner);
    },
  );

  const {
    lowCreditToken,
    lowCreditVisible,
    setLowCreditToken,
    setLowCreditVisible,
  } = useLowCreditState();

  const setReceiveToken = useCallback(
    (token?: TokenItemMaybeWithOwner, owner?: string) => {
      const isSameToken =
        (!token && !receiveToken) ||
        (!!token &&
          !!receiveToken &&
          token.chain === receiveToken.chain &&
          isSameAddress(token.id, receiveToken.id));
      if (!isSameToken) {
        setQuotesList([]);
      }
      _setReceiveToken(token, owner);
      if (token) {
        if (token?.low_credit_score) {
          setLowCreditToken(token);
          setLowCreditVisible(true);
        }
      }
    },
    [
      _setReceiveToken,
      receiveToken,
      setLowCreditToken,
      setLowCreditVisible,
      setQuotesList,
    ],
  );

  const setBestQuoteDex = useMemoizedFn((next: string) =>
    quoteUiStore.setState({ bestQuoteDex: next }),
  );

  const switchChain = useCallback(
    (
      c: CHAINS_ENUM,
      opts?: {
        payTokenId?: string;
        changeTo?: boolean;
        payUseBaseToken?: boolean;
        markExplicitSelection?: boolean;
      },
    ) => {
      handleChain(c, {
        markExplicitSelection: opts?.markExplicitSelection !== false,
      });
      if (c === chain) {
        return;
      }
      if (!opts?.changeTo) {
        const nextTokens = resolveSwapChainTokens({
          chain: c,
          payTokenId: opts?.payTokenId,
          payUseBaseToken: opts?.payUseBaseToken,
        });
        setPayToken(nextTokens.payToken);
        setReceiveToken(nextTokens.receiveToken);
      } else {
        setReceiveToken({
          ...getChainDefaultToken(c),
          ...(opts?.payTokenId ? { id: opts?.payTokenId } : {}),
        });
        if (opts?.payUseBaseToken) {
          setPayToken({
            ...getChainDefaultToken(c),
          });
        } else {
          setPayToken(undefined);
        }
      }
      resetAmount();
      setActiveProvider(undefined);
    },
    [
      chain,
      handleChain,
      resetAmount,
      setActiveProvider,
      setPayToken,
      setReceiveToken,
    ],
  );

  const switchSwapAgain = useCallback(
    (c: CHAINS_ENUM, payTokenId: string, receiveTokenId: string) => {
      handleChain(c, { markExplicitSelection: true });
      setPayToken({
        ...getChainDefaultToken(c),
        id: payTokenId,
      });
      setReceiveToken({
        ...getChainDefaultToken(c),
        id: receiveTokenId,
      });
      resetAmount();
      setActiveProvider(undefined);
    },
    [handleChain, resetAmount, setActiveProvider, setPayToken, setReceiveToken],
  );

  useAsyncInitializeChainList({
    // NOTICE: now `useTokenPair` is only used for swap page, so we can use `SWAP_SUPPORT_CHAINS` here
    supportChains: SWAP_SUPPORT_CHAINS,
    onChainInitializedAsync: setInitialChainFromList,
    account,
    enabled: active,
  });

  useEffect(() => {
    if (
      !initialChainFromList ||
      !shouldApplyInitialChainFallback({
        persistedSelectionStatus: persistedSwapSelectionStatus,
        persistedSelectedChain: initialSelectedChain,
        hasExplicitSelection: hasExplicitSwapSelectionRef.current,
        hasAppliedFallback: hasAppliedInitialChainFallbackRef.current,
      })
    ) {
      return;
    }

    hasAppliedInitialChainFallbackRef.current = true;
    switchChain(initialChainFromList, { markExplicitSelection: false });
  }, [
    initialChainFromList,
    initialSelectedChain,
    persistedSwapSelectionStatus,
    switchChain,
  ]);

  useEffect(() => {
    if (receiveToken?.id || !payToken?.id) {
      return;
    }

    const defaultToToken = getDefaultSwapToTokenItem(chain);
    if (!defaultToToken || isSameAddress(payToken.id, defaultToToken.id)) {
      return;
    }

    setReceiveToken(defaultToToken);
  }, [chain, payToken?.id, receiveToken?.id, setReceiveToken]);

  useEffect(() => {
    if (persistedSwapSelectionStatus !== 'ready') {
      return;
    }
    swapService.setSelectedFromToken(payToken);
  }, [payToken, persistedSwapSelectionStatus, swapService]);

  useEffect(() => {
    if (persistedSwapSelectionStatus !== 'ready') {
      return;
    }
    swapService.setSelectedToToken(receiveToken);
  }, [persistedSwapSelectionStatus, receiveToken, swapService]);

  const exchangeToken = useCallback(() => {
    setPayToken(receiveToken, receiveBalanceOwner);
    setReceiveToken(payToken, payBalanceOwner);
    resetAmount();
  }, [
    setPayToken,
    receiveToken,
    receiveBalanceOwner,
    payBalanceOwner,
    setReceiveToken,
    payToken,
    resetAmount,
  ]);

  useEffect(() => {
    if (payToken && receiveToken && payToken?.id === receiveToken?.id) {
      setReceiveToken(undefined);
    }
    //  only once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const payTokenIsNativeToken = useMemo(() => {
    if (payToken) {
      return isSameAddress(payToken.id, chainInfo.nativeTokenAddress);
    }
    return false;
  }, [chainInfo?.nativeTokenAddress, payToken]);

  const isTempoSwapChain = useMemo(
    () => isTempoChain(chainInfo.serverId),
    [chainInfo.serverId],
  );

  const { value: tempoGasTokenInfo, loading: isTempoGasTokenLoading } =
    useSceneActiveAsync(
      async () => {
        if (!userAddress || !isTempoSwapChain) {
          return null;
        }

        return getGasTokenBalance({
          account,
          address: userAddress,
          chainId: chainInfo.id,
        });
      },
      // Only tempo chains use this query; keep the hook idle elsewhere so a
      // refresh id bump does not commit a loading/null pair on ETH & co.
      active && isTempoSwapChain,
      [account, userAddress, chainInfo.id, isTempoSwapChain],
    );

  const payTokenIsTempoFeeToken = useMemo(() => {
    if (
      !isTempoSwapChain ||
      !payToken?.id ||
      !tempoGasTokenInfo?.token.tokenId
    ) {
      return false;
    }

    return isSameAddress(payToken.id, tempoGasTokenInfo.token.tokenId);
  }, [isTempoSwapChain, payToken?.id, tempoGasTokenInfo?.token.tokenId]);

  /* Gas */

  const gasLimit = useMemo(() => getSwapGasReserveGasLimit(chain), [chain]);

  const { value: gasList, loading: isGasMarketLoading } = useSceneActiveAsync(
    () =>
      apiProvider.gasMarketV2(
        {
          chainId: chainInfo.serverId,
        },
        account,
      ),
    active,
    [account, chainInfo.serverId],
  );

  const normalGasPrice = useMemo(
    () => gasList?.find(e => e.level === 'normal')?.price,
    [gasList],
  );

  const nativeTokenDecimals = useMemo(
    () => findChainByEnum(chain)?.nativeTokenDecimals || 1e18,
    [chain],
  );

  const gasTokenDecimals = useMemo(() => {
    if (payTokenIsNativeToken) {
      return nativeTokenDecimals;
    }

    if (payTokenIsTempoFeeToken) {
      return tempoGasTokenInfo?.token.decimals || payToken?.decimals || 18;
    }

    return undefined;
  }, [
    nativeTokenDecimals,
    payTokenIsNativeToken,
    payTokenIsTempoFeeToken,
    payToken?.decimals,
    tempoGasTokenInfo?.token.decimals,
  ]);

  /* Gas end */

  const fetchIdRef = useRef(0);
  const setQuoteRequestId = useMemoizedFn((next: number) =>
    quoteUiStore.setState({ quoteRequestId: next }),
  );
  const sliderKey = [
    userAddress?.toLowerCase(),
    chain,
    payToken?.id?.toLowerCase(),
    receiveToken?.id?.toLowerCase(),
  ].join(':');
  const {
    amountSlider,
    usingSlider: swapUseSlider,
    passGasPrice,
    cancelSlider,
    resetSlider,
    syncToInput,
    isQuoteBlockedBySlider,
    getQuoteDragGeneration,
  } = useAmountSlider({
    sliderKey,
    enabled: !!(
      active &&
      tabSelected &&
      userAddress &&
      (!payToken || payToken.chain === chainInfo.serverId)
    ),
    balanceToken: pay.verifiedToken,
    balanceError: pay.error,
    gasReserve: {
      decimals: gasTokenDecimals,
      limit: gasLimit,
      normalPrice: normalGasPrice,
      ready:
        !isGasMarketLoading && (!isTempoSwapChain || !isTempoGasTokenLoading),
    },
    setAmount: setPayAmount,
    quoteIdRef: fetchIdRef,
    getQuoteRequestId: () => quoteUiStore.getState().quoteRequestId,
  });
  const sliderPending = amountSlider.pending;

  const handleAmountChange = useCallback(
    (e: string) => {
      const v = formatTokenAmountInput(e, payToken?.decimals);
      if (!/^\d*(\.\d*)?$/.test(v)) {
        return;
      }
      syncToInput(v, payToken);
      if (v !== payAmount) {
        setQuotesList([]);
      }
      setPayAmount(v);
    },
    [setQuotesList, syncToInput, payAmount, payToken],
  );

  const isStableCoin = useMemo(() => {
    if (payToken?.price && receiveToken?.price) {
      return new BigNumber(payToken?.price)
        .minus(receiveToken?.price)
        .div(payToken?.price)
        .abs()
        .lte(0.01);
    }
    return false;
  }, [payToken, receiveToken]);

  const autoSlippageValue = getSwapAutoSlippageValue(isStableCoin);

  const isWrapToken = useMemo(
    () =>
      !!payToken?.id &&
      !!receiveToken?.id &&
      isSwapWrapToken(payToken.id, receiveToken.id, chain),
    [payToken, receiveToken, chain],
  );

  const { feeRate, feeTier } = useMemo(
    () =>
      getRabbyFeeInfo({
        payAmount,
        payTokenPrice: payToken?.price || 0,
        payToken,
        receiveToken,
        isWrapToken,
      }),
    [isWrapToken, payAmount, payToken, receiveToken],
  );

  const inSufficient = useMemo(
    () =>
      payToken
        ? tokenAmountBn(payToken).lt(payAmount)
        : new BigNumber(0).lt(payAmount),
    [payToken, payAmount],
  );

  const quoteBlockedByClosedMarket = useMemo(
    () => isTokenMarketClosed(payToken) || isTokenMarketClosed(receiveToken),
    [payToken, receiveToken],
  );
  const canRequestQuote = useMemo(
    () => !quoteBlockedByClosedMarket,
    [quoteBlockedByClosedMarket],
  );
  const canRunQuoteRequest =
    active &&
    !!(
      userAddress &&
      payToken?.id &&
      receiveToken?.id &&
      chain &&
      Number(payAmount) > 0 &&
      feeRate
    ) &&
    canRequestQuote;
  const canQuoteCommittedAmount = canRunQuoteRequest && !sliderPending;

  const setAutoSuggestSlippage = useMemoizedFn((next: string) =>
    quoteUiStore.setState({ autoSuggestSlippage: next }),
  );

  useEffect(() => {
    if (autoSlippage) {
      setSlippage(autoSlippageValue);
      setAutoSuggestSlippage(autoSlippageValue);
    }
  }, [autoSlippage, autoSlippageValue, setAutoSuggestSlippage, setSlippage]);

  const pendingQuoteUpdatesRef = useRef(new Map<string, TDexQuoteData>());
  const quoteFlushFrameRef = useRef<number | null>(null);

  const cancelPendingQuoteFlush = useCallback(() => {
    if (quoteFlushFrameRef.current !== null) {
      cancelAnimationFrame(quoteFlushFrameRef.current);
      quoteFlushFrameRef.current = null;
    }
    pendingQuoteUpdatesRef.current.clear();
  }, []);

  const flushPendingQuoteUpdates = useCallback(
    (id: number) => {
      quoteFlushFrameRef.current = null;
      if (id !== fetchIdRef.current) {
        pendingQuoteUpdatesRef.current.clear();
        return;
      }

      const updates = Array.from(pendingQuoteUpdatesRef.current.values());
      pendingQuoteUpdatesRef.current.clear();
      if (updates.length) {
        setQuotesList(current => mergeSwapQuoteBatch(current, updates));
      }
    },
    [setQuotesList],
  );

  const schedulePendingQuoteFlush = useCallback(
    (id: number) => {
      if (quoteFlushFrameRef.current !== null) {
        return;
      }
      quoteFlushFrameRef.current = requestAnimationFrame(() => {
        flushPendingQuoteUpdates(id);
      });
    },
    [flushPendingQuoteUpdates],
  );

  const setQuote = useCallback(
    (id: number) => (quote: TDexQuoteData) => {
      if (id === fetchIdRef.current) {
        pendingQuoteUpdatesRef.current.set(quote.name, quote);
        schedulePendingQuoteFlush(id);
      }
    },
    [schedulePendingQuoteFlush],
  );

  const { getAllQuotes, validSlippage } = useQuoteMethods();

  const setQuoteLoading = useMemoizedFn((next: boolean) =>
    quoteUiStore.setState({ quoteLoading: next }),
  );
  const setQuoteRequestFinished = useMemoizedFn((next: boolean) =>
    quoteUiStore.setState({ quoteRequestFinished: next }),
  );

  const rateLimitRef = useRef(new RequestRateLimiter(1000 * 30, 10));

  const rateLimitStateRef = useRef(false);
  const setRateLimit = useMemoizedFn((next: boolean) => {
    rateLimitStateRef.current = next;
  });

  // Manual controller instead of `useRequest`: ahooks keeps `loading`/`data`
  // in React state and would re-render the whole page on every quote request
  // even though the page never reads them.
  const runGetAllQuotesRequest = useMemoizedFn(
    async (currentFetchId: number) => {
      let result:
        | { skipped: true }
        | Awaited<ReturnType<typeof getAllQuotes>>
        | undefined;
      try {
        if (canQuoteCommittedAmount) {
          setTokenRefreshId(e => e + 1);
          const limit = rateLimitRef.current?.checkRateLimit();
          setRateLimit(!!limit);

          setQuotesList(e =>
            e.map(q => ({ ...q, loading: true, isBest: false })),
          );

          let realSlippage = slippage;
          if (autoSlippage) {
            try {
              const suggestSlippage = await openapi.suggestSlippage({
                chain_id: findChainByEnum(chain)!.serverId,
                slippage: Number(slippage || '0.1') / 100 + '',
                from_token_id: payToken.id,
                to_token_id: receiveToken.id,
                from_token_amount: payAmount,
              });

              console.debug('suggest_slippage', {
                suggestSlippage,
                current: slippage || '0.1',
              });

              realSlippage = suggestSlippage.suggest_slippage
                ? new BigNumber(suggestSlippage.suggest_slippage)
                    .times(100)
                    .toFixed()
                : slippage || '0.1';
              if (currentFetchId === fetchIdRef.current) {
                setAutoSuggestSlippage(realSlippage);
              }
            } catch (error) {
              console.log('suggest_slippage error', error);
            }
          }

          if (currentFetchId !== fetchIdRef.current) {
            result = { skipped: true };
          } else {
            result = await getAllQuotes({
              userAddress,
              payToken,
              receiveToken,
              slippage: realSlippage || '0.1',
              chain,
              payAmount,
              fee: feeRate,
              setQuote: setQuote(currentFetchId),
              onFinishedQuote: () => undefined,
              inSufficient,
              account,
            });
          }
        } else {
          result = { skipped: true };
        }
      } catch (error) {
        console.error('quotesError', error);
      } finally {
        // wait for progress animation finish
        setTimeout(() => {
          if (
            currentFetchId !== fetchIdRef.current ||
            (result != null && 'skipped' in result && result.skipped)
          ) {
            return;
          }
          flushPendingQuoteUpdates(currentFetchId);
          setQuoteRequestFinished(true);
          setQuoteLoading(false);
        }, 300);
      }
      return result;
    },
  );

  const { run: runGetAllQuotes, cancel: cancelGetAllQuotes } = useDebounceFn(
    runGetAllQuotesRequest,
    {
      wait: rateLimitStateRef.current ? 5000 : 300,
    },
  );

  useEffect(() => {
    if (active) {
      return;
    }
    fetchIdRef.current += 1;
    cancelGetAllQuotes();
    cancelPendingQuoteFlush();
  }, [active, cancelGetAllQuotes, cancelPendingQuoteFlush]);

  useEffect(
    () => () => {
      cancelPendingQuoteFlush();
    },
    [cancelPendingQuoteFlush],
  );

  // A background quote refresh should keep the previous selection visible
  // while loading; only an actual input change invalidates it. Resetting on
  // every refresh published an extra quote and re-rendered the page.
  const quoteHardResetKey = [
    active,
    userAddress,
    payToken?.id,
    receiveToken?.id,
    chain,
    feeRate,
    payAmount,
    slippage,
    autoSlippage,
    canQuoteCommittedAmount,
  ].join('|');
  const lastQuoteHardResetKeyRef = useRef(quoteHardResetKey);

  const restartQuoteRequest = useMemoizedFn(() => {
    if (!active) {
      setQuotesList([]);
      return;
    }
    const hardReset = lastQuoteHardResetKeyRef.current !== quoteHardResetKey;
    lastQuoteHardResetKeyRef.current = quoteHardResetKey;
    fetchIdRef.current += 1;
    cancelPendingQuoteFlush();
    // Clear the finished flag before emptying the list: every store write
    // notifies the best-quote subscriber, and an empty list with the previous
    // round's `finished=true` would otherwise invalidate the retained provider.
    setQuoteRequestFinished(!canRunQuoteRequest);
    setQuoteRequestId(fetchIdRef.current);
    setQuotesList([]);
    if (hardReset) {
      setActiveProvider(undefined);
    }
    setBestQuoteDex('');
    setQuoteLoading(canRunQuoteRequest);
    if (canQuoteCommittedAmount) {
      runGetAllQuotes(fetchIdRef.current);
    } else {
      cancelGetAllQuotes();
    }
  });

  useLayoutEffect(() => {
    restartQuoteRequest();
  }, [
    active,
    canRunQuoteRequest,
    canRequestQuote,
    userAddress,
    payToken?.id,
    receiveToken?.id,
    chain,
    feeRate,
    payAmount,
    canQuoteCommittedAmount,
    // auto slippage
    slippage,
    autoSlippage,
    quoteHardResetKey,
    restartQuoteRequest,
  ]);

  // Quote refresh bumps (auto 20s timer, manual refresh, reload-tx) restart the
  // round imperatively. Subscribing the page to `refreshIdAtom` re-rendered the
  // whole screen once per bump even when no visible state changed.
  useEffect(() => {
    return jotaiStore.sub(refreshIdAtom, () => {
      restartQuoteRequest();
    });
  }, [jotaiStore, restartQuoteRequest]);

  useEffect(() => {
    if (!receiveToken?.id || !canQuoteCommittedAmount) {
      return;
    }

    let applying = false;
    const applyBestQuote = () => {
      if (applying) {
        return;
      }
      applying = true;
      try {
        const state = quoteUiStore.getState();
        const { quoteList, quoteRequestFinished } = state;
        const currentProvider = state.activeProvider;

        const selectableQuoteList = quoteRequestFinished
          ? quoteList
          : quoteList.filter(quote =>
              canDisplaySwapQuoteBeforeAllQuotesLoaded({
                quote,
                payToken,
                payAmount,
                receiveToken,
              }),
            );

        // A retained provider may only be reconciled with a route that passes
        // the same eligibility predicate as best-quote selection. `data` can
        // survive a failed SDK validation or gas estimate, so matching on
        // `data` alone would make a rejected route signable.
        const getEligibleQuoteForProvider = (provider: QuoteProvider) =>
          selectableQuoteList.find(
            quote =>
              quote.name === provider.name &&
              getSwapQuoteScore({
                quote,
                receiveToken,
                inSufficient,
              }) != null,
          );

        // The retained provider is only a loading display snapshot. Once the
        // round has settled, reconcile it with this round's matching eligible
        // route, otherwise its old amount/approval/calldata can still be
        // displayed and submitted after a decreasing/equal/failed refresh.
        const reconcileFinishedRoundProvider = (provider: QuoteProvider) => {
          const matchingQuote = getEligibleQuoteForProvider(provider);
          if (!matchingQuote) {
            return false;
          }
          const nextProvider = createSwapQuoteProvider({
            quote: matchingQuote,
            receiveToken,
          });
          if (provider.manualClick) {
            nextProvider.manualClick = true;
          }
          const sameQuote =
            provider.quote?.toTokenAmount ===
              nextProvider.quote?.toTokenAmount &&
            (provider.quote?.toTokenDecimals ?? '') ===
              (nextProvider.quote?.toTokenDecimals ?? '') &&
            (provider.quote?.tx?.to ?? '') ===
              (nextProvider.quote?.tx?.to ?? '') &&
            (provider.quote?.tx?.value ?? '') ===
              (nextProvider.quote?.tx?.value ?? '') &&
            (provider.quote?.tx?.data ?? '') ===
              (nextProvider.quote?.tx?.data ?? '') &&
            provider.shouldApproveToken === nextProvider.shouldApproveToken &&
            provider.shouldTwoStepApprove === nextProvider.shouldTwoStepApprove;
          if (!sameQuote) {
            setActiveProvider(nextProvider);
          }
          return true;
        };

        const best = getBestSwapQuote({
          quoteList: selectableQuoteList,
          receiveToken,
          inSufficient,
        });

        if (!best) {
          if (quoteRequestFinished && currentProvider) {
            setActiveProvider(undefined);
          }
          return;
        }

        setQuoteLoading(false);
        setBestQuoteDex(best.quote.name);

        const currentProviderScore = currentProvider
          ? getSwapProviderScore({
              provider: currentProvider,
              receiveToken,
              inSufficient,
            })
          : null;
        const currentProviderLoaded =
          !!currentProvider && !!getEligibleQuoteForProvider(currentProvider);

        if (currentProviderLoaded && currentProvider.manualClick) {
          const canDisplayCurrentProvider =
            quoteRequestFinished ||
            canDisplaySwapProviderBeforeAllQuotesLoaded({
              provider: currentProvider,
              payToken,
              payAmount,
              receiveToken,
            });

          if (canDisplayCurrentProvider) {
            if (quoteRequestFinished) {
              if (!reconcileFinishedRoundProvider(currentProvider)) {
                // The manually selected route is no longer eligible in this
                // round; fall back to the current best eligible quote.
                setActiveProvider(
                  createSwapQuoteProvider({
                    quote: best.quote,
                    receiveToken,
                  }),
                );
              }
            }
            return;
          }
        }

        if (
          currentProviderLoaded &&
          currentProviderScore &&
          !best.score.gt(currentProviderScore)
        ) {
          if (quoteRequestFinished) {
            if (!reconcileFinishedRoundProvider(currentProvider)) {
              setActiveProvider(
                createSwapQuoteProvider({
                  quote: best.quote,
                  receiveToken,
                }),
              );
            }
          }
          return;
        }

        // Publish at most twice per request: the first displayable quote and
        // the final best. Intermediate batches stay leaf-only so the page does
        // not reconcile on every aggregator response.
        const canPublishAutoSelectedProvider =
          !currentProvider || quoteRequestFinished;
        if (canPublishAutoSelectedProvider) {
          const nextProvider = createSwapQuoteProvider({
            quote: best.quote,
            receiveToken,
          });
          if (
            currentProvider?.manualClick &&
            currentProvider.name === best.quote.name
          ) {
            nextProvider.manualClick = true;
          }
          setActiveProvider(nextProvider);
        }
      } finally {
        applying = false;
      }
    };

    applyBestQuote();
    return quoteUiStore.subscribe(applyBestQuote);
    // ignore receiveToken price update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    inSufficient,
    setActiveProvider,
    canQuoteCommittedAmount,
    payToken,
    payAmount,
    receiveToken?.id,
    receiveToken?.chain,
    receiveToken?.price,
    receiveToken?.decimals,
  ]);

  const { value: slippageValidInfo } = useSceneActiveAsync(
    async () => {
      if (chain && Number(slippage) && payToken?.id && receiveToken?.id) {
        return validSlippage({
          chain,
          slippage,
          payTokenId: payToken?.id,
          receiveTokenId: receiveToken?.id,
        });
      }
    },
    active,
    // `validSlippage` depends only on the slippage value and the token pair;
    // re-validating on every quote refresh was pure page churn.
    [slippage, chain, payToken?.id, receiveToken?.id],
  );

  const { setSwapSortIncludeGasFee } = useSwapSettings();

  const openQuotesList = useCallback(() => {
    setQuotesListVisible(true);
    setSwapSortIncludeGasFee(true);
  }, [setSwapSortIncludeGasFee]);

  const closeQuotesList = useCallback(() => {
    setQuotesListVisible(false);
  }, []);

  useEffect(() => {
    clearExpiredTimer();
  }, [
    payToken?.id,
    receiveToken?.id,
    chain,
    payAmount,
    clearExpiredTimer,
    setActiveProvider,
  ]);

  useEffect(() => {
    setActiveProvider(undefined);
  }, [payToken?.id, receiveToken?.id, chain, setActiveProvider]);

  useEffect(() => {
    if (!payAmount || Number(payAmount) === 0) {
      setActiveProvider(undefined);
    }
  }, [payAmount, setActiveProvider]);

  useEffect(() => {
    if (!canRequestQuote) {
      clearExpiredTimer();
      setQuotesList([]);
      setActiveProvider(undefined);
    }
  }, [canRequestQuote, clearExpiredTimer, setActiveProvider, setQuotesList]);

  useEffect(() => {
    resetAmount();
  }, [resetAmount, userAddress]);

  useEffect(() => {
    if (tabSelected) {
      return;
    }
    resetAmount();
    setQuotesListVisible(false);
  }, [tabSelected, resetAmount]);

  useFocusEffect(
    useCallback(() => {
      if (!active) {
        return;
      }
      const refresh = () => {
        if (
          autoQuoteRefreshPausedRef.current ||
          reloadTxRefreshPausedRef.current ||
          isGasAccountDepositFlowActive()
        ) {
          return;
        }
        setTokenRefreshId(e => e + 1);
      };
      eventBus.addListener(EVENTS.RELOAD_TX, refresh);
      return () => {
        eventBus.removeListener(EVENTS.RELOAD_TX, refresh);
      };
    }, [active, setTokenRefreshId]),
  );

  const onSetAutoSlippage = useCallback(() => {
    setAutoSlippage(true);
  }, [setAutoSlippage]);

  useAutoSlippageEffect({
    chainServerId: findChainByEnum(chain)?.serverId || '',
    fromTokenId: payToken?.id || '',
    toTokenId: receiveToken?.id || '',
    onSetAutoSlippage,
    enabled: active,
  });

  useClearMiniGasStateEffect({
    chainServerId: findChainByEnum(chain)?.serverId || '',
    enabled: active,
  });

  const quoteDragGeneration = getQuoteDragGeneration();
  const selectCurrentActiveProvider: typeof setActiveProvider = useCallback(
    p => {
      // A provider-selection callback captured before a drag must not become
      // valid again just because a newer quote request started.
      if (getQuoteDragGeneration() !== quoteDragGeneration) {
        return;
      }
      if (!isQuoteBlockedBySlider()) {
        setActiveProvider(p);
      }
    },
    [
      getQuoteDragGeneration,
      isQuoteBlockedBySlider,
      quoteDragGeneration,
      setActiveProvider,
    ],
  );

  return {
    chain,
    markExplicitSwapSelection,
    switchChain,
    switchSwapAgain,

    payToken,
    setPayToken,
    receiveToken,
    setReceiveToken,
    exchangeToken,
    payTokenIsNativeToken,

    handleAmountChange,
    payAmount,

    isWrapToken,
    inSufficient,
    quoteBlockedByClosedMarket,
    slippageChanged,
    setSlippageChanged,
    slippageState,
    slippage,
    setSlippage,
    feeRate,
    feeTier,
    isSlippageHigh,
    isSlippageLow,

    //quote
    openQuotesList,
    closeQuotesList,
    quotesListVisible,
    quoteUiStore,
    setActiveProvider: selectCurrentActiveProvider,

    slippageValidInfo,

    gasList,
    passGasPrice,

    amountSlider,
    isQuoteBlockedBySlider,
    swapUseSlider,

    lowCreditToken,
    lowCreditVisible,
    setLowCreditToken,
    setLowCreditVisible,

    clearExpiredTimer,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,
  };
};

function tokenAmountBn(token: TokenItem) {
  return new BigNumber(token?.raw_amount_hex_str || 0, 16).div(
    10 ** token.decimals,
  );
}

export const useDetectLoss = ({
  receiveRawAmount: receiveAmount,
  payAmount,
  payToken,
  receiveToken,
}: {
  payAmount: string;
  receiveRawAmount: string | number;
  payToken?: TokenItem;
  receiveToken?: TokenItem;
}) => {
  return useMemo(() => {
    if (!payToken || !receiveToken) {
      return false;
    }
    const pay = new BigNumber(payAmount).times(payToken.price || 0);
    const receiveAll = new BigNumber(receiveAmount);
    const receive = receiveAll.times(receiveToken.price || 0);
    const cut = receive.minus(pay).div(pay).times(100);

    return cut.lte(-5);
  }, [payAmount, payToken, receiveAmount, receiveToken]);
};
