import { CHAINS, CHAINS_ENUM } from '@debank/common';
import { formatTokenAmountInput, formatUsdValue } from '@/utils/number';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { findChain, findChainByEnum, findChainByServerID } from '@/utils/chain';
import { BridgeQuote, TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import useAsyncFn from 'react-use/lib/useAsyncFn';
import useDebounce from 'react-use/lib/useDebounce';
import { openapi } from '@/core/request';
import { useRefreshId, useSetQuoteVisible, useSetRefreshId } from './context';
import { getChainDefaultToken } from '@/constant/swap';
import { tokenAmountBn } from '@/screens/Swap/utils';
import {
  amountToSlider,
  resolveSliderAmount,
} from '@/screens/SwapBridge/state/swapFormMath';
import {
  bridgeAmountStore,
  useBridgeAmount,
} from '../state/bridgeAmountStores';
import {
  bridgeQuoteListStore,
  getBridgeQuoteList as getBridgeQuoteListSnapshot,
  setBridgeQuoteList,
} from '../state/bridgeQuoteListStore';
import {
  bridgeQuoteScore,
  getBestBridgeQuote,
  isSameBridgeQuote,
} from '../utils/bridgeQuote';
import BigNumber from 'bignumber.js';
import { bridgeAmountControl } from '../state/bridgeAmountControl';
import { useBridgeSlippage } from './slippage';
import { areQuoteAmountsEqual } from '@/screens/SwapBridge/state/quoteAmount';
import { isNaN } from 'lodash';
import { useLoadMatteredChainBalances } from '@/hooks/accountChainBalance';
import { useAggregatorsList, useBridgeSupportedChains } from './atom';
import { apiProvider } from '@/core/apis';
import { getGasTokenBalance } from '@/core/apis/transactions';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { RootNames } from '@/constant/layout';
import { GetNestedScreenRouteProp } from '@/navigation-type';
import { eventBus, EVENTS } from '@/utils/events';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { useClearMiniGasStateEffect } from '@/hooks/miniSignGasStore';
import { atom, useAtomValue, useSetAtom } from 'jotai';
import { getQuotePollingResumeDelay } from '@/utils/quotePolling';
import { isTokenMarketClosed } from '@/utils/token';
import { isGasAccountDepositFlowActive } from '@/screens/GasAccount/utils/depositFlowRuntime';
import { getQuoteList as getBridgeQuoteList } from '@rabby-wallet/rabby-bridge';
import {
  reportBridgeSdkError,
  reportBridgeSdkException,
} from '@/core/bridgeSdkReport';
import { isTempoChain } from '@/utils/tempo';
import type { SelectedBridgeQuote } from '../types';
import { createBridgeInitializationController } from '../bridgeInitialization';
import { getBridgeQuoteApproval } from '../utils/bridgeApproval';
import {
  BRIDGE_MOCK_SWITCHES,
  getMockBridgeQuoteApproval,
  isBridgeApprovalMockEnabled,
  resetMockBridgeApprovalCycle,
} from '../utils/bridgeApprovalMock';
import {
  getBridgeQuoteKey,
  mergeBridgeQuoteBatch,
} from '../utils/quoteResultBatch';
import { useSyncMaxAmount } from '@/screens/SwapBridge/hooks/useSyncMaxAmount';
import { useSceneActiveAsync } from '@/screens/SwapBridge/hooks/useSceneActiveAsync';
import { getRabbyFeeInfo } from '@/screens/Swap/hooks/fee';

export const enableInsufficientQuote = true;
const BRIDGE_QUOTE_REFRESH_INTERVAL = 1000 * 30;
const EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO = 0.03;

export const tokenPriceImpact = (
  fromToken?: TokenItem,
  toToken?: TokenItem,
  fromAmount?: string | number,
  toAmount?: string | number,
) => {
  const notReady = [fromToken, toToken, fromAmount, toAmount].some(e =>
    isNaN(e),
  );

  if (notReady) {
    return;
  }

  const fromUsdBn = new BigNumber(fromAmount || 0).times(fromToken?.price || 0);
  const toUsdBn = new BigNumber(toAmount || 0).times(toToken?.price || 0);

  const cut = toUsdBn.minus(fromUsdBn).div(fromUsdBn).times(100);

  return {
    showLoss: cut.lte(-5),
    lossUsd: formatUsdValue(toUsdBn.minus(fromUsdBn).abs().toString()),
    diff: cut.abs().toFixed(2),
    fromUsd: formatUsdValue(fromUsdBn.toString(10)),
    toUsd: formatUsdValue(toUsdBn.toString(10)),
  };
};

const getTokenUsdValue = ({
  token,
  amount,
}: {
  token?: TokenItem;
  amount: string;
}) => new BigNumber(amount || 0).times(token?.price || 0);

const getBridgeQuoteToTokenUsdValue = ({
  quote,
  toToken,
}: {
  quote: SelectedBridgeQuote;
  toToken: TokenItem;
}) => new BigNumber(quote.to_token_amount || 0).times(toToken.price || 0);

const canDisplayBridgeQuoteBeforeAllQuotesLoaded = ({
  quote,
  fromToken,
  toToken,
  amount,
}: {
  quote: SelectedBridgeQuote;
  fromToken?: TokenItem;
  toToken: TokenItem;
  amount: string;
}) => {
  const fromUsdValue = getTokenUsdValue({
    token: fromToken,
    amount,
  });

  if (!fromUsdValue.gt(0)) {
    return true;
  }

  return getBridgeQuoteToTokenUsdValue({ quote, toToken }).gte(
    fromUsdValue.times(EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO),
  );
};

const tokenRefreshIdAtom = atom(0);
const useTokenRefreshId = () => useAtomValue(tokenRefreshIdAtom);
const useSetTokenRefreshId = () => useSetAtom(tokenRefreshIdAtom);

const useToken = (type: 'from' | 'to', active: boolean) => {
  const refreshId = useTokenRefreshId();

  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const userAddress = currentAccount?.address;

  // 使用 useRef 保持 chain 状态，避免账户切换时重置
  const chainRef = useRef<CHAINS_ENUM | undefined>(undefined);
  const [chain, setChain] = useState<CHAINS_ENUM | undefined>(chainRef.current);

  // 标记是否已经初始化过 chain，避免重复初始化
  const isInitializedRef = useRef(false);

  const [token, setToken] = useState<TokenItem & { tokenId?: string }>();
  const balanceKey = useMemo(
    () =>
      JSON.stringify([
        userAddress?.toLowerCase(),
        chain,
        token?.id?.toLowerCase(),
      ]),
    [userAddress, chain, token?.id],
  );

  // 同步 chain 状态到 ref，保持状态持久化
  useEffect(() => {
    if (chain) {
      chainRef.current = chain;
    }
  }, [chain]);

  const switchChain: (changeChain?: CHAINS_ENUM, resetToken?: boolean) => void =
    useCallback(
      (changeChain?: CHAINS_ENUM, resetToken = true) => {
        // 同时更新 state 和 ref
        setChain(changeChain);
        if (changeChain) {
          chainRef.current = changeChain;
          isInitializedRef.current = true; // 标记已初始化
        }
        if (resetToken) {
          if (type === 'from') {
            setToken(
              changeChain ? getChainDefaultToken(changeChain) : undefined,
            );
          } else {
            setToken(undefined);
          }
        }
      },
      [type],
    );

  const { value, loading, error } = useSceneActiveAsync(
    async () => {
      if (userAddress && token?.id && chain) {
        const data = await openapi.getToken(
          userAddress,
          findChainByEnum(chain)!.serverId,
          token.id,
        );
        return { balanceKey, token: { ...data, tokenId: token.id } };
      }
    },
    active,
    [refreshId, userAddress, token?.id, chain, balanceKey],
  );

  // A selected token can show a placeholder zero before its balance is applied.
  const confirmedBalance = useRef<typeof value>(undefined);
  useDebounce(
    () => {
      if (active && value?.balanceKey === balanceKey && !error && !loading) {
        confirmedBalance.current = value;
        setToken(value.token);
      }
    },
    300,
    [active, value, error, loading, balanceKey],
  );

  const balanceLoaded =
    confirmedBalance.current?.balanceKey === balanceKey &&
    confirmedBalance.current.token === token;
  return [chain, token, setToken, switchChain, balanceLoaded] as const;
};

export const useBridge = (
  isForMultipleAddress?: boolean,
  {
    active = true,
    tabSelected = true,
  }: { active?: boolean; tabSelected?: boolean } = {},
) => {
  const setTokenRefreshId = useSetTokenRefreshId();

  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const userAddress = currentAccount?.address;
  const refreshId = useRefreshId();

  const setRefreshId = useSetRefreshId();

  const [
    fromChain,
    fromToken,
    setFromToken,
    switchFromChain,
    fromBalanceLoaded,
  ] = useToken('from', active);
  const [toChain, toToken, setToToken, switchToChain] = useToken('to', active);
  const latestFromChainRef = useRef(fromChain);
  latestFromChainRef.current = fromChain;

  // 标记是否已经初始化过 fromChain，避免重复初始化
  const isFromChainInitializedRef = useRef(false);
  // 标记是否已经初始化过 toChain，避免重复初始化
  const isToChainInitializedRef = useRef(false);

  // 包装 switchFromChain，更新初始化标记
  const wrappedSwitchFromChain = useCallback(
    (chain?: CHAINS_ENUM, resetToken?: boolean) => {
      latestFromChainRef.current = chain;
      if (chain) {
        isFromChainInitializedRef.current = true;
      }
      switchFromChain(chain, resetToken);
    },
    [switchFromChain],
  );

  // 包装 switchToChain，更新初始化标记
  const wrappedSwitchToChain = useCallback(
    (chain?: CHAINS_ENUM, resetToken = true) => {
      if (chain) {
        isToChainInitializedRef.current = true;
      }
      switchToChain(chain, false);
      if (resetToken) {
        // 入口参数只用于预填，切链时直接选默认币，避免被旧 To 参数拦截。
        setToToken(chain ? getChainDefaultToken(chain) : undefined);
      }
    },
    [setToToken, switchToChain],
  );

  useEffect(() => {
    if (active && !toChain && toToken) {
      setToToken(undefined);
    }
  }, [active, setToToken, toChain, toToken]);

  const amount = useBridgeAmount(state => state.committed);
  const hasUncommittedInput = useBridgeAmount(
    state =>
      state.source === 'input' &&
      !areQuoteAmountsEqual(state.draft, state.committed),
  );
  const isDragging = useBridgeAmount(state => state.isDragging);
  const isMaxAmount = useBridgeAmount(state => state.isMax);
  const bridgeAmountActions = bridgeAmountStore.getState().actions;

  const slippageObj = useBridgeSlippage();

  const fetchIdRef = useRef(0);
  const [selectedBridgeQuote, setOriSelectedBridgeQuote] = useState<
    SelectedBridgeQuote | undefined
  >();
  const selectedBridgeQuoteRef = useRef<SelectedBridgeQuote | undefined>(
    selectedBridgeQuote,
  );
  selectedBridgeQuoteRef.current = selectedBridgeQuote;
  const manualBridgeQuoteRef = useRef<{
    quote: SelectedBridgeQuote;
    cycleId: number | undefined;
  }>(undefined);
  const autoSelectionCycleRef = useRef<number | undefined>(undefined);

  const expiredTimer = useRef<NodeJS.Timeout>(undefined);
  const autoQuoteRefreshDeadlineRef = useRef<number | null>(null);
  const [quoteRefreshCountdown, setQuoteRefreshCountdown] = useState<{
    startedAt: number;
    deadline: number;
  } | null>(null);
  const autoQuoteRefreshPausedRef = useRef(false);
  const reloadTxRefreshPausedRef = useRef(false);

  const inSufficient = useMemo(
    () =>
      fromToken
        ? tokenAmountBn(fromToken).lt(amount)
        : new BigNumber(0).lt(amount),
    [fromToken, amount],
  );

  const inSufficientCanGetQuote = useMemo(
    () => (enableInsufficientQuote ? true : !inSufficient),
    [inSufficient],
  );
  const quoteBlockedByClosedMarket = useMemo(
    () => isTokenMarketClosed(fromToken) || isTokenMarketClosed(toToken),
    [fromToken, toToken],
  );
  const canRequestQuote = useMemo(
    () => active && inSufficientCanGetQuote && !quoteBlockedByClosedMarket,
    [active, inSufficientCanGetQuote, quoteBlockedByClosedMarket],
  );

  const { value: isSameToken, loading: isSameTokenLoading } =
    useSceneActiveAsync(
      async () => {
        if (fromChain && fromToken?.id && toChain && toToken?.id) {
          try {
            const data = await openapi.isSameBridgeToken({
              from_chain_id: findChainByEnum(fromChain)!.serverId,
              from_token_id: fromToken?.id,
              to_chain_id: findChainByEnum(toChain)!.serverId,
              to_token_id: toToken?.id,
            });
            return data?.every(e => e.is_same);
          } catch (error) {
            return false;
          }
        }
        return false;
      },
      active,
      [fromChain, fromToken?.id, toChain, toToken?.id],
    );

  useEffect(() => {
    if (active && !isSameTokenLoading && slippageObj.autoSlippage) {
      slippageObj.setSlippage(isSameToken ? '0.5' : '1');
    }
  }, [active, slippageObj, isSameToken, isSameTokenLoading]);

  const { fetchOrderedChainList } = useLoadMatteredChainBalances({
    account: currentAccount!,
  });
  const supportedChains = useBridgeSupportedChains();
  // the most worth chain is the first
  // useAsyncInitializeChainList({
  //   supportChains: supportedChains,
  //   onChainInitializedAsync: firstEnum => {
  //     switchFromChain(firstEnum);
  //     getRecommendToChain(firstEnum);
  //   },
  // });

  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'TransactionNavigatorParamList',
        typeof RootNames.SwapBridge | typeof RootNames.MultiSwapBridge
      >
    >();
  const navState = route.params;

  useEffect(() => {
    if (
      !active ||
      !toChain ||
      toToken?.id ||
      navState?.toTokenId ||
      (navState?.toChainEnum && navState.toChainEnum !== toChain)
    ) {
      return;
    }

    setToToken(getChainDefaultToken(toChain));
  }, [
    active,
    navState?.toChainEnum,
    navState?.toTokenId,
    setToToken,
    toChain,
    toToken?.id,
  ]);

  const switchToken = useCallback(() => {
    wrappedSwitchFromChain(toChain, false);
    wrappedSwitchToChain(fromChain, false);
    setFromToken(toToken);
    setToToken(fromToken);
  }, [
    setFromToken,
    toToken,
    setToToken,
    fromToken,
    wrappedSwitchFromChain,
    toChain,
    wrappedSwitchToChain,
    fromChain,
  ]);

  const setQuotesList = setBridgeQuoteList;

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
    setRefreshId(e => e + 1);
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

  const setSelectedBridgeQuote = useCallback(
    (quote?: SelectedBridgeQuote) => {
      if (quote?.manualClick) {
        const entry = getBridgeQuoteListSnapshot().find(item =>
          isSameBridgeQuote(item, quote),
        );
        if (entry) {
          manualBridgeQuoteRef.current = {
            quote: entry,
            cycleId: entry.loading ? undefined : fetchIdRef.current,
          };
          setOriSelectedBridgeQuote({ ...entry, manualClick: true });
        }
        return;
      }

      const sameRouteInCurrentCycle =
        !manualBridgeQuoteRef.current &&
        autoSelectionCycleRef.current === fetchIdRef.current &&
        isSameBridgeQuote(selectedBridgeQuoteRef.current, quote);
      manualBridgeQuoteRef.current = undefined;
      autoSelectionCycleRef.current = quote ? fetchIdRef.current : undefined;
      if (!quote) {
        clearExpiredTimer();
      } else if (!sameRouteInCurrentCycle) {
        scheduleQuoteRefresh(BRIDGE_QUOTE_REFRESH_INTERVAL);
      }
      setOriSelectedBridgeQuote(quote);
    },
    [clearExpiredTimer, scheduleQuoteRefresh],
  );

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

  // const aggregatorsList = useBridgeSupportedChains(s => s.bridge.aggregatorsList || []);
  const aggregatorsList = useAggregatorsList();
  const { feeRate, feeTier } = useMemo(
    () =>
      getRabbyFeeInfo({
        payToken: fromToken,
        payAmount: amount,
        payTokenPrice: fromToken?.price || 0,
        type: 'bridge',
        receiveToken: toToken,
        isWrapToken: false,
      }),
    [amount, fromToken, toToken],
  );

  const [bestQuoteId, setBestQuoteId] = useState<
    | {
        bridgeId: string;
        aggregatorId: string;
      }
    | undefined
  >(undefined);

  const openQuote = useSetQuoteVisible();

  const openQuotesList = useCallback(() => {
    openQuote(true);
  }, [openQuote]);

  const showLoss = useMemo(() => {
    if (selectedBridgeQuote) {
      return !!tokenPriceImpact(
        fromToken,
        toToken,
        amount,
        selectedBridgeQuote?.to_token_amount,
      )?.showLoss;
    }
    return false;
  }, [fromToken, toToken, amount, selectedBridgeQuote]);

  const chainInfo = useMemo(
    () => findChainByEnum(fromChain) || CHAINS[fromChain || 'ETH'],
    [fromChain],
  );

  const isTempoBridgeChain = useMemo(
    () => isTempoChain(chainInfo.serverId),
    [chainInfo.serverId],
  );

  const { value: tempoGasTokenInfo } = useSceneActiveAsync(
    async () => {
      if (!currentAccount?.address || !isTempoBridgeChain) {
        return null;
      }

      return getGasTokenBalance({
        account: currentAccount,
        address: currentAccount.address,
        chainId: chainInfo.id,
      });
    },
    active,
    [currentAccount, currentAccount?.address, chainInfo.id, isTempoBridgeChain],
  );

  const { value: gasList } = useSceneActiveAsync(
    () =>
      apiProvider.gasMarketV2(
        {
          chainId: chainInfo.serverId,
        },
        currentAccount!,
      ),
    active,
    [chainInfo.serverId, currentAccount],
  );

  const passGasPrice = useBridgeAmount(state => state.passGasPrice);
  const isMaxRef = useRef(false);
  const [clickMaxBtnCount, setClickMaxBtnCount] = useState(0);

  const normalGasPrice = useMemo(
    () => gasList?.find(e => e.level === 'normal')?.price,
    [gasList],
  );

  const nativeTokenDecimals = useMemo(
    () => findChain({ enum: fromChain })?.nativeTokenDecimals || 1e18,
    [fromChain],
  );

  const gasLimit = useMemo(
    () => (fromChain === CHAINS_ENUM.ETH ? 1000000 : 2000000),
    [fromChain],
  );

  const payTokenIsNativeToken = useMemo(() => {
    if (fromToken) {
      return isSameAddress(fromToken.id, chainInfo.nativeTokenAddress);
    }
    return false;
  }, [chainInfo?.nativeTokenAddress, fromToken]);

  const fromTokenIsTempoFeeToken = useMemo(() => {
    if (
      !isTempoBridgeChain ||
      !fromToken?.id ||
      !tempoGasTokenInfo?.token.tokenId
    ) {
      return false;
    }

    return isSameAddress(fromToken.id, tempoGasTokenInfo.token.tokenId);
  }, [fromToken?.id, isTempoBridgeChain, tempoGasTokenInfo?.token.tokenId]);

  const fromTokenIsGasToken = useMemo(
    () => payTokenIsNativeToken || fromTokenIsTempoFeeToken,
    [payTokenIsNativeToken, fromTokenIsTempoFeeToken],
  );

  const gasTokenDecimals = useMemo(() => {
    if (payTokenIsNativeToken) {
      return nativeTokenDecimals;
    }

    if (fromTokenIsTempoFeeToken) {
      return tempoGasTokenInfo?.token.decimals || fromToken?.decimals || 18;
    }

    return undefined;
  }, [
    fromToken?.decimals,
    fromTokenIsTempoFeeToken,
    nativeTokenDecimals,
    payTokenIsNativeToken,
    tempoGasTokenInfo?.token.decimals,
  ]);

  const resolveBridgeSliderAmount = useCallback(
    (value: number) => {
      if (!fromToken) {
        return null;
      }
      const balance = tokenAmountBn(fromToken);
      if (balance.isZero() && !fromBalanceLoaded) {
        return null;
      }
      return resolveSliderAmount({
        balance,
        value,
        isGasToken: fromTokenIsGasToken,
        gasTokenDecimals,
        normalGasPrice,
        gasLimit,
      });
    },
    [
      fromBalanceLoaded,
      fromToken,
      fromTokenIsGasToken,
      gasLimit,
      gasTokenDecimals,
      normalGasPrice,
    ],
  );

  useSyncMaxAmount(
    active,
    bridgeAmountStore.getState,
    resolveBridgeSliderAmount,
  );

  const handleAmountChange = useCallback(
    (e: string) => {
      const v = formatTokenAmountInput(e, fromToken?.decimals);
      if (!/^\d*(\.\d*)?$/.test(v)) {
        return;
      }
      bridgeAmountActions.setAmountFromInput({
        draft: v,
        slider: amountToSlider(
          v,
          fromToken ? tokenAmountBn(fromToken) : new BigNumber(0),
        ),
      });
    },
    [bridgeAmountActions, fromToken],
  );

  const handleMax = useCallback(() => {
    if (!fromToken) {
      return;
    }
    isMaxRef.current = true;
    const resolved = resolveBridgeSliderAmount(100);
    if (!resolved) {
      return;
    }
    bridgeAmountControl.value = 100;
    bridgeAmountActions.endSlider({
      draft: resolved.amount,
      isMax: true,
      passGasPrice: resolved.useGasPrice,
    });
    setClickMaxBtnCount(e => e + 1);
  }, [bridgeAmountActions, fromToken, resolveBridgeSliderAmount]);

  useLayoutEffect(() => {
    if (!active || !tabSelected) {
      return;
    }
    return () => {
      // Discard late responses before another Bridge page uses the shared list.
      fetchIdRef.current += 1;
      isMaxRef.current = false;
      bridgeAmountActions.resetAmount();
    };
  }, [active, bridgeAmountActions, tabSelected]);

  const pendingQuoteUpdatesRef = useRef(new Map<string, SelectedBridgeQuote>());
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
      if (quoteFlushFrameRef.current !== null) {
        cancelAnimationFrame(quoteFlushFrameRef.current);
        quoteFlushFrameRef.current = null;
      }
      if (id !== fetchIdRef.current) {
        pendingQuoteUpdatesRef.current.clear();
        return;
      }

      const updates = Array.from(pendingQuoteUpdatesRef.current.values());
      pendingQuoteUpdatesRef.current.clear();
      if (updates.length) {
        setQuotesList(current => mergeBridgeQuoteBatch(current, updates));
      }
    },
    [setQuotesList],
  );

  const scheduleQuoteUpdates = useCallback(
    (id: number, quotes: SelectedBridgeQuote[]) => {
      if (!quotes.length || id !== fetchIdRef.current) {
        return;
      }

      quotes.forEach(quote => {
        pendingQuoteUpdatesRef.current.set(
          `${quote.aggregator.id}:${quote.bridge.id}`,
          quote,
        );
      });
      if (quoteFlushFrameRef.current === null) {
        quoteFlushFrameRef.current = requestAnimationFrame(() => {
          quoteFlushFrameRef.current = null;
          flushPendingQuoteUpdates(id);
        });
      }
    },
    [flushPendingQuoteUpdates],
  );

  const publishBridgeQuoteApproval = useCallback(
    (
      cycleId: number,
      quote: SelectedBridgeQuote,
      patch: Partial<SelectedBridgeQuote>,
    ) => {
      // Selection follows the published row, including during an approval retry.
      scheduleQuoteUpdates(cycleId, [
        { ...quote, loading: false, approvalLoading: false, ...patch },
      ]);
    },
    [scheduleQuoteUpdates],
  );

  /**
   * Drops a quote that turned out to be unusable (the approve result failed).
   * The callers/results stay exactly the same as if that quote never arrived:
   * the selector falls back to another quote, or the page shows `no-quote`.
   */
  const removeBridgeQuote = useCallback(
    (quote: SelectedBridgeQuote) => {
      pendingQuoteUpdatesRef.current.delete(getBridgeQuoteKey(quote));
      setQuotesList(list =>
        list.filter(item => !isSameBridgeQuote(item, quote)),
      );
    },
    [setQuotesList],
  );

  /**
   * Re-runs the approve check for the selected quote. Reachable only while the
   * failed quote is kept visible (mock switch `keepFailedQuote`); a real
   * failure drops the quote and the next refresh cycle re-checks it.
   */
  const retrySelectedBridgeQuoteApproval = useCallback(async () => {
    const quote = selectedBridgeQuoteRef.current;
    if (!quote || !fromToken?.id || !currentAccount?.address) {
      return;
    }
    if (!(Number(amount) > 0)) {
      return;
    }

    const cycleId = fetchIdRef.current;
    const quoteEntry = manualBridgeQuoteRef.current?.quote ?? quote;
    publishBridgeQuoteApproval(cycleId, quoteEntry, {
      approvalLoading: true,
      approvalError: false,
    });

    try {
      const approval = isBridgeApprovalMockEnabled()
        ? await getMockBridgeQuoteApproval({
            isRetry: true,
            quoteKey: getBridgeQuoteKey(quote),
          })
        : await getBridgeQuoteApproval({
            fromToken,
            approveContractId: quote.approve_contract_id,
            amount,
            account: currentAccount,
            allowanceCache: new Map(),
          });
      publishBridgeQuoteApproval(cycleId, quoteEntry, {
        ...approval,
        approvalError: false,
      });
    } catch {
      publishBridgeQuoteApproval(cycleId, quoteEntry, { approvalError: true });
    }
  }, [amount, currentAccount, fromToken, publishBridgeQuoteApproval]);

  const [quoteRequestId, setQuoteRequestId] = useState(0);
  const [{ loading: quoteLoading, error: quotesError }, getQuoteList] =
    useAsyncFn(async () => {
      if (!active) {
        return;
      }
      fetchIdRef.current += 1;
      const currentFetchId = fetchIdRef.current;
      setQuoteRequestId(currentFetchId);

      if (
        canRequestQuote &&
        userAddress &&
        fromToken?.id &&
        toToken?.id &&
        toToken &&
        fromChain &&
        toChain &&
        Number(amount) > 0 &&
        aggregatorsList.length > 0 &&
        !bridgeAmountStore.getState().isDragging
      ) {
        try {
          setTokenRefreshId(e => e + 1);

          setQuotesList(e => e?.map(e => ({ ...e, loading: true })));

          const allowanceRequestCache = new Map<string, Promise<string>>();

          /**
           * The approve (allowance) check runs in parallel with the quote
           * publication, so a quote becomes visible as soon as it arrives and
           * its approve result is patched in when it settles.
           */
          const requestQuoteApproval = (quote: Omit<BridgeQuote, 'tx'>) =>
            isBridgeApprovalMockEnabled()
              ? getMockBridgeQuoteApproval({
                  quoteKey: getBridgeQuoteKey(quote as SelectedBridgeQuote),
                })
              : getBridgeQuoteApproval({
                  fromToken,
                  approveContractId: quote.approve_contract_id,
                  amount,
                  account: currentAccount,
                  allowanceCache: allowanceRequestCache,
                });

          if (isBridgeApprovalMockEnabled()) {
            resetMockBridgeApprovalCycle();
          }

          const getQUoteV2 = async () =>
            await Promise.allSettled(
              aggregatorsList.map(async bridgeAggregator => {
                const data = await getBridgeQuoteList(
                  bridgeAggregator.id,
                  {
                    userAddress,
                    fromChainId: fromToken.chain,
                    fromTokenId: fromToken.id,
                    fromTokenRawAmount: new BigNumber(amount)
                      .times(10 ** fromToken.decimals)
                      .toFixed(0, 1)
                      .toString(),
                    toChainId: toToken.chain,
                    toTokenId: toToken.id,
                    slippage: new BigNumber(slippageObj.slippage)
                      .div(100)
                      .toString(10),
                    feeRate: Number(feeRate),
                    onError: reportBridgeSdkError,
                  },
                  openapi,
                ).catch(error => {
                  reportBridgeSdkException(error);
                  return undefined;
                });

                const validData =
                  data?.filter(
                    quote =>
                      !!quote?.bridge &&
                      !!quote?.bridge?.id &&
                      !!quote?.bridge?.logo_url &&
                      !!quote.bridge.name,
                  ) || [];

                if (validData.length && currentFetchId === fetchIdRef.current) {
                  // Decoupled: every quote is published first, its approve
                  // (allowance) result is patched in when it settles.
                  scheduleQuoteUpdates(
                    currentFetchId,
                    validData.map(quote => ({
                      ...quote,
                      loading: false,
                      approvalLoading: true,
                      approvalError: false,
                    })),
                  );

                  await Promise.allSettled(
                    validData.map(async quote => {
                      const currentQuote = quote as SelectedBridgeQuote;
                      try {
                        const approval = await requestQuoteApproval(quote);
                        publishBridgeQuoteApproval(
                          currentFetchId,
                          currentQuote,
                          { ...approval, approvalError: false },
                        );
                      } catch {
                        if (currentFetchId !== fetchIdRef.current) {
                          return;
                        }
                        if (
                          isBridgeApprovalMockEnabled() &&
                          BRIDGE_MOCK_SWITCHES.approval.keepFailedQuote
                        ) {
                          // Demo only: keep the failed quote visible so the
                          // orange banner + retry prototype stays inspectable.
                          publishBridgeQuoteApproval(
                            currentFetchId,
                            currentQuote,
                            { approvalError: true },
                          );
                          return;
                        }
                        // A failed approve check makes the quote unusable, so
                        // treat it exactly like "this quote never arrived".
                        removeBridgeQuote(currentQuote);
                      }
                    }),
                  );
                }

                return data;
              }),
            );

          await getQUoteV2();

          if (currentFetchId === fetchIdRef.current) {
            flushPendingQuoteUpdates(currentFetchId);

            const hasUsableQuote = getBridgeQuoteListSnapshot().some(
              quote => !quote.loading && !quote.approvalError,
            );
            if (!hasUsableQuote) {
              setSelectedBridgeQuote(undefined);
            }
          }
        } finally {
          if (currentFetchId === fetchIdRef.current) {
            setPending(false);
          }
        }
      } else {
        setPending(false);
      }
    }, [
      active,
      canRequestQuote,
      aggregatorsList,
      refreshId,
      userAddress,
      fromToken?.id,
      toToken?.id,
      fromChain,
      toChain,
      amount,
      feeRate,
      slippageObj.slippage,
      flushPendingQuoteUpdates,
      scheduleQuoteUpdates,
    ]);

  const [pending, setPending] = useState(false);

  useLayoutEffect(() => {
    if (!active) {
      return;
    }
    fetchIdRef.current += 1;
    cancelPendingQuoteFlush();
    setQuoteRequestId(fetchIdRef.current);
    setQuotesList([]);
    setSelectedBridgeQuote(undefined);
    setPending(Number(amount) > 0 && canRequestQuote);
  }, [
    active,
    userAddress,
    fromToken?.id,
    toToken?.id,
    fromChain,
    toChain,
    amount,
    canRequestQuote,
    feeRate,
    slippageObj.slippage,
    cancelPendingQuoteFlush,
    setQuotesList,
    setSelectedBridgeQuote,
  ]);

  useEffect(() => {
    if (
      canRequestQuote &&
      userAddress &&
      fromToken?.id &&
      toToken?.id &&
      fromChain &&
      toChain &&
      Number(amount) > 0 &&
      aggregatorsList.length > 0
    ) {
      setPending(true);
    } else {
      setPending(false);
    }
  }, [
    canRequestQuote,
    userAddress,
    fromToken?.id,
    toToken?.id,
    fromChain,
    toChain,
    amount,
    feeRate,
    aggregatorsList.length,
    refreshId,
  ]);

  const [, cancelDebounce] = useDebounce(
    () => {
      getQuoteList();
    },
    300,
    [getQuoteList],
  );

  useEffect(() => {
    if (active) {
      return;
    }
    fetchIdRef.current += 1;
    cancelPendingQuoteFlush();
    cancelDebounce();
  }, [active, cancelDebounce, cancelPendingQuoteFlush]);

  useEffect(
    () => () => {
      cancelPendingQuoteFlush();
    },
    [cancelPendingQuoteFlush],
  );

  const hasPendingBridgeQuote = pending || quoteLoading;
  const bridgeQuoteRequestFinished = !hasPendingBridgeQuote;

  useEffect(() => {
    if (!active || !toToken?.id) {
      return;
    }

    const runSelection = () => {
      const quoteList = getBridgeQuoteListSnapshot();
      const selectableQuoteList = bridgeQuoteRequestFinished
        ? quoteList
        : quoteList.filter(quote =>
            canDisplayBridgeQuoteBeforeAllQuotesLoaded({
              quote,
              fromToken,
              toToken,
              amount,
            }),
          );

      const includeFailedQuote =
        isBridgeApprovalMockEnabled() &&
        BRIDGE_MOCK_SWITCHES.approval.keepFailedQuote;
      const best = getBestBridgeQuote(selectableQuoteList, toToken, {
        includeApprovalError: includeFailedQuote,
      });
      const manualSelection = manualBridgeQuoteRef.current;
      const manualEntry =
        manualSelection &&
        quoteList.find(quote =>
          isSameBridgeQuote(quote, manualSelection.quote),
        );
      if (!best) {
        if (
          bridgeQuoteRequestFinished &&
          (selectedBridgeQuote || manualSelection)
        ) {
          setSelectedBridgeQuote(undefined);
        } else if (
          manualSelection &&
          selectedBridgeQuote &&
          !manualEntry?.loading
        ) {
          // The route was removed or its fresh price is below the early display threshold.
          setOriSelectedBridgeQuote(undefined);
        }
        return;
      }

      const bestQuote = best.quote;
      if (bestQuote?.bridge_id && bestQuote?.aggregator?.id) {
        setBestQuoteId(prev =>
          prev &&
          prev.bridgeId === bestQuote.bridge_id &&
          prev.aggregatorId === bestQuote.aggregator.id
            ? prev
            : {
                bridgeId: bestQuote.bridge_id,
                aggregatorId: bestQuote.aggregator.id,
              },
        );

        if (manualSelection && manualEntry) {
          if (manualEntry.loading && !bridgeQuoteRequestFinished) {
            return;
          }
          if (
            !manualEntry.loading &&
            (!manualEntry.approvalError || includeFailedQuote) &&
            selectableQuoteList.includes(manualEntry)
          ) {
            if (manualEntry !== manualSelection.quote || !selectedBridgeQuote) {
              const cycleId = fetchIdRef.current;
              manualBridgeQuoteRef.current = { quote: manualEntry, cycleId };
              setOriSelectedBridgeQuote({ ...manualEntry, manualClick: true });
              if (cycleId !== manualSelection.cycleId) {
                scheduleQuoteRefresh(BRIDGE_QUOTE_REFRESH_INTERVAL);
              }
            }
            return;
          }
        }

        const selectedQuoteInSync =
          !!selectedBridgeQuote &&
          quoteList.some(
            quote =>
              quote === selectedBridgeQuote &&
              (!quote.approvalError || includeFailedQuote),
          );
        const shouldUpdateSelectedQuote =
          !selectedBridgeQuote ||
          !selectedQuoteInSync ||
          best.score.gt(bridgeQuoteScore(selectedBridgeQuote, toToken));

        if (shouldUpdateSelectedQuote) {
          setSelectedBridgeQuote(bestQuote);
        }
      }
    };

    runSelection();
    return bridgeQuoteListStore.subscribe(runSelection);
  }, [
    active,
    bridgeQuoteRequestFinished,
    fromToken,
    amount,
    toToken,
    toToken?.id,
    toToken?.price,
    selectedBridgeQuote,
    scheduleQuoteRefresh,
    setSelectedBridgeQuote,
  ]);

  useEffect(() => {
    if (quotesError) {
      console.error('quotesError', quotesError);
    }
  }, [quotesError]);

  const initializationControllerRef = useRef(
    createBridgeInitializationController(),
  );
  const initializationKey = JSON.stringify({
    account: currentAccount?.address?.toLowerCase() || '',
    chainEnum: navState?.chainEnum || '',
    tokenId: navState?.tokenId?.toLowerCase() || '',
    toChainEnum: navState?.toChainEnum || '',
    toTokenId: navState?.toTokenId?.toLowerCase() || '',
  });

  useEffect(() => {
    if (!active) {
      return;
    }

    const controller = initializationControllerRef.current;
    const run = controller.begin(initializationKey);
    if (!run) {
      return;
    }

    const canCommit = () => controller.isCurrent(run);

    const initializeBridge = async () => {
      bridgeAmountActions.resetAmount();

      let effectiveFromChain = latestFromChainRef.current;
      const routeFromChain = navState?.chainEnum
        ? findChainByEnum(navState.chainEnum, { fallback: true })?.enum ||
          CHAINS_ENUM.ETH
        : undefined;
      const routeToChain = navState?.toChainEnum
        ? findChainByEnum(navState.toChainEnum, { fallback: true })?.enum ||
          CHAINS_ENUM.ETH
        : undefined;

      if (routeFromChain && canCommit()) {
        wrappedSwitchFromChain(routeFromChain, false);
        setFromToken({
          ...getChainDefaultToken(routeFromChain),
          id: navState?.tokenId || getChainDefaultToken(routeFromChain).id,
        });
        effectiveFromChain = routeFromChain;
      } else if (!isFromChainInitializedRef.current) {
        let firstChainEnum = CHAINS_ENUM.ETH;
        try {
          const { firstChain } = await fetchOrderedChainList({
            address: currentAccount?.address,
            supportChains: supportedChains,
          });
          firstChainEnum = firstChain?.enum || CHAINS_ENUM.ETH;
        } catch (error) {
          console.error('Bridge fetchOrderedChainList error', error);
        }

        if (!canCommit()) {
          return;
        }

        if (!isFromChainInitializedRef.current) {
          wrappedSwitchFromChain(firstChainEnum);
          effectiveFromChain = firstChainEnum;
        } else {
          effectiveFromChain = latestFromChainRef.current;
        }
      }

      if (routeToChain && canCommit()) {
        wrappedSwitchToChain(routeToChain, false);
        setToToken({
          ...getChainDefaultToken(routeToChain),
          id: navState?.toTokenId || getChainDefaultToken(routeToChain).id,
        });
        return;
      }

      if (
        !canCommit() ||
        !userAddress ||
        !effectiveFromChain ||
        isToChainInitializedRef.current
      ) {
        return;
      }

      try {
        const latestTx = await openapi.getBridgeHistoryList({
          user_addr: userAddress,
          start: 0,
          limit: 1,
          is_all: true,
        });
        if (
          !canCommit() ||
          latestFromChainRef.current !== effectiveFromChain ||
          isToChainInitializedRef.current
        ) {
          return;
        }

        const latestToToken = latestTx?.history_list?.[0]?.to_token;
        const latestToChain = latestToToken
          ? findChainByServerID(latestToToken.chain)?.enum
          : undefined;
        if (
          latestToToken &&
          latestToChain &&
          latestToChain !== effectiveFromChain
        ) {
          wrappedSwitchToChain(latestToChain);
          setToToken(latestToToken);
          return;
        }
      } catch (error) {
        console.error('Bridge getBridgeHistoryList error', error);
      }

      if (
        !canCommit() ||
        latestFromChainRef.current !== effectiveFromChain ||
        isToChainInitializedRef.current
      ) {
        return;
      }

      try {
        const data = await openapi.getRecommendBridgeToChain({
          from_chain_id: findChainByEnum(effectiveFromChain)!.serverId,
        });
        if (
          !canCommit() ||
          latestFromChainRef.current !== effectiveFromChain ||
          isToChainInitializedRef.current
        ) {
          return;
        }

        wrappedSwitchToChain(findChainByServerID(data.to_chain_id)?.enum);
      } catch (error) {
        console.error('Bridge getRecommendBridgeToChain error', error);
      }
    };

    initializeBridge()
      .then(() => {
        controller.complete(run);
      })
      .catch(error => {
        controller.fail(run);
        console.error('Bridge initialization error', error);
      });

    return () => {
      controller.cancel(run);
    };
  }, [
    active,
    currentAccount?.address,
    fetchOrderedChainList,
    initializationKey,
    navState?.chainEnum,
    navState?.tokenId,
    navState?.toChainEnum,
    navState?.toTokenId,
    bridgeAmountActions,
    setFromToken,
    setToToken,
    supportedChains,
    userAddress,
    wrappedSwitchFromChain,
    wrappedSwitchToChain,
  ]);

  useEffect(() => {
    setQuotesList([]);
    setSelectedBridgeQuote(undefined);
  }, [
    fromChain,
    fromToken?.id,
    setQuotesList,
    setSelectedBridgeQuote,
    toChain,
    toToken?.id,
  ]);

  useEffect(() => {
    if (active && !canRequestQuote) {
      setQuotesList([]);
      setSelectedBridgeQuote(undefined);
    }
  }, [active, canRequestQuote, setQuotesList, setSelectedBridgeQuote]);

  useEffect(() => {
    if (!enableInsufficientQuote || !amount || Number(amount) === 0) {
      setQuotesList([]);
      setSelectedBridgeQuote(undefined);
    }
  }, [amount, setQuotesList, setSelectedBridgeQuote]);

  useEffect(() => {
    bridgeAmountActions.resetAmount();
  }, [bridgeAmountActions, fromChain]);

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

  useClearMiniGasStateEffect({
    chainServerId: findChainByEnum(fromChain)?.serverId || '',
    enabled: active,
  });

  const selectedBridgeQuoteEntry = selectedBridgeQuote
    ? getBridgeQuoteListSnapshot().find(quote =>
        isSameBridgeQuote(quote, selectedBridgeQuote),
      )
    : undefined;
  // A soft (same-amount) refresh marks every row as `loading` again while the
  // current quote stays on screen, so `loading` must not make it undisplayable.
  // Only a row that failed its approve check removes the quote from display.
  const selectedBridgeQuoteLoaded =
    !!selectedBridgeQuote &&
    !!selectedBridgeQuoteEntry &&
    !selectedBridgeQuoteEntry.approvalError;
  /** Background refresh in flight while a quote is already on screen. */
  const quoteRefreshing =
    hasPendingBridgeQuote &&
    !!selectedBridgeQuote &&
    !!selectedBridgeQuoteEntry;
  const selectedBridgeQuoteMeetsPriceThreshold =
    bridgeQuoteRequestFinished ||
    (!!toToken &&
      !!selectedBridgeQuote &&
      canDisplayBridgeQuoteBeforeAllQuotesLoaded({
        quote: selectedBridgeQuote,
        fromToken,
        toToken,
        amount,
      }));
  const selectedBridgeQuoteCanDisplay =
    !!toToken &&
    selectedBridgeQuoteLoaded &&
    (quoteRefreshing || selectedBridgeQuoteMeetsPriceThreshold);
  const quoteDisplayLoading =
    !selectedBridgeQuoteCanDisplay && hasPendingBridgeQuote;
  // The refresh is pending during the debounce, before the request marks its rows as loading.
  const waitingForQuoteRequest = pending && !quoteLoading;
  const selectedBridgeQuoteCanSubmit =
    !isDragging &&
    !hasUncommittedInput &&
    !waitingForQuoteRequest &&
    selectedBridgeQuoteMeetsPriceThreshold &&
    !!selectedBridgeQuoteEntry &&
    !selectedBridgeQuoteEntry.loading &&
    !selectedBridgeQuoteEntry.approvalLoading &&
    !selectedBridgeQuoteEntry.approvalError &&
    selectedBridgeQuoteEntry ===
      (manualBridgeQuoteRef.current?.quote ?? selectedBridgeQuote);

  return {
    clearExpiredTimer,

    fromChain,
    fromToken,
    setFromToken,
    switchFromChain: wrappedSwitchFromChain,
    toChain,
    toToken,
    setToToken,
    switchToChain: wrappedSwitchToChain,
    switchToken,

    inSufficient,
    inSufficientCanGetQuote,
    quoteBlockedByClosedMarket,
    amount,
    isMaxAmount,
    handleAmountChange,
    feeRate,
    feeTier,
    showLoss,

    openQuotesList,
    quoteLoading: hasUncommittedInput || quoteDisplayLoading,
    quoteRefreshing: !hasUncommittedInput && quoteRefreshing,
    allQuotesLoaded: bridgeQuoteRequestFinished,
    quoteRequestId,
    setQuotesList,

    bestQuoteId,
    selectedBridgeQuote: hasUncommittedInput ? undefined : selectedBridgeQuote,
    selectedBridgeQuoteCanSubmit,

    gasLimit,
    gasList,
    passGasPrice,
    handleMax,
    clickMaxBtnCount,
    isMaxRef,
    payTokenIsNativeToken,

    setSelectedBridgeQuote,
    retrySelectedBridgeQuoteApproval,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,
    quoteRefreshCountdown,
    ...slippageObj,

    resolveSliderAmount: resolveBridgeSliderAmount,
  };
};
