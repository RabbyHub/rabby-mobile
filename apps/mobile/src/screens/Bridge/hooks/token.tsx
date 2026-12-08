import { CHAINS_ENUM } from '@/types/chain';
import { formatTokenAmountInput, formatUsdValue } from '@/utils/number';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { findChain, findChainByEnum, findChainByServerID } from '@/utils/chain';
import { BridgeQuote, TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useMemoizedFn } from 'ahooks';
import type { TokenItemMaybeWithOwner } from '@/databases/hooks/token';
import useDebounce from 'react-use/lib/useDebounce';
import { openapi } from '@/core/request';
import { useRefreshId, useSetQuoteVisible, useSetRefreshId } from './context';
import { getChainDefaultToken } from '@/constant/swap';
import { tokenAmountBn } from '@/screens/Swap/utils';
import {
  bridgeQuoteScore,
  canDisplayBridgeQuoteBeforeAllQuotesLoaded,
  getBestBridgeQuote,
  isSameBridgeQuote,
} from '../utils/bridgeQuote';
import BigNumber from 'bignumber.js';
import { useBridgeSlippage } from './slippage';
import { isNaN } from 'lodash';
import { useLoadMatteredChainBalances } from '@/hooks/accountChainBalance';
import { useAggregatorsList, useBridgeSupportedChains } from './atom';
import { apiProvider } from '@/core/apis';
import { getGasTokenBalance } from '@/core/apis/transactions';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { RootNames } from '@/constant/layout';
import { GetNestedScreenRouteProp } from '@/navigation-type';
import {
  useSelectedToken,
  type SelectedTokenOptions,
} from '@/screens/SwapBridge/hooks/useSelectedToken';
import { useAmountSlider } from '@/screens/SwapBridge/hooks/useAmountSlider';
import { eventBus, EVENTS } from '@/utils/events';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { useClearMiniGasStateEffect } from '@/hooks/miniSignGasStore';
import {
  createBridgeQuoteListStore,
  type BridgeQuoteListState,
} from '../state/quoteListStore';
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
import { mergeBridgeQuoteBatch } from '../utils/quoteResultBatch';
import { useSceneActiveAsync } from '@/screens/SwapBridge/hooks/useSceneActiveAsync';
import { getRabbyFeeInfo } from '@/screens/Swap/hooks/fee';

const BRIDGE_QUOTE_REFRESH_INTERVAL = 1000 * 30;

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

const tokenRefreshIdAtom = atom(0);
const useTokenRefreshId = () => useAtomValue(tokenRefreshIdAtom);
const useSetTokenRefreshId = () => useSetAtom(tokenRefreshIdAtom);

/** 管理跨链付款侧或收款侧的选链与选币。 */
const useBridgeToken = (
  type: 'from' | 'to',
  options: Pick<SelectedTokenOptions, 'userAddress' | 'active' | 'refreshId'>,
) => {
  const [chain, setChain] = useState<CHAINS_ENUM>();
  const selection = useSelectedToken({ ...options, chain });
  const { selectToken } = selection;
  const switchChain = useCallback(
    (nextChain?: CHAINS_ENUM, resetToken = true) => {
      setChain(nextChain);
      if (resetToken) {
        selectToken(
          type === 'from' && nextChain
            ? getChainDefaultToken(nextChain)
            : undefined,
        );
      }
    },
    [selectToken, type],
  );
  return { ...selection, chain, switchChain };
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

  const tokenRefreshId = useTokenRefreshId();
  const tokenOptions = { userAddress, active, refreshId: tokenRefreshId };
  const from = useBridgeToken('from', tokenOptions);
  const to = useBridgeToken('to', tokenOptions);
  const {
    chain: fromChain,
    token: fromToken,
    selectToken: setFromToken,
    switchChain: switchFromChain,
    balanceOwner: fromBalanceOwner,
  } = from;
  const {
    chain: toChain,
    token: toToken,
    selectToken: setToToken,
    switchChain: switchToChain,
    balanceOwner: toBalanceOwner,
  } = to;
  const latestFromChainRef = useRef(fromChain);
  latestFromChainRef.current = fromChain;

  // 标记是否已经初始化过 fromChain，避免重复初始化
  const isFromChainInitializedRef = useRef(false);
  // 标记是否已经初始化过 toChain，避免重复初始化
  const isToChainInitializedRef = useRef(false);

  // 包装 switchFromChain，更新初始化标记
  const wrappedSwitchFromChain = useMemoizedFn(
    (chain?: CHAINS_ENUM, resetToken?: boolean) => {
      latestFromChainRef.current = chain;
      if (chain) {
        isFromChainInitializedRef.current = true;
      }
      cancelSlider();
      switchFromChain(chain, resetToken);
    },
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

  // 手动更换目标链或币种才取消拖动，自动补全时保留。
  const [destinationRevision, markDestinationEdit] = useReducer(
    (n: number) => n + 1,
    0,
  );
  const changeToChain = useCallback(
    (chain?: CHAINS_ENUM, resetToken = true) => {
      markDestinationEdit();
      wrappedSwitchToChain(chain, resetToken);
    },
    [wrappedSwitchToChain],
  );
  const changeToToken = useCallback(
    (token?: TokenItemMaybeWithOwner) => {
      markDestinationEdit();
      setToToken(token);
    },
    [setToToken],
  );

  useEffect(() => {
    if (active && !toChain && toToken) {
      setToToken(undefined);
    }
  }, [active, setToToken, toChain, toToken]);

  const [amount, setAmount] = useState('');

  const slippageObj = useBridgeSlippage();

  const [selectedBridgeQuote, setOriSelectedBridgeQuote] = useState<
    SelectedBridgeQuote | undefined
  >();

  const expiredTimer = useRef<NodeJS.Timeout>(undefined);
  const autoQuoteRefreshDeadlineRef = useRef<number | null>(null);
  const autoQuoteRefreshPausedRef = useRef(false);
  const reloadTxRefreshPausedRef = useRef(false);

  const inSufficient = useMemo(
    () =>
      fromToken
        ? tokenAmountBn(fromToken).lt(amount)
        : new BigNumber(0).lt(amount),
    [fromToken, amount],
  );

  const quoteBlockedByClosedMarket = useMemo(
    () => isTokenMarketClosed(fromToken) || isTokenMarketClosed(toToken),
    [fromToken, toToken],
  );
  const canRequestQuote = useMemo(
    () => active && !quoteBlockedByClosedMarket,
    [active, quoteBlockedByClosedMarket],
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
  const initializationKey = JSON.stringify({
    account: currentAccount?.address?.toLowerCase() || '',
    chainEnum: navState?.chainEnum || '',
    tokenId: navState?.tokenId?.toLowerCase() || '',
    toChainEnum: navState?.toChainEnum || '',
    toTokenId: navState?.toTokenId?.toLowerCase() || '',
  });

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
    setFromToken(toToken, toBalanceOwner);
    setToToken(fromToken, fromBalanceOwner);
  }, [
    setFromToken,
    toBalanceOwner,
    fromBalanceOwner,
    toToken,
    setToToken,
    fromToken,
    wrappedSwitchFromChain,
    toChain,
    wrappedSwitchToChain,
    fromChain,
  ]);

  const [quoteListStore] = useState(createBridgeQuoteListStore);
  const setQuotesList = useMemoizedFn(
    (
      next:
        | SelectedBridgeQuote[]
        | ((current: SelectedBridgeQuote[]) => SelectedBridgeQuote[]),
    ) => {
      const state = quoteListStore.getState();
      quoteListStore.setState({
        quoteList: typeof next === 'function' ? next(state.quoteList) : next,
      });
    },
  );
  const quoteList = quoteListStore.getState().quoteList;
  const quoteRefreshCountdown = quoteListStore.getState().countdown;
  const setQuoteRefreshCountdown = useMemoizedFn(
    (next: { startedAt: number; deadline: number } | null) => {
      quoteListStore.setState({ countdown: next });
    },
  );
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
    setRefreshId(e => e + 1);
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

  const setSelectedBridgeQuote = useCallback(
    (quote?: SelectedBridgeQuote) => {
      if (!quote?.manualClick) {
        clearExpiredTimer();
      }

      if (!quote?.manualClick && quote) {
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

  // Leaf-only value: it changes on nearly every quote batch and would
  // otherwise re-render the whole page just to repaint the "best" tag.
  const setBestQuoteId = useMemoizedFn(
    (bestQuoteId: BridgeQuoteListState['bestQuoteId']) => {
      const current = quoteListStore.getState().bestQuoteId;
      if (
        current?.bridgeId === bestQuoteId?.bridgeId &&
        current?.aggregatorId === bestQuoteId?.aggregatorId
      ) {
        return;
      }
      quoteListStore.setState({ bestQuoteId });
    },
  );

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
    () => findChainByEnum(fromChain, { fallback: true })!,
    [fromChain],
  );

  const isTempoBridgeChain = useMemo(
    () => isTempoChain(chainInfo.serverId),
    [chainInfo.serverId],
  );

  const { value: tempoGasTokenInfo, loading: isTempoGasTokenLoading } =
    useSceneActiveAsync(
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
      [
        currentAccount,
        currentAccount?.address,
        chainInfo.id,
        isTempoBridgeChain,
      ],
    );

  const { value: gasList, loading: isGasMarketLoading } = useSceneActiveAsync(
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

  const fetchIdRef = useRef(0);
  // Request id and quote loading live in the quote store: they change twice per
  // request and must not re-render the whole page.
  const setQuoteRequestId = useMemoizedFn((id: number) => {
    quoteListStore.setState({ requestId: id });
  });
  const setPending = useMemoizedFn((pending: boolean) => {
    quoteListStore.setState({ pending });
  });
  const sliderKey = [
    initializationKey,
    fromChain,
    fromToken?.id?.toLowerCase(),
    destinationRevision,
  ].join(':');
  const {
    amountSlider,
    dragging,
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
      fromChain &&
      fromToken?.chain === chainInfo.serverId
    ),
    balanceToken: from.verifiedToken,
    balanceError: from.error,
    gasReserve: {
      decimals: gasTokenDecimals,
      limit: gasLimit,
      normalPrice: normalGasPrice,
      ready:
        !isGasMarketLoading && (!isTempoBridgeChain || !isTempoGasTokenLoading),
    },
    setAmount,
    quoteIdRef: fetchIdRef,
    getQuoteRequestId: () => quoteListStore.getState().requestId,
  });
  const sliderPending = amountSlider.pending;

  // Refresh the selected-token balances when the user changes the quote
  // inputs. The background quote cycle must not do this: `useSelectedToken`
  // updates page state, so a per-quote refresh re-rendered the whole page on
  // every periodic quote refresh.
  const quoteInputKey = [
    fromChain,
    fromToken?.id,
    toChain,
    toToken?.id,
    amount,
    feeRate,
    slippageObj.slippage,
  ].join('|');
  const lastQuoteInputKeyRef = useRef(quoteInputKey);
  useEffect(() => {
    if (lastQuoteInputKeyRef.current === quoteInputKey) {
      return;
    }
    lastQuoteInputKeyRef.current = quoteInputKey;
    setTokenRefreshId(e => e + 1);
  }, [quoteInputKey, setTokenRefreshId]);

  const handleAmountChange = useCallback(
    (e: string) => {
      const v = formatTokenAmountInput(e, fromToken?.decimals);
      if (!/^\d*(\.\d*)?$/.test(v)) {
        return;
      }
      syncToInput(v, fromToken);
      setAmount(v);
      if (Number(v) > 0) {
        setPending(true);
      }
    },
    [fromToken, syncToInput, setPending],
  );

  const resetAmount = useCallback(() => {
    resetSlider();
    setAmount('');
  }, [resetSlider]);

  useEffect(() => {
    if (!tabSelected) {
      resetAmount();
    }
  }, [resetAmount, tabSelected]);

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

  const canQuoteAmount =
    canRequestQuote &&
    !sliderPending &&
    !!(
      userAddress &&
      fromToken?.id &&
      toToken?.id &&
      fromChain &&
      toChain &&
      Number(amount) > 0 &&
      aggregatorsList.length
    );
  // The request lifecycle lives in the quote store: `quoteLoading` used to be a
  // `useAsyncFn` state inside the page hook, so every request re-rendered the
  // whole page twice (start + settle). A counter handles overlapping requests.
  const quoteLoadingCountRef = useRef(0);
  const beginQuoteLoading = useMemoizedFn(() => {
    quoteLoadingCountRef.current += 1;
    if (!quoteListStore.getState().quoteLoading) {
      quoteListStore.setState({ quoteLoading: true });
    }
  });
  const endQuoteLoading = useMemoizedFn(() => {
    quoteLoadingCountRef.current = Math.max(
      0,
      quoteLoadingCountRef.current - 1,
    );
    if (quoteLoadingCountRef.current === 0) {
      quoteListStore.setState({ quoteLoading: false });
    }
  });
  const getQuoteList = useMemoizedFn(() => {
    beginQuoteLoading();
    const run = async () => {
      if (!active) {
        return;
      }
      fetchIdRef.current += 1;
      const currentFetchId = fetchIdRef.current;
      setQuoteRequestId(currentFetchId);

      if (canQuoteAmount) {
        setQuotesList(e => e?.map(e => ({ ...e, loading: true })));

        const originData: Omit<BridgeQuote, 'tx'>[] = [];
        const allowanceRequestCache = new Map<string, Promise<string>>();

        const getQuoteWithApproval = async (
          quote: Omit<BridgeQuote, 'tx'>,
        ): Promise<SelectedBridgeQuote | undefined> => {
          if (currentFetchId !== fetchIdRef.current) {
            return;
          }

          const approval = await getBridgeQuoteApproval({
            fromToken,
            approveContractId: quote.approve_contract_id,
            amount,
            account: currentAccount,
            allowanceCache: allowanceRequestCache,
          });

          return {
            ...quote,
            loading: false,
            ...approval,
          };
        };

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

              if (data && currentFetchId === fetchIdRef.current) {
                originData.push(...data);
              }

              const validData =
                data?.filter(
                  quote =>
                    !!quote?.bridge &&
                    !!quote?.bridge?.id &&
                    !!quote?.bridge?.logo_url &&
                    !!quote.bridge.name,
                ) || [];

              if (validData.length && currentFetchId === fetchIdRef.current) {
                scheduleQuoteUpdates(
                  currentFetchId,
                  validData.map(quote => ({ ...quote, loading: true })),
                );

                await Promise.allSettled(
                  validData.map(async quote => {
                    const nextQuote = await getQuoteWithApproval(quote);
                    if (
                      nextQuote &&
                      currentFetchId === fetchIdRef.current &&
                      Number(amount) > 0
                    ) {
                      scheduleQuoteUpdates(currentFetchId, [nextQuote]);
                    }
                  }),
                );
              }

              return data;
            }),
          );

        await getQUoteV2();

        const data = originData?.filter(
          quote =>
            !!quote?.bridge &&
            !!quote?.bridge?.id &&
            !!quote?.bridge?.logo_url &&
            !!quote.bridge.name,
        );

        if (currentFetchId === fetchIdRef.current) {
          flushPendingQuoteUpdates(currentFetchId);
          setPending(false);

          if (data.length < 1) {
            setSelectedBridgeQuote(undefined);
          }
        }
      }
    };
    const promise = run();
    promise
      .catch(error => {
        console.error('quotesError', error);
      })
      .finally(endQuoteLoading);
    return promise;
  });

  useLayoutEffect(() => {
    if (!active) {
      return;
    }
    fetchIdRef.current += 1;
    cancelPendingQuoteFlush();
    setQuoteRequestId(fetchIdRef.current);
    setQuotesList([]);
    setSelectedBridgeQuote(undefined);
    setPending(false);
  }, [
    active,
    userAddress,
    fromToken?.id,
    toToken?.id,
    fromChain,
    toChain,
    amount,
    feeRate,
    slippageObj.slippage,
    cancelPendingQuoteFlush,
    sliderPending,
    setQuotesList,
    setSelectedBridgeQuote,
    setQuoteRequestId,
    setPending,
  ]);

  useEffect(() => {
    setPending(canQuoteAmount);
  }, [
    canQuoteAmount,
    userAddress,
    fromToken?.id,
    toToken?.id,
    fromChain,
    toChain,
    amount,
    feeRate,
    aggregatorsList.length,
    refreshId,
    setPending,
  ]);

  const [, cancelDebounce] = useDebounce(
    () => {
      // 按下前排队的询价可能早于拖动状态更新。
      if (!isQuoteBlockedBySlider()) {
        getQuoteList();
      }
    },
    300,
    [
      getQuoteList,
      sliderPending,
      active,
      canQuoteAmount,
      userAddress,
      fromToken?.id,
      fromToken?.chain,
      toToken?.id,
      toToken?.chain,
      fromChain,
      toChain,
      amount,
      feeRate,
      slippageObj.slippage,
      aggregatorsList.length,
      refreshId,
    ],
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

  // Selecting the auto quote has to observe request lifecycle changes that no
  // longer re-render the page, so it is driven by a store subscription instead
  // of an effect dependency list.
  const autoSelectRunningRef = useRef(false);
  const autoSelectBestQuote = useMemoizedFn(() => {
    // `setSelectedBridgeQuote` schedules the next refresh (a store write), so a
    // nested store notification would otherwise re-enter this function with a
    // stale selection and recurse forever.
    if (autoSelectRunningRef.current) {
      return;
    }
    if (!active || sliderPending || !toToken?.id) {
      return;
    }

    autoSelectRunningRef.current = true;
    try {
      const state = quoteListStore.getState();
      const bridgeQuoteRequestFinished =
        !sliderPending && !state.pending && !state.quoteLoading;
      const currentQuoteList = state.quoteList;
      if (!currentQuoteList.length) {
        return;
      }

      const selectableQuoteList = bridgeQuoteRequestFinished
        ? currentQuoteList
        : currentQuoteList.filter(quote =>
            canDisplayBridgeQuoteBeforeAllQuotesLoaded({
              quote,
              fromToken,
              toToken,
              amount,
            }),
          );

      const best = getBestBridgeQuote(selectableQuoteList, toToken);
      if (!best) {
        return;
      }

      const bestQuote = best.quote;
      if (bestQuote?.bridge_id && bestQuote?.aggregator?.id) {
        setBestQuoteId({
          bridgeId: bestQuote.bridge_id,
          aggregatorId: bestQuote.aggregator.id,
        });

        const selectedQuoteLoaded = currentQuoteList.some(
          quote =>
            !quote.loading && isSameBridgeQuote(quote, selectedBridgeQuote),
        );
        if (selectedQuoteLoaded && selectedBridgeQuote?.manualClick) {
          const canDisplaySelectedQuote =
            bridgeQuoteRequestFinished ||
            canDisplayBridgeQuoteBeforeAllQuotesLoaded({
              quote: selectedBridgeQuote,
              fromToken,
              toToken,
              amount,
            });

          if (canDisplaySelectedQuote) {
            return;
          }
        }

        const shouldUpdateSelectedQuote =
          !selectedBridgeQuote ||
          !selectedQuoteLoaded ||
          best.score.gt(bridgeQuoteScore(selectedBridgeQuote, toToken));

        // Publish at most twice per request: the first displayable quote and
        // the final best. Intermediate batches keep the page still; the quote
        // list leaf still shows every row as it arrives.
        const canPublishAutoSelectedQuote =
          !selectedBridgeQuote || bridgeQuoteRequestFinished;

        if (shouldUpdateSelectedQuote && canPublishAutoSelectedQuote) {
          setSelectedBridgeQuote(bestQuote);
        }
      }
    } finally {
      autoSelectRunningRef.current = false;
    }
  });

  useEffect(() => {
    autoSelectBestQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    sliderPending,
    fromToken,
    amount,
    toToken?.id,
    toToken?.price,
    selectedBridgeQuote,
    autoSelectBestQuote,
  ]);

  useEffect(() => {
    const unsubscribe = quoteListStore.subscribe(() => {
      autoSelectBestQuote();
    });
    return unsubscribe;
  }, [autoSelectBestQuote, quoteListStore]);

  const initializationControllerRef = useRef(
    createBridgeInitializationController(),
  );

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
      resetAmount();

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
        let firstChainEnum: CHAINS_ENUM = CHAINS_ENUM.ETH;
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
    setFromToken,
    resetAmount,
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
    fromToken?.id,
    toToken?.id,
    fromChain,
    toChain,
    setQuotesList,
    setSelectedBridgeQuote,
  ]);

  useEffect(() => {
    if (active && !canRequestQuote) {
      setQuotesList([]);
      setSelectedBridgeQuote(undefined);
    }
  }, [active, canRequestQuote, setQuotesList, setSelectedBridgeQuote]);

  useEffect(() => {
    if (!amount || Number(amount) === 0) {
      setQuotesList([]);
      setSelectedBridgeQuote(undefined);
    }
  }, [amount, setQuotesList, setSelectedBridgeQuote]);

  useEffect(() => {
    resetAmount();
  }, [fromChain, resetAmount]);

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

  // Capture the drag generation at callback creation. The live request-id gate
  // alone would let a pre-drag callback become valid again as soon as a newer
  // quote request starts; a callback that predates a drag must stay rejected.
  const quoteDragGeneration = getQuoteDragGeneration();
  const selectCurrentBridgeQuote = useCallback(
    (quote?: SelectedBridgeQuote) => {
      if (getQuoteDragGeneration() !== quoteDragGeneration) {
        return;
      }
      if (!isQuoteBlockedBySlider()) {
        setSelectedBridgeQuote(quote);
      }
    },
    [
      getQuoteDragGeneration,
      isQuoteBlockedBySlider,
      quoteDragGeneration,
      setSelectedBridgeQuote,
    ],
  );

  return {
    clearExpiredTimer,

    fromChain,
    fromToken,
    setFromToken,
    switchFromChain: wrappedSwitchFromChain,
    toChain,
    toToken,
    setToToken: changeToToken,
    switchToChain: changeToChain,
    switchToken,

    inSufficient,
    quoteBlockedByClosedMarket,
    amount,
    handleAmountChange,
    feeRate,
    feeTier,
    showLoss,

    openQuotesList,
    quoteList,
    quoteListStore,
    setQuotesList,

    selectedBridgeQuote,

    gasList,
    passGasPrice,
    payTokenIsNativeToken,

    setSelectedBridgeQuote: selectCurrentBridgeQuote,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,
    quoteRefreshCountdown,
    ...slippageObj,

    amountSlider,
    dragging,
    isQuoteBlockedBySlider,
  };
};
