import { useAmountSliderInput } from '@/screens/SwapBridge/hooks/useAmountSliderPreview';
import { SWAP_BRIDGE_TAG } from '@/constant/swapBridgeTag';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { View, Alert, type LayoutChangeEvent } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import NormalScreenContainer from '@/components/ScreenContainer/NormalScreenContainer';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import {
  useQuoteVisible,
  useRefreshId,
  useSetQuoteVisible,
  useSetRefreshId,
  useSetSettingVisible,
} from '../hooks';
import { useTranslation } from 'react-i18next';
import { TwpStepApproveModal } from '@/screens/Swap/components/TwoStepApproveModal';
import BigNumber from 'bignumber.js';
import { QuoteList } from './BridgeQuotes';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRenderActivityProbe } from '@/hooks/storeActivity/useRenderActivityProbe';
import { useStore } from 'zustand';
import {
  selectHasQuoteList,
  type BridgeQuoteListStore,
} from '../state/quoteListStore';
import { createBridgeBuildTxStore } from '../state/buildTxStore';
import type { BridgeBuildTxStore } from '../state/buildTxStore';
import {
  useBridgeSelectedQuoteValueLoading,
  type QuoteDisplayArgs,
} from '../state/useBridgeQuoteDisplay';
import { openapi } from '@/core/request';
import pRetry, { AbortError } from 'p-retry';
import { bridgeToken, buildBridgeToken } from '../hooks/bridge';
import { toast } from '@/components2024/Toast';
import { useMemoizedFn } from 'ahooks';
import {
  KeyboardAccessoryOverlay,
  useBlurKeyboardAccessoryOnRouteBlur,
  useKeyboardAccessoryInset,
} from '@/components/KeyboardAccessory';
import BridgeToken from './BridgeToken';
import BridgeSwitchBtn from './BridgeSwitchBtn';
import { findChainByEnum, findChainByServerID } from '@/utils/chain';
import BridgeShowMore from './BridgeShowMore';
import { useBridge } from '../hooks/token';
import { SWAP_FEE_RATE } from '@/screens/Swap/hooks/fee';
import { Button } from '@/components2024/Button';

import {
  type TokenItemMaybeWithOwner,
  useSwitchSceneAccountOnSelectedTokenWithOwner,
} from '@/databases/hooks/token';
import { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { useExternalSwapBridgeDapps } from '@/components/ExternalSwapBridgeDappPopup/hook';
import {
  ExternalSwapBridgeDappTips,
  SwapBridgeDappPopup,
} from '@/components/ExternalSwapBridgeDappPopup';
import { Tip } from '@/components';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { isAccountSupportMiniApproval } from '@/utils/account';
import { BridgePendingTxItem } from './PendingTxItem';
import { last } from 'lodash';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { invalidateLatestBridgeHistoryCache } from '../hooks/latestBridgeHistoryCache';
import type { BridgeTxHistoryItem } from '@/core/services/transactionHistory';
import type { DirectSignBtnMethods } from '@/components2024/DirectSignBtn';
import { DirectSignBtn } from '@/components2024/DirectSignBtn';
import { useMiniSigner } from '@/hooks/useSigner';
import { MINI_SIGN_ERROR } from '@/components2024/MiniSignV2/state/SignatureManager';
import { SignatureInstanceProvider } from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import { useSignatureStoreOf } from '@/components2024/MiniSignV2/state/useSignatureStore';
import {
  canProcessSignature,
  isSignatureGasFeeTooHigh,
  selectSignatureGuardFlags,
} from '@/components2024/MiniSignV2/state/signatureGuardFlags';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';
import {
  getQuoteConfirmReason,
  selectQuoteSignBlock,
} from '../../SwapBridge/quoteConfirmation';
import { QuoteEntry } from '../../SwapBridge/QuoteEntry';
import {
  QuoteDetailSheet,
  useQuoteActionRef,
  useQuoteDetailSheet,
} from '../../SwapBridge/QuoteDetailSheet';
import {
  getQuoteStatus,
  getQuoteRisk,
  tokenPriceImpact,
} from '../../SwapBridge/quoteDisplay';
import { MarketClosedTip } from '@/components/Token/MarketClosedTip';
import { storeApiExpSettingData } from '@/hooks/appSettings';
import type { FormAmountMode } from '@/utils/form';
import { FormValuesOnSubmit, createAmountComparer } from '@/utils/form';
import { buildTx as buildBridgeTx } from '@rabby-wallet/rabby-bridge';
import {
  reportBridgeSdkError,
  reportBridgeSdkException,
  shouldStopBridgeBuildRetry,
} from '@/core/bridgeSdkReport';
import { getBridgeToTokenRawAmount } from '../utils/bridgeQuote';
import { useMiniSignerEffectPause } from '@/hooks/useMiniSignerEffectPause';
import {
  hasQuotePollingPauseReason,
  type QuotePollingPauseReasonState,
  updateQuotePollingPauseReason,
} from '@/utils/quotePolling';
import { BridgeActivationDataProbe } from '@/screens/SwapBridge/diagnostics/activation';
import {
  useBridgeRegressionAmount,
  useBridgeRegressionContext,
  useBridgeRegressionQuote,
} from '@/screens/SwapBridge/diagnostics/useBridgeFundedRegression';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

/** Bridge form snapshot for validation during auth */
export interface BridgeFormSnapshot {
  amount: string;
  amountMode?: FormAmountMode;
}

const BOTTOM_BUTTON_HORIZONTAL_PADDING = 20;
const BUILD_BRIDGE_TXS_DEBOUNCE_MS = 500;
// Keep `contentContainerStyle` as a plain object so Android `KeyboardAwareHOC`
// can read `contentContainerStyle.paddingBottom` directly instead of resetting it to 0.
const SCROLL_CONTENT_TOP_PADDING = 0;
const SCROLL_CONTENT_BOTTOM_GAP = 24;
const getStyle = createGetStyles2024(({ colors2024, colors }) => ({
  screen: {
    backgroundColor: colors2024['neutral-bg-1'],
  },
  container: {
    flex: 1,
  },
  cardContainer: {
    position: 'relative',
    flexDirection: 'column',
    gap: 10,
  },
  switchButtonContainer: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    transform: [{ translateX: -18 }, { translateY: -18 }],
  },
  card: { marginHorizontal: 20 },
  buttonContainer: {
    backgroundColor: colors2024['neutral-bg-1'],
    paddingHorizontal: BOTTOM_BUTTON_HORIZONTAL_PADDING,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
  },
  btnTitle: {
    color: colors['neutral-title-2'],
  },
  marketClosedTip: {
    marginHorizontal: 24,
  },
  externalDappTipsWrapper: {
    marginHorizontal: 22,
  },
}));

const EMPTY_BRIDGE_QUOTES: React.ComponentProps<typeof QuoteList>['list'] = [];

const BridgeQuoteListSheet = React.memo(function BridgeQuoteListSheet({
  store,
  buildTxStore,
  quoteDisplayArgs,
  ...props
}: Omit<React.ComponentProps<typeof QuoteList>, 'list' | 'loading'> & {
  store: BridgeQuoteListStore;
  buildTxStore: BridgeBuildTxStore;
  quoteDisplayArgs: QuoteDisplayArgs;
}) {
  const quoteList = useStore(store, state =>
    props.visible ? state.quoteList : EMPTY_BRIDGE_QUOTES,
  );
  const loading = useBridgeSelectedQuoteValueLoading(
    store,
    buildTxStore,
    quoteDisplayArgs,
    props.visible,
  );
  return <QuoteList {...props} loading={loading} list={quoteList} />;
});

const BridgeSwitchBtnWithCountdown = React.memo(
  function BridgeSwitchBtnWithCountdown({
    store,
    enabled,
    ...props
  }: Omit<React.ComponentProps<typeof BridgeSwitchBtn>, 'refreshCountdown'> & {
    store: BridgeQuoteListStore;
    enabled: boolean;
  }) {
    const countdown = useStore(store, state => state.countdown);
    return (
      <BridgeSwitchBtn
        {...props}
        refreshCountdown={enabled ? countdown : null}
      />
    );
  },
);

/**
 * Render-prop scope that subscribes to the fast-changing quote/build stores so
 * the page component itself can stay out of those subscriptions.
 */
function BridgeQuoteStateScope({
  store,
  buildTxStore,
  args,
  includeBestQuote = false,
  children,
}: {
  store: BridgeQuoteListStore;
  buildTxStore: BridgeBuildTxStore;
  args: QuoteDisplayArgs;
  includeBestQuote?: boolean;
  children: (state: {
    quoteLoading: boolean;
    hasQuoteList: boolean;
    isBestQuote: boolean;
  }) => React.ReactNode;
}) {
  const hasQuoteList = useStore(store, selectHasQuoteList);
  const quoteLoading = useBridgeSelectedQuoteValueLoading(
    store,
    buildTxStore,
    args,
  );
  const bestQuoteId = useStore(store, state =>
    includeBestQuote ? state.bestQuoteId : undefined,
  );
  const isBestQuote =
    !!bestQuoteId &&
    !!args.selectedBridgeQuote &&
    bestQuoteId.aggregatorId === args.selectedBridgeQuote.aggregator.id &&
    bestQuoteId.bridgeId === args.selectedBridgeQuote.bridge_id;
  return <>{children({ quoteLoading, hasQuoteList, isBestQuote })}</>;
}

export const BridgeContent = ({
  isForMultipleAddress = false,
  diagnosticActive = false,
  sceneActive = true,
  tabSelected = true,
}: {
  isForMultipleAddress?: boolean;
  diagnosticActive?: boolean;
  sceneActive?: boolean;
  tabSelected?: boolean;
}) => {
  useRenderActivityProbe('bridge.page.render');
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const { styles } = useTheme2024({ getStyle });

  const [twoStepApproveModalVisible, setTwoStepApproveModalVisible] =
    useState(false);

  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });

  // Form values snapshot for validation before auth submission
  const formValuesRef = useRef(
    new FormValuesOnSubmit<BridgeFormSnapshot>({
      comparers: {
        amount: createAmountComparer(),
      },
    }),
  );

  const quoteVisible = useQuoteVisible();

  const setQuoteVisible = useSetQuoteVisible();
  const handleCloseQuoteList = useCallback(() => {
    setQuoteVisible(false);
  }, [setQuoteVisible]);

  useEffect(() => {
    if (tabSelected) {
      return;
    }
    setQuoteVisible(false);
  }, [setQuoteVisible, tabSelected]);
  const regressionContext = useBridgeRegressionContext();

  const {
    fromChain,
    fromToken,
    setFromToken,
    switchFromChain,
    toChain,
    toToken,
    setToToken,
    switchToChain: setToChain,
    switchToken,
    amount,
    handleAmountChange,
    feeRate,
    feeTier,

    inSufficient,

    openQuotesList,
    quoteRequestId,
    quoteListStore,
    setQuotesList,

    selectedBridgeQuote,

    setSelectedBridgeQuote,

    slippage,
    slippageState,
    setSlippage,
    isSlippageHigh,
    isSlippageLow,

    autoSlippage,
    isCustomSlippage,
    setAutoSlippage,
    setIsCustomSlippage,

    clearExpiredTimer,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,

    gasList,
    passGasPrice,
    payTokenIsNativeToken,
    quoteBlockedByClosedMarket,
    amountSlider,
    dragging,
    isQuoteBlockedBySlider,
  } = useBridge({ active: sceneActive, tabSelected });
  const sliderPending = amountSlider.pending;

  const isRegressionBridgePairMatched = useBridgeRegressionAmount(
    regressionContext,
    { amount, fromToken, toToken, handleAmountChange },
    sceneActive,
  );

  const quotePollingPauseReasonsRef = useRef<QuotePollingPauseReasonState>({});
  const setQuotePollingPauseReason = useCallback(
    (reason: string, paused: boolean) => {
      const wasPaused = hasQuotePollingPauseReason(
        quotePollingPauseReasonsRef.current,
      );

      quotePollingPauseReasonsRef.current = updateQuotePollingPauseReason({
        state: quotePollingPauseReasonsRef.current,
        reason,
        paused,
      });

      const isPaused = hasQuotePollingPauseReason(
        quotePollingPauseReasonsRef.current,
      );

      if (wasPaused !== isPaused) {
        setAutoQuoteRefreshPaused(isPaused);
      }
    },
    [setAutoQuoteRefreshPaused],
  );
  const setSlippageOptionsQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      setQuotePollingPauseReason('slippage-options', paused);
    },
    [setQuotePollingPauseReason],
  );
  const setGasSettingsQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      setQuotePollingPauseReason('gas-settings', paused);
    },
    [setQuotePollingPauseReason],
  );
  const setDepositQuoteRefreshPaused = useCallback(
    (paused: boolean) => {
      setQuotePollingPauseReason('gas-account-deposit', paused);
    },
    [setQuotePollingPauseReason],
  );

  useEffect(() => {
    setQuotePollingPauseReason('scene-inactive', !sceneActive);
  }, [sceneActive, setQuotePollingPauseReason]);

  const chains = useMemo(
    () => [toChain, fromChain].filter(e => !!e) as CHAINS_ENUM[],
    [toChain, fromChain],
  );

  const {
    isSupportedChain,
    data: externalDapps,
    openTab: _openTab,
  } = useExternalSwapBridgeDapps(chains, 'bridge', sceneActive);
  const openTab = useMemoizedFn((url: string) => {
    _openTab(url);
  });
  const [externalDappOpen, setExternalDappOpen] = useState(false);

  const showExternalDappTips = useMemo(
    () => !isSupportedChain && !!fromChain && !!toChain,
    [isSupportedChain, fromChain, toChain],
  );

  const refresh = useSetRefreshId();
  const refreshId = useRefreshId();

  const [fetchingBridgeQuote, setFetchingBridgeQuote] = useState(false);

  const gotoBridge = useMemoizedFn(async () => {
    if (
      !isQuoteBlockedBySlider() &&
      !inSufficient &&
      fromToken &&
      toToken &&
      selectedBridgeQuote?.bridge_id &&
      currentAccount?.address
    ) {
      try {
        setReloadTxRefreshPaused(true);
        setFetchingBridgeQuote(true);
        const tx = await pRetry(
          () =>
            buildBridgeTx(
              selectedBridgeQuote.aggregator.id,
              {
                bridgeId: selectedBridgeQuote.bridge_id,
                userAddress: currentAccount?.address,
                fromChainId: fromToken.chain,
                fromTokenId: fromToken.id,
                fromTokenRawAmount: new BigNumber(amount)
                  .times(10 ** fromToken.decimals)
                  .toFixed(0, 1)
                  .toString(),
                toChainId: toToken.chain,
                toTokenId: toToken.id,
                toTokenRawAmount:
                  getBridgeToTokenRawAmount(selectedBridgeQuote),
                slippage: new BigNumber(slippage).div(100).toString(10),
                quoteKey: selectedBridgeQuote.quote_key || {},
                onError: reportBridgeSdkError,
              },
              openapi,
            ).catch(error => {
              reportBridgeSdkException(error);
              if (shouldStopBridgeBuildRetry(error)) {
                throw new AbortError(
                  error instanceof Error ? error : String(error),
                );
              }
              throw error;
            }),
          { retries: 1 },
        );
        // 普通签名也要在交易构建后复查报价。
        if (isQuoteBlockedBySlider()) {
          return;
        }
        const addBridgeTxHistoryObj = {
          address: currentAccount?.address!,
          fromChainId: findChainByServerID(fromToken?.chain || '')?.id || 0,
          toChainId: findChainByServerID(toToken?.chain || '')?.id || 0,
          fromToken: fromToken!,
          toToken: toToken!,
          slippage: new BigNumber(slippage).div(100).toNumber(),
          fromAmount: Number(amount),
          toAmount: Number(selectedBridgeQuote?.to_token_amount || 0),
          dexId: selectedBridgeQuote?.aggregator.id!,
          createdAt: Date.now(),
          status: 'pending' as BridgeTxHistoryItem['status'],
          estimatedDuration: selectedBridgeQuote.duration,
        };
        await bridgeToken(
          {
            approveId: selectedBridgeQuote.approve_contract_id,
            to: tx.to,
            value: tx.value,
            data: tx.data,
            payTokenRawAmount: new BigNumber(amount)
              .times(10 ** fromToken.decimals)
              .toFixed(0, 1)
              .toString(),
            chainId: tx.chainId,
            shouldApprove: !!selectedBridgeQuote.shouldApproveToken,
            shouldTwoStepApprove: !!selectedBridgeQuote.shouldTwoStepApprove,
            gasPrice:
              payTokenIsNativeToken && passGasPrice
                ? gasList?.find(e => e.level === 'normal')?.price
                : undefined,
            payTokenId: fromToken.id,
            payTokenChainServerId: fromToken.chain,
            info: {
              aggregator_id: selectedBridgeQuote.aggregator.id,
              bridge_id: selectedBridgeQuote.bridge_id,
              from_chain_id: fromToken.chain,
              from_token_id: fromToken.id,
              from_token_amount: amount,
              to_chain_id: toToken.chain,
              to_token_id: toToken.id,
              to_token_amount: selectedBridgeQuote.to_token_amount,
              tx: tx,
              rabby_fee: selectedBridgeQuote.rabby_fee.usd_value,
              fee_rate: Number(feeRate),
              slippage: new BigNumber(slippage).div(100).toNumber(),
              duration: selectedBridgeQuote.duration,
              tag: SWAP_BRIDGE_TAG.Bridge,
            },
            account: currentAccount,
          },
          {
            ga: {
              category: 'Bridge',
              source: 'bridge',
              trigger: 'bridge',
            },
          },
          addBridgeTxHistoryObj,
        );
        if (!isQuoteBlockedBySlider()) {
          handleAmountChange('');
        }
      } catch (error) {
        if (isQuoteBlockedBySlider()) {
          return;
        }
        toast.info((error as any)?.message || String(error));
        setQuotesList(pre =>
          pre?.filter(
            item =>
              !(
                item?.aggregator?.id === selectedBridgeQuote?.aggregator?.id &&
                item?.bridge_id === selectedBridgeQuote?.bridge_id
              ),
          ),
        );
        console.log(error);
      } finally {
        setReloadTxRefreshPaused(false);
        if (!isQuoteBlockedBySlider()) {
          refresh(e => e + 1);
        }
        setFetchingBridgeQuote(false);
      }
    }
  });

  const selectedBridgeQuoteBuildKey = useMemo(() => {
    if (!selectedBridgeQuote || !fromToken || !toToken) {
      return '';
    }

    const gasPrice =
      payTokenIsNativeToken && passGasPrice
        ? gasList?.find(e => e.level === 'normal')?.price
        : '';

    return [
      fromToken.chain,
      fromToken.id,
      toToken.chain,
      toToken.id,
      amount,
      feeRate,
      slippageState,
      selectedBridgeQuote.aggregator.id,
      selectedBridgeQuote.bridge_id,
      selectedBridgeQuote.shouldApproveToken ? '1' : '0',
      selectedBridgeQuote.shouldTwoStepApprove ? '1' : '0',
      selectedBridgeQuote.to_token_amount,
      selectedBridgeQuote.approve_contract_id || '',
      selectedBridgeQuote.tx?.to || '',
      selectedBridgeQuote.tx?.value || '',
      selectedBridgeQuote.tx?.data || '',
      JSON.stringify(selectedBridgeQuote.quote_key || {}),
      gasPrice || '',
    ].join('|');
  }, [
    amount,
    feeRate,
    fromToken,
    gasList,
    passGasPrice,
    payTokenIsNativeToken,
    selectedBridgeQuote,
    slippageState,
    toToken,
  ]);
  const quoteRequestIdRef = useRef(quoteRequestId);
  quoteRequestIdRef.current = quoteRequestId;

  const selectedBridgeQuoteBuildKeyRef = useRef(selectedBridgeQuoteBuildKey);

  useEffect(() => {
    selectedBridgeQuoteBuildKeyRef.current = selectedBridgeQuoteBuildKey;
  }, [selectedBridgeQuoteBuildKey]);

  const selectedBridgeQuoteIsManualQuote = !!selectedBridgeQuote?.manualClick;
  const builtBridgeTxsKeyRef = useRef('');
  const prefetchedBridgeTxsKeyRef = useRef('');

  const buildTxs = useMemoizedFn(async (expectedBuildKey?: string) => {
    if (
      !inSufficient &&
      fromToken &&
      toToken &&
      selectedBridgeQuote?.bridge_id &&
      currentAccount?.address
    ) {
      const buildKey =
        expectedBuildKey || selectedBridgeQuoteBuildKeyRef.current;
      const requestId = quoteRequestIdRef.current;
      const buildIsStale = () =>
        isQuoteBlockedBySlider() ||
        requestId !== quoteRequestIdRef.current ||
        (!!expectedBuildKey &&
          buildKey !== selectedBridgeQuoteBuildKeyRef.current);
      if (buildIsStale()) {
        return;
      }

      try {
        const tx = await buildBridgeTx(
          selectedBridgeQuote.aggregator.id,
          {
            bridgeId: selectedBridgeQuote.bridge_id,
            userAddress: currentAccount?.address,
            fromChainId: fromToken.chain,
            fromTokenId: fromToken.id,
            fromTokenRawAmount: new BigNumber(amount)
              .times(10 ** fromToken.decimals)
              .toFixed(0, 1)
              .toString(),
            toChainId: toToken.chain,
            toTokenId: toToken.id,
            toTokenRawAmount: getBridgeToTokenRawAmount(selectedBridgeQuote),
            slippage: new BigNumber(slippage).div(100).toString(10),
            quoteKey: selectedBridgeQuote.quote_key || {},
            onError: reportBridgeSdkError,
          },
          openapi,
        );

        if (buildIsStale()) {
          return;
        }

        const result = await buildBridgeToken(
          {
            approveId: selectedBridgeQuote.approve_contract_id,
            to: tx.to,
            value: tx.value,
            data: tx.data,
            payTokenRawAmount: new BigNumber(amount)
              .times(10 ** fromToken.decimals)
              .toFixed(0, 1)
              .toString(),
            chainId: tx.chainId,
            shouldApprove: !!selectedBridgeQuote.shouldApproveToken,
            shouldTwoStepApprove: !!selectedBridgeQuote.shouldTwoStepApprove,
            gasPrice:
              payTokenIsNativeToken && passGasPrice
                ? gasList?.find(e => e.level === 'normal')?.price
                : undefined,
            payTokenId: fromToken.id,
            payTokenChainServerId: fromToken.chain,
            info: {
              aggregator_id: selectedBridgeQuote.aggregator.id,
              bridge_id: selectedBridgeQuote.bridge_id,
              from_chain_id: fromToken.chain,
              from_token_id: fromToken.id,
              from_token_amount: amount,
              to_chain_id: toToken.chain,
              to_token_id: toToken.id,
              to_token_amount: selectedBridgeQuote.to_token_amount,
              tx: tx,
              rabby_fee: selectedBridgeQuote.rabby_fee.usd_value,
              fee_rate: Number(feeRate),
              slippage: new BigNumber(slippage).div(100).toNumber(),
              duration: selectedBridgeQuote.duration,
              tag: SWAP_BRIDGE_TAG.Bridge,
            },
            account: currentAccount,
          },
          {
            ga: {
              category: 'Bridge',
              source: 'bridge',
              trigger: 'bridge',
            },
          },
        );
        if (buildIsStale()) {
          return;
        }
        builtBridgeTxsKeyRef.current = buildKey;
        return result;
      } catch (error) {
        reportBridgeSdkException(error);
        if (
          isQuoteBlockedBySlider() ||
          buildKey !== selectedBridgeQuoteBuildKeyRef.current ||
          requestId !== quoteRequestIdRef.current
        ) {
          console.debug(error);
          return;
        }
        toast.info((error as any)?.message || String(error));
        setQuotesList(pre =>
          pre?.filter(
            item =>
              !(
                item?.aggregator?.id === selectedBridgeQuote?.aggregator?.id &&
                item?.bridge_id === selectedBridgeQuote?.bridge_id
              ),
          ),
        );
        console.debug(error);
      }
    }
  });

  // Built txs live in a store: `useRequest` state re-rendered the page on every
  // auto pre-exec (loading start/end + data). Only the prefetch effect and the
  // submit path read them now.
  const [buildTxStore] = useState(createBridgeBuildTxStore);
  const buildTxRunIdRef = useRef(0);
  // 跟踪当前页面是否仍挂载且处于激活态，防止退出后迟到的构建结果继续进入签名
  const isActiveRef = useRef(sceneActive);
  isActiveRef.current = sceneActive;
  const clearBuiltTxs = useMemoizedFn(() => {
    buildTxRunIdRef.current += 1;
    const state = buildTxStore.getState();
    if (state.txs !== undefined || state.loading) {
      buildTxStore.setState({ txs: undefined, loading: false });
    }
  });
  const runBuildTxs = useMemoizedFn(async (expectedBuildKey?: string) => {
    const runId = ++buildTxRunIdRef.current;
    if (!buildTxStore.getState().loading) {
      buildTxStore.setState({ loading: true });
    }
    try {
      const result = await buildTxs(expectedBuildKey);
      const isBuildOutdated =
        !isActiveRef.current || runId !== buildTxRunIdRef.current;
      if (isBuildOutdated) {
        return undefined;
      }
      if (result && result.length) {
        buildTxStore.setState({ txs: result });
      }
      return result;
    } finally {
      if (runId === buildTxRunIdRef.current) {
        buildTxStore.setState({ loading: false });
      }
    }
  });

  const runBuildBridgeTxsRef = useRef<
    ReturnType<typeof runBuildTxs> | undefined
  >(undefined);
  const runBuildBridgeTxsKeyRef = useRef('');
  const buildBridgeTxsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const bridgeAutoPreExecRef = useRef({
    requestId: 0,
    earlyBuildKey: '',
    finalBuildKey: '',
    manualBuildKey: '',
  });
  useEffect(() => {
    bridgeAutoPreExecRef.current = {
      requestId: quoteRequestId,
      earlyBuildKey: '',
      finalBuildKey: '',
      manualBuildKey: '',
    };
    builtBridgeTxsKeyRef.current = '';
    prefetchedBridgeTxsKeyRef.current = '';
    clearBuiltTxs();
    runBuildBridgeTxsRef.current = undefined;
    runBuildBridgeTxsKeyRef.current = '';
    if (buildBridgeTxsTimerRef.current) {
      clearTimeout(buildBridgeTxsTimerRef.current);
      buildBridgeTxsTimerRef.current = null;
    }
  }, [clearBuiltTxs, quoteRequestId]);

  const runBuildBridgeTxsForKey = useMemoizedFn((buildKey: string) => {
    const buildPromise = runBuildTxs(buildKey);
    runBuildBridgeTxsRef.current = buildPromise;
    runBuildBridgeTxsKeyRef.current = buildKey;
    buildPromise.finally(() => {
      if (runBuildBridgeTxsRef.current === buildPromise) {
        runBuildBridgeTxsRef.current = undefined;
        runBuildBridgeTxsKeyRef.current = '';
      }
    });
    return buildPromise;
  });

  const canUseMiniTx = isAccountSupportMiniApproval(currentAccount?.type);

  const canShowDirectSubmit = useMemo(
    () =>
      isAccountSupportMiniApproval(currentAccount?.type) &&
      isSupportedChain &&
      !inSufficient,
    [currentAccount?.type, inSufficient, isSupportedChain],
  );

  const bridgeChainServerId = useMemo(
    () =>
      fromToken?.chain ||
      (fromChain ? findChainByEnum(fromChain)?.serverId : undefined),
    [fromChain, fromToken?.chain],
  );

  const miniSignGa = useMemo(
    () => ({
      category: 'Bridge',
      source: 'bridge',
    }),
    [],
  );

  const {
    prefetch: prefetchMiniSigner,
    openDirect,
    close: closeMiniSigner,
    instance,
  } = useMiniSigner({
    account: currentAccount!,
    chainServerId: bridgeChainServerId,
    autoResetGasStoreOnChainChange: true,
  });

  const signatureGuardFlags = useSignatureStoreOf(
    instance,
    selectSignatureGuardFlags,
  );
  const miniSignGasFeeTooHigh = isSignatureGasFeeTooHigh(signatureGuardFlags);
  const canDirectSign = canProcessSignature(signatureGuardFlags);
  const signBlock = useSignatureStoreOf(instance, selectQuoteSignBlock);

  const [miniSignLoading, setMiniSignLoading] = useState(false);
  const shouldPauseMiniSignerEffects =
    useMiniSignerEffectPause(miniSignLoading);

  const directSignBtnRef = useRef<DirectSignBtnMethods>(null);
  const bindDirectSignBtn = useQuoteActionRef(directSignBtnRef);

  const buildFormSnapshot = useCallback(
    (): BridgeFormSnapshot => ({
      amount: amount || '',
      amountMode: amountSlider.percent === 100 ? 'max' : 'exact',
    }),
    [amount, amountSlider.percent],
  );

  const prefetchRunningRef = useRef(false);
  const attemptPrefetchBuiltTxs = useMemoizedFn(() => {
    if (prefetchRunningRef.current) {
      return;
    }
    prefetchRunningRef.current = true;
    try {
      if (!sceneActive) {
        closeMiniSigner();
        return;
      }
      if (shouldPauseMiniSignerEffects()) {
        return;
      }
      if (!canShowDirectSubmit || !currentAccount?.address) {
        closeMiniSigner();
        return;
      }
      const currentTxs = buildTxStore.getState().txs;
      if (!currentTxs?.length) {
        closeMiniSigner({ preserveManualGasMethod: true });
        return;
      }
      const bestQuoteId = quoteListStore.getState().bestQuoteId;
      const selectedBridgeQuoteCanAutoPreExec =
        !!selectedBridgeQuote?.manualClick ||
        (!!bestQuoteId &&
          !!selectedBridgeQuote &&
          bestQuoteId.aggregatorId === selectedBridgeQuote.aggregator.id &&
          bestQuoteId.bridgeId === selectedBridgeQuote.bridge_id);
      const canPrefetchCurrentTxs =
        selectedBridgeQuoteCanAutoPreExec &&
        !!builtBridgeTxsKeyRef.current &&
        builtBridgeTxsKeyRef.current === selectedBridgeQuoteBuildKeyRef.current;
      if (!canPrefetchCurrentTxs) {
        return;
      }
      const prefetchKey = [
        builtBridgeTxsKeyRef.current,
        buildFingerprint(currentTxs || []),
      ].join('|');
      if (prefetchedBridgeTxsKeyRef.current === prefetchKey) {
        return;
      }
      prefetchedBridgeTxsKeyRef.current = prefetchKey;
      prefetchMiniSigner({
        txs: currentTxs,
        ga: miniSignGa,
        checkGasFeeTooHigh: true,
        synGasHeaderInfo: true,
      }).catch(error => {
        if (prefetchedBridgeTxsKeyRef.current === prefetchKey) {
          prefetchedBridgeTxsKeyRef.current = '';
        }
        console.error('bridge mini signer prefetch failed', error);
      });
    } finally {
      prefetchRunningRef.current = false;
    }
  });

  useEffect(() => {
    attemptPrefetchBuiltTxs();
  }, [
    canShowDirectSubmit,
    currentAccount?.address,
    sceneActive,
    selectedBridgeQuoteBuildKey,
    attemptPrefetchBuiltTxs,
  ]);

  useEffect(() => {
    return buildTxStore.subscribe(() => {
      attemptPrefetchBuiltTxs();
    });
  }, [attemptPrefetchBuiltTxs, buildTxStore]);

  useEffect(
    () => () => {
      isActiveRef.current = false;
      closeMiniSigner();
    },
    [closeMiniSigner],
  );

  const handleBridge = useMemoizedFn(async (p?: { ignoreGasFee?: boolean }) => {
    if (storeApiExpSettingData.getShouldBlockSubmitIfFormChangedOnAuth()) {
      const snapshot = formValuesRef.current.getSnapshot();

      if (!snapshot) {
        toast.info(t('page.bridge.formChangedAmount'));
        return;
      }

      // Check if amount changed during authentication
      const comparison = formValuesRef.current.compare({
        amount: amount || '',
      });

      // If amount changed during authentication, close modal and alert user
      if (comparison.isChanged) {
        formValuesRef.current.clear();
        closeMiniSigner();
        Alert.alert(
          t('page.bridge.formChangedTitle') || 'Form Changed',
          t('page.bridge.formChangedAmount'),
          [{ text: t('global.ok') || 'OK' }],
        );
        refresh(e => e + 1);
        builtBridgeTxsKeyRef.current = '';
        prefetchedBridgeTxsKeyRef.current = '';
        runBuildBridgeTxsRef.current = undefined;
        runBuildBridgeTxsKeyRef.current = '';
        clearBuiltTxs();
        return;
      }
    }

    // Clear snapshot after validation
    formValuesRef.current.clear();
    if (isQuoteBlockedBySlider()) {
      return;
    }

    if (canUseMiniTx && canShowDirectSubmit) {
      const submitQuoteRequestId = quoteRequestIdRef.current;
      const currentBuildKey = selectedBridgeQuoteBuildKeyRef.current;
      // 校验页面仍活跃且报价与构建未过期，防止退出或换报价后误签名/回退
      const canContinueDirectBridge = () => {
        const isSceneActive = isActiveRef.current;
        const isQuoteSameRound =
          quoteRequestIdRef.current === submitQuoteRequestId;
        const isBuildKeySame =
          selectedBridgeQuoteBuildKeyRef.current === currentBuildKey;
        return (
          isSceneActive &&
          !isQuoteBlockedBySlider() &&
          isQuoteSameRound &&
          isBuildKeySame
        );
      };
      try {
        if (miniSignLoading) {
          return;
        }
        setReloadTxRefreshPaused(true);
        setMiniSignLoading(true);
        setFetchingBridgeQuote(true);

        clearExpiredTimer();
        if (buildBridgeTxsTimerRef.current) {
          clearTimeout(buildBridgeTxsTimerRef.current);
          buildBridgeTxsTimerRef.current = null;
        }

        const latestBuiltTxs = buildTxStore.getState().txs;
        const canReuseCurrentTxs =
          !!currentBuildKey &&
          builtBridgeTxsKeyRef.current === currentBuildKey &&
          !!latestBuiltTxs?.length;
        let currentTxs = canReuseCurrentTxs ? latestBuiltTxs : undefined;
        if (!currentTxs?.length && currentBuildKey) {
          const reusableBuildPromise =
            runBuildBridgeTxsKeyRef.current === currentBuildKey
              ? runBuildBridgeTxsRef.current
              : undefined;
          const buildPromise =
            reusableBuildPromise || runBuildBridgeTxsForKey(currentBuildKey);
          const res = await buildPromise;
          if (res?.length) {
            currentTxs = res;
          }
        }

        if (!canContinueDirectBridge()) {
          return;
        }
        if (!currentTxs?.length) {
          toast.info('please retry');
          throw new Error('no txs');
        }

        const res = await openDirect(
          {
            txs: currentTxs,
            ga: miniSignGa,
            checkGasFeeTooHigh: true,
            ignoreGasFeeTooHigh: p?.ignoreGasFee || false,
          },
          canContinueDirectBridge,
        );
        const txHash = last(res) || '';

        if (txHash) {
          await transactionHistoryServiceApi.addBridgeTxHistory({
            address: currentAccount?.address!,
            fromChainId: findChainByServerID(fromToken?.chain || '')?.id || 0,
            toChainId: findChainByServerID(toToken?.chain || '')?.id || 0,
            fromToken: fromToken!,
            toToken: toToken!,
            slippage: new BigNumber(slippage).div(100).toNumber(),
            fromAmount: Number(amount),
            dexId: selectedBridgeQuote?.aggregator.id!,
            toAmount: Number(selectedBridgeQuote?.to_token_amount || 0),
            status: 'pending',
            hash: txHash,
            createdAt: Date.now(),
            estimatedDuration: selectedBridgeQuote?.duration || 0,
          });
          invalidateLatestBridgeHistoryCache(currentAccount?.address);
        }

        builtBridgeTxsKeyRef.current = '';
        prefetchedBridgeTxsKeyRef.current = '';
        clearBuiltTxs();
        if (!isQuoteBlockedBySlider()) {
          handleAmountChange('');
        }
      } catch (error: any) {
        console.log('bridge mini sign error', error);
        const isSceneInactive = !isActiveRef.current;
        if (isSceneInactive) {
          return;
        }
        if (error === MINI_SIGN_ERROR.USER_CANCELLED) {
          refresh(e => e + 1);
          builtBridgeTxsKeyRef.current = '';
          prefetchedBridgeTxsKeyRef.current = '';
          clearBuiltTxs();
        } else if (
          [
            MINI_SIGN_ERROR.GAS_FEE_TOO_HIGH,
            MINI_SIGN_ERROR.CANT_PROCESS,
          ].includes(error)
        ) {
          setTimeout(() => {
            refresh(e => e + 1);
          }, 10 * 1000);
        } else if (canContinueDirectBridge()) {
          await gotoBridge();
        }
      } finally {
        setReloadTxRefreshPaused(false);
        setMiniSignLoading(false);
        setFetchingBridgeQuote(false);
      }
      return;
    }

    gotoBridge();
  });

  const amountAvailable = useMemo(() => Number(amount) > 0, [amount]);

  const quoteDisplayArgs = useMemo<QuoteDisplayArgs>(
    () => ({
      sliderPending,
      fromToken,
      toToken,
      amount,
      selectedBridgeQuote,
      canUseMiniTx,
      inSufficient,
    }),
    [
      sliderPending,
      fromToken,
      toToken,
      amount,
      selectedBridgeQuote,
      canUseMiniTx,
      inSufficient,
    ],
  );
  const noQuoteEnabled =
    !quoteBlockedByClosedMarket &&
    !!fromToken &&
    !!toToken &&
    Number(amount) > 0;
  const showStickyInfo = !!fromToken && !!toToken;
  const hideBridgeProgress = amountAvailable || !!selectedBridgeQuote;
  const showClosedMarketTip =
    (!!fromToken || !!toToken) && quoteBlockedByClosedMarket;

  const btnDisabled =
    inSufficient ||
    !fromToken ||
    !toToken ||
    !amountAvailable ||
    !selectedBridgeQuote;

  useBridgeRegressionQuote(regressionContext, {
    amount,
    amountAvailable,
    fromToken,
    isRegressionBridgePairMatched,
    quoteListStore,
    sceneActive,
    selectedBridgeQuote,
    toToken,
  });

  const clearBuildTimer = useMemoizedFn(() => {
    if (buildBridgeTxsTimerRef.current) {
      clearTimeout(buildBridgeTxsTimerRef.current);
      buildBridgeTxsTimerRef.current = null;
    }
  });

  const scheduleAutoPreExec = useMemoizedFn(() => {
    clearBuildTimer();
    if (!sceneActive || shouldPauseMiniSignerEffects()) {
      return;
    }

    const state = quoteListStore.getState();
    const requestFinished =
      !sliderPending && !state.pending && !state.quoteLoading;
    const hasQuoteList = state.quoteList.length > 0;
    const bestQuoteId = state.bestQuoteId;
    const selectedBridgeQuoteCanAutoPreExec =
      selectedBridgeQuoteIsManualQuote ||
      (!!bestQuoteId &&
        !!selectedBridgeQuote &&
        bestQuoteId.aggregatorId === selectedBridgeQuote.aggregator.id &&
        bestQuoteId.bridgeId === selectedBridgeQuote.bridge_id);

    if (
      !canUseMiniTx ||
      !canShowDirectSubmit ||
      !amountAvailable ||
      quoteBlockedByClosedMarket ||
      !hasQuoteList ||
      !selectedBridgeQuoteBuildKey ||
      !selectedBridgeQuoteCanAutoPreExec
    ) {
      return;
    }

    const tracker = bridgeAutoPreExecRef.current;
    if (tracker.requestId !== quoteRequestId) {
      tracker.requestId = quoteRequestId;
      tracker.earlyBuildKey = '';
      tracker.finalBuildKey = '';
      tracker.manualBuildKey = '';
    }

    const phase = requestFinished ? 'final' : 'early';
    if (selectedBridgeQuoteIsManualQuote) {
      if (tracker.manualBuildKey === selectedBridgeQuoteBuildKey) {
        return;
      }
    } else {
      if (!requestFinished && tracker.earlyBuildKey) {
        return;
      }
      if (requestFinished) {
        if (
          tracker.finalBuildKey === selectedBridgeQuoteBuildKey ||
          tracker.earlyBuildKey === selectedBridgeQuoteBuildKey
        ) {
          tracker.finalBuildKey = selectedBridgeQuoteBuildKey;
          return;
        }
      }
    }

    builtBridgeTxsKeyRef.current = '';
    prefetchedBridgeTxsKeyRef.current = '';
    clearBuiltTxs();
    runBuildBridgeTxsRef.current = undefined;
    runBuildBridgeTxsKeyRef.current = '';

    const scheduledBuildKey = selectedBridgeQuoteBuildKey;
    const scheduledQuoteRequestId = quoteRequestId;
    const scheduledIsManualQuote = selectedBridgeQuoteIsManualQuote;
    const scheduledAggregatorId = selectedBridgeQuote?.aggregator.id;
    const scheduledBridgeId = selectedBridgeQuote?.bridge_id;
    buildBridgeTxsTimerRef.current = setTimeout(() => {
      buildBridgeTxsTimerRef.current = null;
      const latestState = quoteListStore.getState();
      const latestRequestFinished =
        !sliderPending && !latestState.pending && !latestState.quoteLoading;
      const latestTracker = bridgeAutoPreExecRef.current;
      const latestBestQuoteId = latestState.bestQuoteId;
      const latestCanAutoPreExec =
        scheduledIsManualQuote ||
        (!!latestBestQuoteId &&
          latestBestQuoteId.aggregatorId === scheduledAggregatorId &&
          latestBestQuoteId.bridgeId === scheduledBridgeId);
      if (
        !latestCanAutoPreExec ||
        quoteRequestIdRef.current !== scheduledQuoteRequestId ||
        latestTracker.requestId !== scheduledQuoteRequestId ||
        selectedBridgeQuoteBuildKeyRef.current !== scheduledBuildKey
      ) {
        return;
      }

      if (scheduledIsManualQuote) {
        if (latestTracker.manualBuildKey === scheduledBuildKey) {
          return;
        }
        latestTracker.manualBuildKey = scheduledBuildKey;
      } else if (phase === 'early' && !latestRequestFinished) {
        if (latestTracker.earlyBuildKey) {
          return;
        }
        latestTracker.earlyBuildKey = scheduledBuildKey;
      } else {
        if (
          !latestRequestFinished ||
          latestTracker.finalBuildKey === scheduledBuildKey ||
          (phase === 'early' &&
            latestTracker.earlyBuildKey === scheduledBuildKey)
        ) {
          if (
            latestRequestFinished &&
            latestTracker.earlyBuildKey === scheduledBuildKey
          ) {
            latestTracker.finalBuildKey = scheduledBuildKey;
          }
          return;
        }
        latestTracker.finalBuildKey = scheduledBuildKey;
      }

      runBuildBridgeTxsForKey(scheduledBuildKey);
    }, BUILD_BRIDGE_TXS_DEBOUNCE_MS);
  });

  useEffect(() => {
    scheduleAutoPreExec();
    return clearBuildTimer;
  }, [
    amountAvailable,
    canShowDirectSubmit,
    canUseMiniTx,
    quoteBlockedByClosedMarket,
    quoteRequestId,
    selectedBridgeQuoteBuildKey,
    selectedBridgeQuoteIsManualQuote,
    sliderPending,
    sceneActive,
    scheduleAutoPreExec,
    clearBuildTimer,
  ]);

  // The final build phase starts when the request settles, which no longer
  // re-renders the page.
  const wasQuoteRequestBusyRef = useRef(
    quoteListStore.getState().quoteLoading || quoteListStore.getState().pending,
  );
  useEffect(() => {
    return quoteListStore.subscribe(state => {
      const busy = state.quoteLoading || state.pending;
      if (wasQuoteRequestBusyRef.current && !busy) {
        scheduleAutoPreExec();
      }
      wasQuoteRequestBusyRef.current = busy;
    });
  }, [scheduleAutoPreExec, quoteListStore]);

  const btnText = useMemo(() => {
    if (showExternalDappTips) {
      return t('component.externalSwapBrideDappPopup.bridgeOnDapp');
    }
    if (btnDisabled) {
      return t('page.bridge.title');
    }

    if (selectedBridgeQuote?.shouldApproveToken) {
      return t('page.bridge.approve-and-bridge');
    }
    return t('page.bridge.title');
  }, [
    showExternalDappTips,
    btnDisabled,
    selectedBridgeQuote?.shouldApproveToken,
    t,
  ]);

  const switchFeePopup = useSetSettingVisible();

  useEffect(() => {
    const clearFeePopups = () => {
      switchFeePopup(prev =>
        prev.visible || prev.compareVisible || prev.feeTier
          ? { visible: false, compareVisible: false }
          : prev,
      );
    };
    if (!sceneActive) {
      clearFeePopups();
    }
    return clearFeePopups;
  }, [sceneActive, switchFeePopup]);

  const openFeePopup = useCallback(() => {
    switchFeePopup({
      visible: feeTier !== 'default',
      compareVisible: feeTier === 'default',
      feeTier,
    });
  }, [switchFeePopup, feeTier]);

  const { switchAccountOnSelectedToken } =
    useSwitchSceneAccountOnSelectedTokenWithOwner('MakeTransactionAbout');
  const handleFromTokenChange = useMemoizedFn(
    (token: TokenItem | TokenItemMaybeWithOwner) => {
      const chainItem = findChainByServerID(token.chain);
      const normalSetChainToken = () => {
        if (chainItem?.enum !== fromChain) {
          switchFromChain(chainItem?.enum || CHAINS_ENUM.ETH);
        }
        handleAmountChange('');
        setFromToken(token, token.amount ? currentAccount?.address : undefined);
      };

      if (!isForMultipleAddress) {
        normalSetChainToken();
        return;
      }

      switchAccountOnSelectedToken({
        token,
        currentAccount,
      });
      normalSetChainToken();
    },
  );
  const handleBridgeAmountChange = useMemoizedFn((value: string) => {
    if (directSignBtnRef.current?.isAuthInProgress()) {
      return;
    }
    handleAmountChange(value);
  });
  const handleToTokenChange = useMemoizedFn((token: TokenItem) => {
    setToToken(token);
  });
  const handleFromChainChange = useMemoizedFn((chain: CHAINS_ENUM) => {
    switchFromChain(chain);
  });
  const handleToChainChange = useMemoizedFn((chain: CHAINS_ENUM) => {
    setToChain(chain);
  });

  const impact = useMemo(
    () =>
      tokenPriceImpact(
        fromToken,
        toToken,
        amount,
        selectedBridgeQuote?.to_token_amount,
      ),
    [fromToken, toToken, amount, selectedBridgeQuote?.to_token_amount],
  );
  const showLoss = !!impact?.showLoss;

  const showRiskTips =
    isSlippageHigh || isSlippageLow || showLoss || miniSignGasFeeTooHigh;
  const footerTipContent =
    !isSupportedChain && externalDapps.length < 1
      ? t('component.externalSwapBrideDappPopup.noDapps')
      : undefined;
  const showRiskConfirm = showRiskTips && !btnDisabled && !miniSignLoading;
  const [riskChecked, setRiskChecked] = useState(false);
  const riskConfirmKey = useMemo(
    () =>
      [
        showRiskConfirm,
        fromToken?.chain,
        fromToken?.id,
        toToken?.chain,
        toToken?.id,
        amount,
        selectedBridgeQuote?.aggregator.id,
        selectedBridgeQuote?.bridge_id,
        selectedBridgeQuote?.to_token_amount,
        isSlippageHigh,
        isSlippageLow,
        showLoss,
        miniSignGasFeeTooHigh,
      ].join('|'),
    [
      showRiskConfirm,
      fromToken?.chain,
      fromToken?.id,
      toToken?.chain,
      toToken?.id,
      amount,
      selectedBridgeQuote?.aggregator.id,
      selectedBridgeQuote?.bridge_id,
      selectedBridgeQuote?.to_token_amount,
      isSlippageHigh,
      isSlippageLow,
      showLoss,
      miniSignGasFeeTooHigh,
    ],
  );
  useEffect(() => {
    setRiskChecked(false);
  }, [riskConfirmKey]);

  const handleConfirm = () => {
    if (showExternalDappTips && externalDapps.length > 0) {
      setExternalDappOpen(true);
      return;
    }

    if (fetchingBridgeQuote) {
      return;
    }
    if (!selectedBridgeQuote) {
      refresh(e => e + 1);

      return;
    }
    if (selectedBridgeQuote?.shouldTwoStepApprove) {
      setTwoStepApproveModalVisible(true);
      return;
    }
    handleBridge({ ignoreGasFee: riskChecked });
  };

  const sliderDisabled =
    !currentAccount?.address ||
    !fromChain ||
    !fromToken?.id ||
    fetchingBridgeQuote ||
    miniSignLoading;
  const sliderInput = useAmountSliderInput(
    amountSlider,
    sliderDisabled,
    () => !directSignBtnRef.current?.isAuthInProgress(),
  );
  const handleSlippageChange = useCallback(
    (nextSlippage: string) => {
      setSlippage(nextSlippage);
    },
    [setSlippage],
  );

  const detailTitle = t('page.swap.priceDetail');
  const details = useQuoteDetailSheet(
    sceneActive &&
      showStickyInfo &&
      isSupportedChain &&
      !showClosedMarketTip &&
      !inSufficient &&
      amountAvailable,
    setRiskChecked,
  );

  const deriveBridgeQuoteUiState = ({
    quoteLoading,
    hasQuoteList,
  }: {
    quoteLoading: boolean;
    hasQuoteList: boolean;
  }) => {
    const noQuote = noQuoteEnabled && !quoteLoading && !hasQuoteList;
    const submitDisabled = btnDisabled || quoteLoading || !hasQuoteList;
    const showRiskConfirmNow =
      showRiskTips && !submitDisabled && !miniSignLoading;
    const riskConfirmDisabledNow = showRiskConfirmNow && !riskChecked;
    const quoteStatus = getQuoteStatus({
      hasAmount:
        amountAvailable &&
        !!fromToken &&
        !!toToken &&
        isSupportedChain &&
        !showClosedMarketTip &&
        !fetchingBridgeQuote &&
        !miniSignLoading,
      loading: quoteLoading || sliderPending,
      insufficient: inSufficient,
      noQuote,
      ready: !submitDisabled,
    });
    const confirmDisabled = canShowDirectSubmit
      ? submitDisabled ||
        !canDirectSign ||
        miniSignLoading ||
        riskConfirmDisabledNow
      : !isSupportedChain && externalDapps.length > 0
      ? riskConfirmDisabledNow
      : submitDisabled || riskConfirmDisabledNow;
    const submitting = canShowDirectSubmit
      ? miniSignLoading
      : fetchingBridgeQuote;
    const confirmReason = getQuoteConfirmReason({
      disabled: confirmDisabled,
      submitting,
      noDapps: !isSupportedChain && !externalDapps.length,
      marketClosed: showClosedMarketTip,
      hasTokens: !!fromToken && !!toToken,
      hasAmount: amountAvailable,
      insufficient: inSufficient,
      status: quoteStatus,
      hasQuote: !!selectedBridgeQuote && hasQuoteList,
      signBlock: canShowDirectSubmit ? signBlock : undefined,
    });
    const risk = showRiskConfirmNow
      ? getQuoteRisk({
          showLoss,
          gasFeeTooHigh: miniSignGasFeeTooHigh,
          isSlippageLow,
          isSlippageHigh,
        })
      : undefined;
    const buttonTitle = showExternalDappTips
      ? btnText
      : submitDisabled
      ? t('page.bridge.title')
      : btnText;

    return {
      noQuote,
      submitDisabled,
      showRiskConfirmNow,
      quoteStatus,
      confirmDisabled,
      confirmReason,
      risk,
      buttonTitle,
    };
  };

  const renderStickyInfo = ({
    quoteLoading,
    isBestQuote,
    confirmReason,
    risk,
  }: {
    quoteLoading: boolean;
    isBestQuote: boolean;
    confirmReason: ReturnType<typeof getQuoteConfirmReason>;
    risk: ReturnType<typeof getQuoteRisk>;
  }) =>
    showStickyInfo ? (
      <BridgeShowMore
        insufficient={inSufficient}
        duration={selectedBridgeQuote?.duration}
        supportDirectSign={canShowDirectSubmit}
        confirmReason={confirmReason}
        openFeePopup={openFeePopup}
        sourceName={selectedBridgeQuote?.aggregator.name || ''}
        sourceLogo={selectedBridgeQuote?.aggregator.logo_url || ''}
        slippage={slippageState}
        displaySlippage={slippage}
        onSlippageChange={handleSlippageChange}
        fromToken={fromToken}
        impact={impact}
        visible={details.visible}
        risk={risk}
        openQuotesList={openQuotesList}
        quoteLoading={quoteLoading}
        autoSlippage={autoSlippage}
        isCustomSlippage={isCustomSlippage}
        setAutoSlippage={setAutoSlippage}
        setIsCustomSlippage={setIsCustomSlippage}
        type="bridge"
        isRabbyFeeFree={feeRate === SWAP_FEE_RATE.FREE}
        isRabbyFeeHalf={feeRate === SWAP_FEE_RATE.HALF}
        isBestQuote={isBestQuote}
        onDepositPopupVisibleChange={setDepositQuoteRefreshPaused}
        onSlippageOptionsOpenChange={setSlippageOptionsQuoteRefreshPaused}
        onGasSettingsOpenChange={setGasSettingsQuoteRefreshPaused}
      />
    ) : null;

  const footerBottomOffset = getBottomButtonBottomOffset(bottom);
  // Reserve the actual button height in the page scroll view.
  const [footerHeight, setFooterHeight] = useState(0);
  const handleFooterLayout = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = Math.ceil(event.nativeEvent.layout.height);
    setFooterHeight(prev => (prev === nextHeight ? prev : nextHeight));
  }, []);
  const footerReserveFallback =
    BOTTOM_BUTTON_TOP_OFFSET + BOTTOM_BUTTON_SINGLE_HEIGHT + footerBottomOffset;
  const footerReserveHeight = footerHeight || footerReserveFallback;
  const accessoryInset = useKeyboardAccessoryInset();
  useBlurKeyboardAccessoryOnRouteBlur();

  return (
    <SignatureInstanceProvider instance={instance}>
      <NormalScreenContainer overwriteStyle={styles.screen}>
        {diagnosticActive ? (
          <BridgeActivationDataProbe
            currentAddress={currentAccount?.address}
            fromChainReady={Boolean(fromChain)}
            fromTokenChain={fromToken?.chain}
            fromTokenId={fromToken?.id}
            toChainReady={Boolean(toChain)}
            toTokenChain={toToken?.chain}
            toTokenId={toToken?.id}
          />
        ) : null}
        <KeyboardAwareScrollView
          style={[
            styles.container,
            {
              marginBottom: footerReserveHeight,
            },
          ]}
          contentContainerStyle={{
            paddingTop: SCROLL_CONTENT_TOP_PADDING,
            paddingBottom: SCROLL_CONTENT_BOTTOM_GAP + accessoryInset,
          }}
          enableOnAndroid
          scrollEnabled={!dragging}
          extraHeight={200}
          keyboardOpeningTime={0}>
          <View style={styles.card}>
            <View style={styles.cardContainer}>
              <BridgeToken
                type="from"
                sceneActive={sceneActive}
                slider={sliderInput}
                disabled={!isSupportedChain}
                account={currentAccount}
                inSufficient={inSufficient}
                chain={fromChain}
                token={fromToken}
                onChangeToken={handleFromTokenChange}
                onChangeChain={handleFromChainChange}
                value={amount}
                onInputChange={handleBridgeAmountChange}
              />
              <BridgeQuoteStateScope
                store={quoteListStore}
                buildTxStore={buildTxStore}
                args={quoteDisplayArgs}>
                {({ quoteLoading, hasQuoteList }) => (
                  <>
                    <BridgeToken
                      type="to"
                      account={currentAccount}
                      chain={toChain}
                      token={toToken}
                      onChangeToken={handleToTokenChange}
                      onChangeChain={handleToChainChange}
                      fromChainId={
                        fromToken?.chain || findChainByEnum(fromChain)?.serverId
                      }
                      fromTokenId={fromToken?.id}
                      valueLoading={quoteLoading}
                      value={
                        quoteLoading
                          ? undefined
                          : selectedBridgeQuote?.to_token_amount
                      }
                      noQuote={noQuoteEnabled && !quoteLoading && !hasQuoteList}
                    />
                    <BridgeSwitchBtnWithCountdown
                      store={quoteListStore}
                      enabled={sceneActive && !!selectedBridgeQuote}
                      style={styles.switchButtonContainer}
                      onPress={switchToken}
                      loading={quoteLoading}
                    />
                  </>
                )}
              </BridgeQuoteStateScope>
            </View>
          </View>

          {!isSupportedChain && fromChain && toChain ? (
            <View style={styles.externalDappTipsWrapper}>
              <ExternalSwapBridgeDappTips
                dappsAvailable={externalDapps?.length > 0}
              />
              <SwapBridgeDappPopup
                visible={externalDappOpen}
                onClose={() => {
                  setExternalDappOpen(false);
                }}
                dappList={externalDapps}
                openTab={openTab}
              />
            </View>
          ) : null}

          <BridgePendingTxItem
            userAddress={currentAccount?.address || ''}
            enabled={sceneActive}
            hidden={hideBridgeProgress}>
            {card => (
              <>
                {showClosedMarketTip ? (
                  <MarketClosedTip style={styles.marketClosedTip} />
                ) : (
                  <BridgeQuoteStateScope
                    store={quoteListStore}
                    buildTxStore={buildTxStore}
                    args={quoteDisplayArgs}>
                    {({ quoteLoading, hasQuoteList }) => {
                      const { quoteStatus, confirmReason, risk } =
                        deriveBridgeQuoteUiState({
                          quoteLoading,
                          hasQuoteList,
                        });
                      return !card || !!confirmReason ? (
                        <View style={styles.card}>
                          <QuoteEntry
                            status={quoteStatus}
                            confirmReason={confirmReason}
                            title={detailTitle}
                            risk={risk}
                            impact={impact?.displayDiff}
                            slippage={slippage}
                            onOpen={details.open}
                            onRetry={() => refresh(e => e + 1)}
                          />
                        </View>
                      ) : null;
                    }}
                  </BridgeQuoteStateScope>
                )}
                {card}
              </>
            )}
          </BridgePendingTxItem>
        </KeyboardAwareScrollView>
        <KeyboardAccessoryOverlay />
        <BridgeQuoteStateScope
          store={quoteListStore}
          buildTxStore={buildTxStore}
          args={quoteDisplayArgs}
          includeBestQuote>
          {({ quoteLoading, hasQuoteList, isBestQuote }) => {
            const {
              showRiskConfirmNow,
              quoteStatus,
              confirmDisabled,
              confirmReason,
              risk,
              buttonTitle,
            } = deriveBridgeQuoteUiState({
              quoteLoading,
              hasQuoteList,
            });
            return (
              <QuoteDetailSheet
                sheet={details}
                title={detailTitle}
                footerHeight={footerReserveHeight}
                confirmReason={confirmReason}
                showRisk={showRiskConfirmNow}
                checked={riskChecked}
                onToggle={() => setRiskChecked(checked => !checked)}
                renderFooter={({ inSheet, active }) => (
                  <View
                    style={[
                      styles.buttonContainer,
                      {
                        paddingBottom: footerBottomOffset,
                      },
                    ]}
                    onLayout={inSheet ? undefined : handleFooterLayout}>
                    <Tip
                      noPressable={!footerTipContent}
                      isVisible={footerTipContent ? undefined : false}
                      content={footerTipContent}>
                      <View>
                        {showRiskConfirmNow &&
                        quoteStatus === 'ready' &&
                        !inSheet ? (
                          <Button
                            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                            title={t('global.confirm')}
                            onPress={details.open}
                          />
                        ) : canShowDirectSubmit ? (
                          <DirectSignBtn
                            ref={active ? bindDirectSignBtn : undefined}
                            key={`${selectedBridgeQuote?.aggregator.id}-${selectedBridgeQuote?.bridge?.id}-${refreshId}`}
                            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                            authTitle={t('page.whitelist.confirmPassword')}
                            title={t('global.confirm')}
                            loadingType="circle"
                            onFinished={() =>
                              handleBridge({ ignoreGasFee: riskChecked })
                            }
                            disabled={confirmDisabled}
                            type={'primary'}
                            syncUnlockTime
                            onBeforeAuth={() => {
                              clearExpiredTimer();
                              formValuesRef.current.save(buildFormSnapshot());
                            }}
                            onCancel={() => {
                              formValuesRef.current.clear();
                              refresh(e => e + 1);
                            }}
                            onAuthModalDismiss={() => {
                              formValuesRef.current.clear();
                            }}
                            account={currentAccount}
                            showHardWalletProcess
                            loading={miniSignLoading}
                            showTextOnLoading
                          />
                        ) : (
                          <Button
                            height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                            onPress={handleConfirm}
                            title={buttonTitle}
                            titleStyle={styles.btnTitle}
                            loading={fetchingBridgeQuote}
                            disabled={confirmDisabled}
                          />
                        )}
                      </View>
                    </Tip>
                  </View>
                )}>
                {renderStickyInfo({
                  quoteLoading,
                  isBestQuote,
                  confirmReason,
                  risk,
                })}
              </QuoteDetailSheet>
            );
          }}
        </BridgeQuoteStateScope>

        <TwpStepApproveModal
          open={twoStepApproveModalVisible}
          onCancel={() => {
            setTwoStepApproveModalVisible(false);
          }}
          onConfirm={() => handleBridge({ ignoreGasFee: riskChecked })}
        />

        {fromToken && toToken && Number(amount) > 0 ? (
          <BridgeQuoteListSheet
            store={quoteListStore}
            buildTxStore={buildTxStore}
            quoteDisplayArgs={quoteDisplayArgs}
            visible={quoteVisible}
            onClose={handleCloseQuoteList}
            userAddress={currentAccount?.address || ''}
            payToken={fromToken}
            payAmount={amount}
            receiveToken={toToken}
            inSufficient={inSufficient}
            setSelectedBridgeQuote={setSelectedBridgeQuote}
            currentSelectedQuote={selectedBridgeQuote}
          />
        ) : null}
      </NormalScreenContainer>
    </SignatureInstanceProvider>
  );
};
