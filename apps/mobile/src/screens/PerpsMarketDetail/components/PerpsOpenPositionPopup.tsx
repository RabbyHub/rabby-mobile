import IconSizeInfo from '@/assets2024/icons/perps/PerpsSimpleAccount/size-info.svg';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { makeBottomSheetProps } from '@/components2024/GlobalBottomSheetModal/utils-help';
import { useTheme2024 } from '@/hooks/theme';
import { formatPerpsUsdValue, splitNumberByStep } from '@/utils/number';
import {
  calLiquidationPrice,
  formatPerpsCoin,
  formatTpOrSlPrice,
  isMarketableLimit,
} from '@/utils/perps';
import { createGetStyles2024 } from '@/utils/styles';
import type { BottomSheetScrollViewMethods } from '@gorhom/bottom-sheet';
import { useLatest, useMemoizedFn } from 'ahooks';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Keyboard,
  TouchableOpacity,
  useWindowDimensions,
  View,
  StyleSheet,
  type LayoutRectangle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { apisPerps } from '@/core/apis';
import {
  PerpsOpenPositionCheckPopup,
  type WalletFundingCheckConfig,
} from './PerpsOpenPositionCheckPopup';
import { AssetAvatar } from '@/components';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  computeSettledOpenPositionSize,
  estimateWalletAvailableBalance,
  getPerpsWalletTokenUsdValue,
  isPerpsArbDirectDepositToken,
  isPerpsDirectDepositToken,
  isPerpsHypeDepositToken,
  resolveEstimatedDepositReceiveUsd,
  resolveWalletDepositUsd,
  resolveWalletOrderMarginUsd,
  validateWalletFundingMargin,
  WALLET_DEPOSIT_MIN_USD,
} from './walletFunding/walletFundingMath';
import {
  PerpsPayWithPopup,
  type PerpsFundingSource,
} from './walletFunding/PerpsPayWithPopup';
import { usePerpsWalletDepositTokens } from './walletFunding/usePerpsWalletDepositTokens';
import { useWalletFundedOpenPosition } from './walletFunding/useWalletFundedOpenPosition';

const isAndroid = Platform.OS === 'android';
import {
  PERPS_EXCHANGE_FEE_NUMBER,
  PERPS_MAX_NTL_VALUE,
  PERPS_MINI_USD_VALUE,
  PerpsOpenOrderType,
} from '@/constant/perps';
import BigNumber from 'bignumber.js';
import { useUsdInput } from '@/hooks/useUsdInput';
import { useTipsPopup } from '@/hooks/useTipsPopup';
import {
  MarketData,
  perpsStore,
  setMarginModeForCoin,
} from '@/hooks/perps/usePerpsStore';
import { PerpEditTpSlPriceTag } from './PerpEditTpSlPriceTag';
import { PerpEditLimitPriceTag } from './PerpEditLimitPriceTag';
import { useMarketSlippage } from '../hooks/useMarketSlippage';
import { useCrossMarginAvailableAfterMaintenance } from '../hooks/useCrossMarginAvailable';
import { PerpsSlider } from './PerpsSlider';
import {
  WsActiveAssetCtx,
  WsActiveAssetData,
} from '@rabby-wallet/hyperliquid-sdk';
import IconSwitchMode from '@/assets2024/icons/perps/icon-switch-mode.svg';
import RcPerpsChevronRight from '@/assets2024/icons/perps/PerpsHeaderBack.svg';
import { PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE } from '@/screens/PerpsPro/components/common/perpsProSingleLineInput';
import { SIMPLE_ACCOUNT_COLORS } from './account/visual';
import { PerpMarginModePopup } from './PerpMarginModePopup';
import { PerpsAccentButton } from './PerpsAccentButton';
import {
  PerpsKeyboardSheetContent,
  useRevealSectionOnFocus,
} from './PerpsKeyboardSheetContent';
import { PerpsSheetAmountInput } from './PerpsSheetAmountInput';
import { useShallow } from 'zustand/shallow';
import { resolvePerpsProProjectedTradeRisk } from '@/screens/PerpsPro/model/tradeRisk';
import { usePerpsProLeverageUpdate } from '@/screens/PerpsPro/scene/usePerpsProLeverageUpdate';
import { showToast } from '@/hooks/perps/showToast';
import { Text, type TextInput } from '@/components/Typography';
import {
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { formatPerpsNumber } from '../../../../../../packages/biz-utils/src/isomorphic/biz-number';

export const PerpsOpenPositionPopup: React.FC<{
  visible?: boolean;
  direction: 'Long' | 'Short';
  providerFee: number;
  coin: string;
  coinLogo?: string;
  markPrice: number;
  leverageRang: [number, number]; // [min, max]
  pxDecimals: number;
  szDecimals: number;
  maxNtlValue: number;
  availableBalance: number;
  onCancel: () => void;
  onConfirm: () => void;
  marketDataItem?: MarketData;
  activeAssetCtx?: WsActiveAssetCtx['ctx'] | null;
  activeAssetData?: WsActiveAssetData | null;
  refreshActiveAssetData: () => Promise<unknown>;
  currentAssetCtx?: MarketData | null;
  handleOpenPosition: (params: {
    coin: string;
    size: string;
    leverage: number;
    marginMode: 'cross' | 'isolated';
    direction: 'Long' | 'Short';
    midPx: string;
    tpTriggerPx?: string;
    slTriggerPx?: string;
    orderType?: PerpsOpenOrderType;
    limitPx?: string;
    silentToast?: boolean;
  }) => Promise<
    | {
        oid: number;
        avgPx: string;
        totalSz: string;
        tpSlStatus?: 'none' | 'set' | 'partial' | 'failed' | 'accountChanged';
        tpSlErrorMessage?: string;
      }
    | undefined
  >;
  quoteAsset?: string;
  onDepositPress?(): void;
  onSwapPress?(): void;
  onEnsureApproveStatus?(): Promise<unknown>;
  onRequestConfirmEnableUnifiedAccount?(): Promise<boolean>;
  onNavigateToReceive?(): void;
}> = ({
  visible,
  direction: _direction,
  providerFee,
  coin,
  coinLogo,
  markPrice,
  leverageRang,
  pxDecimals,
  szDecimals,
  availableBalance,
  onCancel,
  onConfirm,
  handleOpenPosition,
  maxNtlValue,
  marketDataItem,
  activeAssetCtx,
  activeAssetData,
  refreshActiveAssetData,
  currentAssetCtx,
  quoteAsset = 'USDC',
  onDepositPress,
  onSwapPress,
  onEnsureApproveStatus,
  onRequestConfirmEnableUnifiedAccount,
  onNavigateToReceive,
}) => {
  const currentPerpsAccount = perpsStore(
    useShallow(s => s.currentPerpsAccount),
  );
  const modalRef = useRef<AppBottomSheetModal>(null);
  const scrollViewRef = useRef<BottomSheetScrollViewMethods>(null);
  const marginSectionRef = useRef<LayoutRectangle | null>(null);
  const leverageSectionRef = useRef<LayoutRectangle | null>(null);

  const { styles, colors2024 } = useTheme2024({
    getStyle: getStyle,
  });

  // 对齐 Pro:全仓可用保证金按账户模式(unified/标准/PM)解析;
  // 弹窗隐藏时冻结订阅,避免热数据帧唤醒隐藏子树
  const crossMarginAvailableAfterMaintenance =
    useCrossMarginAvailableAfterMaintenance({
      dexId: currentAssetCtx?.dexId ?? '',
      quoteAsset,
      enabled: !!visible,
    });

  const { update: updateLeverageRequest } = usePerpsProLeverageUpdate({
    refreshActiveAssetData,
  });

  const { t } = useTranslation();
  const [isReviewMode, setIsReviewMode] = React.useState(false);
  const [isShowPayWithPopup, setIsShowPayWithPopup] = React.useState(false);
  const [fundingSource, setFundingSource] = React.useState<PerpsFundingSource>({
    type: 'perps',
  });
  // Enable the Pay with entry on USDC markets for self-sign (private key /
  // mnemonic) accounts: "Available >" is always clickable, while
  // "Pay with wallet assets >" is shown specifically when Perps balance is 0.
  // Hardware / external wallets fall back to the legacy Deposit flow.
  const supportsWalletFunding =
    quoteAsset === 'USDC' &&
    !!currentPerpsAccount &&
    apisPerps.isSelfSignPerpsAccount(currentPerpsAccount.type);
  const isPerpsBalanceZero = Number(availableBalance || 0) <= 0;
  React.useEffect(() => {
    if (!supportsWalletFunding && isShowPayWithPopup) {
      setIsShowPayWithPopup(false);
    }
  }, [supportsWalletFunding, isShowPayWithPopup]);
  const { walletTokenRows, isNewAccount } = usePerpsWalletDepositTokens({
    account: currentPerpsAccount,
    enabled: !!visible && supportsWalletFunding,
    perpsBalance: availableBalance,
  });
  const latestMarkPriceRef = useLatest(markPrice);
  const getLatestMarkPrice = useMemoizedFn(() => latestMarkPriceRef.current);
  const { executeWalletFundedOpen } = useWalletFundedOpenPosition({
    onEnsureApproveStatus,
    onRequestConfirmEnableUnifiedAccount,
    handleOpenPosition,
    getLatestMarkPrice,
  });
  const isWalletFunding =
    supportsWalletFunding && fundingSource.type === 'wallet';
  const activeWalletToken = React.useMemo(() => {
    if (!isWalletFunding || fundingSource.type !== 'wallet') {
      return null;
    }
    const latest = walletTokenRows.find(
      row =>
        row.token.chain === fundingSource.token.chain &&
        isSameAddress(row.token.id, fundingSource.token.id),
    );
    return latest?.token ?? fundingSource.token;
  }, [isWalletFunding, fundingSource, walletTokenRows]);
  const activeWalletRawUsd = React.useMemo(
    () =>
      activeWalletToken ? getPerpsWalletTokenUsdValue(activeWalletToken) : 0,
    [activeWalletToken],
  );
  const activeAvailableBalance = React.useMemo(() => {
    if (isWalletFunding && activeWalletToken) {
      return estimateWalletAvailableBalance({
        token: activeWalletToken,
        isNewAccount,
      });
    }
    return availableBalance;
  }, [isWalletFunding, activeWalletToken, isNewAccount, availableBalance]);
  const { showTipsPopup } = useTipsPopup();
  const [direction, setSelectedDirection] = React.useState<'Long' | 'Short'>(
    _direction,
  );
  const {
    value: margin,
    displayedValue,
    onChangeText: setMargin,
  } = useUsdInput();
  const [selectedLeverage, setLeverage] = React.useState<number | undefined>(
    leverageRang[1],
  );
  const [selectedMarginMode, setSelectedMarginMode] = React.useState<
    'cross' | 'isolated'
  >('isolated');
  const [isShowMarginModePopup, setIsShowMarginModePopup] =
    React.useState(false);
  const leverage = selectedLeverage || 1;
  const [tpTriggerPx, setTpTriggerPx] = React.useState<string>('');
  const [slTriggerPx, setSlTriggerPx] = React.useState<string>('');
  const [orderType, setOrderType] =
    React.useState<PerpsOpenOrderType>('market');
  const [limitPx, setLimitPx] = React.useState<string>('');
  const leverageInputRef = useRef<TextInput>(null);

  const clampLeverage = useMemoizedFn((value: number) =>
    Math.min(leverageRang[1], Math.max(leverageRang[0], Math.round(value))),
  );

  // activeAsset 订阅流里后端记录的该币对杠杆/保证金模式
  const backendLeverage = activeAssetData?.leverage;
  const backendMarginMode =
    backendLeverage?.type === 'cross' || backendLeverage?.type === 'isolated'
      ? backendLeverage.type
      : undefined;
  const backendLeverageValue =
    Number(backendLeverage?.value) > 0
      ? Number(backendLeverage?.value)
      : undefined;

  const displayName = currentAssetCtx?.displayName || coin;

  // Entry price for derived size / notional / liquidation: user's limitPx in
  // limit mode, markPrice otherwise (also the fallback during transient empty
  // limitPx).
  const effectivePx = React.useMemo(() => {
    if (orderType === 'limit' && limitPx && Number(limitPx) > 0) {
      return Number(limitPx);
    }
    return markPrice;
  }, [orderType, limitPx, markPrice]);

  const bothFee = React.useMemo(() => {
    return providerFee + PERPS_EXCHANGE_FEE_NUMBER;
  }, [providerFee]);

  // Opening consumes margin plus taker fees charged on the notional
  // (margin × leverage), and the availableToTrade snapshot can be slightly
  // stale by fill time — margin set to the full balance gets rejected by the
  // exchange with "insufficient margin". Reserve the fee cost plus a small
  // drift cushion, so the slider's 100% maps to a margin that still clears.
  const maxSliderMargin = React.useMemo(() => {
    if (isWalletFunding && activeWalletToken) {
      if (isPerpsDirectDepositToken(activeWalletToken)) {
        return BigNumber.max(
          new BigNumber(activeAvailableBalance)
            .div(1 + bothFee * leverage + 0.001)
            .decimalPlaces(2, BigNumber.ROUND_DOWN),
          0,
        ).toNumber();
      }
      return BigNumber.max(
        new BigNumber(activeAvailableBalance).decimalPlaces(
          2,
          BigNumber.ROUND_DOWN,
        ),
        0,
      ).toNumber();
    }
    return BigNumber.max(
      new BigNumber(availableBalance)
        .div(1 + bothFee * leverage + 0.001)
        .decimalPlaces(2, BigNumber.ROUND_DOWN),
      0,
    ).toNumber();
  }, [
    isWalletFunding,
    activeWalletToken,
    activeAvailableBalance,
    availableBalance,
    bothFee,
    leverage,
  ]);

  const walletDepositUsd = React.useMemo(() => {
    if (!isWalletFunding) {
      return 0;
    }
    return resolveWalletDepositUsd(Number(margin) || 0, {
      token: activeWalletToken,
      isNewAccount,
    });
  }, [isWalletFunding, margin, activeWalletToken, isNewAccount]);

  const estimatedDepositReceiveUsd = React.useMemo(() => {
    if (!isWalletFunding || !activeWalletToken) {
      return 0;
    }
    return resolveEstimatedDepositReceiveUsd({
      token: activeWalletToken,
      depositUsdValue: walletDepositUsd,
      isNewAccount,
    });
  }, [isWalletFunding, activeWalletToken, walletDepositUsd, isNewAccount]);

  const effectiveMarginForSize = React.useMemo(() => {
    const marginValue = Number(margin) || 0;
    if (isWalletFunding && activeWalletToken) {
      return resolveWalletOrderMarginUsd({
        marginUsd: marginValue,
        estimatedReceiveUsd: estimatedDepositReceiveUsd,
      });
    }
    return marginValue;
  }, [margin, isWalletFunding, activeWalletToken, estimatedDepositReceiveUsd]);

  // Calculate slider percentage
  const sliderPercentage = React.useMemo(() => {
    const marginValue = Number(margin) || 0;
    if (marginValue === 0 || maxSliderMargin === 0) {
      return 0;
    }
    return Math.min((marginValue / maxSliderMargin) * 100, 100);
  }, [margin, maxSliderMargin]);

  // 计算交易金额, 不是真实的交易金额，估算
  const tradeAmount = React.useMemo(() => {
    return effectiveMarginForSize * leverage;
  }, [effectiveMarginForSize, leverage]);

  // 计算交易数量：钱包资产开仓复用与成交后一致的含手续费缓冲与向下取整算法，
  // 避免预估通过最小下单额（$10）但扣缓冲取整后被交易所拒绝。
  const tradeSize = React.useMemo(() => {
    if (!effectivePx || !tradeAmount) {
      return '0';
    }
    if (isWalletFunding) {
      return computeSettledOpenPositionSize({
        targetMargin: effectiveMarginForSize,
        settledAvailable: availableBalance + estimatedDepositReceiveUsd,
        leverage,
        bothFee,
        effectivePx,
        szDecimals,
      });
    }
    return Number(tradeAmount / effectivePx).toFixed(szDecimals);
  }, [
    effectivePx,
    tradeAmount,
    isWalletFunding,
    effectiveMarginForSize,
    availableBalance,
    estimatedDepositReceiveUsd,
    leverage,
    bothFee,
    szDecimals,
  ]);

  const {
    slippage,
    depthInsufficient,
    isReady: slippageReady,
    shouldShow: shouldShowSlippage,
  } = useMarketSlippage({
    coin,
    isBuy: direction === 'Long',
    size: Number(tradeSize),
    markPrice,
    enabled: !!visible && orderType === 'market',
  });

  // Marketable limit fills immediately at mark, so liq uses markPrice as the
  // true entry price (not limitPx, which is just the user's price ceiling).
  const isMarketable = React.useMemo(
    () =>
      orderType === 'limit' &&
      isMarketableLimit({ direction, limitPx, markPx: markPrice }),
    [orderType, limitPx, direction, markPrice],
  );

  // 计算预估清算价格;全仓分支复用 Pro 的推导逻辑。
  // 返回 0/"0.00" 表示暂无有效估算,确认页会展示为 "-"
  const estimatedLiquidationPrice = React.useMemo(() => {
    const entryPx = isMarketable ? markPrice : effectivePx;
    if (!visible || !entryPx || !leverage) {
      return 0;
    }

    const maxLeverage = leverageRang[1];
    if (selectedMarginMode === 'cross') {
      const risk = resolvePerpsProProjectedTradeRisk({
        baseSize: tradeSize,
        calculateLiquidationPrice: calLiquidationPrice,
        crossMarginAvailableAfterMaintenance,
        currentPosition: null,
        entryPrice: String(entryPx),
        leverage,
        marginMode: 'cross',
        markPrice: String(markPrice || entryPx),
        maxLeverage,
        pxDecimals,
        side: direction === 'Long' ? 'buy' : 'sell',
      });
      return risk?.liquidationPrice ?? (0).toFixed(pxDecimals);
    }

    return calLiquidationPrice(
      entryPx,
      effectiveMarginForSize,
      direction,
      Number(tradeSize),
      Number(tradeSize) * entryPx,
      maxLeverage,
    ).toFixed(pxDecimals);
  }, [
    visible,
    isMarketable,
    markPrice,
    effectivePx,
    crossMarginAvailableAfterMaintenance,
    selectedMarginMode,
    leverage,
    leverageRang,
    effectiveMarginForSize,
    direction,
    tradeSize,
    pxDecimals,
  ]);

  // Snapshot of everything CheckPopup needs to render the confirm page.
  // Memoized so the child's props identity is stable across unrelated re-renders.
  const checkSummary = React.useMemo(
    () => ({
      coin: displayName,
      margin: isWalletFunding ? effectiveMarginForSize.toString() : margin,
      direction,
      leverage,
      tradeAmount: Number(tradeSize) * effectivePx,
      tradeSize,
      markPrice,
      providerFee,
      bothFee,
      // TP/SL UI is hidden in limit mode; suppress display here too.
      tpTriggerPx: tpTriggerPx && orderType === 'market' ? tpTriggerPx : '',
      slTriggerPx: slTriggerPx && orderType === 'market' ? slTriggerPx : '',
      selectedMarginMode,
      estimatedLiquidationPrice,
      coinLogo,
      quoteAsset,
      orderType,
      limitPx,
      isMarketable,
    }),
    [
      displayName,
      isWalletFunding,
      effectiveMarginForSize,
      margin,
      direction,
      leverage,
      tradeSize,
      effectivePx,
      markPrice,
      providerFee,
      bothFee,
      tpTriggerPx,
      slTriggerPx,
      selectedMarginMode,
      estimatedLiquidationPrice,
      coinLogo,
      quoteAsset,
      orderType,
      limitPx,
      isMarketable,
    ],
  );

  // 验证 margin 输入
  const marginValidation = React.useMemo(() => {
    const marginValue = Number(margin) || 0;
    const usdValue = effectiveMarginForSize * leverage;
    const sizeValue = Number(tradeSize) * effectivePx;
    const maxValue = maxNtlValue || PERPS_MAX_NTL_VALUE;

    if (marginValue === 0) {
      return { isValid: false, error: null };
    }

    if (Number.isNaN(+marginValue)) {
      return {
        isValid: false,
        error: 'invalid_number',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.invalidNumber',
        ),
      };
    }

    if (isWalletFunding) {
      const walletError = validateWalletFundingMargin({
        marginUsd: marginValue,
        rawWalletUsd: activeWalletRawUsd,
        availableWalletUsd: activeAvailableBalance,
      });
      if (walletError === 'minimum_deposit') {
        return {
          isValid: false,
          error: 'minimum_deposit',
          errorMessage: t(
            'page.perpsDetail.PerpsPayWithPopup.minimumDepositError',
          ),
        };
      }
      if (walletError === 'insufficient_balance') {
        return {
          isValid: false,
          error: 'insufficient_balance',
          errorMessage: t(
            'page.perpsDetail.PerpsOpenPositionPopup.insufficientBalance',
          ),
        };
      }
    } else if (marginValue > availableBalance) {
      return {
        isValid: false,
        error: 'insufficient_balance',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.insufficientBalance',
        ),
      };
    }

    if (sizeValue < PERPS_MINI_USD_VALUE) {
      // 最小订单限制 $10
      return {
        isValid: false,
        error: 'minimum_limit',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.minimumOrderSize',
        ),
      };
    }

    if (usdValue > maxValue) {
      return {
        isValid: false,
        error: 'maximum_limit',
        errorMessage: t(
          'page.perpsDetail.PerpsOpenPositionPopup.maximumOrderSize',
          {
            amount: `$${maxValue}`,
          },
        ),
      };
    }

    return { isValid: true, error: null };
  }, [
    margin,
    effectiveMarginForSize,
    leverage,
    tradeSize,
    effectivePx,
    maxNtlValue,
    isWalletFunding,
    activeWalletRawUsd,
    activeAvailableBalance,
    availableBalance,
    t,
  ]);

  const handleOpenChangeMarginModePopup = useMemoizedFn(() => {
    setIsShowMarginModePopup(true);
  });

  const leverageRangeValidation = React.useMemo(() => {
    if (selectedLeverage == null || Number.isNaN(+selectedLeverage)) {
      return {
        error: true,
        errorMessage: t('page.perps.leverageRangeMinError', {
          min: leverageRang[0],
        }),
      };
    }
    if (selectedLeverage > leverageRang[1]) {
      return {
        error: true,
        errorMessage: t('page.perps.leverageRangeMaxError', {
          max: leverageRang[1],
        }),
      };
    }

    if (selectedLeverage < leverageRang[0]) {
      return {
        error: true,
        errorMessage: t('page.perps.leverageRangeMinError', {
          min: leverageRang[0],
        }),
      };
    }
    return { error: false, errorMessage: '' };
  }, [selectedLeverage, leverageRang, t]);

  const resetInitValue = useMemoizedFn(() => {
    setTpTriggerPx('');
    setSlTriggerPx('');
    setLimitPx('');
  });

  React.useEffect(() => {
    if (visible) {
      setFundingSource({ type: 'perps' });
      setIsShowPayWithPopup(false);
      availableBalance > 2
        ? setMargin(Math.round(availableBalance / 2).toString())
        : setMargin('');
      // 杠杆只在初始化时取一次后端记录的值,无则默认最大杠杆
      setLeverage(
        backendLeverageValue
          ? clampLeverage(backendLeverageValue)
          : leverageRang[1],
      );
      resetInitValue();
      setIsReviewMode(false);
      setOrderType('market');
      // 不允许 cross 时强制 isolated；否则优先后端记录的模式,
      // 其次按币对持久化的选择,默认 isolated
      const persisted = perpsStore.getState().marginModeByCoin[coin];
      const nextMode: 'cross' | 'isolated' = marketDataItem?.onlyIsolated
        ? 'isolated'
        : backendMarginMode ?? persisted ?? 'isolated';
      setSelectedMarginMode(nextMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // 保证金模式立即生效后以后端值为准,订阅流更新时持续同步
  React.useEffect(() => {
    if (!visible || !backendMarginMode || marketDataItem?.onlyIsolated) {
      return;
    }
    setSelectedMarginMode(backendMarginMode);
  }, [visible, backendMarginMode, marketDataItem?.onlyIsolated]);

  useEffect(() => {
    setSelectedDirection(_direction);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Flash highlight on the order-type row after switching to limit from the
  // check popup, so the user notices what changed.
  const orderTypeFlash = useSharedValue(0);
  const orderTypeFlashStyle = useAnimatedStyle(() => ({
    opacity: orderTypeFlash.value,
  }));

  // Back out of review and flip the order to limit, seeding limitPx the same
  // way the manual order-type toggle does.
  const handleSwitchToLimit = useMemoizedFn(() => {
    setIsReviewMode(false);
    setOrderType('limit');
    setLimitPx(formatTpOrSlPrice(markPrice, szDecimals));
    orderTypeFlash.value = 0;
    // Delay past the check popup's dismiss animation so the flash is visible.
    orderTypeFlash.value = withDelay(
      300,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 300 }),
          withTiming(0, { duration: 300 }),
        ),
        3,
      ),
    );
  });

  const openPosition = useMemoizedFn(async () => {
    await handleOpenPosition({
      coin,
      size: tradeSize,
      leverage,
      marginMode: selectedMarginMode,
      direction,
      midPx: markPrice.toString(),
      tpTriggerPx: tpTriggerPx ? tpTriggerPx : undefined,
      slTriggerPx: slTriggerPx ? slTriggerPx : undefined,
      orderType,
      limitPx: orderType === 'limit' ? limitPx : undefined,
    });
    setIsReviewMode(false);
    onConfirm();
  });

  const walletFundingCheckConfig =
    React.useMemo<WalletFundingCheckConfig | null>(() => {
      if (!isWalletFunding || !activeWalletToken || !currentPerpsAccount) {
        return null;
      }
      return {
        account: currentPerpsAccount,
        token: activeWalletToken,
        depositUsdValue: walletDepositUsd,
        baselineAvailableUsd: availableBalance,
        effectivePx,
        szDecimals,
        isNewAccount,
        onDepositAndOpen: async ({
          broadcastDeposit,
          expectedReceiveUsd,
          bridgeId,
        }) => {
          const succeeded = await executeWalletFundedOpen({
            accountAddress: currentPerpsAccount.address,
            isSelfSign: apisPerps.isSelfSignPerpsAccount(
              currentPerpsAccount.type,
            ),
            broadcastDeposit,
            order: {
              coin,
              targetMargin: effectiveMarginForSize,
              expectedReceiveUsd,
              depositUsdValue: walletDepositUsd,
              depositRoute: isPerpsArbDirectDepositToken(activeWalletToken)
                ? 'arbDirect'
                : isPerpsHypeDepositToken(activeWalletToken)
                ? 'hypeDirect'
                : 'bridge',
              sourceChainServerId: activeWalletToken.chain,
              bridgeId,
              baselineAvailableUsd: availableBalance,
              leverage,
              bothFee,
              marginMode: selectedMarginMode,
              direction,
              midPx: markPrice.toString(),
              effectivePx,
              szDecimals,
              tpTriggerPx:
                tpTriggerPx && orderType === 'market' ? tpTriggerPx : undefined,
              slTriggerPx:
                slTriggerPx && orderType === 'market' ? slTriggerPx : undefined,
              orderType,
              limitPx: orderType === 'limit' ? limitPx : undefined,
            },
            onDepositBroadcasted: () => {
              // Close the order sheets immediately while keeping the host
              // screen mounted so post-deposit approve / Unified Account
              // confirmation can still present if needed.
              setIsReviewMode(false);
              onCancel();
            },
          });
          if (succeeded) {
            onConfirm();
          }
          return succeeded;
        },
      };
    }, [
      isWalletFunding,
      activeWalletToken,
      currentPerpsAccount,
      walletDepositUsd,
      isNewAccount,
      executeWalletFundedOpen,
      coin,
      effectiveMarginForSize,
      availableBalance,
      leverage,
      bothFee,
      selectedMarginMode,
      direction,
      markPrice,
      effectivePx,
      szDecimals,
      tpTriggerPx,
      slTriggerPx,
      orderType,
      limitPx,
      onCancel,
      onConfirm,
    ]);

  const handleConfirmPayWith = useMemoizedFn((source: PerpsFundingSource) => {
    setFundingSource(source);
    setIsShowPayWithPopup(false);
    if (source.type === 'perps') {
      availableBalance > 2
        ? setMargin(Math.round(availableBalance / 2).toString())
        : setMargin('');
    } else {
      const tokenUsd = getPerpsWalletTokenUsdValue(source.token);
      const estimatedAvailable = estimateWalletAvailableBalance({
        token: source.token,
        isNewAccount,
      });
      if (tokenUsd >= WALLET_DEPOSIT_MIN_USD && estimatedAvailable > 0) {
        const half = Math.max(
          WALLET_DEPOSIT_MIN_USD,
          new BigNumber(estimatedAvailable)
            .div(2)
            .decimalPlaces(2, BigNumber.ROUND_DOWN)
            .toNumber(),
        );
        setMargin(
          Math.min(half, estimatedAvailable).toFixed(2).replace(/\.00$/, ''),
        );
      } else {
        setMargin('');
      }
    }
  });

  // Handle slider change
  const handleSliderChange = useMemoizedFn((value: number) => {
    const newMargin = (maxSliderMargin * value) / 100;
    // Fixed decimals: dropping trailing zeros would move the amount per step.
    setMargin(new BigNumber(newMargin).toFixed(2, BigNumber.ROUND_DOWN));
  });

  const handleLeverageChange = useMemoizedFn((text: string) => {
    const nextVal = +text;

    if (Number.isNaN(nextVal) || text === '') {
      setLeverage(undefined);
    } else {
      setLeverage(nextVal);
    }
  });

  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Same maximum as the Perps Pro sheets: 16 below the status bar.
  const maxHeight = height - insets.top - 16;
  const { onViewportLayout, reveal } = useRevealSectionOnFocus(scrollViewRef);
  const marginText = Number(margin) > 0 ? displayedValue : '';
  const leverageText = selectedLeverage == null ? '' : String(selectedLeverage);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  return (
    <>
      <AppBottomSheetModal
        ref={modalRef}
        {...makeBottomSheetProps({
          colors: colors2024,
          linearGradientType: 'bg1',
        })}
        onDismiss={onCancel}
        snapPoints={[maxHeight]}
        topInset={insets.top}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore">
        <PerpsKeyboardSheetContent
          visible={!!visible}
          scrollViewRef={scrollViewRef}
          contentContainerStyle={styles.scrollViewContent}
          onViewportLayout={onViewportLayout}
          footer={
            <View style={styles.footer}>
              <PerpsAccentButton
                title={t('page.perpsDetail.PerpsOpenPositionCheckPopup.title')}
                disabled={
                  !marginValidation.isValid ||
                  leverageRangeValidation.error ||
                  (orderType === 'limit' && !limitPx)
                }
                onPress={() => {
                  Keyboard.dismiss();
                  setIsReviewMode(true);
                }}
              />
            </View>
          }>
          <Text style={styles.title}>
            {t('page.perpsDetail.PerpsOpenPositionPopup.title', {
              coin: formatPerpsCoin(displayName),
              defaultValue: 'Open {{coin}} Position',
            })}
          </Text>

          {/* Long/Short Toggle */}
          <View style={styles.directionToggle}>
            <TouchableOpacity
              style={[
                styles.directionButton,
                direction === 'Long' && styles.directionLong,
              ]}
              onPress={() => {
                setSelectedDirection('Long');
                resetInitValue();
              }}>
              <Text
                style={[
                  styles.directionText,
                  direction === 'Long' && styles.directionTextLong,
                ]}>
                {t('page.perpsDetail.action.long')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.directionButton,
                direction === 'Short' && styles.directionShort,
              ]}
              onPress={() => {
                setSelectedDirection('Short');
                resetInitValue();
              }}>
              <Text
                style={[
                  styles.directionText,
                  direction === 'Short' && styles.directionTextShort,
                ]}>
                {t('page.perpsDetail.action.short')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Margin Section */}
          <View
            style={styles.section}
            onLayout={event => {
              marginSectionRef.current = event.nativeEvent.layout;
            }}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                {t('page.perpsDetail.PerpsOpenPositionPopup.margin')}
                <Text style={styles.sectionUnit}> ({quoteAsset})</Text>
              </Text>
              <TouchableOpacity
                style={styles.marginModeButton}
                onPress={() => {
                  if (marketDataItem?.onlyIsolated) {
                    showToast(
                      t('page.perpsDetail.PerpsOpenPositionPopup.onlyIsolated'),
                      'error',
                    );
                    return;
                  }

                  handleOpenChangeMarginModePopup();
                }}>
                <Text style={styles.marginModeText}>
                  {selectedMarginMode === 'cross'
                    ? t('page.perpsDetail.PerpsPosition.cross')
                    : t('page.perpsDetail.PerpsPosition.isolated')}
                </Text>
                <IconSwitchMode color={colors2024['neutral-foot']} />
              </TouchableOpacity>
            </View>

            <View style={styles.amountCard}>
              <View style={styles.amountContent}>
                <PerpsSheetAmountInput
                  keyboardType="numeric"
                  cursorColor={SIMPLE_ACCOUNT_COLORS.cursor}
                  selectionColor={SIMPLE_ACCOUNT_COLORS.cursor}
                  style={[
                    styles.amountText,
                    styles.marginInput,
                    PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE,
                    !marginValidation.isValid && Number(margin) > 0
                      ? styles.error
                      : null,
                  ]}
                  placeholderTextColor={
                    supportsWalletFunding &&
                    !isWalletFunding &&
                    isPerpsBalanceZero
                      ? colors2024['red-default']
                      : colors2024['neutral-info']
                  }
                  placeholder="$0"
                  value={marginText}
                  onChangeText={setMargin}
                  onFocus={() => reveal(marginSectionRef)}
                  summary={{
                    label: t('page.perpsDetail.PerpsOpenPositionPopup.margin'),
                    value: marginText || '$0',
                  }}
                />
                <View style={styles.hintRow}>
                  {supportsWalletFunding ? (
                    !isWalletFunding && isPerpsBalanceZero ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.payWithTriggerRow}
                        onPress={() => {
                          Keyboard.dismiss();
                          setIsShowPayWithPopup(true);
                        }}>
                        <Text style={styles.payWithWalletLink}>
                          {t(
                            'page.perpsDetail.PerpsOpenPositionPopup.payWithWalletAssets',
                          )}
                        </Text>
                        <RcPerpsChevronRight
                          width={12}
                          height={12}
                          color={SIMPLE_ACCOUNT_COLORS.accent}
                        />
                      </TouchableOpacity>
                    ) : (
                      <>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          style={styles.payWithTriggerRow}
                          onPress={() => {
                            Keyboard.dismiss();
                            setIsShowPayWithPopup(true);
                          }}>
                          <Text style={styles.hint}>
                            {t(
                              'page.perpsDetail.PerpsOpenPositionPopup.available',
                            )}
                            :
                          </Text>
                          {isWalletFunding && activeWalletToken ? (
                            <AssetAvatar
                              size={15}
                              chain={activeWalletToken.chain}
                              logo={activeWalletToken.logo_url}
                              chainSize={7}
                            />
                          ) : null}
                          <Text style={styles.hintValue}>
                            $
                            {formatPerpsNumber(
                              activeAvailableBalance,
                              2,
                              undefined,
                              BigNumber.ROUND_DOWN,
                            )}
                          </Text>
                          <RcPerpsChevronRight
                            width={12}
                            height={12}
                            color={colors2024['neutral-secondary']}
                          />
                        </TouchableOpacity>
                        {!isWalletFunding &&
                          marginValidation.error === 'insufficient_balance' && (
                            <TouchableOpacity onPress={onDepositPress}>
                              <Text style={styles.entryLink}>
                                {t('page.perps.PerpsSpotSwap.toDepositEntry')}
                              </Text>
                            </TouchableOpacity>
                          )}
                      </>
                    )
                  ) : (
                    <>
                      <Text
                        style={[
                          styles.hint,
                          availableBalance < 0.1 && styles.error,
                        ]}>
                        {t('page.perpsDetail.PerpsOpenPositionPopup.available')}
                        :{' '}
                        <Text
                          style={[
                            styles.hintValue,
                            availableBalance < 0.1 && styles.error,
                          ]}>
                          {formatPerpsNumber(
                            availableBalance,
                            2,
                            undefined,
                            BigNumber.ROUND_DOWN,
                          )}
                        </Text>
                      </Text>
                      {(availableBalance < 0.1 ||
                        marginValidation.error === 'insufficient_balance') && (
                        <TouchableOpacity
                          onPress={
                            quoteAsset === 'USDC' ? onDepositPress : onSwapPress
                          }>
                          <Text style={styles.entryLink}>
                            {quoteAsset === 'USDC'
                              ? t('page.perps.PerpsSpotSwap.toDepositEntry')
                              : t('page.perps.PerpsSpotSwap.toSwapEntry')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                </View>
              </View>
              <PerpsSlider
                disabled={
                  isWalletFunding
                    ? activeWalletRawUsd < WALLET_DEPOSIT_MIN_USD ||
                      activeAvailableBalance <= 0
                    : availableBalance < 0.1
                }
                showNodes
                value={sliderPercentage}
                onValueChange={handleSliderChange}
              />
            </View>
            {marginValidation.error ? (
              <Text style={styles.errorMsg}>
                {marginValidation.errorMessage}
              </Text>
            ) : null}
          </View>

          {/* Leverage Section */}
          <View
            style={styles.section}
            onLayout={event => {
              leverageSectionRef.current = event.nativeEvent.layout;
            }}>
            <Text style={styles.sectionTitle}>
              {t('page.perpsDetail.PerpsOpenPositionPopup.leverage')}
            </Text>
            <View style={styles.amountCard}>
              <View style={styles.amountContent}>
                <TouchableOpacity
                  accessible={false}
                  activeOpacity={1}
                  style={styles.leverageEditor}
                  onPress={() => leverageInputRef.current?.focus()}>
                  {/* The hidden text sizes the field, so "x" follows it. */}
                  <View style={styles.leverageViewport}>
                    <Text
                      accessible={false}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={[styles.amountText, styles.leverageMeasure]}>
                      {leverageText || '0'}
                    </Text>
                    <PerpsSheetAmountInput
                      ref={leverageInputRef}
                      keyboardType="numeric"
                      cursorColor={SIMPLE_ACCOUNT_COLORS.cursor}
                      selectionColor={SIMPLE_ACCOUNT_COLORS.cursor}
                      style={[
                        styles.amountText,
                        styles.leverageInput,
                        PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE,
                        leverageRangeValidation.error ? styles.error : null,
                      ]}
                      placeholderTextColor={colors2024['neutral-info']}
                      placeholder="0"
                      value={leverageText}
                      onChangeText={handleLeverageChange}
                      onFocus={() => reveal(leverageSectionRef)}
                      summary={{
                        label: t(
                          'page.perpsDetail.PerpsOpenPositionPopup.leverage',
                        ),
                        value: `${leverageText || '0'}x`,
                      }}
                    />
                  </View>
                  <Text
                    style={[
                      styles.amountText,
                      leverageRangeValidation.error ? styles.error : null,
                      selectedLeverage == null ? styles.textInfo : null,
                    ]}>
                    x
                  </Text>
                </TouchableOpacity>
                <Text style={styles.hint}>
                  {t('page.perpsDetail.PerpsOpenPositionPopup.upTo')}{' '}
                  <Text style={styles.hintValue}>{leverageRang[1]}x</Text>
                </Text>
              </View>
              <PerpsSlider
                value={selectedLeverage ?? 1}
                onValueChange={setLeverage}
                minValue={leverageRang[0]}
                maxValue={leverageRang[1]}
              />
            </View>
            {leverageRangeValidation.error ? (
              <Text style={styles.errorMsg}>
                {leverageRangeValidation.errorMessage}
              </Text>
            ) : null}
          </View>

          <View style={styles.lists}>
            <View style={styles.listCard}>
              <View style={styles.listItem}>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsOpenPositionPopup.currentPrice')}
                </Text>
                <Text style={styles.value}>
                  ${splitNumberByStep(markPrice)}
                </Text>
              </View>
              <View style={styles.listItem}>
                <Animated.View
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, orderTypeFlashStyle]}>
                  <LinearGradient
                    colors={[
                      'rgba(35, 192, 176, 0)',
                      'rgba(35, 192, 176, 0.12)',
                    ]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={StyleSheet.absoluteFill}
                  />
                </Animated.View>
                <Text style={styles.label}>
                  {t('page.perpsDetail.PerpsOpenPositionPopup.orderType')}
                </Text>
                <TouchableOpacity
                  style={styles.orderTypeToggle}
                  onPress={() => {
                    const next = orderType === 'market' ? 'limit' : 'market';
                    setOrderType(next);
                    if (next === 'market') {
                      setLimitPx('');
                    } else {
                      setLimitPx(formatTpOrSlPrice(markPrice, szDecimals));
                    }
                  }}>
                  <Text style={styles.orderTypeValue}>
                    {orderType === 'market'
                      ? t(
                          'page.perpsDetail.PerpsOpenPositionPopup.orderTypeMarket',
                        )
                      : t(
                          'page.perpsDetail.PerpsOpenPositionPopup.orderTypeLimit',
                        )}
                  </Text>
                  <IconSwitchMode
                    width={14}
                    height={14}
                    color={SIMPLE_ACCOUNT_COLORS.limit}
                  />
                </TouchableOpacity>
              </View>
              {orderType === 'limit' ? (
                <View style={styles.listItem}>
                  <Text style={styles.label}>
                    {t('page.perpsDetail.PerpsOpenPositionPopup.limitPrice')}
                  </Text>
                  <PerpEditLimitPriceTag
                    coin={displayName}
                    quoteAsset={quoteAsset}
                    markPrice={markPrice}
                    szDecimals={szDecimals}
                    direction={direction}
                    initLimitPrice={limitPx}
                    handleSetLimitPx={async (price: string) =>
                      setLimitPx(price)
                    }
                  />
                </View>
              ) : null}
            </View>
            <View style={styles.listCard}>
              <View style={styles.listItem}>
                <TouchableOpacity
                  onPress={() => {
                    showTipsPopup({
                      title: t('page.perpsDetail.PerpsOpenPositionPopup.size'),
                      desc: t(
                        'page.perpsDetail.PerpsOpenPositionPopup.sizeTips',
                      ),
                      buttonType: 'hyperliquid',
                    });
                  }}>
                  <View style={styles.listItemMain}>
                    <Text style={styles.label}>
                      {t('page.perpsDetail.PerpsOpenPositionPopup.size')}
                    </Text>
                    <IconSizeInfo
                      width={15}
                      height={15}
                      color={colors2024['neutral-info']}
                    />
                  </View>
                </TouchableOpacity>
                <View>
                  <Text style={styles.value}>
                    {formatPerpsUsdValue(
                      Number(tradeSize) * effectivePx,
                      BigNumber.ROUND_DOWN,
                    )}{' '}
                    = {tradeSize} {formatPerpsCoin(displayName)}
                  </Text>
                </View>
              </View>
              {orderType === 'market' ? (
                <>
                  <View style={styles.listItem}>
                    <Text style={styles.label}>
                      {t('page.perpsDetail.PerpsAutoCloseModal.takeProfitWhen')}
                    </Text>
                    <PerpEditTpSlPriceTag
                      coin={displayName}
                      actionType="tp"
                      type="openPosition"
                      leverage={leverage}
                      markPrice={markPrice}
                      initTpOrSlPrice={tpTriggerPx}
                      direction={direction}
                      size={Number(tradeSize)}
                      margin={Number(margin)}
                      liqPrice={Number(estimatedLiquidationPrice)}
                      pxDecimals={pxDecimals}
                      szDecimals={szDecimals}
                      quoteAsset={quoteAsset}
                      handleCancelAutoClose={async () => {
                        setTpTriggerPx('');
                      }}
                      handleSetAutoClose={async (price: string) => {
                        setTpTriggerPx(price);
                      }}
                    />
                  </View>
                  <View style={styles.listItem}>
                    <Text style={styles.label}>
                      {t('page.perpsDetail.PerpsAutoCloseModal.stopLossWhen')}
                    </Text>
                    <PerpEditTpSlPriceTag
                      coin={displayName}
                      actionType="sl"
                      type="openPosition"
                      leverage={leverage}
                      markPrice={markPrice}
                      initTpOrSlPrice={slTriggerPx}
                      direction={direction}
                      size={Number(tradeSize)}
                      margin={Number(margin)}
                      liqPrice={Number(estimatedLiquidationPrice)}
                      pxDecimals={pxDecimals}
                      szDecimals={szDecimals}
                      quoteAsset={quoteAsset}
                      handleCancelAutoClose={async () => {
                        setSlTriggerPx('');
                      }}
                      handleSetAutoClose={async (price: string) => {
                        setSlTriggerPx(price);
                      }}
                    />
                  </View>
                </>
              ) : null}
            </View>
          </View>
        </PerpsKeyboardSheetContent>
      </AppBottomSheetModal>
      <PerpsOpenPositionCheckPopup
        summary={checkSummary}
        visible={isReviewMode}
        slippage={slippage}
        depthInsufficient={depthInsufficient}
        slippageReady={slippageReady}
        shouldShowSlippage={shouldShowSlippage}
        onSwitchToLimit={handleSwitchToLimit}
        walletFunding={walletFundingCheckConfig}
        onClose={() => {
          setIsReviewMode(false);
        }}
        onConfirm={openPosition}
      />
      {supportsWalletFunding ? (
        <PerpsPayWithPopup
          visible={isShowPayWithPopup}
          perpsBalance={availableBalance}
          walletTokenRows={walletTokenRows}
          selectedSource={fundingSource}
          onClose={() => setIsShowPayWithPopup(false)}
          onConfirm={handleConfirmPayWith}
          onPressDepositToWallet={() => {
            setIsShowPayWithPopup(false);
            onCancel();
            onNavigateToReceive?.();
          }}
        />
      ) : null}
      <PerpMarginModePopup
        visible={isShowMarginModePopup}
        selectedMarginMode={selectedMarginMode}
        onClose={() => {
          setIsShowMarginModePopup(false);
        }}
        onConfirm={async (mode: 'cross' | 'isolated') => {
          setIsShowMarginModePopup(false);
          if (mode === selectedMarginMode) {
            return;
          }
          // When Perps balance is 0 (or using wallet funding), the Hyperliquid
          // account may be unactivated and reject premature updateLeverage calls;
          // keep the draft locally and apply it right before placing the order.
          if (isPerpsBalanceZero || isWalletFunding) {
            setSelectedMarginMode(mode);
            setMarginModeForCoin(coin, mode);
            return;
          }
          if (!currentPerpsAccount) {
            return;
          }
          // 立即向后端提交保证金模式(对齐 Pro),成功后才更新本地选择;
          // 杠杆优先用后端已记录的值,避免把弹窗本地草稿杠杆写回交易所
          const requestLeverage = clampLeverage(
            backendLeverageValue || selectedLeverage || 1,
          );
          const success = await updateLeverageRequest({
            account: currentPerpsAccount,
            action: 'marginMode',
            coin,
            currentIsCross: selectedMarginMode === 'cross',
            currentLeverage: requestLeverage,
            isCross: mode === 'cross',
            leverage: requestLeverage,
            maxLeverage: leverageRang[1],
          });
          if (success) {
            setSelectedMarginMode(mode);
            setMarginModeForCoin(coin, mode);
          }
        }}
      />
    </>
  );
};

// Figma 91087:471323
const getStyle = createGetStyles2024(({ colors2024, safeAreaInsets }) => ({
  scrollViewContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    marginBottom: 12,
    textAlign: 'center',
  },
  directionToggle: {
    height: 42,
    padding: 4,
    flexDirection: 'row',
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-2'],
  },
  directionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  directionLong: { backgroundColor: colors2024['green-light-1'] },
  directionShort: { backgroundColor: colors2024['red-light-1'] },
  directionText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
  directionTextLong: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['green-default'],
  },
  directionTextShort: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['red-default'],
  },
  section: { marginTop: 20, gap: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  sectionUnit: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
  marginModeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-5'],
  },
  marginModeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors2024['neutral-foot'],
  },
  amountCard: {
    gap: 12,
    paddingTop: 24,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-5'],
  },
  amountContent: { alignItems: 'center', gap: 4 },
  amountText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors2024['neutral-title-1'],
  },
  marginInput: {
    width: '100%',
    padding: 0,
    textAlign: 'center',
    // Android's natural line is taller than 42; keep it whole in a 42 slot.
    ...(isAndroid ? { height: 54, marginVertical: -6 } : { height: 42 }),
  },
  leverageEditor: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Android geometry matches the Perps Pro leverage field: clip the cursor to
  // the font size without shortening the native text layout.
  leverageViewport: isAndroid
    ? {
        height: 36,
        marginHorizontal: -4,
        overflow: 'hidden',
        paddingHorizontal: 4,
      }
    : {},
  leverageMeasure: { opacity: 0 },
  leverageInput: {
    position: 'absolute',
    padding: 0,
    textAlign: 'right',
    ...(isAndroid
      ? { height: 54, left: 4, right: 4, top: -9 }
      : { height: 42, left: 0, right: 0, top: 0 }),
  },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  payWithTriggerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  payWithWalletLink: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: SIMPLE_ACCOUNT_COLORS.accent,
  },
  hint: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
  hintValue: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  entryLink: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: SIMPLE_ACCOUNT_COLORS.accent,
  },
  error: { color: colors2024['red-default'] },
  textInfo: { color: colors2024['neutral-info'] },
  errorMsg: {
    marginTop: 4,
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['red-default'],
  },
  // Figma 91343:55
  lists: { marginTop: 10, gap: 10 },
  listCard: {
    // 16 from the card's edge, its border included.
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-1'],
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 44,
    paddingVertical: 4,
  },
  listItemMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  label: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-foot'],
    flexShrink: 1,
  },
  value: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors2024['neutral-title-1'],
  },
  orderTypeValue: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
  },
  orderTypeToggle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  footer: {
    backgroundColor: colors2024['neutral-bg-1'],
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingHorizontal: 24.5,
    paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
  },
}));
