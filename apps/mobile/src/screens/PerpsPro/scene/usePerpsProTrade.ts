import {
  queuePerpsTwapReceipt,
  consumePerpsTwapReceipt,
  usePerpsTwapReceipts,
} from '@/hooks/perps/twap/usePerpsTwapStore';
import {
  buildPerpsProTwapOrderCommand,
  executePerpsProTwapOrder,
  isPerpsProTwapContextCurrent,
  PerpsProTwapError,
  type PerpsProTwapOrderCommand,
  type PerpsProTwapContext,
} from '../actions/twapOrder';
import { validatePerpsProTwapDraft } from '../model/twapOrder';
import { refreshPerpsTwaps } from '@/hooks/perps/twap/usePerpsTwapSubscriptions';
import { perpsServiceApi } from '@/core/serviceApi/perps';
import { apisPerps } from '@/core/apis/perps';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  buildPerpsProScaleOrderCommand,
  buildPerpsProScaleOrderPreview,
  executePerpsProScaleOrder,
  isPerpsProScaleContextCurrent,
  reconcilePerpsProScaleOrders,
  type PerpsProScaleOrderCommand,
  type PerpsProScaleOrderPreview,
  type PerpsProScaleContext,
} from '../actions/scaleOrder';
import {
  PerpsProScaleError,
  validatePerpsProScaleCapacity,
  type PerpsProScaleCapacity,
} from '../model/scaleOrder';
import { PERPS_MINI_USD_VALUE } from '@/constant/perps';
import { isPerpsActionUserCancelled } from '@/hooks/perps/actions/actionError';
import { isSamePerpsActionAccount } from '@/hooks/perps/actions/accountGuard';
import { ensurePerpsActionApproval } from '@/hooks/perps/actions/perpsActionApproval';
import {
  judgeIsBuilderFeeNeedApprove,
  judgeIsUserAgentIsExpired,
} from '@/hooks/perps/perpsActionError';
import {
  buildPerpsUpdateLeverageCommand,
  executePerpsUpdateLeverage,
} from '@/hooks/perps/actions/updateLeverage';
import { showToast } from '@/hooks/perps/showToast';
import {
  subscribeToPerpsLatestTrade,
  type PerpsLatestTrade,
} from '@/hooks/perps/subscriptions/usePerpsLatestTrade';
import {
  getPerpsRuntimeIdentity,
  getPerpsRuntimeSnapshot,
} from '@/hooks/perps/runtime/perpsRuntimeState';
import {
  ensureCurrentPerpPermission,
  fetchClearinghouseStateHttp,
  fetchPositionOpenOrdersHttp,
  getPerpsAccountRuntimeContext,
  hasCurrentPerpPermission,
  isPerpsUserAbstractionReadyForAccount,
  perpsStore,
} from '@/hooks/perps/usePerpsStore';
import {
  calLiquidationPrice,
  normalizePerpsMarketMarginMode,
} from '@/utils/perps';
import * as Sentry from '@sentry/react-native';
import type { L2Book, WsActiveAssetData } from '@rabby-wallet/hyperliquid-sdk';
import BigNumber from 'bignumber.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';

import {
  buildPerpsProOpenOrderCommand,
  executePerpsProOpenOrder,
  finalizePerpsProBboOpenOrderCommand,
  type PerpsProOpenOrderCommand,
} from '../actions/openOrder';
import {
  buildPerpsProAttachedTpSlCommand,
  hasPerpsProAttachedTpSlExecutionCapability,
  type PerpsProAttachedTpSlCommand,
  type PerpsProAttachedTpSlGuardFailureReason,
} from '../actions/openOrderWithAttachedTpSl';
import type { PerpsProBboPrices, PerpsProBboStrategy } from '../model/bbo';
import { resolvePerpsProBboPrice } from '../model/bbo';
import {
  resolvePerpsProInitialLeverage,
  resolvePerpsProMarginModeDisabledReason,
  type PerpsProLeverageConfiguration,
} from '../model/leverage';
import { resolvePerpsProMarketLiquidationRisk } from '../model/marketLiquidationProjection';
import {
  resolvePerpsProMarketExpectedEntryPrice,
  resolvePerpsProMarketOrderProjection,
} from '../model/marketOrderProjection';
import type { PerpsProMarket } from '../model/market';
import type { PerpsProOrderReviewFacts } from '../model/orderReview';
import {
  resolvePerpsProOrderBookPriceIntent,
  type PerpsProOrderBookPriceIntent,
  type PerpsProOrderBookPriceSelectionOutcome,
  type PerpsProTradeInputFocusOwner,
} from '../model/orderBookPriceIntent';
import {
  createPerpsProTradeAmountDraft,
  getPerpsProTradeAmountDraftDisplay,
  repricePerpsProTradeAmountDraft,
  updatePerpsProTradeAmountDraft,
} from '../model/tradeAmountDraft';
import {
  createPerpsProAttachedTpSlDraft,
  evaluatePerpsProAttachedTpSl,
  type PerpsProAttachedTpSlDraft,
  type PerpsProTpSlValidationError,
} from '../model/tpsl';
import {
  createPerpsProTradeFormState,
  getPerpsProAmountInputDecimals,
  getPerpsProReduceOnlyAvailability,
  getPerpsProTradeExecutionPrice,
  inferPerpsProConditionalClassification,
  resolvePerpsProMinimumOrderAmount,
  resolvePerpsProTradeAmount,
  sanitizePerpsProDecimalInput,
  sanitizePerpsProPriceEditingInput,
  sanitizePerpsProPriceInput,
  type PerpsProConditionalExecution,
  type PerpsProTradeAmountSource,
  type PerpsProTradeAmountUnit,
  type PerpsProTradeOrderType,
  type PerpsProTradeSide,
  type PerpsProTradeTif,
} from '../model/trade';
import {
  getPerpsProMaxDisplayAmount,
  getPerpsProMaxDisplayReferencePrice,
  getPerpsProTradeDisplayReferencePrice,
  resolvePerpsProSliderAmount,
  resolvePerpsProMaxBaseCapacity,
  resolvePerpsProTradeProjection,
} from '../model/tradeProjection';
import { resolvePerpsProProjectedTradeRisk } from '../model/tradeRisk';
import {
  getPerpsProCollateralToken,
  resolvePerpsProCrossMarginAvailableAfterMaintenance,
} from '../model/tradeRiskAccount';
import {
  getPerpsProTpSlErrorText,
  type PerpsProTpSlErrorContext,
} from '../utils/tpSlError';
import { getPerpsProOrderErrorText } from '../utils/orderError';
import {
  clearPerpsProTpSlForMarketChange,
  usePerpsProTpSl,
} from './usePerpsProTpSl';
import { usePerpsProTradePreferences } from './usePerpsProTradePreferences';
import type { PerpsProLeverageUpdateRequest } from './usePerpsProLeverageUpdate';
import { usePerpsProAttachedTpSlExecution } from './usePerpsProAttachedTpSlExecution';
import { usePerpsProTpSlModePreferences } from './usePerpsProTpSlModePreferences';

const positive = (value: unknown) => {
  const result = new BigNumber(
    (value as string | number | null | undefined) ?? Number.NaN,
  );
  return result.isFinite() && result.gt(0) ? result : null;
};

const getReviewParent = (
  review: PerpsProAttachedTpSlCommand | PerpsProOpenOrderCommand,
) => (review.type === 'openOrderWithAttachedTpSl' ? review.parent : review);

const getMatchingActiveAssetLeverage = (
  data: unknown,
  coin: string,
  address: string,
): PerpsProLeverageConfiguration | null => {
  const activeAsset = data as Partial<WsActiveAssetData> | null;
  const leverage = activeAsset?.leverage;
  if (
    activeAsset?.coin !== coin ||
    activeAsset.user?.toLowerCase() !== address.toLowerCase() ||
    (leverage?.type !== 'cross' && leverage?.type !== 'isolated') ||
    !Number.isFinite(leverage.value)
  ) {
    return null;
  }
  return leverage;
};

export const usePerpsProTrade = ({
  accountLeverageConfiguration = null,
  activeAssetData,
  bboBook,
  bboPrices,
  bboSessionKey,
  bboStatus,
  executionActive,
  routeFocused,
  leveragePending,
  market,
  tradeConfigurationReady = true,
  zeroAddressLeverageBaseline = null,
  refreshActiveAssetData,
  updateLeverageRequest,
}: {
  accountLeverageConfiguration?: PerpsProLeverageConfiguration | null;
  activeAssetData: WsActiveAssetData | null;
  bboBook: L2Book | null;
  bboPrices: PerpsProBboPrices;
  bboSessionKey: string | null;
  bboStatus: 'error' | 'idle' | 'loading' | 'ready' | 'stale';
  executionActive: boolean;
  routeFocused: boolean;
  leveragePending: boolean;
  market: PerpsProMarket | null;
  tradeConfigurationReady?: boolean;
  zeroAddressLeverageBaseline?: PerpsProLeverageConfiguration | null;
  refreshActiveAssetData: () => Promise<unknown>;
  updateLeverageRequest: (
    request: PerpsProLeverageUpdateRequest,
  ) => Promise<boolean>;
}) => {
  const { t } = useTranslation();
  const orderErrorText = useCallback(
    (message: string, side: PerpsProTradeSide) =>
      getPerpsProOrderErrorText({ message, side, t }),
    [t],
  );
  const tpSlErrorText = useCallback(
    (error: PerpsProTpSlValidationError, context: PerpsProTpSlErrorContext) =>
      getPerpsProTpSlErrorText({
        context,
        error,
        t: (key, options) => t(key, options),
      }),
    [t],
  );
  const attachedGuardErrorText = useCallback(
    ({
      leg,
      reason,
      side,
    }: {
      leg?: 'sl' | 'tp';
      reason?: PerpsProAttachedTpSlGuardFailureReason;
      side: PerpsProTradeSide;
    }) => {
      if (reason === 'regionRestricted') {
        return t('page.perps.regionNotSupport');
      }
      if (reason === 'normalizedBaseSize') {
        return tpSlErrorText({ code: 'invalidOrderAmount' }, { side });
      }
      if (reason === 'invalidDirection' || reason === 'invalidTrigger') {
        return tpSlErrorText({ code: reason, leg }, { side });
      }
      return t('page.perps.pro.trade.contextChanged');
    },
    [t, tpSlErrorText],
  );
  const preferences = usePerpsProTradePreferences();
  const tpSlModePreferences = usePerpsProTpSlModePreferences();
  const tradeCoin = market?.canonicalCoin ?? '';
  const tradeDexId = market?.marketData.dexId ?? '';
  const collateralToken = getPerpsProCollateralToken(market?.quoteAsset);
  const accountFacts = perpsStore(
    useShallow(state => {
      const dexSummary =
        state.currentClearinghouseState?.perDexSummaries?.[tradeDexId];
      const unifiedAvailableAfterMaintenance =
        collateralToken == null
          ? null
          : state.spotState.tokenToAvailableAfterMaintenance?.find(
              ([token]) => token === collateralToken,
            )?.[1] ?? null;
      return {
        account: state.currentPerpsAccount,
        currentPosition:
          state.currentClearinghouseState?.assetPositions.find(
            item => item.position.coin === tradeCoin,
          )?.position ?? null,
        dexCrossAccountValue: dexSummary?.crossAccountValue ?? null,
        dexCrossMaintenanceMarginUsed:
          dexSummary?.crossMaintenanceMarginUsed ?? null,
        hasOpenOrders:
          !!tradeCoin &&
          state.openOrders.some(order => order.coin === tradeCoin),
        hasPermission: state.hasPermission,
        isUserDataReady: state.isUserDataReady,
        unifiedAvailableAfterMaintenance,
        userAbstraction: state.userAbstraction,
        userAbstractionReady: isPerpsUserAbstractionReadyForAccount(state),
      };
    }),
  );
  const [form, setForm] = useState(() =>
    createPerpsProTradeFormState({
      amountUnit: preferences.amountUnit,
      orderType: preferences.orderType,
      tpSlModes: tpSlModePreferences.opening,
    }),
  );
  const formRef = useRef(form);
  formRef.current = form;
  const tradeInputFocusOwnerRef = useRef<PerpsProTradeInputFocusOwner>(null);
  const handleTpSlFocusChange = useCallback(
    (kind: 'sl' | 'tp', focused: boolean) => {
      if (focused) {
        tradeInputFocusOwnerRef.current = kind;
      } else if (tradeInputFocusOwnerRef.current === kind) {
        tradeInputFocusOwnerRef.current = null;
      }
    },
    [],
  );
  const [leverageConfigurationState, setLeverageConfigurationState] = useState<
    PerpsProLeverageConfiguration & { scopeKey: string | null }
  >({
    scopeKey: null,
    type: 'isolated',
    value: 1,
  });
  const [review, setReview] = useState<
    | PerpsProAttachedTpSlCommand
    | PerpsProOpenOrderCommand
    | PerpsProScaleOrderPreview
    | PerpsProTwapOrderCommand
    | null
  >(null);
  const [pending, setPending] = useState(false);
  const [scaleReceipts, setScaleReceipts] = useState<
    {
      command: PerpsProScaleOrderCommand;
      accepted: number;
      rejected: number;
      unresolved: number;
    }[]
  >([]);
  const [scaleDismissNotices] = useState(
    () => new WeakMap<PerpsProScaleOrderPreview, string>(),
  );
  const onScaleReviewDismissed = useCallback(
    (preview: PerpsProScaleOrderPreview) => {
      setReview(value => (value === preview ? null : value));
      const message = scaleDismissNotices.get(preview);
      scaleDismissNotices.delete(preview);
      if (
        message &&
        getPerpsAccountRuntimeContext().generation ===
          preview.accountGeneration &&
        currentMarketKeyRef.current === preview.marketKey
      ) {
        showToast(message, 'error');
      }
    },
    [scaleDismissNotices],
  );
  const [skipConfirmation, setSkipConfirmation] = useState(false);
  const [amountSource, setAmountSource] =
    useState<PerpsProTradeAmountSource>('manual');
  const [percentage, setPercentageState] = useState(0);
  const [priceFillFeedback, setPriceFillFeedback] = useState<{
    field: 'limitPrice' | 'sl' | 'tp' | 'triggerPrice';
    revision: number;
  } | null>(null);
  const amountSourceRef = useRef<PerpsProTradeAmountSource>('manual');
  const percentageRef = useRef(0);
  const priceFillRevisionRef = useRef(0);
  const amountDraftRef = useRef(createPerpsProTradeAmountDraft());
  const latestTradeRef = useRef<PerpsLatestTrade | null>(null);
  const shouldAutoFillLimitPriceRef = useRef(form.orderType === 'limit');
  amountSourceRef.current = amountSource;
  percentageRef.current = percentage;
  const formRevisionRef = useRef(0);
  const pendingRef = useRef(false);
  const dirtyConfigurationRef = useRef(false);
  const appliedConfigurationRef = useRef<{
    accountIdentity: string;
    leverage: number;
    marginMode: 'cross' | 'isolated';
    marketKey: string;
  } | null>(null);
  const marketKeyRef = useRef<string | null>(null);
  const configurationAccountIdentityRef = useRef<string | null>(null);
  const currentMarketKeyRef = useRef<string | null>(market?.marketKey ?? null);
  const currentMidPriceRef = useRef<string | null>(
    market?.marketData.midPx || null,
  );
  const currentBboSessionKeyRef = useRef<string | null>(bboSessionKey);
  const currentBboStatusRef = useRef(bboStatus);
  const currentBboBookRef = useRef<L2Book | null>(bboBook);
  const currentBboPricesRef = useRef(bboPrices);
  currentMarketKeyRef.current = market?.marketKey ?? null;
  currentMidPriceRef.current = market?.marketData.midPx || null;
  currentBboSessionKeyRef.current = bboSessionKey;
  currentBboStatusRef.current = bboStatus;
  currentBboBookRef.current = bboBook;
  currentBboPricesRef.current = bboPrices;

  const scopedActiveAssetData =
    activeAssetData &&
    accountFacts.account &&
    activeAssetData.coin === tradeCoin &&
    activeAssetData.user.toLowerCase() ===
      accountFacts.account.address.toLowerCase()
      ? activeAssetData
      : null;
  const { execute: executeAttachedTpSl } = usePerpsProAttachedTpSlExecution({
    active: executionActive,
    market,
    refreshActiveAssetData,
  });

  const currentPosition = accountFacts.currentPosition;
  const hasOpenOrders = accountFacts.hasOpenOrders;
  const accountIdentity = accountFacts.account
    ? getPerpsRuntimeIdentity(accountFacts.account)
    : null;
  const currentPositionSize = new BigNumber(currentPosition?.szi ?? 0);
  const hasCurrentPosition =
    currentPositionSize.isFinite() && currentPositionSize.abs().gt(0);
  const marginModeConstraint = normalizePerpsMarketMarginMode(
    market?.marketData.marginMode,
    market?.marketData.onlyIsolated,
  );
  const currentAccountLeverageConfiguration =
    scopedActiveAssetData?.leverage ?? accountLeverageConfiguration;
  const initialLeverageConfiguration = useMemo(
    () =>
      resolvePerpsProInitialLeverage({
        accountConfiguration: currentAccountLeverageConfiguration,
        marginModeConstraint,
        maxLeverage: market?.marketData.maxLeverage ?? 1,
        position: hasCurrentPosition ? currentPosition?.leverage : null,
        zeroAddressBaseline: zeroAddressLeverageBaseline,
      }),
    [
      currentAccountLeverageConfiguration,
      currentPosition?.leverage,
      hasCurrentPosition,
      market?.marketData.maxLeverage,
      marginModeConstraint,
      zeroAddressLeverageBaseline,
    ],
  );
  const leverageConfigurationScopeKey = market
    ? `${accountIdentity ?? 'disconnected'}\u0000${market.marketKey}`
    : null;
  const leverageConfiguration =
    leverageConfigurationState.scopeKey === leverageConfigurationScopeKey
      ? leverageConfigurationState
      : {
          ...initialLeverageConfiguration,
          scopeKey: leverageConfigurationScopeKey,
        };
  const marginMode = leverageConfiguration.type;
  const leverage = leverageConfiguration.value;
  const applyLeverageConfiguration = useCallback(
    (configuration: PerpsProLeverageConfiguration, scopeKey: string | null) => {
      setLeverageConfigurationState(current =>
        current.scopeKey === scopeKey &&
        current.type === configuration.type &&
        current.value === configuration.value
          ? current
          : { ...configuration, scopeKey },
      );
    },
    [],
  );

  const crossMarginAvailableAfterMaintenance = useMemo(
    () =>
      resolvePerpsProCrossMarginAvailableAfterMaintenance({
        accountFactsReady:
          accountFacts.isUserDataReady && accountFacts.userAbstractionReady,
        dexCrossAccountValue: accountFacts.dexCrossAccountValue,
        dexCrossMaintenanceMarginUsed:
          accountFacts.dexCrossMaintenanceMarginUsed,
        unifiedAvailableAfterMaintenance:
          accountFacts.unifiedAvailableAfterMaintenance,
        userAbstraction: accountFacts.userAbstraction,
      }),
    [
      accountFacts.dexCrossAccountValue,
      accountFacts.dexCrossMaintenanceMarginUsed,
      accountFacts.isUserDataReady,
      accountFacts.unifiedAvailableAfterMaintenance,
      accountFacts.userAbstraction,
      accountFacts.userAbstractionReady,
    ],
  );

  useEffect(() => {
    if (configurationAccountIdentityRef.current === accountIdentity) {
      return;
    }
    configurationAccountIdentityRef.current = accountIdentity;
    appliedConfigurationRef.current = null;
    dirtyConfigurationRef.current = false;
    applyLeverageConfiguration(
      initialLeverageConfiguration,
      leverageConfigurationScopeKey,
    );
    setReview(null);
  }, [
    accountIdentity,
    applyLeverageConfiguration,
    initialLeverageConfiguration,
    leverageConfigurationScopeKey,
  ]);

  useEffect(() => {
    const marketKey = market?.marketKey ?? null;
    if (marketKeyRef.current === marketKey) {
      return;
    }
    marketKeyRef.current = marketKey;
    appliedConfigurationRef.current = null;
    dirtyConfigurationRef.current = false;
    applyLeverageConfiguration(
      initialLeverageConfiguration,
      leverageConfigurationScopeKey,
    );
    amountDraftRef.current = createPerpsProTradeAmountDraft();
    amountSourceRef.current = 'manual';
    latestTradeRef.current = null;
    percentageRef.current = 0;
    shouldAutoFillLimitPriceRef.current = formRef.current.orderType === 'limit';
    tradeInputFocusOwnerRef.current = null;
    setAmountSource('manual');
    setPercentageState(0);
    setPriceFillFeedback(null);
    formRevisionRef.current += 1;
    setForm(current => {
      const next = {
        ...current,
        amount: '',
        attachedTpSl: clearPerpsProTpSlForMarketChange(current.attachedTpSl),
        bboEnabled: false,
        conditionalLimitPrice: '',
        limitPrice: '',
        triggerPrice: '',
        scaleLowerPrice: '',
        scaleUpperPrice: '',
        scaleCount: '',
        twapDuration: '',
        twapRandomize: false,
      };
      formRef.current = next;
      return next;
    });
    setReview(null);
  }, [
    applyLeverageConfiguration,
    initialLeverageConfiguration,
    leverageConfigurationScopeKey,
    market,
  ]);

  useEffect(() => {
    const applied = appliedConfigurationRef.current;
    if (
      applied &&
      applied.accountIdentity === accountIdentity &&
      applied.marketKey === market?.marketKey
    ) {
      const authoritativeConfigurationReady =
        hasCurrentPosition || !!currentAccountLeverageConfiguration;
      if (
        !authoritativeConfigurationReady ||
        applied.marginMode !== initialLeverageConfiguration.type ||
        applied.leverage !== initialLeverageConfiguration.value
      ) {
        return;
      }
      appliedConfigurationRef.current = null;
    }
    if (dirtyConfigurationRef.current || !market) {
      return;
    }
    applyLeverageConfiguration(
      initialLeverageConfiguration,
      leverageConfigurationScopeKey,
    );
  }, [
    accountIdentity,
    applyLeverageConfiguration,
    currentAccountLeverageConfiguration,
    hasCurrentPosition,
    initialLeverageConfiguration,
    leverageConfigurationScopeKey,
    market,
  ]);

  const patchForm = useCallback((patch: Partial<typeof form>) => {
    formRevisionRef.current += 1;
    setForm(current => {
      const next = { ...current, ...patch };
      formRef.current = next;
      return next;
    });
  }, []);
  useEffect(() => {
    // A backgrounded or temporarily unready scene still owns its draft.
    // Only navigation away clears Count; patchForm also invalidates old previews.
    if (!routeFocused && formRef.current.scaleCount !== '') {
      patchForm({ scaleCount: '' });
    }
  }, [patchForm, routeFocused]);
  const marketPrice =
    market?.marketData.midPx || market?.marketData.markPx || '';
  const maxDisplayMarketPrice =
    positive(market?.marketData.midPx)?.toFixed() ??
    positive(market?.marketData.markPx)?.toFixed() ??
    '';
  const displayReferencePrice = getPerpsProTradeDisplayReferencePrice({
    form,
    marketPrice,
  });
  const amountDecimals = getPerpsProAmountInputDecimals({
    amountUnit: form.amountUnit,
    szDecimals: market?.marketData.szDecimals ?? 0,
  });
  const setPrice = useCallback(
    (
      field: 'conditionalLimitPrice' | 'limitPrice' | 'triggerPrice',
      value: string,
    ) => {
      const price = sanitizePerpsProPriceEditingInput(
        value,
        market?.marketData.szDecimals ?? 0,
      );
      if (field === 'limitPrice') {
        shouldAutoFillLimitPriceRef.current = false;
      }
      patchForm({ [field]: price });
    },
    [market?.marketData.szDecimals, patchForm],
  );
  const getLatestLimitPrice = useCallback(
    () =>
      latestTradeRef.current
        ? sanitizePerpsProPriceInput(
            latestTradeRef.current.price,
            market?.marketData.szDecimals ?? 0,
          )
        : '',
    [market?.marketData.szDecimals],
  );
  const getOrderBookPriceIntent = useCallback(
    () =>
      resolvePerpsProOrderBookPriceIntent({
        attachedTpSl: formRef.current.attachedTpSl,
        focusOwner: tradeInputFocusOwnerRef.current,
      }),
    [],
  );
  const selectOrderBookPrice = useCallback(
    (
      price: string | null,
      sourceMarketKey: string,
      intent: PerpsProOrderBookPriceIntent = { type: 'tradePrice' },
    ): PerpsProOrderBookPriceSelectionOutcome => {
      const currentForm = formRef.current;
      if (sourceMarketKey !== currentMarketKeyRef.current) {
        return 'rejected';
      }

      let field: 'limitPrice' | 'sl' | 'tp' | 'triggerPrice';
      if (intent.type === 'attachedTpSlPrice') {
        const leg = intent.leg;
        if (
          !currentForm.attachedTpSl.enabled ||
          currentForm.attachedTpSl[leg].mode !== 'price'
        ) {
          return 'rejected';
        }
        field = leg;
      } else if (intent.type === 'tradePrice') {
        if (currentForm.orderType === 'limit') {
          if (currentForm.bboEnabled) {
            return 'rejected';
          }
          field = 'limitPrice';
        } else if (currentForm.orderType === 'conditional') {
          field = 'triggerPrice';
        } else {
          return 'rejected';
        }
      } else {
        return 'rejected';
      }

      const normalizedPrice =
        price == null
          ? ''
          : sanitizePerpsProPriceInput(
              price,
              market?.marketData.szDecimals ?? 0,
            );
      if (!positive(normalizedPrice)) {
        return 'invalidPrice';
      }

      if (field === 'limitPrice' || field === 'triggerPrice') {
        setPrice(field, normalizedPrice);
      } else {
        patchForm({
          attachedTpSl: {
            ...currentForm.attachedTpSl,
            [field]: {
              ...currentForm.attachedTpSl[field],
              rawMagnitude: normalizedPrice,
            },
          },
        });
      }
      priceFillRevisionRef.current += 1;
      setPriceFillFeedback({
        field,
        revision: priceFillRevisionRef.current,
      });
      return 'accepted';
    },
    [market?.marketData.szDecimals, patchForm, setPrice],
  );
  const applyOrderType = useCallback(
    (orderType: PerpsProTradeOrderType) => {
      const currentForm = formRef.current;
      if (currentForm.orderType === orderType) {
        return;
      }

      const latestPrice = getLatestLimitPrice();
      const nextForm = {
        ...currentForm,
        amount: '',
        amountUnit:
          orderType === 'scale' ? ('base' as const) : preferences.amountUnit,
        scaleLowerPrice: '',
        scaleUpperPrice: '',
        scaleCount: '',
        twapDuration: '',
        twapRandomize: false,
        scaleDistribution: 'flat' as const,
        ...(orderType === 'scale' || orderType === 'twap'
          ? {
              bboEnabled: false,
              attachedTpSl: { ...currentForm.attachedTpSl, enabled: false },
              tif: 'Gtc' as const,
            }
          : {}),
        conditionalLimitPrice: '',
        ...(orderType === 'limit'
          ? {
              bboEnabled: false,
              limitPrice: latestPrice,
            }
          : {}),
        orderType,
        triggerPrice: '',
      };

      amountDraftRef.current = createPerpsProTradeAmountDraft();
      amountSourceRef.current = 'manual';
      percentageRef.current = 0;
      shouldAutoFillLimitPriceRef.current =
        orderType === 'limit' && !latestPrice;
      formRef.current = nextForm;
      formRevisionRef.current += 1;
      setAmountSource('manual');
      setPercentageState(0);
      setForm(nextForm);
    },
    [getLatestLimitPrice, preferences.amountUnit],
  );
  const applyAmountUnit = useCallback((amountUnit: PerpsProTradeAmountUnit) => {
    const currentForm = formRef.current;
    if (currentForm.orderType === 'scale') {
      amountUnit = 'base';
    }
    if (currentForm.amountUnit === amountUnit) {
      return;
    }

    amountDraftRef.current = createPerpsProTradeAmountDraft();
    amountSourceRef.current = 'manual';
    percentageRef.current = 0;
    setAmountSource('manual');
    setPercentageState(0);
    const nextForm = {
      ...currentForm,
      amount: '',
      amountUnit,
    };
    formRef.current = nextForm;
    formRevisionRef.current += 1;
    setForm(nextForm);
  }, []);
  const setOrderType = useCallback(
    (orderType: PerpsProTradeOrderType) => {
      applyOrderType(orderType);
      void preferences.setOrderType(orderType);
    },
    [applyOrderType, preferences],
  );

  useEffect(() => {
    if (!executionActive || !tradeCoin) {
      latestTradeRef.current = null;
      return;
    }
    return subscribeToPerpsLatestTrade(tradeCoin, snapshot => {
      if (snapshot.identity !== tradeCoin || !snapshot.trade) {
        return;
      }
      latestTradeRef.current = snapshot.trade;
      const currentForm = formRef.current;
      if (
        !shouldAutoFillLimitPriceRef.current ||
        currentForm.orderType !== 'limit' ||
        currentForm.bboEnabled
      ) {
        return;
      }
      const limitPrice = sanitizePerpsProPriceInput(
        snapshot.trade.price,
        market?.marketData.szDecimals ?? 0,
      );
      if (!positive(limitPrice)) {
        return;
      }
      shouldAutoFillLimitPriceRef.current = false;
      patchForm({ limitPrice });
    });
  }, [executionActive, market?.marketData.szDecimals, patchForm, tradeCoin]);

  const enableBbo = useCallback(
    (bboStrategy: PerpsProBboStrategy) => {
      const currentForm = formRef.current;
      if (
        currentForm.orderType !== 'limit' ||
        currentForm.tif !== 'Gtc' ||
        currentForm.attachedTpSl.enabled
      ) {
        return;
      }
      patchForm({
        bboStrategy,
        bboEnabled: true,
      });
    },
    [patchForm],
  );
  const disableBbo = useCallback(() => {
    const currentForm = formRef.current;
    if (currentForm.orderType !== 'limit') {
      return;
    }
    const limitPrice = getLatestLimitPrice();
    shouldAutoFillLimitPriceRef.current = !limitPrice;
    patchForm({ bboEnabled: false, limitPrice });
  }, [getLatestLimitPrice, patchForm]);
  const setTif = useCallback(
    (tif: PerpsProTradeTif) => {
      const currentForm = formRef.current;
      if (
        currentForm.orderType !== 'limit' &&
        currentForm.orderType !== 'scale'
      ) {
        return;
      }
      if (!currentForm.bboEnabled || tif === 'Gtc') {
        patchForm({ tif });
        return;
      }
      const limitPrice = getLatestLimitPrice();
      shouldAutoFillLimitPriceRef.current = !limitPrice;
      patchForm({ bboEnabled: false, limitPrice, tif });
    },
    [getLatestLimitPrice, patchForm],
  );

  useEffect(() => {
    if (!preferences.hydrated) {
      return;
    }
    applyOrderType(preferences.orderType);
    applyAmountUnit(preferences.amountUnit);
  }, [
    applyAmountUnit,
    applyOrderType,
    preferences.amountUnit,
    preferences.hydrated,
    preferences.orderType,
  ]);

  useEffect(() => {
    if (!tpSlModePreferences.hydrated) {
      return;
    }
    setForm(current => {
      const slMode =
        current.attachedTpSl.sl.rawMagnitude === ''
          ? tpSlModePreferences.opening.sl
          : current.attachedTpSl.sl.mode;
      const tpMode =
        current.attachedTpSl.tp.rawMagnitude === ''
          ? tpSlModePreferences.opening.tp
          : current.attachedTpSl.tp.mode;
      if (
        slMode === current.attachedTpSl.sl.mode &&
        tpMode === current.attachedTpSl.tp.mode
      ) {
        return current;
      }
      const attachedTpSl = {
        ...current.attachedTpSl,
        sl: { ...current.attachedTpSl.sl, mode: slMode },
        tp: { ...current.attachedTpSl.tp, mode: tpMode },
      };
      const next = { ...current, attachedTpSl };
      formRevisionRef.current += 1;
      formRef.current = next;
      return next;
    });
  }, [
    tpSlModePreferences.hydrated,
    tpSlModePreferences.opening.sl,
    tpSlModePreferences.opening.tp,
  ]);

  const toggleAmountUnit = useCallback(() => {
    if (form.orderType === 'scale') {
      return;
    }
    const next = form.amountUnit === 'quote' ? 'base' : 'quote';
    applyAmountUnit(next);
    void preferences.setAmountUnit(next);
  }, [applyAmountUnit, form.amountUnit, form.orderType, preferences]);

  useEffect(() => {
    if (amountSource !== 'manual' || !amountDraftRef.current.inputSource) {
      return;
    }
    const nextDraft = repricePerpsProTradeAmountDraft({
      draft: amountDraftRef.current,
      price: displayReferencePrice,
      szDecimals: market?.marketData.szDecimals ?? 0,
    });
    amountDraftRef.current = nextDraft;
    const nextAmount = getPerpsProTradeAmountDraftDisplay(
      nextDraft,
      form.amountUnit,
    );
    setForm(current => {
      if (current.amount === nextAmount) {
        return current;
      }
      const next = { ...current, amount: nextAmount };
      formRef.current = next;
      return next;
    });
  }, [
    amountSource,
    displayReferencePrice,
    form.amountUnit,
    market?.marketData.szDecimals,
  ]);

  const marginModeDisabledReason = useMemo(
    () =>
      resolvePerpsProMarginModeDisabledReason({
        hasOpenOrders,
        hasPosition: hasCurrentPosition,
        marginModeConstraint,
      }),
    [hasCurrentPosition, hasOpenOrders, marginModeConstraint],
  );
  const setMarginMode = useCallback(
    async (next: 'cross' | 'isolated') => {
      if (
        !tradeConfigurationReady ||
        !accountFacts.account ||
        !accountIdentity ||
        !market ||
        leveragePending
      ) {
        return false;
      }
      if (next === marginMode) {
        return true;
      }
      if (marginModeDisabledReason) {
        showToast(
          t(
            marginModeDisabledReason === 'onlyIsolated'
              ? 'page.perps.pro.trade.onlyIsolatedMargin'
              : 'page.perps.pro.trade.marginModeUnavailable',
          ),
          'error',
        );
        return false;
      }
      dirtyConfigurationRef.current = true;
      const expectedMarketKey = market.marketKey;
      const expectedAccountIdentity = accountIdentity;
      const success = await updateLeverageRequest({
        account: accountFacts.account,
        action: 'marginMode',
        coin: market.canonicalCoin,
        currentIsCross: marginMode === 'cross',
        currentLeverage: leverage,
        isCross: next === 'cross',
        leverage,
        maxLeverage: market.marketData.maxLeverage,
      });
      if (!success) {
        dirtyConfigurationRef.current = false;
        return false;
      }
      const liveAccount = perpsStore.getState().currentPerpsAccount;
      if (
        currentMarketKeyRef.current !== expectedMarketKey ||
        !liveAccount ||
        getPerpsRuntimeIdentity(liveAccount) !== expectedAccountIdentity
      ) {
        dirtyConfigurationRef.current = false;
        return false;
      }
      setLeverageConfigurationState({
        scopeKey: leverageConfigurationScopeKey,
        type: next,
        value: leverage,
      });
      appliedConfigurationRef.current = {
        accountIdentity,
        leverage,
        marginMode: next,
        marketKey: market.marketKey,
      };
      dirtyConfigurationRef.current = false;
      return true;
    },
    [
      accountFacts.account,
      accountIdentity,
      leverage,
      leveragePending,
      leverageConfigurationScopeKey,
      marginMode,
      marginModeDisabledReason,
      market,
      t,
      tradeConfigurationReady,
      updateLeverageRequest,
    ],
  );
  const confirmLeverage = useCallback(
    async (next: number) => {
      if (
        !accountFacts.account ||
        !accountIdentity ||
        !market ||
        leveragePending ||
        !tradeConfigurationReady
      ) {
        return false;
      }
      const max = Math.max(1, market.marketData.maxLeverage);
      const normalized = Math.min(max, Math.max(1, Math.round(next)));
      const success = await updateLeverageRequest({
        account: accountFacts.account,
        coin: market.canonicalCoin,
        currentIsCross: marginMode === 'cross',
        currentLeverage: leverage,
        isCross: marginMode === 'cross',
        leverage: normalized,
        maxLeverage: max,
      });
      if (!success) {
        return false;
      }
      setLeverageConfigurationState({
        scopeKey: leverageConfigurationScopeKey,
        type: marginMode,
        value: normalized,
      });
      appliedConfigurationRef.current = {
        accountIdentity,
        leverage: normalized,
        marginMode,
        marketKey: market.marketKey,
      };
      dirtyConfigurationRef.current = false;
      return true;
    },
    [
      accountFacts.account,
      accountIdentity,
      leverage,
      leveragePending,
      leverageConfigurationScopeKey,
      marginMode,
      market,
      tradeConfigurationReady,
      updateLeverageRequest,
    ],
  );

  const getBboPrice = useCallback(
    (side: PerpsProTradeSide) =>
      resolvePerpsProBboPrice({
        isBuy: side === 'buy',
        prices: bboPrices,
        strategy: form.bboStrategy,
      }),
    [bboPrices, form.bboStrategy],
  );
  const reduceOnlyAvailability = useMemo(
    () =>
      getPerpsProReduceOnlyAvailability({
        currentPositionSize: currentPosition?.szi,
        isUserDataReady: accountFacts.isUserDataReady,
        reduceOnly: form.reduceOnly,
      }),
    [accountFacts.isUserDataReady, currentPosition?.szi, form.reduceOnly],
  );

  useEffect(() => {
    if (
      !accountFacts.isUserDataReady ||
      !market?.marketKey ||
      !form.reduceOnly ||
      reduceOnlyAvailability.hasPosition
    ) {
      return;
    }
    setForm(current =>
      current.reduceOnly ? { ...current, reduceOnly: false } : current,
    );
  }, [
    accountFacts.isUserDataReady,
    form.reduceOnly,
    market?.marketKey,
    reduceOnlyAvailability.hasPosition,
  ]);

  const getSideExecutionPrice = useCallback(
    (side: PerpsProTradeSide) =>
      getPerpsProTradeExecutionPrice({
        bboPrice: getBboPrice(side),
        form,
        marketPrice,
      }),
    [form, getBboPrice, marketPrice],
  );
  const getMaxBase = useCallback(
    (side: PerpsProTradeSide) => {
      if (form.reduceOnly) {
        const sideUnavailable =
          side === 'buy'
            ? reduceOnlyAvailability.buyUnavailable
            : reduceOnlyAvailability.sellUnavailable;
        return sideUnavailable
          ? new BigNumber(0)
          : new BigNumber(currentPosition?.szi ?? 0).abs();
      }
      const serverMaxBase =
        scopedActiveAssetData?.maxTradeSzs[side === 'buy' ? 0 : 1] ?? '0';
      const maxReferencePrice = getPerpsProMaxDisplayReferencePrice({
        form,
        marketPrice: maxDisplayMarketPrice,
      });
      return new BigNumber(
        resolvePerpsProMaxBaseCapacity({
          availableQuote: scopedActiveAssetData
            ? BigNumber.min(
                scopedActiveAssetData.availableToTrade[0],
                scopedActiveAssetData.availableToTrade[1],
              ).toFixed()
            : '0',
          conditionalExecution: form.conditionalExecution,
          currentPositionSize: currentPosition?.szi,
          leverage,
          markPrice: market?.marketData.markPx ?? '',
          orderType: form.orderType,
          referencePrice: maxReferencePrice,
          serverMaxBase,
          side,
          szDecimals: market?.marketData.szDecimals ?? 0,
        }),
      );
    },
    [
      currentPosition?.szi,
      form,
      leverage,
      market?.marketData.markPx,
      market?.marketData.szDecimals,
      maxDisplayMarketPrice,
      reduceOnlyAvailability.buyUnavailable,
      reduceOnlyAvailability.sellUnavailable,
      scopedActiveAssetData,
    ],
  );
  const getMaxDisplayAmount = useCallback(
    (side: PerpsProTradeSide) =>
      getPerpsProMaxDisplayAmount({
        amountUnit: form.amountUnit,
        maxBase: getMaxBase(side).toFixed(),
        referencePrice: getPerpsProMaxDisplayReferencePrice({
          form,
          marketPrice: maxDisplayMarketPrice,
        }),
      }),
    [form, getMaxBase, maxDisplayMarketPrice],
  );
  const setAmount = useCallback(
    (value: string) => {
      const amount = sanitizePerpsProDecimalInput(value, amountDecimals);
      amountDraftRef.current = updatePerpsProTradeAmountDraft({
        amount,
        amountUnit: form.amountUnit,
        price: displayReferencePrice,
        szDecimals: market?.marketData.szDecimals ?? 0,
      });
      amountSourceRef.current = 'manual';
      percentageRef.current = 0;
      setAmountSource('manual');
      setPercentageState(0);
      patchForm({ amount });
    },
    [
      amountDecimals,
      displayReferencePrice,
      form.amountUnit,
      market?.marketData.szDecimals,
      patchForm,
    ],
  );
  const beginAmountEntry = useCallback(() => {
    tradeInputFocusOwnerRef.current = 'amount';
    if (amountSource !== 'slider') {
      return;
    }
    amountDraftRef.current = createPerpsProTradeAmountDraft();
    amountSourceRef.current = 'manual';
    percentageRef.current = 0;
    setAmountSource('manual');
    setPercentageState(0);
    patchForm({ amount: '' });
  }, [amountSource, patchForm]);
  const endAmountEntry = useCallback(() => {
    if (tradeInputFocusOwnerRef.current === 'amount') {
      tradeInputFocusOwnerRef.current = null;
    }
  }, []);
  const getSideProjection = useCallback(
    (side: PerpsProTradeSide) =>
      resolvePerpsProTradeProjection({
        amount: form.amount,
        amountSource,
        amountUnit: form.amountUnit,
        currentPositionSize: currentPosition?.szi,
        displayPrice: displayReferencePrice,
        executionPrice: getSideExecutionPrice(side),
        leverage,
        maxBase: getMaxBase(side).toFixed(),
        percentage,
        reduceOnly: form.reduceOnly,
        side,
        szDecimals: market?.marketData.szDecimals ?? 0,
      }),
    [
      amountSource,
      currentPosition?.szi,
      displayReferencePrice,
      form.amount,
      form.amountUnit,
      form.reduceOnly,
      getMaxBase,
      getSideExecutionPrice,
      leverage,
      market?.marketData.szDecimals,
      percentage,
    ],
  );
  const getSliderButtonDisplayAmount = useCallback(
    (side: PerpsProTradeSide) => {
      if (amountSource !== 'slider' || percentage <= 0) {
        return null;
      }
      if (!getMaxBase(side).gt(0)) {
        return '0';
      }
      const resolved = resolvePerpsProSliderAmount({
        maxBase: getMaxBase(side).toFixed(),
        percentage,
        price: displayReferencePrice,
        szDecimals: market?.marketData.szDecimals ?? 0,
      });
      if (!resolved) {
        return positive(displayReferencePrice) ? '0' : null;
      }
      return form.amountUnit === 'base'
        ? resolved.baseSize
        : resolved.quoteAmount;
    },
    [
      amountSource,
      displayReferencePrice,
      form.amountUnit,
      getMaxBase,
      market?.marketData.szDecimals,
      percentage,
    ],
  );
  const getSideMarketOrderProjection = useCallback(
    (side: PerpsProTradeSide) => {
      if (!market || form.orderType !== 'market') {
        return null;
      }
      const projection = getSideProjection(side);
      if (!projection) {
        return null;
      }
      return resolvePerpsProMarketOrderProjection({
        baseSize: projection.baseSize,
        book: bboBook,
        coin: market.canonicalCoin,
        midPrice: market.marketData.midPx,
        sessionKey: bboSessionKey,
        side,
        status: bboStatus,
        szDecimals: market.marketData.szDecimals,
      });
    },
    [
      bboBook,
      bboSessionKey,
      bboStatus,
      form.orderType,
      getSideProjection,
      market,
    ],
  );
  const marketLiquidationBuyBaseSize =
    form.orderType === 'market'
      ? getSideProjection('buy')?.baseSize ?? null
      : null;
  const marketLiquidationSellBaseSize =
    form.orderType === 'market'
      ? getSideProjection('sell')?.baseSize ?? null
      : null;
  const marketLiquidationRiskBySide = useMemo(() => {
    const resolveSide = (side: PerpsProTradeSide) => {
      const baseSize =
        side === 'buy'
          ? marketLiquidationBuyBaseSize
          : marketLiquidationSellBaseSize;
      if (!market || !baseSize) {
        return null;
      }
      return Object.freeze({
        baseSize,
        leverage,
        marginMode,
        risk: resolvePerpsProMarketLiquidationRisk({
          baseSize,
          book: bboBook,
          coin: market.canonicalCoin,
          crossMarginAvailableAfterMaintenance,
          currentPosition,
          leverage,
          maintenanceMarginTiers: market.marketData.maintenanceMarginTiers,
          marginMode,
          markPrice: market.marketData.markPx,
          midPrice: market.marketData.midPx,
          pxDecimals: market.marketData.pxDecimals,
          sessionKey: bboSessionKey,
          side,
          status: bboStatus,
          szDecimals: market.marketData.szDecimals,
        }),
      });
    };
    return Object.freeze({
      buy: resolveSide('buy'),
      sell: resolveSide('sell'),
    });
  }, [
    bboBook,
    bboSessionKey,
    bboStatus,
    crossMarginAvailableAfterMaintenance,
    currentPosition,
    leverage,
    marketLiquidationBuyBaseSize,
    marketLiquidationSellBaseSize,
    marginMode,
    market,
  ]);
  const getMarketLiquidationRisk = useCallback(
    ({
      baseSize,
      leverageValue = leverage,
      marginModeValue = marginMode,
      side,
    }: {
      baseSize: string;
      leverageValue?: number;
      marginModeValue?: 'cross' | 'isolated';
      side: PerpsProTradeSide;
    }) => {
      const snapshot = marketLiquidationRiskBySide[side];
      const normalizedBaseSize = positive(baseSize);
      if (
        !snapshot ||
        !normalizedBaseSize?.eq(snapshot.baseSize) ||
        snapshot.leverage !== leverageValue ||
        snapshot.marginMode !== marginModeValue
      ) {
        return null;
      }
      return snapshot.risk;
    },
    [leverage, marginMode, marketLiquidationRiskBySide],
  );
  const getCostDisplayAmount = useCallback(
    (side: PerpsProTradeSide) => {
      const projection = getSideProjection(side);
      if (!projection) {
        return '0';
      }
      const marketProjection = getSideMarketOrderProjection(side);
      if (marketProjection?.source !== 'fullL2') {
        return projection.costQuote;
      }
      const netNewBase = positive(projection.netNewBaseSize);
      return netNewBase
        ? netNewBase
            .multipliedBy(marketProjection.estimatedEntryPrice)
            .dividedBy(Math.max(1, leverage))
            .toFixed(2)
        : '0';
    },
    [getSideMarketOrderProjection, getSideProjection, leverage],
  );
  const setPercentage = useCallback(
    (percent: number) => {
      const next = Math.max(0, Math.min(100, percent));
      const nextSource = next === 0 ? 'manual' : 'slider';
      if (next === 0) {
        amountDraftRef.current = createPerpsProTradeAmountDraft();
      }
      amountSourceRef.current = nextSource;
      percentageRef.current = next;
      setAmountSource(nextSource);
      setPercentageState(next);
      patchForm({ amount: next === 0 ? '' : `${next}%` });
    },
    [patchForm],
  );

  const getCommandForm = useCallback(
    (side: PerpsProTradeSide) => {
      const projection = getSideProjection(side);
      const shouldFreezeProjectedBase =
        amountSource === 'slider' ||
        form.orderType === 'twap' ||
        (form.orderType === 'limit' &&
          form.bboEnabled &&
          form.amountUnit === 'quote');
      return projection && shouldFreezeProjectedBase
        ? { ...form, amount: projection.baseSize, amountUnit: 'base' as const }
        : form;
    },
    [amountSource, form, getSideProjection],
  );

  const getTpSlPreviewFacts = useCallback(
    (side: PerpsProTradeSide) => {
      if (
        !market ||
        form.orderType === 'scale' ||
        form.orderType === 'twap' ||
        form.orderType === 'conditional' ||
        (form.orderType === 'limit' && form.bboEnabled)
      ) {
        return null;
      }
      const commandForm = getCommandForm(side);
      if (commandForm.orderType === 'market') {
        const projection = getSideMarketOrderProjection(side);
        if (!projection) {
          return null;
        }
        const expectedEntryPrice =
          resolvePerpsProMarketExpectedEntryPrice(projection);
        const validExpectedEntryPrice = positive(expectedEntryPrice);
        return validExpectedEntryPrice
          ? {
              baseSize: projection.baseSize,
              expectedEntryPrice: validExpectedEntryPrice.toFixed(),
            }
          : null;
      }
      const amount = resolvePerpsProTradeAmount({
        amount: commandForm.amount,
        amountUnit: commandForm.amountUnit,
        price: commandForm.limitPrice,
        szDecimals: market.marketData.szDecimals,
      });
      return amount
        ? {
            baseSize: amount.baseSize,
            expectedEntryPrice: commandForm.limitPrice,
          }
        : null;
    },
    [
      form.bboEnabled,
      form.orderType,
      getCommandForm,
      getSideMarketOrderProjection,
      market,
    ],
  );
  const tpSlPreviewFacts = useMemo(
    () => ({
      buy: getTpSlPreviewFacts('buy'),
      sell: getTpSlPreviewFacts('sell'),
    }),
    [getTpSlPreviewFacts],
  );
  const patchAttachedTpSl = useCallback(
    (attachedTpSl: PerpsProAttachedTpSlDraft) => {
      const currentForm = formRef.current;
      const enablingWhileBboActive =
        attachedTpSl.enabled &&
        !currentForm.attachedTpSl.enabled &&
        currentForm.orderType === 'limit' &&
        currentForm.bboEnabled;
      if (!enablingWhileBboActive) {
        patchForm({ attachedTpSl });
        return;
      }

      const latestPrice = getLatestLimitPrice();
      shouldAutoFillLimitPriceRef.current = !latestPrice;
      patchForm({
        attachedTpSl,
        bboEnabled: false,
        bboStrategy: null,
        limitPrice: latestPrice,
      });
    },
    [getLatestLimitPrice, patchForm],
  );
  const tpSl = usePerpsProTpSl({
    draft: form.attachedTpSl,
    leverage,
    onChange: patchAttachedTpSl,
    onFocusChange: handleTpSlFocusChange,
    onModeChange: (kind, mode) => {
      void tpSlModePreferences.setMode({
        leg: kind,
        mode,
        surface: 'opening',
      });
    },
    order: {
      ...form,
      orderType:
        form.orderType === 'scale' || form.orderType === 'twap'
          ? 'conditional'
          : form.orderType,
    },
    previewFacts: tpSlPreviewFacts,
    pxDecimals: market?.marketData.pxDecimals ?? 2,
    szDecimals: market?.marketData.szDecimals ?? 0,
  });
  const buildReview = useCallback(
    (side: PerpsProTradeSide) => {
      if (!market || (!accountFacts.account && form.orderType !== 'scale')) {
        throw new Error(t('page.perps.pro.trade.accountRequired'));
      }
      const reduceOnlyDirectionUnavailable =
        side === 'buy'
          ? reduceOnlyAvailability.buyUnavailable
          : reduceOnlyAvailability.sellUnavailable;
      if (
        form.orderType !== 'scale' &&
        form.reduceOnly &&
        reduceOnlyDirectionUnavailable
      ) {
        throw new Error(t('page.perps.pro.trade.reduceOnlyUnavailable'));
      }
      const commandForm = getCommandForm(side);
      const hasAttached = commandForm.attachedTpSl.enabled;
      const liveMidPrice = market.marketData.midPx;
      if (
        (commandForm.orderType === 'market' ||
          commandForm.orderType === 'twap' ||
          commandForm.orderType === 'conditional') &&
        !positive(liveMidPrice)
      ) {
        throw new Error(t('page.perps.pro.trade.contextChanged'));
      }
      const marketProjection =
        commandForm.orderType === 'market'
          ? getSideMarketOrderProjection(side)
          : null;
      let expectedEntryPrice =
        commandForm.orderType === 'conditional'
          ? liveMidPrice
          : liveMidPrice || market.marketData.markPx;
      if (commandForm.orderType !== 'scale' && !positive(expectedEntryPrice)) {
        throw new Error(t('page.perps.pro.trade.contextChanged'));
      }
      const generatedAt = Date.now();
      const reviewFacts: PerpsProOrderReviewFacts = Object.freeze({
        amountUnit: form.amountUnit,
        displayBase: market.displayBase,
        displayPair: market.displayPair,
        formRevision: formRevisionRef.current,
        generatedAt,
        leverage,
        marginMode,
        markPrice: market.marketData.markPx,
        marketFillRiskEntryPrice:
          resolvePerpsProMarketExpectedEntryPrice(marketProjection),
        maxLeverage: market.marketData.maxLeverage,
        midPrice: liveMidPrice,
        pxDecimals: market.marketData.pxDecimals,
        quoteAsset: market.quoteAsset,
        sourceTag: market.sourceTag ?? null,
        szDecimals: market.marketData.szDecimals,
      });
      if (commandForm.orderType === 'twap') {
        if (
          !scopedActiveAssetData ||
          formRef.current !== form ||
          !isSamePerpsActionAccount(
            getPerpsAccountRuntimeContext().account,
            accountFacts.account,
          )
        ) {
          throw new PerpsProTwapError('contextChanged');
        }
        return buildPerpsProTwapOrderCommand({
          accountRuntime: getPerpsAccountRuntimeContext(),
          runtime: getPerpsRuntimeSnapshot(),
          coin: market.canonicalCoin,
          dexId: market.marketData.dexId,
          marketKey: market.marketKey,
          form: commandForm,
          side,
          reviewFacts,
          capacity: {
            availableQuote: BigNumber.min(
              ...scopedActiveAssetData.availableToTrade,
            ).toFixed(),
            leverage,
            midPrice: liveMidPrice,
            maxTradeSize:
              scopedActiveAssetData.maxTradeSzs[side === 'buy' ? 0 : 1],
            positionSize: currentPosition?.szi ?? '0',
            maxUsdValueSize: market.marketData.maxUsdValueSize,
          },
        });
      }
      if (commandForm.orderType === 'scale') {
        const accountRuntime = getPerpsAccountRuntimeContext();
        if (
          formRef.current !== form ||
          ((accountRuntime.account || accountFacts.account) &&
            !isSamePerpsActionAccount(
              accountRuntime.account,
              accountFacts.account,
            ))
        ) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        return buildPerpsProScaleOrderPreview({
          accountRuntime,
          runtime: getPerpsRuntimeSnapshot(),
          coin: market.canonicalCoin,
          dexId: market.marketData.dexId,
          marketKey: market.marketKey,
          form: commandForm,
          side,
          reviewFacts,
          positionSize:
            tradeConfigurationReady &&
            accountFacts.account &&
            accountFacts.isUserDataReady
              ? currentPosition?.szi ?? '0'
              : null,
        });
      }
      if (!accountFacts.account) {
        throw new Error(t('page.perps.pro.trade.accountRequired'));
      }
      let marketSnapshot:
        | Omit<
            PerpsProAttachedTpSlCommand['marketSnapshot'],
            'normalizedBaseSize'
          >
        | undefined;
      if (hasAttached && commandForm.orderType === 'market') {
        if (!marketProjection) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        const projectedEntryPrice =
          resolvePerpsProMarketExpectedEntryPrice(marketProjection);
        const validProjectedEntryPrice = positive(projectedEntryPrice);
        if (!validProjectedEntryPrice) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        expectedEntryPrice = validProjectedEntryPrice.toFixed();
        marketSnapshot = {
          entrySource: marketProjection.source,
          expectedEntryPrice,
        };
      } else if (hasAttached) {
        marketSnapshot = {
          entrySource: 'limit',
          expectedEntryPrice: commandForm.limitPrice,
        };
      }
      const parentForm = hasAttached
        ? {
            ...commandForm,
            attachedTpSl: { ...commandForm.attachedTpSl, enabled: false },
          }
        : commandForm;
      const command = buildPerpsProOpenOrderCommand({
        account: accountFacts.account,
        bboPrice: getBboPrice(side),
        bboSessionKey,
        coin: market.canonicalCoin,
        dexId: market.marketData.dexId,
        form: parentForm,
        marketKey: market.marketKey,
        marketPrice:
          commandForm.orderType === 'market'
            ? liveMidPrice
            : expectedEntryPrice,
        maxUsdValueSize: market.marketData.maxUsdValueSize,
        reviewFacts,
        side,
        szDecimals: market.marketData.szDecimals,
      });
      const rawSelectedMaxBase =
        scopedActiveAssetData?.maxTradeSzs[side === 'buy' ? 0 : 1];
      const rawSelectedMaximum = new BigNumber(
        rawSelectedMaxBase ?? Number.NaN,
      );
      const hasKnownSelectedMaximum =
        rawSelectedMaximum.isFinite() && rawSelectedMaximum.gte(0);
      const selectedMaxBase = getMaxBase(side);
      if (
        !commandForm.reduceOnly &&
        hasKnownSelectedMaximum &&
        selectedMaxBase.isFinite() &&
        selectedMaxBase.gte(0) &&
        new BigNumber(command.baseSize).gt(selectedMaxBase)
      ) {
        throw new Error(t('page.perps.pro.trade.insufficientBalance'));
      }
      if (commandForm.reduceOnly) {
        const signedSize = positive(
          new BigNumber(currentPosition?.szi ?? 0).abs(),
        );
        if (!signedSize || new BigNumber(command.baseSize).gt(signedSize)) {
          throw new Error(t('page.perps.pro.trade.reduceOnlyUnavailable'));
        }
      }
      if (!hasAttached) {
        return command;
      }
      if (command.execution.kind === 'limit') {
        expectedEntryPrice = command.execution.limitPrice;
      }
      const risk =
        commandForm.orderType === 'market'
          ? getMarketLiquidationRisk({ baseSize: command.baseSize, side })
          : resolvePerpsProProjectedTradeRisk({
              baseSize: command.baseSize,
              calculateLiquidationPrice: calLiquidationPrice,
              crossMarginAvailableAfterMaintenance,
              currentPosition,
              entryPrice: expectedEntryPrice,
              leverage,
              maintenanceMarginTiers: market.marketData.maintenanceMarginTiers,
              marginMode,
              markPrice: market.marketData.markPx,
              maxLeverage: market.marketData.maxLeverage,
              pxDecimals: market.marketData.pxDecimals,
              side,
            });
      const evaluation = evaluatePerpsProAttachedTpSl({
        baseSize: command.baseSize,
        draft: commandForm.attachedTpSl,
        expectedEntryPrice,
        leverage,
        liquidationPrice: risk?.liquidationPrice ?? null,
        order: { ...commandForm, orderType: commandForm.orderType },
        side,
        szDecimals: market.marketData.szDecimals,
      });
      const errorContext = { side };
      if (evaluation.errors.length > 0) {
        throw new Error(tpSlErrorText(evaluation.errors[0], errorContext));
      }
      if (!marketSnapshot) {
        throw new Error(t('page.perps.pro.trade.contextChanged'));
      }
      return buildPerpsProAttachedTpSlCommand({
        accountRuntime: getPerpsAccountRuntimeContext(),
        amountUnit: form.amountUnit,
        attached: evaluation,
        displayBase: market.displayBase,
        displayPair: market.displayPair,
        formRevision: reviewFacts.formRevision,
        generatedAt: reviewFacts.generatedAt,
        leverage,
        liquidationGap: risk?.gap ?? null,
        marginMode,
        markPrice: market.marketData.markPx,
        maxLeverage: market.marketData.maxLeverage,
        midPrice: reviewFacts.midPrice,
        marketSnapshot: {
          ...marketSnapshot,
          normalizedBaseSize: command.baseSize,
        },
        parent: command,
        pxDecimals: market.marketData.pxDecimals,
        quoteAsset: market.quoteAsset,
        runtime: getPerpsRuntimeSnapshot(),
        sourceTag: reviewFacts.sourceTag,
        szDecimals: market.marketData.szDecimals,
      });
    },
    [
      accountFacts.account,
      accountFacts.isUserDataReady,
      tradeConfigurationReady,
      bboSessionKey,
      currentPosition,
      crossMarginAvailableAfterMaintenance,
      form,
      getBboPrice,
      getCommandForm,
      getMaxBase,
      getMarketLiquidationRisk,
      getSideMarketOrderProjection,
      leverage,
      marginMode,
      market,
      reduceOnlyAvailability.buyUnavailable,
      reduceOnlyAvailability.sellUnavailable,
      scopedActiveAssetData,
      t,
      tpSlErrorText,
    ],
  );

  const resolveLeverageExecutionReadiness = useCallback(
    async ({
      address,
      coin,
      desired,
      expectedAccountIdentity,
      marketKey,
    }: {
      address: string;
      coin: string;
      desired: PerpsProOrderReviewFacts;
      expectedAccountIdentity: string;
      marketKey: string;
    }) => {
      const appliedConfiguration = appliedConfigurationRef.current;
      const appliedMatches =
        appliedConfiguration?.marketKey === marketKey &&
        appliedConfiguration.accountIdentity === expectedAccountIdentity &&
        appliedConfiguration.marginMode === desired.marginMode &&
        appliedConfiguration.leverage === desired.leverage;
      const evaluate = (
        activeLeverage: PerpsProLeverageConfiguration,
      ): 'aligned' | 'contextChanged' | 'needsUpdate' => {
        if (
          activeLeverage.type === desired.marginMode &&
          activeLeverage.value === desired.leverage
        ) {
          return 'aligned';
        }
        if (appliedMatches) {
          return 'aligned';
        }
        return dirtyConfigurationRef.current ? 'needsUpdate' : 'contextChanged';
      };

      if (currentAccountLeverageConfiguration) {
        return evaluate(currentAccountLeverageConfiguration);
      }
      if (appliedMatches) {
        return 'aligned' as const;
      }
      if (dirtyConfigurationRef.current) {
        return 'needsUpdate' as const;
      }

      try {
        const refreshed = await refreshActiveAssetData();
        const refreshedLeverage = getMatchingActiveAssetLeverage(
          refreshed,
          coin,
          address,
        );
        return refreshedLeverage
          ? evaluate(refreshedLeverage)
          : ('contextChanged' as const);
      } catch (error) {
        Sentry.captureException(error, {
          extra: { scene: 'Perps Pro leverage execution preflight' },
        });
        return 'contextChanged' as const;
      }
    },
    [currentAccountLeverageConfiguration, refreshActiveAssetData],
  );

  const execute = useCallback(
    async (command: PerpsProOpenOrderCommand) => {
      if (
        pendingRef.current ||
        !tradeConfigurationReady ||
        !accountFacts.account ||
        !accountIdentity ||
        !market
      ) {
        return;
      }
      if (!hasCurrentPerpPermission()) {
        showToast(t('page.perps.regionNotSupport'), 'error');
        setReview(null);
        return;
      }
      const desired = command.reviewFacts;
      if (!desired) {
        showToast(t('page.perps.pro.trade.contextChanged'), 'error');
        setReview(null);
        return;
      }
      const isConditionalClassificationCurrent = () => {
        if (
          command.execution.kind !== 'conditionalLimit' &&
          command.execution.kind !== 'conditionalMarket'
        ) {
          return true;
        }
        const latestMid = currentMidPriceRef.current;
        if (!positive(latestMid)) {
          return false;
        }
        return (
          inferPerpsProConditionalClassification({
            isBuy: command.side === 'buy',
            referencePrice: latestMid ?? '',
            triggerPrice: command.execution.triggerPrice,
          }) === command.execution.tpsl
        );
      };
      const isSceneCurrent = () =>
        currentMarketKeyRef.current === command.marketKey &&
        accountIdentity === getPerpsRuntimeIdentity(command.account) &&
        formRevisionRef.current === desired.formRevision &&
        (!command.bboSessionKey ||
          currentBboSessionKeyRef.current === command.bboSessionKey) &&
        isConditionalClassificationCurrent();
      if (!isSceneCurrent()) {
        showToast(t('page.perps.pro.trade.contextChanged'), 'error');
        setReview(null);
        return;
      }
      pendingRef.current = true;
      setPending(true);
      try {
        await ensurePerpsActionApproval(accountFacts.account);
        if (!hasCurrentPerpPermission()) {
          showToast(t('page.perps.regionNotSupport'), 'error');
          setReview(null);
          return;
        }
        if (!isSceneCurrent()) {
          showToast(t('page.perps.pro.trade.contextChanged'), 'error');
          setReview(null);
          return;
        }
        const leverageReadiness = await resolveLeverageExecutionReadiness({
          address: command.account.address,
          coin: command.coin,
          desired,
          expectedAccountIdentity: accountIdentity,
          marketKey: command.marketKey,
        });
        if (leverageReadiness === 'contextChanged') {
          showToast(t('page.perps.pro.trade.contextChanged'), 'error');
          setReview(null);
          return;
        }
        if (leverageReadiness === 'needsUpdate') {
          const leverageCommand = buildPerpsUpdateLeverageCommand({
            account: command.account,
            coin: command.coin,
            isCross: desired.marginMode === 'cross',
            leverage: desired.leverage,
            maxLeverage: desired.maxLeverage,
          });
          const leverageResult = await executePerpsUpdateLeverage(
            leverageCommand,
          );
          if (leverageResult.kind !== 'success') {
            if (leverageResult.kind === 'staleContext') {
              showToast(t('page.perps.pro.trade.contextChanged'), 'error');
              setReview(null);
              return;
            }
            throw new Error(leverageResult.error || 'Leverage update failed');
          }
          appliedConfigurationRef.current = {
            accountIdentity,
            leverage: desired.leverage,
            marginMode: desired.marginMode,
            marketKey: command.marketKey,
          };
        }
        let executableCommand = command;
        if (command.execution.kind === 'bboLimit') {
          const liveBook = currentBboBookRef.current;
          const liveSessionKey = currentBboSessionKeyRef.current;
          if (
            currentBboStatusRef.current !== 'ready' ||
            !liveBook ||
            liveBook.coin !== command.coin ||
            !Number.isFinite(liveBook.time) ||
            liveBook.time <= 0 ||
            !liveSessionKey ||
            liveSessionKey !== command.bboSessionKey
          ) {
            throw new Error(t('page.perps.pro.trade.contextChanged'));
          }
          const latePrice = resolvePerpsProBboPrice({
            isBuy: command.side === 'buy',
            prices: currentBboPricesRef.current,
            strategy: command.execution.strategy,
          });
          const price = positive(latePrice);
          if (!price) {
            throw new Error(t('page.perps.pro.trade.contextChanged'));
          }
          const baseSize = positive(command.baseSize);
          if (!baseSize) {
            throw new Error(t('page.perps.pro.trade.contextChanged'));
          }
          const livePosition = perpsStore
            .getState()
            .currentClearinghouseState?.assetPositions.find(
              item => item.position.coin === command.coin,
            )?.position;
          const reduceDirectionInvalid =
            command.reduceOnly &&
            (!livePosition ||
              (command.side === 'buy'
                ? !new BigNumber(livePosition.szi).lt(0)
                : !new BigNumber(livePosition.szi).gt(0)));
          if (reduceDirectionInvalid) {
            throw new Error(t('page.perps.pro.trade.reduceOnlyUnavailable'));
          }
          const quoteAmount = baseSize.multipliedBy(price);
          const maximum = positive(market.marketData.maxUsdValueSize);
          if (
            quoteAmount.lt(PERPS_MINI_USD_VALUE) ||
            (maximum && quoteAmount.gt(maximum))
          ) {
            throw new Error(
              maximum && quoteAmount.gt(maximum)
                ? `Maximum amount is ${maximum.toFixed()}`
                : `Minimum amount is ${
                    resolvePerpsProMinimumOrderAmount({
                      minimumQuoteAmount: PERPS_MINI_USD_VALUE,
                      price: price.toFixed(),
                      szDecimals: market.marketData.szDecimals,
                    })?.displayQuoteAmount ?? PERPS_MINI_USD_VALUE
                  }`,
            );
          }
          executableCommand = finalizePerpsProBboOpenOrderCommand(
            command,
            price.toFixed(),
          );
        }
        const result = await executePerpsProOpenOrder(
          executableCommand,
          undefined,
          isSceneCurrent,
        );
        if (result.failureReason === 'userCancelled') {
          return;
        }
        if (result.failureReason === 'regionRestricted') {
          showToast(t('page.perps.regionNotSupport'), 'error');
          setReview(null);
          return;
        }
        if (result.kind === 'staleContext') {
          showToast(t('page.perps.pro.trade.contextChanged'), 'error');
          setReview(null);
          return;
        }
        if (result.kind === 'unknownOutcome') {
          showToast(t('page.perps.pro.trade.unknownOutcome'), 'error');
          return;
        }
        if (result.kind === 'failed') {
          throw new Error(result.error || 'Order failed');
        }
        showToast(
          t(
            result.kind === 'filled'
              ? 'page.perps.pro.trade.orderFilled'
              : 'page.perps.pro.trade.orderPlaced',
          ),
          'success',
        );
        amountDraftRef.current = createPerpsProTradeAmountDraft();
        amountSourceRef.current = 'manual';
        percentageRef.current = 0;
        patchForm({ amount: '' });
        setAmountSource('manual');
        setPercentageState(0);
        setReview(null);
        dirtyConfigurationRef.current = false;
        await refreshActiveAssetData().catch(error =>
          Sentry.captureException(error),
        );
      } catch (error) {
        if (isPerpsActionUserCancelled(error)) {
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        if (
          (await judgeIsUserAgentIsExpired(message)) ||
          judgeIsBuilderFeeNeedApprove(message)
        ) {
          return;
        }
        showToast(
          orderErrorText(
            message || t('page.perps.pro.trade.orderFailed'),
            command.side,
          ),
          'error',
        );
        Sentry.captureException(
          error instanceof Error ? error : new Error(message),
          {
            extra: { scene: 'Perps Pro open order' },
          },
        );
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    },
    [
      accountFacts.account,
      accountIdentity,
      market,
      orderErrorText,
      patchForm,
      refreshActiveAssetData,
      resolveLeverageExecutionReadiness,
      t,
      tradeConfigurationReady,
    ],
  );

  const ensureAttachedLeverage = useCallback(
    async (command: PerpsProAttachedTpSlCommand) => {
      const desired = command.reviewFacts;
      const commandAccountIdentity = getPerpsRuntimeIdentity(
        command.parent.account,
      );
      const leverageReadiness = await resolveLeverageExecutionReadiness({
        address: command.parent.account.address,
        coin: command.parent.coin,
        desired,
        expectedAccountIdentity: commandAccountIdentity,
        marketKey: command.parent.marketKey,
      });
      if (leverageReadiness === 'aligned') {
        return 'success' as const;
      }
      if (leverageReadiness === 'contextChanged') {
        return 'staleContext' as const;
      }
      const leverageCommand = buildPerpsUpdateLeverageCommand({
        account: command.parent.account,
        coin: command.parent.coin,
        isCross: desired.marginMode === 'cross',
        leverage: desired.leverage,
        maxLeverage: desired.maxLeverage,
      });
      const result = await executePerpsUpdateLeverage(leverageCommand);
      if (result.kind === 'success') {
        appliedConfigurationRef.current = {
          accountIdentity: commandAccountIdentity,
          leverage: desired.leverage,
          marginMode: desired.marginMode,
          marketKey: command.parent.marketKey,
        };
        return 'success' as const;
      }
      if (result.kind === 'staleContext') {
        return 'staleContext' as const;
      }
      return result.failureReason === 'userCancelled'
        ? ('userCancelled' as const)
        : ('failed' as const);
    },
    [resolveLeverageExecutionReadiness],
  );

  const executeAttachedReview = useCallback(
    async (command: PerpsProAttachedTpSlCommand) => {
      if (pendingRef.current || !tradeConfigurationReady) {
        return;
      }
      if (!hasCurrentPerpPermission()) {
        showToast(t('page.perps.regionNotSupport'), 'error');
        setReview(null);
        return;
      }
      if (formRevisionRef.current !== command.reviewFacts.formRevision) {
        showToast(t('page.perps.pro.trade.contextChanged'), 'error');
        setReview(null);
        return;
      }
      pendingRef.current = true;
      setPending(true);
      try {
        const result = await executeAttachedTpSl(
          command,
          ensureAttachedLeverage,
        );
        if (result.kind === 'userCancelled') {
          return;
        }
        if (result.kind === 'staleContext') {
          showToast(
            attachedGuardErrorText({
              leg: result.leg,
              reason:
                result.reason === 'unresolvedSubmission'
                  ? undefined
                  : result.reason,
              side: command.parent.side,
            }),
            'error',
          );
          setReview(null);
          return;
        }
        if (
          result.error &&
          ((await judgeIsUserAgentIsExpired(result.error)) ||
            judgeIsBuilderFeeNeedApprove(result.error))
        ) {
          return;
        }
        if (result.kind === 'requestFailed') {
          const error = result.error
            ? orderErrorText(result.error, command.parent.side)
            : t('page.perps.pro.trade.orderFailed');
          showToast(
            result.reason === 'unresolvedSubmission'
              ? t('page.perps.pro.trade.attachedTpSlUnresolved')
              : error,
            'error',
          );
          return;
        }
        if (result.kind === 'parentRejected') {
          showToast(
            result.error
              ? orderErrorText(result.error, command.parent.side)
              : t('page.perps.pro.trade.attachedTpSlParentRejected'),
            'error',
          );
          return;
        }
        if (result.kind === 'unknownOutcome') {
          showToast(
            [
              result.error
                ? orderErrorText(result.error, command.parent.side)
                : undefined,
              t('page.perps.pro.trade.attachedTpSlUnknown'),
            ]
              .filter(Boolean)
              .join('\n'),
            'error',
          );
          setReview(null);
          return;
        }
        if (result.kind === 'childRejected') {
          showToast(
            [
              result.error
                ? orderErrorText(result.error, command.parent.side)
                : undefined,
              t('page.perps.pro.trade.attachedTpSlChildRejected'),
            ]
              .filter(Boolean)
              .join('\n'),
            'error',
          );
          setReview(null);
          return;
        }
        if (result.kind === 'partialOutcome') {
          showToast(t('page.perps.pro.trade.attachedTpSlPartial'), 'error');
          setReview(null);
          return;
        }
        showToast(
          t(
            result.refreshErrors.length || result.reconciliationErrors.length
              ? 'page.perps.pro.trade.attachedTpSlSubmittedRefreshDelayed'
              : 'page.perps.pro.trade.attachedTpSlSubmitted',
          ),
          'success',
        );
        amountDraftRef.current = createPerpsProTradeAmountDraft();
        amountSourceRef.current = 'manual';
        percentageRef.current = 0;
        patchForm({
          amount: '',
          attachedTpSl: createPerpsProAttachedTpSlDraft(
            tpSlModePreferences.opening,
          ),
        });
        setAmountSource('manual');
        setPercentageState(0);
        dirtyConfigurationRef.current = false;
        setReview(null);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        showToast(
          orderErrorText(
            message || t('page.perps.pro.trade.orderFailed'),
            command.parent.side,
          ),
          'error',
        );
        Sentry.captureException(
          error instanceof Error ? error : new Error(message),
          { extra: { scene: 'Perps Pro attached TP/SL order' } },
        );
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    },
    [
      attachedGuardErrorText,
      ensureAttachedLeverage,
      executeAttachedTpSl,
      orderErrorText,
      patchForm,
      t,
      tpSlModePreferences.opening,
      tradeConfigurationReady,
    ],
  );

  const scaleLiveRef = useRef({
    active: executionActive,
    market,
    activeAsset: scopedActiveAssetData,
  });
  const scaleMountedRef = useRef(true);
  scaleLiveRef.current = {
    active: executionActive,
    market,
    activeAsset: scopedActiveAssetData,
  };
  useEffect(() => {
    scaleMountedRef.current = true;
    return () => {
      scaleMountedRef.current = false;
      scaleLiveRef.current.active = false;
    };
  }, []);
  // A late receipt belongs to the submitting account and market, even when its
  // draft/generation has since changed. Retain it while this Scene is mounted.
  useEffect(() => {
    if (!executionActive || !accountFacts.isUserDataReady) {
      return;
    }
    const receipt = scaleReceipts.find(
      item =>
        item.command.runtimeIdentity === accountIdentity &&
        item.command.marketKey === market?.marketKey,
    );
    if (!receipt) {
      return;
    }
    setScaleReceipts(items => items.filter(item => item !== receipt));
    showToast(
      t('page.perps.pro.scaleOrder.result', {
        accepted: receipt.accepted,
        rejected: receipt.rejected,
        unresolved: receipt.unresolved,
      }),
      receipt.rejected || receipt.unresolved ? 'error' : 'success',
    );
    // Refresh once per receipt, never once per child. Existing WS stays unchanged.
    void Promise.allSettled([
      fetchClearinghouseStateHttp(receipt.command.dexId),
      fetchPositionOpenOrdersHttp(receipt.command.dexId),
      refreshActiveAssetData(),
    ]);
  }, [
    accountFacts.isUserDataReady,
    accountIdentity,
    executionActive,
    market?.marketKey,
    refreshActiveAssetData,
    scaleReceipts,
    t,
  ]);
  const clearSubmittedStrategyDraft = useCallback(
    (type: 'scale' | 'twap') => {
      amountDraftRef.current = createPerpsProTradeAmountDraft();
      amountSourceRef.current = 'manual';
      percentageRef.current = 0;
      setAmountSource('manual');
      setPercentageState(0);
      patchForm(
        type === 'scale'
          ? {
              amount: '',
              scaleLowerPrice: '',
              scaleUpperPrice: '',
              scaleCount: '',
            }
          : { amount: '', twapDuration: '' },
      );
    },
    [patchForm],
  );

  const getScaleContext = useCallback(
    (
      command: PerpsProScaleOrderCommand | PerpsProTwapOrderCommand,
      preflightData?: WsActiveAssetData,
    ): PerpsProScaleContext => {
      const live = scaleLiveRef.current;
      const state = perpsStore.getState();
      const data = preflightData ?? live.activeAsset;
      const matched =
        data &&
        data.coin === command.coin &&
        isSameAddress(data.user, command.account.address);
      const capacity: PerpsProScaleCapacity | null =
        matched &&
        state.isUserDataReady &&
        live.market &&
        (preflightData ||
          (data.leverage.type === command.reviewFacts.marginMode &&
            data.leverage.value === command.reviewFacts.leverage)) &&
        live.market.marketData.szDecimals === command.reviewFacts.szDecimals
          ? {
              availableQuote:
                command.type === 'scaleOrder'
                  ? data.availableToTrade[command.side === 'buy' ? 0 : 1]
                  : BigNumber.min(...data.availableToTrade).toFixed(),
              leverage: command.reviewFacts.leverage,
              markPrice: live.market.marketData.markPx,
              maxTradeSize: data.maxTradeSzs[command.side === 'buy' ? 0 : 1],
              maxUsdValueSize: live.market.marketData.maxUsdValueSize,
              positionSize:
                state.currentClearinghouseState?.assetPositions.find(
                  item => item.position.coin === command.coin,
                )?.position.szi ?? '0',
            }
          : null;
      return {
        active: live.active,
        accountRuntime: getPerpsAccountRuntimeContext(),
        runtime: getPerpsRuntimeSnapshot(),
        marketKey: live.market?.marketKey ?? null,
        coin: live.market?.canonicalCoin ?? '',
        dexId: live.market?.marketData.dexId ?? '',
        formRevision: formRevisionRef.current,
        hasPermission: hasCurrentPerpPermission(),
        capacity,
      };
    },
    [],
  );
  const executeScaleReview = useCallback(
    async (preview: PerpsProScaleOrderPreview) => {
      if (pendingRef.current) {
        return;
      }
      const closeWithError = (message: string) => {
        scaleDismissNotices.set(preview, message);
        setReview(value => (value === preview ? null : value));
      };
      const accountRuntime = getPerpsAccountRuntimeContext();
      const account = accountRuntime.account;
      if (!account) {
        closeWithError(t('page.perps.pro.trade.accountRequired'));
        return;
      }
      const command = buildPerpsProScaleOrderCommand(
        preview,
        accountRuntime,
        getPerpsRuntimeSnapshot(),
      );
      if (!command || !tradeConfigurationReady) {
        closeWithError(t('page.perps.pro.trade.contextChanged'));
        return;
      }
      const current = () =>
        isPerpsProScaleContextCurrent(command, getScaleContext(command));
      pendingRef.current = true;
      setPending(true);
      let dispatched = false;
      try {
        if (!(await ensureCurrentPerpPermission(account))) {
          closeWithError(t('page.perps.regionNotSupport'));
          return;
        }
        if (!current()) {
          closeWithError(t('page.perps.pro.trade.contextChanged'));
          return;
        }
        const fresh =
          (await refreshActiveAssetData()) as WsActiveAssetData | null;
        const capacity = fresh && getScaleContext(command, fresh).capacity;
        if (!current() || !capacity) {
          closeWithError(t('page.perps.pro.trade.contextChanged'));
          return;
        }
        // The exchange size cap reflects the currently applied leverage.
        // Check it again with the final configuration before signing and dispatch.
        validatePerpsProScaleCapacity({
          plan: command.plan,
          facts: capacity,
          reduceOnly: command.reduceOnly,
          side: command.side,
          checkServerMax:
            fresh.leverage.type === command.reviewFacts.marginMode &&
            fresh.leverage.value === command.reviewFacts.leverage,
        });
        await ensurePerpsActionApproval(account);
        if (!current()) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        const desired = command.reviewFacts;
        const readiness = await resolveLeverageExecutionReadiness({
          address: command.account.address,
          coin: command.coin,
          desired,
          expectedAccountIdentity: command.runtimeIdentity,
          marketKey: command.marketKey,
        });
        if (!current() || readiness === 'contextChanged') {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        if (readiness === 'needsUpdate') {
          const result = await executePerpsUpdateLeverage(
            buildPerpsUpdateLeverageCommand({
              account: command.account,
              coin: command.coin,
              isCross: desired.marginMode === 'cross',
              leverage: desired.leverage,
              maxLeverage: desired.maxLeverage,
            }),
          );
          if (result.kind !== 'success') {
            if (
              result.kind === 'failed' &&
              result.failureReason === 'userCancelled'
            ) {
              return;
            }
            throw new Error(t('page.perps.pro.trade.contextChanged'));
          }
        }
        if (!current()) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        const refreshed =
          (await refreshActiveAssetData()) as WsActiveAssetData | null;
        if (
          !current() ||
          !refreshed ||
          refreshed.coin !== command.coin ||
          !isSameAddress(refreshed.user, command.account.address) ||
          refreshed.leverage.type !== desired.marginMode ||
          refreshed.leverage.value !== desired.leverage
        ) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        scaleLiveRef.current.activeAsset = refreshed;
        const sdk = apisPerps.getPerpsSDK();
        const exchange = sdk.exchange;
        if (!exchange) {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        const result = await executePerpsProScaleOrder(command, {
          getContext: () => getScaleContext(command),
          submit: (params, options) =>
            exchange.multiOrderWithOutcome(params, options),
        });
        if (result.kind === 'userCancelled') {
          return;
        }
        if (result.kind === 'contextChanged') {
          throw new Error(t('page.perps.pro.trade.contextChanged'));
        }
        if (result.kind === 'requestFailed') {
          throw new Error(result.error);
        }
        dispatched = true;
        // Clear the consumed preview before any read requests; keep its original ownership.
        if (!scaleMountedRef.current) {
          return;
        }
        setReview(value => (value === preview ? null : value));
        // Clearing this draft advances its revision. Reconcile against the new
        // revision only when we cleared the submitting draft ourselves.
        let receiptRevision = command.reviewFacts.formRevision;
        if (result.kind !== 'allRejected' && current()) {
          clearSubmittedStrategyDraft('scale');
          receiptRevision = formRevisionRef.current;
        }
        const reconciled = await reconcilePerpsProScaleOrders(command, result, {
          isCurrent: () =>
            isPerpsProScaleContextCurrent(
              command,
              getScaleContext(command),
              receiptRevision,
            ),
          getOrderStatus: (cloid, address) =>
            sdk.info.getOrderStatus(cloid, address),
        });
        if (!scaleMountedRef.current) {
          return;
        }
        const confirmed = reconciled.filter(
          item =>
            item.response.status === 'order' &&
            item.response.order?.order?.coin === command.coin &&
            item.response.order.order.cloid?.toLowerCase() ===
              item.cloid.toLowerCase() &&
            (item.response.order.status === 'open' ||
              item.response.order.status === 'filled'),
        ).length;
        const accepted =
          result.legs.filter(leg => leg.kind === 'accepted').length + confirmed;
        const rejected = result.legs.filter(
          leg => leg.kind === 'rejected',
        ).length;
        const unresolved = command.plan.orders.length - accepted - rejected;
        setScaleReceipts(items => [
          ...items,
          { command, accepted, rejected, unresolved },
        ]);
      } catch (error) {
        if (!scaleMountedRef.current || isPerpsActionUserCancelled(error)) {
          return;
        }
        if (dispatched) {
          if (current()) {
            showToast(t('page.perps.pro.scaleOrder.unknown'), 'error');
          }
          return;
        }
        if (error instanceof PerpsProScaleError) {
          if (error.code === 'capacity') {
            closeWithError(t('page.perps.pro.trade.insufficientBalance'));
          } else if (error.code === 'invalidCapacity') {
            closeWithError(t('page.perps.pro.trade.contextChanged'));
          } else {
            closeWithError(t(`page.perps.pro.scaleOrder.errors.${error.code}`));
          }
        } else {
          closeWithError(
            error instanceof Error ? error.message : String(error),
          );
        }
      } finally {
        pendingRef.current = false;
        if (scaleMountedRef.current) {
          setPending(false);
        }
      }
    },
    [
      getScaleContext,
      clearSubmittedStrategyDraft,
      scaleDismissNotices,
      refreshActiveAssetData,
      resolveLeverageExecutionReadiness,
      t,
      tradeConfigurationReady,
    ],
  );

  const getTwapContext = useCallback(
    (command: PerpsProTwapOrderCommand): PerpsProTwapContext => {
      const context = getScaleContext(command);
      return {
        ...context,
        capacity: context.capacity
          ? {
              ...context.capacity,
              midPrice: scaleLiveRef.current.market?.marketData.midPx ?? '',
            }
          : null,
      };
    },
    [getScaleContext],
  );
  const twapReceipts = usePerpsTwapReceipts(accountIdentity);
  useEffect(() => {
    if (!executionActive || !accountFacts.isUserDataReady || !accountIdentity) {
      return;
    }
    const receipt = twapReceipts[0];
    if (!receipt) {
      return;
    }
    consumePerpsTwapReceipt(accountIdentity, receipt.id);
    showToast(
      receipt.kind === 'rejected'
        ? receipt.error ?? t('page.perps.pro.twap.unknown')
        : t(
            `page.perps.pro.twap.${
              receipt.kind === 'running'
                ? 'placed'
                : receipt.kind === 'cancelled'
                ? 'ended'
                : 'unknownOutcome'
            }`,
            { coin: receipt.coin },
          ),
      receipt.kind === 'running' || receipt.kind === 'cancelled'
        ? 'success'
        : 'error',
    );
  }, [
    accountFacts.isUserDataReady,
    accountIdentity,
    executionActive,
    twapReceipts,
    t,
  ]);
  const executeTwapReview = useCallback(
    async (command: PerpsProTwapOrderCommand) => {
      if (pendingRef.current || !tradeConfigurationReady) {
        return;
      }
      const current = () =>
        isPerpsProTwapContextCurrent(command, getTwapContext(command));
      if (!current()) {
        setReview(null);
        showToast(t('page.perps.pro.trade.contextChanged'), 'error');
        return;
      }
      pendingRef.current = true;
      setPending(true);
      try {
        const account = perpsStore.getState().currentPerpsAccount;
        if (!account) {
          return;
        }
        await ensurePerpsActionApproval(account, { builderFee: false });
        if (!current()) {
          return;
        }
        const desired = command.reviewFacts;
        const readiness = await resolveLeverageExecutionReadiness({
          address: command.account.address,
          coin: command.coin,
          desired,
          expectedAccountIdentity: command.runtimeIdentity,
          marketKey: command.marketKey,
        });
        if (!current() || readiness === 'contextChanged') {
          throw new PerpsProTwapError('contextChanged');
        }
        if (readiness === 'needsUpdate') {
          const result = await executePerpsUpdateLeverage(
            buildPerpsUpdateLeverageCommand({
              account: command.account,
              coin: command.coin,
              isCross: desired.marginMode === 'cross',
              leverage: desired.leverage,
              maxLeverage: desired.maxLeverage,
            }),
          );
          if (result.kind !== 'success') {
            if (
              result.kind === 'failed' &&
              result.failureReason === 'userCancelled'
            ) {
              return;
            }
            throw new PerpsProTwapError('contextChanged');
          }
        }
        if (!current()) {
          return;
        }
        const refreshed =
          (await refreshActiveAssetData()) as WsActiveAssetData | null;
        if (
          !current() ||
          !refreshed ||
          refreshed.coin !== command.coin ||
          !isSameAddress(refreshed.user, command.account.address) ||
          refreshed.leverage.type !== desired.marginMode ||
          refreshed.leverage.value !== desired.leverage
        ) {
          throw new PerpsProTwapError('contextChanged');
        }
        scaleLiveRef.current.activeAsset = refreshed;
        const exchange = apisPerps.getPerpsSDK().exchange;
        if (!exchange) {
          throw new PerpsProTwapError('contextChanged');
        }
        const result = await executePerpsProTwapOrder(command, {
          getContext: () => getTwapContext(command),
          submit: (params, options) =>
            exchange.placeTwapOrderWithOutcome(params, options),
        });
        if (
          result.kind === 'running' ||
          result.kind === 'unknownOutcome' ||
          result.kind === 'rejected'
        ) {
          queuePerpsTwapReceipt(command.runtimeIdentity, {
            id: `place:${result.evidence.nonce}:${command.coin}`,
            coin: command.reviewFacts.displayBase,
            kind: result.kind,
            ...(result.kind === 'rejected' ? { error: result.error } : {}),
          });
          void refreshPerpsTwaps(command.account.address);
        }
        if (!scaleMountedRef.current) {
          return;
        }
        setReview(value => (value === command ? null : value));
        if (result.kind === 'userCancelled') {
          return;
        }
        if (result.kind === 'contextChanged') {
          throw new PerpsProTwapError('contextChanged');
        }
        if (result.kind === 'requestFailed') {
          throw new Error(result.error);
        }
        if (result.kind === 'running' || result.kind === 'unknownOutcome') {
          // The receipt branch already refreshes once. Never resend an ambiguous order.
          if (current()) {
            clearSubmittedStrategyDraft('twap');
          }
        }
      } catch (error) {
        if (current() && !isPerpsActionUserCancelled(error)) {
          setReview(null);
          showToast(
            error instanceof PerpsProTwapError
              ? t(`page.perps.pro.twap.errors.${error.code}`)
              : error instanceof Error
              ? error.message
              : String(error),
            'error',
          );
        }
      } finally {
        pendingRef.current = false;
        if (scaleMountedRef.current) {
          setPending(false);
        }
      }
    },
    [
      getTwapContext,
      clearSubmittedStrategyDraft,
      refreshActiveAssetData,
      resolveLeverageExecutionReadiness,
      t,
      tradeConfigurationReady,
    ],
  );

  const submitReview = useCallback(
    async (
      command:
        | PerpsProAttachedTpSlCommand
        | PerpsProOpenOrderCommand
        | PerpsProScaleOrderPreview
        | PerpsProTwapOrderCommand,
    ) =>
      command.type === 'twapOrder'
        ? executeTwapReview(command)
        : command.type === 'scaleOrder'
        ? executeScaleReview(command)
        : command.type === 'openOrderWithAttachedTpSl'
        ? executeAttachedReview(command)
        : execute(command),
    [execute, executeAttachedReview, executeScaleReview, executeTwapReview],
  );

  const requestReview = useCallback(
    async (side: PerpsProTradeSide) => {
      try {
        const isScale = form.orderType === 'scale';
        if (isScale && (!routeFocused || pendingRef.current)) {
          return;
        }
        if (!isScale && !tradeConfigurationReady) {
          return;
        }
        const reviewAccount = perpsStore.getState().currentPerpsAccount;
        if (
          !isScale &&
          reviewAccount &&
          !(await ensureCurrentPerpPermission(reviewAccount))
        ) {
          showToast(t('page.perps.regionNotSupport'), 'error');
          return;
        }
        const command = buildReview(side);
        if (command.type === 'scaleOrder') {
          setSkipConfirmation(false);
          setReview(command);
          return;
        }
        const orderType =
          command.type === 'twapOrder'
            ? 'twap'
            : getReviewParent(command).orderType;
        const skip = await perpsServiceApi.getSkipPerpsProTradeConfirmation(
          orderType,
        );
        if (!hasCurrentPerpPermission()) {
          showToast(t('page.perps.regionNotSupport'), 'error');
          return;
        }
        setSkipConfirmation(skip);
        if (skip) {
          await submitReview(command);
        } else {
          setReview(command);
        }
      } catch (error) {
        showToast(
          error instanceof PerpsProTwapError
            ? t(`page.perps.pro.twap.errors.${error.code}`)
            : error instanceof PerpsProScaleError
            ? t(`page.perps.pro.scaleOrder.errors.${error.code}`)
            : error instanceof Error
            ? error.message
            : String(error),
          'error',
        );
      }
    },
    [
      buildReview,
      form.orderType,
      routeFocused,
      submitReview,
      t,
      tradeConfigurationReady,
    ],
  );

  const confirmReview = useCallback(async () => {
    if (review?.type === 'scaleOrder') {
      return executeScaleReview(review);
    }
    if (!review || !tradeConfigurationReady) {
      return;
    }
    if (!hasCurrentPerpPermission()) {
      showToast(t('page.perps.regionNotSupport'), 'error');
      setReview(null);
      return;
    }
    if (skipConfirmation) {
      const orderType =
        review.type === 'twapOrder'
          ? 'twap'
          : getReviewParent(review).orderType;
      perpsServiceApi
        .setSkipPerpsProTradeConfirmation(orderType, true)
        .catch(error => {
          Sentry.captureException(error, {
            extra: { scene: 'Perps Pro trade confirmation preference' },
          });
        });
    }
    await submitReview(review);
  }, [
    executeScaleReview,
    review,
    skipConfirmation,
    submitReview,
    t,
    tradeConfigurationReady,
  ]);

  const availableQuote = scopedActiveAssetData
    ? BigNumber.min(
        scopedActiveAssetData.availableToTrade[0],
        scopedActiveAssetData.availableToTrade[1],
      ).toFixed()
    : '0';
  const amountUnitLabel =
    form.amountUnit === 'base'
      ? market?.displayBase ?? '-'
      : market?.quoteAsset ?? '-';
  const referenceMaxBase = BigNumber.max(
    getMaxBase('buy'),
    getMaxBase('sell'),
  ).toFixed();
  const resolvedAmount =
    amountSource === 'slider'
      ? resolvePerpsProSliderAmount({
          maxBase: referenceMaxBase,
          percentage,
          price: displayReferencePrice,
          szDecimals: market?.marketData.szDecimals ?? 0,
        })
      : resolvePerpsProTradeAmount({
          amount: form.amount,
          amountUnit: form.amountUnit,
          price: displayReferencePrice,
          szDecimals: market?.marketData.szDecimals ?? 0,
        });
  const showAmountConversion =
    amountSource === 'manual' && resolvedAmount != null;
  const getEstimatedLiquidationPrice = useCallback(
    (side: PerpsProTradeSide) => {
      if (
        !resolvedAmount ||
        form.reduceOnly ||
        !market ||
        form.orderType === 'twap'
      ) {
        return null;
      }
      const projection = getSideProjection(side);
      if (!projection) {
        return '--';
      }
      if (form.orderType === 'market') {
        return (
          getMarketLiquidationRisk({
            baseSize: projection.baseSize,
            side,
          })?.liquidationPrice ?? '--'
        );
      }
      const entryPrice =
        form.orderType === 'conditional' &&
        form.conditionalExecution === 'market'
          ? market.marketData.markPx
          : getSideExecutionPrice(side);
      if (!entryPrice) {
        return '--';
      }
      const risk = resolvePerpsProProjectedTradeRisk({
        baseSize: projection.baseSize,
        calculateLiquidationPrice: calLiquidationPrice,
        crossMarginAvailableAfterMaintenance,
        currentPosition,
        entryPrice,
        leverage,
        maintenanceMarginTiers: market.marketData.maintenanceMarginTiers,
        marginMode,
        markPrice: market.marketData.markPx,
        maxLeverage: market.marketData.maxLeverage,
        pxDecimals: market.marketData.pxDecimals,
        side,
      });
      return risk?.liquidationPrice ?? '--';
    },
    [
      currentPosition,
      crossMarginAvailableAfterMaintenance,
      form.conditionalExecution,
      form.orderType,
      form.reduceOnly,
      getMarketLiquidationRisk,
      getSideExecutionPrice,
      getSideProjection,
      leverage,
      marginMode,
      market,
      resolvedAmount,
    ],
  );
  const estimatedLiquidation = useMemo(() => {
    if (
      !review ||
      review.type === 'scaleOrder' ||
      review.type === 'twapOrder' ||
      !market
    ) {
      return null;
    }
    const parent = getReviewParent(review);
    const reviewFacts = review.reviewFacts;
    if (!reviewFacts) {
      return null;
    }
    if (parent.reduceOnly) {
      return null;
    }
    const bboEntryPrice =
      parent.execution.kind === 'bboLimit' &&
      bboStatus === 'ready' &&
      !!bboSessionKey &&
      parent.bboSessionKey === bboSessionKey
        ? resolvePerpsProBboPrice({
            isBuy: parent.side === 'buy',
            prices: bboPrices,
            strategy: parent.execution.strategy,
          })
        : null;
    if (parent.execution.kind === 'market') {
      const risk = getMarketLiquidationRisk({
        baseSize: parent.baseSize,
        leverageValue: reviewFacts.leverage,
        marginModeValue: reviewFacts.marginMode,
        side: parent.side,
      });
      return risk ? { gap: risk.gap, price: risk.liquidationPrice } : null;
    }
    const entryPrice =
      review.type === 'openOrderWithAttachedTpSl'
        ? review.attached.expectedEntryPrice
        : parent.execution.kind === 'bboLimit'
        ? bboEntryPrice
        : parent.execution.kind === 'limit' ||
          parent.execution.kind === 'conditionalLimit'
        ? parent.execution.limitPrice
        : parent.execution.kind === 'conditionalMarket'
        ? market.marketData.markPx
        : reviewFacts.marketFillRiskEntryPrice;
    if (!entryPrice) {
      return null;
    }
    const risk = resolvePerpsProProjectedTradeRisk({
      baseSize: parent.baseSize,
      calculateLiquidationPrice: calLiquidationPrice,
      crossMarginAvailableAfterMaintenance,
      currentPosition,
      entryPrice,
      leverage: reviewFacts.leverage,
      maintenanceMarginTiers: market.marketData.maintenanceMarginTiers,
      marginMode: reviewFacts.marginMode,
      markPrice: market.marketData.markPx,
      maxLeverage: reviewFacts.maxLeverage,
      pxDecimals: reviewFacts.pxDecimals,
      side: parent.side,
    });
    return risk ? { gap: risk.gap, price: risk.liquidationPrice } : null;
  }, [
    bboPrices,
    bboSessionKey,
    bboStatus,
    currentPosition,
    crossMarginAvailableAfterMaintenance,
    getMarketLiquidationRisk,
    market,
    review,
  ]);

  return {
    amountDecimals,
    amountSource,
    amountUnit: form.amountUnit,
    amountUnitLabel,
    attachedTpSlExecutionEnabled: hasPerpsProAttachedTpSlExecutionCapability(),
    availableQuote,
    beginAmountEntry,
    endAmountEntry,
    closeReview: () => !pendingRef.current && setReview(null),
    confirmLeverage,
    confirmReview,
    onScaleReviewDismissed,
    disableBbo,
    enableBbo,
    form,
    hasPermission: accountFacts.hasPermission,
    getBboPrice,
    getCostDisplayAmount,
    getEstimatedLiquidationPrice,
    getOrderBookPriceIntent,
    getMaxDisplayAmount,
    getSliderButtonDisplayAmount,
    getTwapValidation: (side: PerpsProTradeSide) =>
      validatePerpsProTwapDraft({
        baseSize: getSideProjection(side)?.baseSize ?? null,
        midPrice: market?.marketData.midPx ?? '',
        szDecimals: market?.marketData.szDecimals ?? 0,
        durationDraft: form.twapDuration,
        maximumBaseSize: getMaxBase(side).toFixed(),
      }),
    estimatedLiquidation,
    leverage,
    leveragePending,
    marginMode,
    marginModeDisabledReason,
    market,
    patchForm,
    pending,
    percentage,
    priceFillFeedback,
    reduceOnlyAvailability,
    requestReview,
    resolvedAmount,
    showAmountConversion,
    review,
    setAmount,
    setConditionalExecution: (value: PerpsProConditionalExecution) =>
      patchForm({
        conditionalExecution: value,
        ...(value === 'market' ? { conditionalLimitPrice: '' } : {}),
      }),
    setMarginMode,
    setOrderType,
    setPercentage,
    setPrice,
    selectOrderBookPrice,
    setSkipConfirmation,
    setTif,
    skipConfirmation,
    tpSl,
    toggleAmountUnit,
    tradeConfigurationReady,
  };
};

export type PerpsProTradeController = ReturnType<typeof usePerpsProTrade>;
