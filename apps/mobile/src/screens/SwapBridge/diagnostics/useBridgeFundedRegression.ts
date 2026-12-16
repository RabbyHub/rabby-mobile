import { useEffect, useMemo, useRef } from 'react';
import { useRoute } from '@react-navigation/native';
import BigNumber from 'bignumber.js';
import type { RootNames } from '@/constant/layout';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import { findChainByEnum } from '@/utils/chain';
import type { useBridge } from '../../Bridge/hooks/token';
import type { BridgeQuoteListStore } from '../../Bridge/state/quoteListStore';
import { tokenAmountBn } from '../../Swap/utils';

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

export function useBridgeRegressionContext() {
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
  return {
    regressionScenario,
    regressionScenarioActive,
    regressionScenarioId,
    regressionScenarioTab,
    bridgeFundedAmountAppliedRunIdRef,
    route,
  };
}

type BridgeRegressionContext = ReturnType<typeof useBridgeRegressionContext>;
type BridgeRegressionForm = Pick<
  ReturnType<typeof useBridge>,
  'amount' | 'fromToken' | 'toToken' | 'handleAmountChange'
>;
type BridgeRegressionQuote = Pick<
  ReturnType<typeof useBridge>,
  'selectedBridgeQuote'
> & {
  quoteListStore: BridgeQuoteListStore;
};

export function useBridgeRegressionAmount(
  {
    regressionScenario,
    regressionScenarioActive,
    regressionScenarioId,
    regressionScenarioTab,
    bridgeFundedAmountAppliedRunIdRef,
    route,
  }: BridgeRegressionContext,
  { amount, fromToken, toToken, handleAmountChange }: BridgeRegressionForm,
  sceneActive: boolean,
) {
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
    bridgeFundedAmountAppliedRunIdRef,
    fromToken,
    handleAmountChange,
    isRegressionBridgePairMatched,
    regressionScenario,
    sceneActive,
    toToken,
  ]);
  return isRegressionBridgePairMatched;
}

export function useBridgeRegressionQuote(
  { regressionScenario }: BridgeRegressionContext,
  {
    amount,
    fromToken,
    toToken,
    amountAvailable,
    isRegressionBridgePairMatched,
    quoteListStore,
    sceneActive,
    selectedBridgeQuote,
  }: Omit<BridgeRegressionForm, 'handleAmountChange'> &
    BridgeRegressionQuote & {
      amountAvailable: boolean;
      isRegressionBridgePairMatched: boolean;
      sceneActive: boolean;
    },
) {
  useEffect(() => {
    if (
      !sceneActive ||
      !regressionScenario.active ||
      regressionScenario.scenario !== 'swap-bridge' ||
      regressionScenario.params.tab !== 'bridge'
    ) {
      return;
    }

    const checkAndReport = () => {
      const { quoteList, quoteLoading } = quoteListStore.getState();
      if (
        !isRegressionBridgePairMatched ||
        !fromToken ||
        !toToken ||
        !amountAvailable ||
        quoteLoading ||
        !selectedBridgeQuote ||
        !quoteList?.length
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
        quoteCount: quoteList.length,
      });
    };

    checkAndReport();
    return quoteListStore.subscribe(checkAndReport);
  }, [
    amount,
    amountAvailable,
    fromToken,
    isRegressionBridgePairMatched,
    quoteListStore,
    regressionScenario,
    sceneActive,
    selectedBridgeQuote,
    toToken,
  ]);
}
