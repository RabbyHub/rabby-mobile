import { CHAINS, CHAINS_ENUM } from '@debank/common';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { WrapTokenAddressMap } from '@rabby-wallet/rabby-swap';
import BigNumber from 'bignumber.js';
import { atom, useAtomValue, useSetAtom } from 'jotai';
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
import useDebounce from 'react-use/lib/useDebounce';
import { useAsyncInitializeChainList } from '@/hooks/useChain';
import {
  getChainDefaultToken,
  getDefaultSwapToTokenItem,
  SWAP_SUPPORT_CHAINS,
} from '@/constant/swap';
import { addressUtils } from '@rabby-wallet/base-utils';
import { useSwapSettings } from './settings';
import {
  type PendingSliderGesture,
  shouldReplayPendingSlider,
} from './pendingSlider';
import type { QuoteProvider, TDexQuoteData } from './quote';
import { useQuoteMethods } from './quote';
import { formatTokenAmountInput } from '@/utils/number';
import { getTokenSymbol, isTokenMarketClosed } from '@/utils/token';
import { useDebounceFn, useRequest } from 'ahooks';
import { findChainByEnum } from '@/utils/chain';
import { getSwapAutoSlippageValue, useSlippageStore } from './slippage';
import { useLowCreditState } from '../components/LowCreditModal';
import { trigger } from 'react-native-haptic-feedback';
import { apiProvider } from '@/core/apis';
import { getGasTokenBalance } from '@/core/apis/transactions';
import { getSwapGasReserveGasLimit, isSwapWrapToken } from '../utils';
import { RequestRateLimiter } from './rateLimit';
import { useFocusEffect } from '@react-navigation/native';
import { eventBus, EVENTS } from '@/utils/events';
import type { Account } from '@/core/startupServices/preference';
import { useAutoSlippageEffect } from './autoSlippageEffect';
import { useClearMiniGasStateEffect } from '@/hooks/miniSignGasStore';
import {
  getQuotePollingResumeDelay,
  shouldScheduleQuotePolling,
} from '@/utils/quotePolling';
import { isGasAccountDepositFlowActive } from '@/screens/GasAccount/utils/depositFlowRuntime';
import { convert18RawToTokenRaw, isTempoChain } from '@/utils/tempo';
import {
  shouldApplyInitialChainFallback,
  type PersistedSwapSelectionStatus,
} from './initialSelection';
import { useSwapService } from '../swapServiceDependencies';
import { mergeSwapQuoteBatch } from './quoteResultBatch';
import { useSceneActiveAsync } from '@/screens/SwapBridge/hooks/useSceneActiveAsync';
import { getRabbyFeeInfo } from './fee';
import { resolveSwapChainTokens } from './swapChainTokens';
import {
  applyBizMockTokenBalance,
  getBizMockTokenBalanceVersion,
  subscribeBizMockTokenBalance,
} from '@/devtools/bizMock/tokenBalanceOverrides';

export const enableInsufficientQuote = true;

const sliderHapticTriggerNumbers = [0, 50, 100];
const SWAP_QUOTE_REFRESH_INTERVAL = 1000 * 20;
const EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO = 0.03;

const { isSameAddress } = addressUtils;

const tokenRefreshIdAtom = atom(0);
const useTokenRefreshId = () => useAtomValue(tokenRefreshIdAtom);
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

const useTokenInfo = ({
  userAddress,
  chain,
  defaultToken,
  enabled,
}: {
  userAddress?: string;
  chain?: CHAINS_ENUM;
  defaultToken?: TokenItem;
  enabled: boolean;
}) => {
  const tokenRefreshId = useTokenRefreshId();
  const [token, setToken] = useState<
    (TokenItem & { tokenId?: string }) | undefined
  >(defaultToken);

  const { value, loading, error } = useSceneActiveAsync(
    async () => {
      if (userAddress && token?.id && chain) {
        const data = await openapi.getToken(
          userAddress,
          findChainByEnum(chain)?.serverId || CHAINS[chain].serverId,
          token.id,
        );
        return { ...data, tokenId: token.id };
      }
    },
    enabled,
    [tokenRefreshId, userAddress, token?.id, chain],
  );

  useDebounce(
    () => {
      if (enabled && value && !error && !loading) {
        setToken(value);
      }
    },
    300,
    [enabled, value, error, loading],
  );

  useEffect(() => {
    if (enabled && error) {
      console.error('token info error', chain, token?.symbol, token?.id, error);
    }
  }, [chain, enabled, error, token?.id, token?.symbol]);

  return [token, setToken] as const;
};

export const useSlippage = () => {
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

  /**
   * A slider gesture made before the pay token (or its balance) is loaded is
   * remembered and replayed once that same token's balance exists. It is scoped
   * to the token it was made on, and cleared on explicit token/chain changes, so
   * it can never be replayed onto a different (possibly funded) token.
   */
  const pendingSliderRef = useRef<PendingSliderGesture | null>(null);
  const lastPayTokenKeyRef = useRef('');

  const clearPendingSlider = useCallback(() => {
    pendingSliderRef.current = null;
  }, []);
  const refreshId = useAtomValue(refreshIdAtom);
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

  const chainInfo = useMemo(
    () => findChainByEnum(chain) || CHAINS[chain],
    [chain],
  );

  const [payAmount, setPayAmount] = useState('');
  const [quoteList, setQuotesList] = useState<TDexQuoteData[]>([]);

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

  const [currentProvider, setOriActiveProvider] = useState<
    QuoteProvider | undefined
  >();

  const expiredTimer = useRef<NodeJS.Timeout>(undefined);
  const autoQuoteRefreshDeadlineRef = useRef<number | null>(null);
  const [quoteRefreshCountdown, setQuoteRefreshCountdown] = useState<{
    startedAt: number;
    deadline: number;
  } | null>(null);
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
  }, [stopExpiredTimer]);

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
  }, [setRefreshId]);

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
    [runScheduledQuoteRefresh, stopExpiredTimer],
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
      clearExpiredTimer();

      setOriActiveProvider(pre => {
        enableRefreshRef.current = p ? true : false;
        if (typeof p === 'function') {
          const result = p(pre);
          enableRefreshRef.current = result ? true : false;

          return result;
        }

        return p;
      });

      scheduleQuoteRefresh(SWAP_QUOTE_REFRESH_INTERVAL);
    },
    [clearExpiredTimer, scheduleQuoteRefresh],
  );

  const [payToken, setPayToken] = useTokenInfo({
    userAddress,
    chain,
    defaultToken: defaultSelectedFromToken || getChainDefaultToken(chain),
    enabled: active,
  });
  const [receiveToken, _setReceiveToken] = useTokenInfo({
    userAddress,
    chain,
    defaultToken: defaultSelectedToToken,
    enabled: active,
  });

  useEffect(() => {
    const tokenKey = payToken?.id ? `${payToken.chain}:${payToken.id}` : '';
    const previousKey = lastPayTokenKeyRef.current;
    lastPayTokenKeyRef.current = tokenKey;
    if (!previousKey || previousKey === tokenKey) {
      return;
    }
    // An explicit token/chain change invalidates a deferred slider gesture.
    pendingSliderRef.current = null;
  }, [payToken?.chain, payToken?.id]);

  const {
    lowCreditToken,
    lowCreditVisible,
    setLowCreditToken,
    setLowCreditVisible,
  } = useLowCreditState();

  const setReceiveToken = useCallback(
    (token: TokenItem | undefined) => {
      const isSameToken =
        (!token && !receiveToken) ||
        (!!token &&
          !!receiveToken &&
          token.chain === receiveToken.chain &&
          isSameAddress(token.id, receiveToken.id));
      if (!isSameToken) {
        setQuotesList([]);
      }
      _setReceiveToken(token);
      if (token) {
        if (token?.low_credit_score) {
          setLowCreditToken(token);
          setLowCreditVisible(true);
        }
      }
    },
    [_setReceiveToken, receiveToken, setLowCreditToken, setLowCreditVisible],
  );

  const [bestQuoteDex, setBestQuoteDex] = useState<string>('');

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
      clearPendingSlider();
      setPayAmount('');
      setSlider(0);
      setActiveProvider(undefined);
    },
    [
      chain,
      clearPendingSlider,
      handleChain,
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
      clearPendingSlider();
      setPayAmount('');
      setSlider(0);
      setActiveProvider(undefined);
    },
    [
      clearPendingSlider,
      handleChain,
      setActiveProvider,
      setPayToken,
      setReceiveToken,
    ],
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
    clearPendingSlider();
    setPayToken(receiveToken);
    setReceiveToken(payToken);
    setPayAmount('');
    setSlider(0);
  }, [
    clearPendingSlider,
    setPayToken,
    receiveToken,
    setReceiveToken,
    payToken,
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
      active,
      [account, userAddress, chainInfo.id, refreshId, isTempoSwapChain],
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

  const payTokenIsGasToken = useMemo(
    () => payTokenIsNativeToken || payTokenIsTempoFeeToken,
    [payTokenIsNativeToken, payTokenIsTempoFeeToken],
  );

  /* Gas */

  const [passGasPrice, setUseGasPrice] = useState(false);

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

  const handleAmountChange = useCallback(
    (e: string) => {
      const v = formatTokenAmountInput(e, payToken?.decimals);
      if (!/^\d*(\.\d*)?$/.test(v)) {
        return;
      }
      setSwapUseSlider(false);
      if (v !== payAmount) {
        setQuotesList([]);
      }
      setPayAmount(v);
      if (payToken) {
        const slider = v
          ? Number(
              new BigNumber(v || 0)
                .div(payToken?.amount ? tokenAmountBn(payToken) : 1)
                .times(100)
                .toFixed(0),
            )
          : 0;
        setSlider(slider < 0 ? 0 : slider > 100 ? 100 : slider);
        if (!payToken?.amount) {
          setSlider(0);
        }
      }
      setUseGasPrice(false);
    },
    [payAmount, payToken, setUseGasPrice],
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

  const [isWrapToken, wrapTokenSymbol] = useMemo(() => {
    if (payToken?.id && receiveToken?.id) {
      const res = isSwapWrapToken(payToken?.id, receiveToken?.id, chain);
      return [
        res,
        isSameAddress(payToken?.id, WrapTokenAddressMap[chain])
          ? getTokenSymbol(payToken)
          : getTokenSymbol(receiveToken),
      ];
    }
    return [false, ''];
  }, [payToken, receiveToken, chain]);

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

  const [bizMockBalanceVersion, setBizMockBalanceVersion] = useState(0);
  useEffect(
    () =>
      subscribeBizMockTokenBalance(() =>
        setBizMockBalanceVersion(getBizMockTokenBalanceVersion()),
      ),
    [],
  );

  // `bizMockBalanceVersion` only forces a re-render; the balance itself comes
  // from the non-production override module.
  const payTokenForGuard = useMemo(() => {
    void bizMockBalanceVersion;
    return applyBizMockTokenBalance(payToken);
  }, [payToken, bizMockBalanceVersion]);

  const inSufficient = useMemo(() => {
    return payTokenForGuard
      ? tokenAmountBn(payTokenForGuard).lt(payAmount)
      : new BigNumber(0).lt(payAmount);
  }, [payTokenForGuard, payAmount]);

  const inSufficientCanGetQuote = enableInsufficientQuote
    ? true
    : !inSufficient;
  const quoteBlockedByClosedMarket = useMemo(
    () => isTokenMarketClosed(payToken) || isTokenMarketClosed(receiveToken),
    [payToken, receiveToken],
  );
  const canRequestQuote = useMemo(
    () => inSufficientCanGetQuote && !quoteBlockedByClosedMarket,
    [inSufficientCanGetQuote, quoteBlockedByClosedMarket],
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

  const [autoSuggestSlippage, setAutoSuggestSlippage] =
    useState(autoSlippageValue);

  useEffect(() => {
    if (autoSlippage) {
      setSlippage(autoSlippageValue);
      setAutoSuggestSlippage(autoSlippageValue);
    }
  }, [autoSlippage, autoSlippageValue, setSlippage]);

  const pendingQuoteUpdatesRef = useRef(new Map<string, TDexQuoteData>());
  const quoteFlushFrameRef = useRef<number | null>(null);
  const fetchIdRef = useRef(0);

  const cancelPendingQuoteFlush = useCallback(() => {
    if (quoteFlushFrameRef.current !== null) {
      cancelAnimationFrame(quoteFlushFrameRef.current);
      quoteFlushFrameRef.current = null;
    }
    pendingQuoteUpdatesRef.current.clear();
  }, []);

  const flushPendingQuoteUpdates = useCallback((id: number) => {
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
  }, []);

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

  const [quoteRequestId, setQuoteRequestId] = useState(0);
  const { getAllQuotes, validSlippage } = useQuoteMethods();

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteRequestFinished, setQuoteRequestFinished] = useState(true);

  const rateLimitRef = useRef(new RequestRateLimiter(1000 * 30, 10));

  const [rateLimit, setRateLimit] = useState(false);
  const [isDraggingSlider, setIsDraggingSlider] = useState<boolean>(false);

  const { error: quotesError, runAsync: _runGetAllQuotes } = useRequest(
    async (currentFetchId: number) => {
      if (canRunQuoteRequest && !isDraggingSlider) {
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

        return getAllQuotes({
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
      return { skipped: true as const };
    },
    {
      manual: true,
      onFinally(params, data) {
        // wait for progress animation finish
        setTimeout(() => {
          if (
            params[0] !== fetchIdRef.current ||
            (data != null && 'skipped' in data && data.skipped)
          ) {
            return;
          }
          flushPendingQuoteUpdates(params[0]);
          setQuoteRequestFinished(true);
          setQuoteLoading(false);
        }, 300);
      },
    },
  );

  const { run: runGetAllQuotes, cancel: cancelGetAllQuotes } = useDebounceFn(
    _runGetAllQuotes,
    {
      wait: rateLimit ? 5000 : 300,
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

  useLayoutEffect(() => {
    if (!active) {
      setQuotesList([]);
      return;
    }
    fetchIdRef.current += 1;
    cancelPendingQuoteFlush();
    setQuoteRequestId(fetchIdRef.current);
    setQuotesList([]);
    setActiveProvider(undefined);
    setBestQuoteDex('');
    if (canRunQuoteRequest) {
      setQuoteRequestFinished(false);
      setQuoteLoading(true);
      runGetAllQuotes(fetchIdRef.current);
    } else {
      setQuoteRequestFinished(true);
      setQuoteLoading(false);
    }
  }, [
    active,
    canRunQuoteRequest,
    canRequestQuote,
    refreshId,
    userAddress,
    payToken?.id,
    receiveToken?.id,
    chain,
    feeRate,
    payAmount,
    isDraggingSlider,
    runGetAllQuotes,
    setActiveProvider,
    // auto slippage
    slippage,
    autoSlippage,
    cancelPendingQuoteFlush,
  ]);

  const canUpdateActiveProvider = canRunQuoteRequest;

  useEffect(() => {
    if (!receiveToken?.id || !canUpdateActiveProvider) {
      return;
    }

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

    const best = getBestSwapQuote({
      quoteList: selectableQuoteList,
      receiveToken,
      inSufficient,
    });

    if (!best) {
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
      !!currentProvider &&
      quoteList.some(
        quote => !quote.loading && quote.name === currentProvider.name,
      );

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
        return;
      }
    }

    if (
      currentProviderLoaded &&
      currentProviderScore &&
      !best.score.gt(currentProviderScore)
    ) {
      return;
    }

    setActiveProvider(
      createSwapQuoteProvider({
        quote: best.quote,
        receiveToken,
      }),
    );
    // ignore receiveToken price update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    quoteList,
    inSufficient,
    setActiveProvider,
    canUpdateActiveProvider,
    currentProvider,
    payToken,
    payAmount,
    quoteRequestFinished,
    receiveToken?.id,
    receiveToken?.chain,
    receiveToken?.price,
    receiveToken?.decimals,
  ]);

  useEffect(() => {
    if (quotesError) {
      console.error('quotesError', quotesError);
    }
  }, [quotesError]);

  const {
    value: slippageValidInfo,
    // error: slippageValidError,
    loading: slippageValidLoading,
  } = useSceneActiveAsync(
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
    [slippage, chain, payToken?.id, receiveToken?.id, refreshId],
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
    if (!enableInsufficientQuote || !payAmount || Number(payAmount) === 0) {
      setActiveProvider(undefined);
    }
  }, [payAmount, setActiveProvider]);

  useEffect(() => {
    if (!canRequestQuote) {
      clearExpiredTimer();
      setQuotesList([]);
      setActiveProvider(undefined);
    }
  }, [canRequestQuote, clearExpiredTimer, setActiveProvider]);

  const search = {};
  const [searchObj] = useState<{
    payTokenId?: string;
    chain?: string;
  }>(search);

  useEffect(() => {
    if (searchObj.chain && searchObj.payTokenId) {
      const target = Object.values(CHAINS).find(
        item => item.serverId === searchObj.chain,
      );
      if (target) {
        setChain(target?.enum);
        setPayToken({
          ...getChainDefaultToken(target?.enum),
          id: searchObj.payTokenId,
        });
        setReceiveToken(undefined);
      }
    }
  }, [searchObj?.chain, searchObj?.payTokenId, setPayToken, setReceiveToken]);

  const hasReportedSwapEntryRef = useRef(false);
  useEffect(() => {
    if (!active || hasReportedSwapEntryRef.current) {
      return;
    }
    hasReportedSwapEntryRef.current = true;
  }, [active]);

  /* slider */
  const [slider, setSlider] = useState<number>(0);

  const [swapUseSlider, setSwapUseSlider] = useState<boolean>(false);

  const handleSlider100 = useCallback(() => {
    if (!payToken) {
      return;
    }

    setUseGasPrice(false);
    const fullAmount = tokenAmountBn(payToken);
    let nextPayAmount = fullAmount.toString(10);
    if (
      payTokenIsGasToken &&
      gasTokenDecimals !== undefined &&
      normalGasPrice
    ) {
      const val = fullAmount.minus(
        convert18RawToTokenRaw(
          new BigNumber(gasLimit).times(normalGasPrice),
          gasTokenDecimals,
        ).div(new BigNumber(10).pow(gasTokenDecimals)),
      );
      if (!val.lt(0)) {
        setUseGasPrice(true);
      }
      nextPayAmount = val.lt(0) ? fullAmount.toString(10) : val.toString(10);
    }

    if (nextPayAmount !== payAmount) {
      setQuotesList([]);
      setPayAmount(nextPayAmount);
    }
  }, [
    payAmount,
    payToken,
    payTokenIsGasToken,
    gasTokenDecimals,
    gasLimit,
    normalGasPrice,
  ]);

  useEffect(() => {
    if (
      tabSelected &&
      slider === 100 &&
      swapUseSlider &&
      payToken?.amount &&
      !isGasMarketLoading &&
      (!isTempoSwapChain || !isTempoGasTokenLoading)
    ) {
      handleSlider100();
    }
  }, [
    tabSelected,
    slider,
    swapUseSlider,
    payToken?.amount,
    isGasMarketLoading,
    isTempoSwapChain,
    isTempoGasTokenLoading,
    handleSlider100,
  ]);

  const previousSlider = useRef<number>(0);
  const onChangeSlider = useCallback(
    (v: number, syncAmount?: boolean) => {
      if (!payToken?.amount) {
        pendingSliderRef.current = {
          value: v,
          tokenId: payToken?.id,
          chainId: payToken?.chain,
        };
        if (syncAmount) {
          setIsDraggingSlider(false);
        }
        return;
      }

      pendingSliderRef.current = null;
      setIsDraggingSlider(true);
      setSwapUseSlider(true);
      setSlider(v);
      setUseGasPrice(false);

      if (
        v !== previousSlider.current &&
        sliderHapticTriggerNumbers.includes(v)
      ) {
        trigger('impactLight', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      }

      if (syncAmount) {
        setIsDraggingSlider(false);
      }

      previousSlider.current = v;

      if (v === 100) {
        handleSlider100();
        return;
      }
      const newAmountBn = new BigNumber(v)
        .div(100)
        .times(tokenAmountBn(payToken));
      const isTooSmall = newAmountBn.lt(0.0001);
      const nextPayAmount = isTooSmall
        ? newAmountBn.toString(10)
        : new BigNumber(newAmountBn.toFixed(4, 1)).toString(10);
      if (nextPayAmount !== payAmount) {
        setQuotesList([]);
        setPayAmount(nextPayAmount);
      }
    },
    [handleSlider100, payAmount, payToken],
  );

  // Replay a gesture captured before the balance was ready; a manual amount
  // typed in the meantime wins and drops the deferred gesture.
  useEffect(() => {
    const pending = pendingSliderRef.current;
    if (!pending || !payToken?.amount) {
      return;
    }
    pendingSliderRef.current = null;
    if (!shouldReplayPendingSlider(pending, payToken)) {
      return;
    }
    if (payAmount) {
      return;
    }
    onChangeSlider(pending.value, true);
  }, [onChangeSlider, payAmount, payToken, payToken?.amount, payToken?.id]);

  /* slider end*/

  useEffect(() => {
    pendingSliderRef.current = null;
    setPayAmount('');
    setSlider(0);
    setSwapUseSlider(false);
    setIsDraggingSlider(false);
  }, [userAddress]);

  useEffect(() => {
    if (tabSelected) {
      return;
    }
    setPayAmount('');
    setSlider(0);
    setSwapUseSlider(false);
    setIsDraggingSlider(false);
    setUseGasPrice(false);
    setQuotesListVisible(false);
  }, [tabSelected]);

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

  return {
    bestQuoteDex,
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
    wrapTokenSymbol,
    inSufficient,
    inSufficientCanGetQuote,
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
    quoteLoading,
    allQuotesLoaded: quoteRequestFinished,
    quoteRequestId,
    quoteList,
    currentProvider,
    setActiveProvider,

    slippageValidInfo,
    slippageValidLoading,

    gasLimit,
    gasList,
    passGasPrice,

    isDraggingSlider,
    slider,
    swapUseSlider,
    onChangeSlider,
    clearPendingSlider,

    lowCreditToken,
    lowCreditVisible,
    setLowCreditToken,
    setLowCreditVisible,

    clearExpiredTimer,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,
    quoteRefreshCountdown,

    autoSuggestSlippage,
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
