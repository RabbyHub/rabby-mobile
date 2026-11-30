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
import {
  getBridgeQuoteListLength,
  useBridgeQuoteList,
} from '../state/bridgeQuoteListStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openapi } from '@/core/request';
import pRetry, { AbortError } from 'p-retry';
import { bridgeToken, buildBridgeToken } from '../hooks/bridge';
import { toast } from '@/components2024/Toast';
import { useMemoizedFn, useRequest } from 'ahooks';
import { useRoute } from '@react-navigation/native';
import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';
import BridgeToken from './BridgeToken';
import { BridgeAmountCard } from './BridgeAmountCard';
import BridgeSwitchBtn from './BridgeSwitchBtn';
import { findChainByEnum, findChainByServerID } from '@/utils/chain';
import BridgeShowMore from './BridgeShowMore';
import { tokenPriceImpact, useBridge } from '../hooks/token';
import { SWAP_FEE_RATE } from '@/screens/Swap/hooks/fee';
import { Button } from '@/components2024/Button';
import { SignRiskWarning } from '@/components/SignRiskWarning';

import {
  type TokenItemMaybeWithOwner,
  useSwitchSceneAccountOnSelectedTokenWithOwner,
} from '@/databases/hooks/token';
import { CHAINS_ENUM } from '@debank/common';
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
import { BridgeSlippage } from './BridgeSlippage';
import { Text } from '@/components/Typography';
import { MarketClosedTip } from '@/components/Token/MarketClosedTip';
import { storeApiExpSettingData } from '@/hooks/appSettings';
import type { FormAmountMode } from '@/utils/form';
import { FormValuesOnSubmit, createAmountComparer } from '@/utils/form';
import { tokenAmountBn } from '@/screens/Swap/utils';
import { buildTx as buildBridgeTx } from '@rabby-wallet/rabby-bridge';
import {
  reportBridgeSdkError,
  reportBridgeSdkException,
  shouldStopBridgeBuildRetry,
} from '@/core/bridgeSdkReport';
import { getBridgeToTokenRawAmount } from '../utils/bridgeQuote';
import { bumpQuoteTransition } from '../state/quoteTransitionControl';
import {
  BRIDGE_APPROVAL_MOCK_AMOUNT,
  BRIDGE_APPROVAL_MOCK_AUTOOPEN_DELAY_MS,
  BRIDGE_APPROVAL_MOCK_AUTOFILL_DELAY_MS,
  BRIDGE_MOCK_SWITCHES,
} from '../utils/bridgeApprovalMock';
import { useMiniSignerEffectPause } from '@/hooks/useMiniSignerEffectPause';
import {
  hasQuotePollingPauseReason,
  type QuotePollingPauseReasonState,
  updateQuotePollingPauseReason,
} from '@/utils/quotePolling';
import {
  ensureFeatureActivation,
  markFeatureActivation,
} from '@/core/utils/featureActivationDiagnostics';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
  RootNames,
} from '@/constant/layout';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import {
  BridgePendingTransactionsController,
  type BridgePendingTransactionsControllerRef,
} from './BridgePendingTransactionsController';

/** Bridge form snapshot for validation during auth */
export interface BridgeFormSnapshot {
  amount: string;
  amountMode?: FormAmountMode;
}

function BridgeActivationDataProbe({
  currentAddress,
  fromChainReady,
  fromTokenChain,
  fromTokenId,
  toChainReady,
  toTokenChain,
  toTokenId,
}: {
  currentAddress?: string;
  fromChainReady: boolean;
  fromTokenChain?: string;
  fromTokenId?: string;
  toChainReady: boolean;
  toTokenChain?: string;
  toTokenId?: string;
}) {
  useEffect(() => {
    if (
      !currentAddress ||
      !fromChainReady ||
      !fromTokenId ||
      !toChainReady ||
      !toTokenId
    ) {
      return;
    }

    const cycleId = ensureFeatureActivation('bridge', 'bridge_data_probe');
    markFeatureActivation('bridge', 'data-ready', {
      cycleId,
      reason: 'bridge_token_pair_ready',
      detail: `${fromTokenChain}:${fromTokenId}->${toTokenChain}:${toTokenId}`,
    });
  }, [
    currentAddress,
    fromChainReady,
    fromTokenChain,
    fromTokenId,
    toChainReady,
    toTokenChain,
    toTokenId,
  ]);

  return null;
}

const BOTTOM_BUTTON_HORIZONTAL_PADDING = 20;
const SIGN_RISK_WARNING_RESERVE_HEIGHT = 26;
const BUILD_BRIDGE_TXS_DEBOUNCE_MS = 500;
const DEFAULT_REGRESSION_TARGET_USD = '0.1';
const DEFAULT_REGRESSION_MAX_TOTAL_USD = '1';

function readRegressionUsdParam(value: string | undefined, fallback: string) {
  const parsed = new BigNumber(value || fallback);
  if (!parsed.isFinite() || !parsed.gt(0)) {
    return new BigNumber(fallback);
  }
  return parsed;
}

function isSameAmountValue(left: string | number, right: BigNumber) {
  return new BigNumber(left || 0).eq(right);
}

function normalizeRegressionTokenId(tokenId?: string | null) {
  return (tokenId || '').toLowerCase();
}

function isSameRegressionTokenId(left?: string | null, right?: string | null) {
  return (
    !!left &&
    !!right &&
    normalizeRegressionTokenId(left) === normalizeRegressionTokenId(right)
  );
}

const getStyle = createGetStyles2024(({ colors2024, colors }) => ({
  screen: {
    backgroundColor: colors2024['neutral-bg-1'],
  },
  container: {
    flex: 1,
    paddingTop: 16,
  },
  noRecoomedTokenText: {
    fontSize: 14,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['red-default'],
    fontWeight: '500',
    marginHorizontal: 24,
  },
  cardContainer: {
    position: 'relative',
    flexDirection: 'column',
    // marginHorizontal: 20,
    gap: 8,
    marginBottom: -8,
    // width: '100%',
    // flex: 1,
  },
  switchButtonContainer: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    transform: [{ translateX: -18 }, { translateY: -18 }],
  },
  switchButton: {
    padding: 10,
    backgroundColor: '#007bff',
    borderRadius: 5,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  innerContainer: {
    flex: 1,
  },
  pb130: {
    paddingBottom: 130,
  },
  pb110: {
    paddingBottom: 110,
  },
  card: {
    // backgroundColor: colors['neutral-card-1'],
    borderRadius: 6,
    borderCurve: 'continuous',
    padding: 12,
    paddingTop: 0,
    marginHorizontal: 10,
  },
  subTitle: {
    fontSize: 14,
    color: colors['neutral-body'],
    marginTop: 16,
    marginBottom: 8,
  },
  chainSelector: {
    height: 52,
    fontSize: 16,
    fontWeight: '500',
  },
  flexRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tipsContainer: {
    justifyContent: 'space-between',
  },
  balanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hidden: {
    display: 'none',
  },
  maxBtn: {
    marginLeft: 6,
    marginTop: 16,
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    height: 52,
    borderRadius: 4,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors['neutral-line'],
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  input: {
    paddingRight: 10,
    fontSize: 20,
    fontWeight: '500',
    position: 'relative',
    flex: 1,
    color: colors['neutral-title-1'],
    backgroundColor: 'transparent',
  },
  inputUsdValue: {
    fontSize: 12,
    fontWeight: '400',
    color: colors['neutral-foot'],
  },
  buttonContainer: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    backgroundColor: colors2024['neutral-bg-1'],
    width: '100%',
    paddingHorizontal: BOTTOM_BUTTON_HORIZONTAL_PADDING,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
  },
  btnTitle: {
    color: colors['neutral-title-2'],
  },
  riskWarning: {
    marginBottom: BOTTOM_BUTTON_TOP_OFFSET,
  },
  marketClosedTip: {
    marginHorizontal: 24,
  },
}));

type BridgeQuoteListOverlayProps = Omit<
  React.ComponentProps<typeof QuoteList>,
  'list'
> & { active: boolean };

const BridgeQuoteListOverlay = React.memo(function BridgeQuoteListOverlay({
  active,
  ...props
}: BridgeQuoteListOverlayProps) {
  const list = useBridgeQuoteList(active);
  // A quote whose approve check failed is not a usable route: hide it, exactly
  // as if that quote had never arrived.
  const visibleList = useMemo(
    () => list.filter(quote => !quote.approvalError),
    [list],
  );
  return <QuoteList {...props} list={visibleList} />;
});

export const BridgeContent = ({
  isForMultipleAddress = false,
  disableHeaderRight = false,
  disableAccountSwitcherModal = false,
  diagnosticActive = false,
  sceneActive = true,
  tabSelected = true,
}: {
  isForMultipleAddress?: boolean;
  disableHeaderRight?: boolean;
  disableAccountSwitcherModal?: boolean;
  diagnosticActive?: boolean;
  sceneActive?: boolean;
  tabSelected?: boolean;
}) => {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const { styles } = useTheme2024({ getStyle });
  const pendingTransactionsRef =
    useRef<BridgePendingTransactionsControllerRef>(null);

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

  useEffect(() => {
    if (tabSelected) {
      return;
    }
    setQuoteVisible(false);
  }, [setQuoteVisible, tabSelected]);
  const regressionScenario = useRegressionScenario<'SwapBridge'>();
  const regressionScenarioActive = regressionScenario.active;
  const regressionScenarioId = regressionScenario.active
    ? regressionScenario.scenario
    : null;
  const regressionScenarioTab = regressionScenario.active
    ? regressionScenario.params.tab
    : null;
  const bridgeFundedAmountAppliedRunIdRef = useRef('');
  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'TransactionNavigatorParamList',
        typeof RootNames.SwapBridge | typeof RootNames.MultiSwapBridge
      >
    >();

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
    quoteLoading: originQuoteLoading,
    quoteRefreshing,
    allQuotesLoaded,
    quoteRequestId,
    setQuotesList,

    bestQuoteId,
    selectedBridgeQuote,

    setSelectedBridgeQuote,
    retrySelectedBridgeQuoteApproval,

    slippage,
    slippageState,
    setSlippage,
    setSlippageChanged,
    isSlippageHigh,
    isSlippageLow,

    autoSlippage,
    isCustomSlippage,
    setAutoSlippage,
    setIsCustomSlippage,

    clearExpiredTimer,
    setAutoQuoteRefreshPaused,
    setReloadTxRefreshPaused,
    quoteRefreshCountdown,

    gasList,
    passGasPrice,
    handleMax,
    clickMaxBtnCount,
    isMaxRef,
    payTokenIsNativeToken,
    inSufficientCanGetQuote,
    quoteBlockedByClosedMarket,
    isMaxAmount,
    resolveSliderAmount,
  } = useBridge(isForMultipleAddress, { active: sceneActive, tabSelected });

  // Quote batches publish through the store; length is read at render time.
  const quoteListLength = getBridgeQuoteListLength();
  const selectedBridgeQuoteRef = useRef(selectedBridgeQuote);
  selectedBridgeQuoteRef.current = selectedBridgeQuote;

  // Single trigger for the quote transition animations: when the displayed best
  // quote switches source, bump a shared token once. Every affected value reacts
  // to it on the UI thread, so they start on the same frame.
  const sourceKey = selectedBridgeQuote
    ? `${selectedBridgeQuote.aggregator.id}:${selectedBridgeQuote.bridge_id}`
    : '';
  const prevSourceKeyRef = useRef(sourceKey);
  useEffect(() => {
    const prev = prevSourceKeyRef.current;
    prevSourceKeyRef.current = sourceKey;
    if (!prev || !sourceKey || prev === sourceKey || originQuoteLoading) {
      return;
    }
    bumpQuoteTransition();
  }, [sourceKey, originQuoteLoading]);

  const isRegressionBridgePairMatched = useMemo(() => {
    const params = route.params;
    if (
      !regressionScenarioActive ||
      regressionScenarioId !== 'swap-bridge' ||
      regressionScenarioTab !== 'bridge' ||
      !params?.chainEnum ||
      !params.tokenId ||
      !params.toChainEnum ||
      !params.toTokenId ||
      !fromToken ||
      !toToken
    ) {
      return false;
    }

    const expectedFromChain = findChainByEnum(params.chainEnum)?.serverId;
    const expectedToChain = findChainByEnum(params.toChainEnum)?.serverId;

    return (
      !!expectedFromChain &&
      !!expectedToChain &&
      fromToken.chain === expectedFromChain &&
      toToken.chain === expectedToChain &&
      isSameRegressionTokenId(fromToken.id, params.tokenId) &&
      isSameRegressionTokenId(toToken.id, params.toTokenId)
    );
  }, [
    fromToken,
    regressionScenarioActive,
    regressionScenarioId,
    regressionScenarioTab,
    route.params,
    toToken,
  ]);

  useEffect(() => {
    if (
      !sceneActive ||
      !regressionScenario.active ||
      regressionScenario.scenario !== 'swap-bridge' ||
      regressionScenario.params.tab !== 'bridge' ||
      !isRegressionBridgePairMatched ||
      !fromToken ||
      !toToken
    ) {
      return;
    }

    const price = new BigNumber(fromToken.price || 0);
    if (!price.gt(0)) {
      return;
    }

    const targetUsd = readRegressionUsdParam(
      regressionScenario.params.targetUsd,
      DEFAULT_REGRESSION_TARGET_USD,
    );
    const maxTotalUsd = readRegressionUsdParam(
      regressionScenario.params.maxTotalUsd,
      DEFAULT_REGRESSION_MAX_TOTAL_USD,
    );
    const amountValue = targetUsd
      .div(price)
      .decimalPlaces(Math.min(fromToken.decimals || 6, 6), BigNumber.ROUND_UP);
    const actualUsd = amountValue.times(price);
    const balance = tokenAmountBn(fromToken);

    if (
      !amountValue.gt(0) ||
      actualUsd.gt(maxTotalUsd) ||
      !balance.gt(amountValue)
    ) {
      if (regressionScenario.claimOnce('bridge-funded-amount-invalid')) {
        regressionScenario.report('assertion', {
          assertion: 'bridge-funded-amount-valid',
          passed: false,
          fromChain: fromToken.chain,
          fromToken: fromToken.symbol,
          toChain: toToken.chain,
          toToken: toToken.symbol,
          targetUsd: targetUsd.toString(10),
          actualUsd: actualUsd.toString(10),
          balance: balance.toString(10),
        });
      }
      return;
    }

    if (!isSameAmountValue(amount, amountValue)) {
      const hasApplied =
        bridgeFundedAmountAppliedRunIdRef.current === regressionScenario.runId;
      const assertion = hasApplied
        ? 'bridge-funded-amount-reapplied'
        : 'bridge-funded-amount-applied';
      handleAmountChange(amountValue.toString(10));
      if (!hasApplied || regressionScenario.claimOnce(assertion)) {
        regressionScenario.report('assertion', {
          assertion,
          passed: true,
          mode: 'dry-run',
          fromChain: fromToken.chain,
          fromToken: fromToken.symbol,
          toChain: toToken.chain,
          toToken: toToken.symbol,
          amount: amountValue.toString(10),
          targetUsd: targetUsd.toString(10),
          actualUsd: actualUsd.toString(10),
        });
      }
      bridgeFundedAmountAppliedRunIdRef.current = regressionScenario.runId;
      return;
    }

    if (regressionScenario.claimOnce('bridge-funded-form-amount-ready')) {
      regressionScenario.report('assertion', {
        assertion: 'bridge-funded-form-amount-ready',
        passed: true,
        mode: 'dry-run',
        fromChain: fromToken.chain,
        fromToken: fromToken.symbol,
        toChain: toToken.chain,
        toToken: toToken.symbol,
        amount,
        targetUsd: targetUsd.toString(10),
        actualUsd: actualUsd.toString(10),
      });
    }
  }, [
    amount,
    fromToken,
    handleAmountChange,
    isRegressionBridgePairMatched,
    regressionScenario,
    sceneActive,
    toToken,
  ]);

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
        pendingTransactionsRef.current?.refreshLocal();
        handleAmountChange('');
        setTimeout(() => {
          pendingTransactionsRef.current?.refreshRemote();
        }, 500);
      } catch (error) {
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
        refresh(e => e + 1);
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
  const selectedBridgeQuoteBuildKeyRef = useRef(selectedBridgeQuoteBuildKey);
  const quoteRequestIdRef = useRef(quoteRequestId);

  useEffect(() => {
    selectedBridgeQuoteBuildKeyRef.current = selectedBridgeQuoteBuildKey;
  }, [selectedBridgeQuoteBuildKey]);

  const selectedBridgeQuoteIsBestQuote =
    !!bestQuoteId &&
    !!selectedBridgeQuote &&
    bestQuoteId.aggregatorId === selectedBridgeQuote.aggregator.id &&
    bestQuoteId.bridgeId === selectedBridgeQuote.bridge_id;
  const selectedBridgeQuoteIsManualQuote = !!selectedBridgeQuote?.manualClick;
  // While the approve (allowance) result is unknown or failed, the quote is
  // displayed but must never be submitted or pre-executed: building now could
  // produce a bridge tx without the required approve step.
  const selectedBridgeQuoteNotSubmittable =
    !!selectedBridgeQuote &&
    (!!selectedBridgeQuote.approvalLoading ||
      !!selectedBridgeQuote.approvalError);
  const selectedBridgeQuoteCanAutoPreExec =
    (selectedBridgeQuoteIsBestQuote || selectedBridgeQuoteIsManualQuote) &&
    !selectedBridgeQuoteNotSubmittable;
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
      if (
        expectedBuildKey &&
        buildKey !== selectedBridgeQuoteBuildKeyRef.current
      ) {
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

        if (
          expectedBuildKey &&
          buildKey !== selectedBridgeQuoteBuildKeyRef.current
        ) {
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
        if (
          expectedBuildKey &&
          buildKey !== selectedBridgeQuoteBuildKeyRef.current
        ) {
          return;
        }
        builtBridgeTxsKeyRef.current = buildKey;
        return result;
      } catch (error) {
        reportBridgeSdkException(error);
        if (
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

  const {
    data: txs,
    runAsync: runBuildTxs,
    mutate: mutateTxs,
    loading: buildingTxsLoading,
  } = useRequest(buildTxs, {
    manual: true,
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
  const allQuotesLoadedRef = useRef(allQuotesLoaded);

  useEffect(() => {
    quoteRequestIdRef.current = quoteRequestId;
  }, [quoteRequestId]);

  useEffect(() => {
    allQuotesLoadedRef.current = allQuotesLoaded;
  }, [allQuotesLoaded]);

  useEffect(() => {
    quoteRequestIdRef.current = quoteRequestId;
    bridgeAutoPreExecRef.current = {
      requestId: quoteRequestId,
      earlyBuildKey: '',
      finalBuildKey: '',
      manualBuildKey: '',
    };
    builtBridgeTxsKeyRef.current = '';
    prefetchedBridgeTxsKeyRef.current = '';
    // Keep the previously built txs on a soft refresh: the gas row then keeps
    // its last value (breathing with the rest of the quote) instead of dropping
    // into a skeleton while the quote itself is still displayed.
    if (!selectedBridgeQuoteRef.current) {
      mutateTxs([]);
    }
    runBuildBridgeTxsRef.current = undefined;
    runBuildBridgeTxsKeyRef.current = '';
    if (buildBridgeTxsTimerRef.current) {
      clearTimeout(buildBridgeTxsTimerRef.current);
      buildBridgeTxsTimerRef.current = null;
    }
  }, [mutateTxs, quoteRequestId]);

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

  const quoteLoading =
    originQuoteLoading ||
    buildingTxsLoading ||
    (!!selectedBridgeQuote &&
      !selectedBridgeQuoteNotSubmittable &&
      (canUseMiniTx ? !txs?.length : false) &&
      !inSufficient);
  /**
   * What the UI reflects: only "there is nothing to show yet". A background
   * mini-signer rebuild must not flip the displayed quote back into skeletons,
   * otherwise a soft refresh looks like a loading state again.
   */
  const quoteDisplayLoading = originQuoteLoading;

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
    sceneActive,
  );
  const miniSignGasFeeTooHigh = isSignatureGasFeeTooHigh(signatureGuardFlags);
  const canDirectSign = canProcessSignature(signatureGuardFlags);

  const [miniSignLoading, setMiniSignLoading] = useState(false);
  const shouldPauseMiniSignerEffects =
    useMiniSignerEffectPause(miniSignLoading);

  const directSignBtnRef = useRef<DirectSignBtnMethods>(null);

  const buildFormSnapshot = useCallback(
    (): BridgeFormSnapshot => ({
      amount: amount || '',
      amountMode: isMaxAmount ? 'max' : 'exact',
    }),
    [amount, isMaxAmount],
  );

  useEffect(() => {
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
    if (!txs?.length) {
      closeMiniSigner({ preserveManualGasMethod: true });
      return;
    }
    const canPrefetchCurrentTxs =
      selectedBridgeQuoteCanAutoPreExec &&
      !!builtBridgeTxsKeyRef.current &&
      builtBridgeTxsKeyRef.current === selectedBridgeQuoteBuildKeyRef.current;
    if (!canPrefetchCurrentTxs) {
      return;
    }
    const prefetchKey = [
      builtBridgeTxsKeyRef.current,
      buildFingerprint(txs || []),
    ].join('|');
    if (prefetchedBridgeTxsKeyRef.current === prefetchKey) {
      return;
    }
    prefetchedBridgeTxsKeyRef.current = prefetchKey;
    prefetchMiniSigner({
      txs,
      ga: miniSignGa,
      checkGasFeeTooHigh: true,
      synGasHeaderInfo: true,
    }).catch(error => {
      if (prefetchedBridgeTxsKeyRef.current === prefetchKey) {
        prefetchedBridgeTxsKeyRef.current = '';
      }
      console.error('bridge mini signer prefetch failed', error);
    });
  }, [
    canShowDirectSubmit,
    closeMiniSigner,
    currentAccount?.address,
    sceneActive,
    miniSignGa,
    prefetchMiniSigner,
    selectedBridgeQuoteBuildKey,
    selectedBridgeQuoteCanAutoPreExec,
    shouldPauseMiniSignerEffects,
    txs,
  ]);

  useEffect(
    () => () => {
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
        mutateTxs([]);
        return;
      }
    }

    // Clear snapshot after validation
    formValuesRef.current.clear();

    if (!selectedBridgeQuote || selectedBridgeQuoteNotSubmittable) {
      return;
    }

    // // leave here for debug __DEV__ mode: don't actually submit, just console.debug and clear form
    // if (__DEV__) {
    //   console.debug('[Bridge] DEV mode - Skipping actual transaction submission');
    //   console.debug('[Bridge] Amount:', amount);
    //   console.debug('[Bridge] fromToken:', fromToken?.id);
    //   console.debug('[Bridge] toToken:', toToken?.id);

    //   // Still clear the form as if transaction was submitted
    //   handleAmountChange('');
    //   refresh(e => e + 1);
    //   mutateTxs([]);
    //   return;
    // }

    if (canUseMiniTx && canShowDirectSubmit) {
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

        const currentBuildKey = selectedBridgeQuoteBuildKeyRef.current;
        const canReuseCurrentTxs =
          !!currentBuildKey &&
          builtBridgeTxsKeyRef.current === currentBuildKey &&
          !!txs?.length;
        let currentTxs = canReuseCurrentTxs ? txs : undefined;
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

        if (!currentTxs?.length) {
          toast.info('please retry');
          throw new Error('no txs');
        }

        const res = await openDirect({
          txs: currentTxs,
          ga: miniSignGa,
          checkGasFeeTooHigh: true,
          ignoreGasFeeTooHigh: p?.ignoreGasFee || false,
        });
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
        }

        builtBridgeTxsKeyRef.current = '';
        prefetchedBridgeTxsKeyRef.current = '';
        mutateTxs([]);
        pendingTransactionsRef.current?.refreshLocal();
        handleAmountChange('');
        setTimeout(() => {
          pendingTransactionsRef.current?.refreshRemote();
        }, 500);
      } catch (error: any) {
        console.log('bridge mini sign error', error);
        if (error === MINI_SIGN_ERROR.USER_CANCELLED) {
          refresh(e => e + 1);
          builtBridgeTxsKeyRef.current = '';
          prefetchedBridgeTxsKeyRef.current = '';
          mutateTxs([]);
        } else if (
          [
            MINI_SIGN_ERROR.GAS_FEE_TOO_HIGH,
            MINI_SIGN_ERROR.CANT_PROCESS,
          ].includes(error)
        ) {
          setTimeout(() => {
            refresh(e => e + 1);
          }, 10 * 1000);
        } else {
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

  const noQuote =
    inSufficientCanGetQuote &&
    !quoteBlockedByClosedMarket &&
    !!fromToken &&
    !!toToken &&
    Number(amount) > 0 &&
    !quoteLoading &&
    !quoteListLength;
  const showStickyInfo = !!fromToken && !!toToken && !noQuote;
  const hideBridgeProgress = amountAvailable || !!selectedBridgeQuote;
  const showClosedMarketTip =
    (!!fromToken || !!toToken) && quoteBlockedByClosedMarket;

  const btnDisabled =
    inSufficient ||
    !fromToken ||
    !toToken ||
    !amountAvailable ||
    !selectedBridgeQuote ||
    quoteLoading ||
    !quoteListLength ||
    // Same reason as `selectedBridgeQuoteCanAutoPreExec`: never submit before
    // the approve result is known, nor after it failed.
    selectedBridgeQuoteNotSubmittable;

  useEffect(() => {
    if (
      !sceneActive ||
      !regressionScenario.active ||
      regressionScenario.scenario !== 'swap-bridge' ||
      regressionScenario.params.tab !== 'bridge' ||
      !isRegressionBridgePairMatched ||
      !fromToken ||
      !toToken ||
      !amountAvailable ||
      quoteLoading ||
      !selectedBridgeQuote ||
      !quoteListLength
    ) {
      return;
    }

    if (!regressionScenario.claimOnce('bridge-funded-dry-run-ready')) {
      return;
    }

    regressionScenario.report('assertion', {
      assertion: 'bridge-funded-dry-run-ready',
      passed: true,
      mode: 'dry-run',
      fromChain: fromToken.chain,
      fromToken: fromToken.symbol,
      toChain: toToken.chain,
      toToken: toToken.symbol,
      amount,
      aggregator: selectedBridgeQuote.aggregator.id,
      bridge: selectedBridgeQuote.bridge_id,
      quoteCount: quoteListLength,
    });
  }, [
    amount,
    amountAvailable,
    fromToken,
    isRegressionBridgePairMatched,
    quoteListLength,
    quoteLoading,
    regressionScenario,
    sceneActive,
    selectedBridgeQuote,
    toToken,
  ]);

  useEffect(() => {
    const clearBuildTimer = () => {
      if (buildBridgeTxsTimerRef.current) {
        clearTimeout(buildBridgeTxsTimerRef.current);
        buildBridgeTxsTimerRef.current = null;
      }
    };

    if (!sceneActive || shouldPauseMiniSignerEffects()) {
      return clearBuildTimer;
    }
    if (
      !canUseMiniTx ||
      !canShowDirectSubmit ||
      !amountAvailable ||
      quoteBlockedByClosedMarket ||
      !quoteListLength ||
      !selectedBridgeQuoteBuildKey ||
      !selectedBridgeQuoteCanAutoPreExec
    ) {
      return clearBuildTimer;
    }

    const tracker = bridgeAutoPreExecRef.current;
    if (tracker.requestId !== quoteRequestId) {
      tracker.requestId = quoteRequestId;
      tracker.earlyBuildKey = '';
      tracker.finalBuildKey = '';
      tracker.manualBuildKey = '';
    }

    const phase = allQuotesLoaded ? 'final' : 'early';
    if (selectedBridgeQuoteIsManualQuote) {
      if (tracker.manualBuildKey === selectedBridgeQuoteBuildKey) {
        return clearBuildTimer;
      }
    } else {
      if (!allQuotesLoaded && tracker.earlyBuildKey) {
        return clearBuildTimer;
      }
      if (allQuotesLoaded) {
        if (
          tracker.finalBuildKey === selectedBridgeQuoteBuildKey ||
          tracker.earlyBuildKey === selectedBridgeQuoteBuildKey
        ) {
          tracker.finalBuildKey = selectedBridgeQuoteBuildKey;
          return clearBuildTimer;
        }
      }
    }

    builtBridgeTxsKeyRef.current = '';
    prefetchedBridgeTxsKeyRef.current = '';
    if (!selectedBridgeQuoteRef.current) {
      mutateTxs([]);
    }
    runBuildBridgeTxsRef.current = undefined;
    runBuildBridgeTxsKeyRef.current = '';

    const scheduledBuildKey = selectedBridgeQuoteBuildKey;
    const scheduledQuoteRequestId = quoteRequestId;
    const scheduledIsManualQuote = selectedBridgeQuoteIsManualQuote;
    buildBridgeTxsTimerRef.current = setTimeout(() => {
      buildBridgeTxsTimerRef.current = null;
      const latestTracker = bridgeAutoPreExecRef.current;
      if (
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
      } else if (phase === 'early') {
        if (allQuotesLoadedRef.current || latestTracker.earlyBuildKey) {
          return;
        }
        latestTracker.earlyBuildKey = scheduledBuildKey;
      } else {
        if (
          !allQuotesLoadedRef.current ||
          latestTracker.finalBuildKey === scheduledBuildKey
        ) {
          return;
        }
        latestTracker.finalBuildKey = scheduledBuildKey;
      }

      runBuildBridgeTxsForKey(scheduledBuildKey);
    }, BUILD_BRIDGE_TXS_DEBOUNCE_MS);

    return clearBuildTimer;
  }, [
    allQuotesLoaded,
    amountAvailable,
    canShowDirectSubmit,
    canUseMiniTx,
    mutateTxs,
    quoteBlockedByClosedMarket,
    quoteListLength,
    quoteRequestId,
    runBuildBridgeTxsForKey,
    selectedBridgeQuoteBuildKey,
    selectedBridgeQuoteCanAutoPreExec,
    selectedBridgeQuoteIsManualQuote,
    sceneActive,
    shouldPauseMiniSignerEffects,
  ]);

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
        setFromToken(token);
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

  // Demo switches (off by default, see `utils/bridgeApprovalMock.ts`). These
  // are navigation/scaffolding only; the approval mock itself is independent.
  useEffect(() => {
    if (!__DEV__ || !BRIDGE_MOCK_SWITCHES.demo.autoFillAmount) {
      return;
    }
    const timer = setTimeout(() => {
      handleBridgeAmountChange(BRIDGE_APPROVAL_MOCK_AMOUNT);
    }, BRIDGE_APPROVAL_MOCK_AUTOFILL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [handleBridgeAmountChange]);

  useEffect(() => {
    if (!__DEV__ || !BRIDGE_MOCK_SWITCHES.demo.autoOpenQuoteList) {
      return;
    }
    const timer = setTimeout(
      () => setQuoteVisible(true),
      BRIDGE_APPROVAL_MOCK_AUTOOPEN_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [setQuoteVisible]);

  useEffect(() => {
    if (!__DEV__ || !BRIDGE_MOCK_SWITCHES.demo.autoRetryFailedQuote) {
      return;
    }
    if (!selectedBridgeQuote?.approvalError) {
      return;
    }
    const timer = setTimeout(() => {
      retrySelectedBridgeQuoteApproval();
    }, 2000);
    return () => clearTimeout(timer);
  }, [selectedBridgeQuote?.approvalError, retrySelectedBridgeQuoteApproval]);

  const handleToTokenChange = useMemoizedFn((token: TokenItem) => {
    setToToken(token);
  });
  const handleFromChainChange = useMemoizedFn((chain: CHAINS_ENUM) => {
    switchFromChain(chain);
  });
  const handleToChainChange = useMemoizedFn((chain: CHAINS_ENUM) => {
    setToChain(chain);
  });
  const fromTokenExcludeChains = useMemo(
    () => (toChain ? [toChain] : undefined),
    [toChain],
  );
  const toTokenExcludeChains = useMemo(
    () => (fromChain ? [fromChain] : undefined),
    [fromChain],
  );

  const showLoss = useMemo(() => {
    const impact = tokenPriceImpact(
      fromToken,
      toToken,
      amount,
      selectedBridgeQuote?.to_token_amount,
    );
    return !!impact?.showLoss;
  }, [fromToken, amount, selectedBridgeQuote?.to_token_amount, toToken]);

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
  const riskConfirmDisabled = showRiskConfirm && !riskChecked;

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
    if (
      selectedBridgeQuote.approvalLoading ||
      selectedBridgeQuote.approvalError
    ) {
      return;
    }
    if (selectedBridgeQuote?.shouldTwoStepApprove) {
      setTwoStepApproveModalVisible(true);
      return;
    }
    handleBridge({ ignoreGasFee: riskChecked });
  };

  const [scrollEnabled, setScrollEnabled] = useState(true);
  const handleSlippageChange = useCallback(
    (nextSlippage: string) => {
      setSlippageChanged(true);
      setSlippage(nextSlippage);
    },
    [setSlippage, setSlippageChanged],
  );

  const stickyInfo = showStickyInfo ? (
    <BridgeShowMore
      insufficient={inSufficient}
      duration={selectedBridgeQuote?.duration}
      approvalLoading={!!selectedBridgeQuote?.approvalLoading}
      approvalError={!!selectedBridgeQuote?.approvalError}
      onRetryApproval={retrySelectedBridgeQuoteApproval}
      shouldApproveToken={!!selectedBridgeQuote?.shouldApproveToken}
      supportDirectSign={canShowDirectSubmit}
      openFeePopup={openFeePopup}
      sourceName={selectedBridgeQuote?.aggregator.name || ''}
      sourceLogo={selectedBridgeQuote?.aggregator.logo_url || ''}
      slippage={slippageState}
      displaySlippage={slippage}
      onSlippageChange={handleSlippageChange}
      fromToken={fromToken}
      toToken={toToken}
      amount={amount || 0}
      toAmount={selectedBridgeQuote?.to_token_amount}
      openQuotesList={openQuotesList}
      quoteLoading={quoteDisplayLoading}
      sourceKey={sourceKey}
      slippageError={isSlippageHigh || isSlippageLow}
      autoSlippage={autoSlippage}
      isCustomSlippage={isCustomSlippage}
      setAutoSlippage={setAutoSlippage}
      setIsCustomSlippage={setIsCustomSlippage}
      type="bridge"
      isRabbyFeeFree={feeRate === SWAP_FEE_RATE.FREE}
      isRabbyFeeHalf={feeRate === SWAP_FEE_RATE.HALF}
      isBestQuote={
        !!bestQuoteId &&
        !!selectedBridgeQuote &&
        bestQuoteId?.aggregatorId === selectedBridgeQuote.aggregator.id &&
        bestQuoteId?.bridgeId === selectedBridgeQuote.bridge_id
      }
      onDepositPopupVisibleChange={setDepositQuoteRefreshPaused}
      onSlippageOptionsOpenChange={setSlippageOptionsQuoteRefreshPaused}
      onGasSettingsOpenChange={setGasSettingsQuoteRefreshPaused}
    />
  ) : null;

  const footerBottomOffset = getBottomButtonBottomOffset(bottom);
  /**
   * The footer grows when extra rows appear above the button (e.g. the risk
   * confirm checkbox). Measure it instead of only reserving for the button so
   * the scrollable content can always scroll clear of it.
   */
  const [footerMeasuredHeight, setFooterMeasuredHeight] = useState(0);
  const handleFooterLayout = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = Math.ceil(event.nativeEvent.layout.height);
    setFooterMeasuredHeight(prev => (prev === nextHeight ? prev : nextHeight));
  }, []);
  const footerReserveFallback =
    BOTTOM_BUTTON_TOP_OFFSET +
    BOTTOM_BUTTON_SINGLE_HEIGHT +
    footerBottomOffset +
    (showRiskConfirm ? SIGN_RISK_WARNING_RESERVE_HEIGHT : 0);
  const footerReserveHeight = footerMeasuredHeight || footerReserveFallback;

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
        {isForMultipleAddress && !disableAccountSwitcherModal && (
          <AccountSwitcherModal forScene="MakeTransactionAbout" inScreen />
        )}
        <BridgePendingTransactionsController
          isForMultipleAddress={isForMultipleAddress}
          ref={pendingTransactionsRef}
          disableHeaderRight={disableHeaderRight}
          enabled={sceneActive}
        />
        <KeyboardAwareScrollView
          style={styles.container}
          contentContainerStyle={{
            paddingBottom: footerReserveHeight,
          }}
          enableOnAndroid
          scrollEnabled={scrollEnabled}
          extraHeight={200}
          keyboardOpeningTime={0}>
          <View style={styles.card}>
            <View style={styles.cardContainer}>
              <BridgeAmountCard
                sceneActive={sceneActive}
                disabled={!isSupportedChain}
                account={currentAccount}
                chain={fromChain}
                token={fromToken}
                isMaxRef={isMaxRef}
                clickMaxBtnCount={clickMaxBtnCount}
                handleMax={handleMax}
                onSliderScrollEnabledChange={setScrollEnabled}
                onChangeToken={handleFromTokenChange}
                onChangeChain={handleFromChainChange}
                onInputChange={handleBridgeAmountChange}
                excludeChains={fromTokenExcludeChains}
                resolveSliderAmount={resolveSliderAmount}
              />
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
                valueLoading={quoteDisplayLoading}
                value={
                  quoteDisplayLoading
                    ? undefined
                    : selectedBridgeQuote?.to_token_amount
                }
                excludeChains={toTokenExcludeChains}
                noQuote={noQuote}
                valueFluxEnabled={!quoteDisplayLoading}
              />
              <BridgeSwitchBtn
                style={styles.switchButtonContainer}
                onPress={switchToken}
                loading={quoteDisplayLoading || quoteRefreshing}
                refreshCountdown={
                  sceneActive && selectedBridgeQuote
                    ? quoteRefreshCountdown
                    : null
                }
              />
            </View>
          </View>

          {!isSupportedChain && fromChain && toChain ? (
            <View style={{ marginHorizontal: 22 }}>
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
                <View>
                  {card ? null : stickyInfo}
                  {showClosedMarketTip && (
                    <MarketClosedTip style={styles.marketClosedTip} />
                  )}
                  {noQuote && (
                    <>
                      <Text style={styles.noRecoomedTokenText}>
                        {t('page.bridge.no-quote-found')}
                      </Text>
                      <View style={{ marginHorizontal: 24, marginTop: 12 }}>
                        <BridgeSlippage
                          value={slippage}
                          displaySlippage={slippage}
                          onChange={handleSlippageChange}
                          autoSlippage={autoSlippage}
                          isCustomSlippage={isCustomSlippage}
                          setAutoSlippage={setAutoSlippage}
                          setIsCustomSlippage={setIsCustomSlippage}
                          type="bridge"
                          loading={quoteDisplayLoading}
                          onOptionsOpenChange={
                            setSlippageOptionsQuoteRefreshPaused
                          }
                        />
                      </View>
                    </>
                  )}
                </View>
                {card}
              </>
            )}
          </BridgePendingTxItem>
        </KeyboardAwareScrollView>

        <View
          style={[
            styles.buttonContainer,
            {
              paddingBottom: footerBottomOffset,
            },
          ]}>
          <View onLayout={handleFooterLayout}>
            <Tip
              noPressable={!footerTipContent}
              isVisible={footerTipContent ? undefined : false}
              content={footerTipContent}>
              <View>
                {showRiskConfirm ? (
                  <SignRiskWarning
                    checked={riskChecked}
                    style={styles.riskWarning}
                    onToggle={() => setRiskChecked(checked => !checked)}
                  />
                ) : null}
                {canShowDirectSubmit ? (
                  <DirectSignBtn
                    ref={directSignBtnRef}
                    key={`${selectedBridgeQuote?.aggregator.id}-${selectedBridgeQuote?.bridge?.id}-${refreshId}`}
                    height={BOTTOM_BUTTON_SINGLE_HEIGHT}
                    authTitle={t('page.whitelist.confirmPassword')}
                    title={t('global.confirm')}
                    loadingType="circle"
                    onFinished={() =>
                      handleBridge({ ignoreGasFee: riskChecked })
                    }
                    disabled={
                      btnDisabled ||
                      !canDirectSign ||
                      miniSignLoading ||
                      riskConfirmDisabled
                    }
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
                    title={btnText}
                    titleStyle={styles.btnTitle}
                    loading={fetchingBridgeQuote}
                    disabled={
                      !isSupportedChain && externalDapps.length > 0
                        ? riskConfirmDisabled
                        : btnDisabled || riskConfirmDisabled
                    }
                  />
                )}
              </View>
            </Tip>
          </View>
        </View>

        <TwpStepApproveModal
          open={twoStepApproveModalVisible}
          onCancel={() => {
            setTwoStepApproveModalVisible(false);
          }}
          onConfirm={() => handleBridge({ ignoreGasFee: riskChecked })}
        />

        {fromToken && toToken && Number(amount) > 0 ? (
          <BridgeQuoteListOverlay
            active={sceneActive}
            loading={quoteDisplayLoading}
            visible={quoteVisible}
            onClose={() => {
              setQuoteVisible(false);
            }}
            userAddress={currentAccount?.address || ''}
            // chain={chain}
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
