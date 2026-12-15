import type { PerpsTwapRecord } from '@/hooks/perps/twap/types';
import { PerpsProTwapCard } from '../components/twap/PerpsProTwapCard';
import { PerpsProTwapDetailSheet } from '../components/twap/PerpsProTwapDetailSheet';
import { PerpsProEndTwapModal } from '../components/twap/PerpsProEndTwapModal';
import { usePerpsProCancelTwap } from './usePerpsProCancelTwap';
import { PerpsProTwapOrderConfirmationSheet } from '../components/trade/PerpsProTwapOrderConfirmationSheet';
import { PerpsProScaleOrderConfirmationSheet } from '../components/trade/PerpsProScaleOrderConfirmationSheet';
import { Text } from '@/components/Typography';
import type { PerpsQuoteAsset } from '@/constant/perps';
import type { PerpsProInfoTab } from '@/core/services/perpsService';
import type { Account } from '@/core/startupServices/preference';
import { useTheme2024 } from '@/hooks/theme';
import { useActiveAssetSubscription } from '@/hooks/perps/subscriptions/useActiveAssetSubscription';
import { isPerpsActionUserCancelled } from '@/hooks/perps/actions/actionError';
import { ensurePerpsActionApproval } from '@/hooks/perps/actions/perpsActionApproval';
import {
  executeEnablePerpsUnifiedAccount,
  isPerpsUnifiedCollateralMode,
} from '@/hooks/perps/actions/enableUnifiedAccount';
import { showToast } from '@/hooks/perps/showToast';
import {
  PERPS_WARNING_ALERT_HEADER_SPACING as PERPS_REGION_ALERT_HEADER_SPACING,
  PERPS_WARNING_ALERT_HORIZONTAL_MARGIN as PERPS_REGION_ALERT_HORIZONTAL_MARGIN,
  PerpsWarningAlert,
  type PerpsWarningAlertLayout as PerpsRegionAlertLayout,
} from '@/screens/PerpsShared/components/PerpsWarningAlert';
import {
  PERPS_MARKET_WARNING_MESSAGES,
  resolvePerpsMarketWarning,
} from '@/screens/PerpsShared/utils/perpsMarketWarning';
import { EnableUnifiedAccountPopup } from '@/screens/Perps/components/EnableUnifiedAccountPopup';
import { createGetStyles2024 } from '@/utils/styles';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  useWindowDimensions,
  View,
  type AppStateStatus,
  type LayoutChangeEvent,
  type ListRenderItem,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Reanimated, { runOnUI, useSharedValue } from 'react-native-reanimated';

import { PerpsProAccountState } from '../components/account/PerpsProAccountState';
import { PerpsProAccountSummary } from '../components/account/PerpsProAccountSummary';
import { PerpsProTransferSheet } from '../components/account/PerpsProTransferSheet';
import {
  PerpsProFundingOverlay,
  type PerpsProFundingMode,
} from '../components/account/PerpsProFundingOverlay';
import {
  getPerpsProKlinePanelHeight,
  PerpsProKlineSheet,
} from '../components/chart/PerpsProKlineSheet';
import { registerPerpsProKeyboardTradeScroll } from '../components/common/perpsProKeyboardSession';
import { PerpsProEmptyState } from '../components/common/PerpsProEmptyState';
import { getPerpsProInfoTabsGradientColors } from '../components/common/perpsProListVisual';
import { PerpsProOverlayScrollBridge } from '../components/common/PerpsProOverlayScrollBridge';
import { PerpsProFieldExplanationProvider } from '../components/common/PerpsProFieldExplanationProvider';
import { triggerPerpsProLightHaptic } from '../components/common/triggerPerpsProLightHaptic';
import {
  PerpsProSheetGlobalEdgeTarget,
  PerpsProSheetNavigationBoundary,
} from '../components/common/PerpsProSheetNavigationGuard';
import { usePerpsProDismissKeyboard } from '../components/common/usePerpsProDismissKeyboard';
import { PerpsProHeader } from '../components/header/PerpsProHeader';
import { PerpsProAccountSelectorLayer } from '../components/header/PerpsProAccountSelectorLayer';
import { usePerpsProHeaderCollapse } from '../components/header/usePerpsProHeaderCollapse';
import { PERPS_PRO_HEADER_HEIGHT } from '../components/header/constants';
import {
  PerpsProInfoControlsOverlay,
  PerpsProInfoStickyHeaderContext,
  type PerpsProInfoStickyHeaderContextValue,
} from '../components/info/PerpsProInfoStickyHeader';
import { PerpsProInfoTabs } from '../components/info/PerpsProInfoTabs';
import {
  PERPS_PRO_INFO_TABS,
  PerpsProInfoPager,
  type PerpsProInfoPagerHandle,
} from '../components/info/PerpsProInfoPager';
import {
  getPerpsProInfoBridgeOffset,
  interruptPerpsProInfoScrollBridge,
  scrollPerpsProInfoBridgeTarget,
  usePerpsProInfoScrollBridge,
} from '../components/info/usePerpsProInfoScrollBridge';
import {
  createPerpsProInfoTabsTranslateY,
  getPerpsProInfoSectionMinimumContentHeight,
  getPerpsProInfoTabsNaturalAnchor,
  PERPS_PRO_INFO_TABS_HEIGHT,
  PERPS_PRO_INFO_SECTION_BOTTOM_PADDING,
  PERPS_PRO_INFO_TABS_PLACEHOLDER_HEIGHT,
  PERPS_PRO_OPEN_ORDERS_CONTROLS_HEIGHT,
  PERPS_PRO_POSITIONS_CONTROLS_HEIGHT,
} from '../components/info/perpsProInfoTabsSticky';
import {
  PerpsProMarketBarSkeleton,
  PerpsProSceneSkeleton,
} from '../components/loading/PerpsProSceneSkeleton';
import {
  PERPS_PRO_MARKET_BAR_HEIGHT,
  PerpsProMarketBar,
} from '../components/market/PerpsProMarketBar';
import {
  createPerpsProMarketTranslateY,
  getPerpsProMarketNaturalAnchor,
} from '../components/market/perpsProMarketSticky';
import {
  PerpsProMarketSelector,
  type PerpsProMarketSelectorHandle,
} from '../components/market/PerpsProMarketSelector';
import { PerpsProOpenOrderCard } from '../components/open-orders/PerpsProOpenOrderCard';
import { PerpsProBasicOrderEditSheet } from '../components/open-orders/PerpsProBasicOrderEditSheet';
import { PerpsProConditionalOrderEditSheet } from '../components/open-orders/PerpsProConditionalOrderEditSheet';
import { PerpsProOpenOrderEditConfirmationSheet } from '../components/open-orders/PerpsProOpenOrderEditConfirmationSheet';
import { PerpsProCancelConfirmationModal } from '../components/open-orders/PerpsProCancelConfirmationModal';
import { PerpsProOpenOrdersControls } from '../components/open-orders/PerpsProOpenOrdersControls';
import { PerpsProPositionCard } from '../components/positions/PerpsProPositionCard';
import { PerpsProCloseAllConfirmationModal } from '../components/positions/PerpsProCloseAllConfirmationModal';
import { PerpsProCloseConfirmationSheet } from '../components/positions/PerpsProCloseConfirmationSheet';
import { PerpsProClosePositionSheet } from '../components/positions/PerpsProClosePositionSheet';
import { PerpsProLeverageSheet } from '../components/positions/PerpsProLeverageSheet';
import { PerpsProManageMarginSheet } from '../components/positions/PerpsProManageMarginSheet';
import { PerpsProPositionTpSlSheets } from '../components/positions/PerpsProPositionTpSlSheets';
import { PerpsProPositionsControls } from '../components/positions/PerpsProPositionsControls';
import { PerpsProOrderConfirmationSheet } from '../components/trade/PerpsProOrderConfirmationSheet';
import { PerpsProTradeForm } from '../components/trade/PerpsProTradeForm';
import { PerpsProTradeScrollBridge } from '../components/trade/PerpsProTradeScrollBridge';
import { resolvePerpsProTradeAddFundsAction } from '../model/addFunds';
import {
  getPerpsProColumnLayout,
  PERPS_PRO_MAIN_COLUMN_HEIGHT,
} from '../model/layout';
import type { PerpsAccountViewModel } from '../model/account';
import type { PerpsOpenOrderViewModel } from '../model/openOrder';
import { isRelevantOpenOrderEditPosition } from '../model/openOrderEdit';
import type { PerpsPositionViewModel } from '../model/position';
import { PerpsProRealtimeOrderBook } from './PerpsProRealtimeOrderBook';
import {
  type PerpsProAccountPanelState,
  usePerpsProInfoPanel,
} from './usePerpsProInfoPanel';
import { usePerpsProScene } from './usePerpsProScene';
import { usePerpsProCancelOrders } from './usePerpsProCancelOrders';
import { usePerpsProOpenOrderEdit } from './usePerpsProOpenOrderEdit';
import { usePerpsProCloseAll } from './usePerpsProCloseAll';
import { usePerpsProBboBook } from './usePerpsProBboBook';
import { usePerpsProPositionActions } from './usePerpsProPositionActions';
import { usePerpsProPositionTpSl } from './usePerpsProPositionTpSl';
import { usePerpsProLeverageUpdate } from './usePerpsProLeverageUpdate';
import { usePerpsProManageMargin } from './usePerpsProManageMargin';
import { usePerpsProTrade } from './usePerpsProTrade';
import { usePerpsProTransfer } from './usePerpsProTransfer';
import { usePerpsProAndroidSceneScrollCoordinator } from './usePerpsProAndroidSceneScrollCoordinator';
import { usePerpsProAndroidScenePresentation } from './usePerpsProAndroidScenePresentation';
import { usePerpsFundingHistoryJournal } from '@/hooks/perps/funding/usePerpsFundingHistoryJournal';
import { usePerpsAnnouncement } from '@/hooks/perps/usePerpsAnnouncement';
import { PerpsAnnouncementBanner } from '@/screens/PerpsShared/components/PerpsAnnouncementBanner';

type PerpsProSceneRow =
  | {
      key: 'account-state';
      state: Exclude<PerpsProAccountPanelState, 'ready'>;
      type: 'account-state';
    }
  | {
      account: PerpsAccountViewModel;
      key: 'account-summary';
      type: 'account-summary';
    }
  | {
      key: 'positions-controls' | 'open-orders-controls';
      tab: 'positions' | 'openOrders';
      type: 'controls';
    }
  | { key: 'positions-empty'; type: 'positions-empty' }
  | { key: string; position: PerpsPositionViewModel; type: 'position' }
  | { key: string; order: PerpsTwapRecord; type: 'twap' }
  | { key: 'twap-state'; type: 'twap-state' }
  | { key: 'open-orders-empty'; type: 'open-orders-empty' }
  | { key: string; order: PerpsOpenOrderViewModel; type: 'open-order' };

type FundingOverlayState =
  | {
      mode: Exclude<PerpsProFundingMode, 'swap'>;
      targetAsset: PerpsQuoteAsset;
    }
  | {
      depositVisible: boolean;
      mode: 'swap';
      sourceAsset?: PerpsQuoteAsset;
      targetAsset: PerpsQuoteAsset;
    };

type UnifiedEnableIntent = Readonly<{
  account: Account;
  accountIdentity: string;
  targetAsset: PerpsQuoteAsset;
}>;

type TradeAddFundsIntent = Readonly<{
  account: Account;
  accountIdentity: string;
  mode: 'deposit' | 'swap';
  quoteAsset: PerpsQuoteAsset;
  targetAsset: PerpsQuoteAsset;
}>;

const PERPS_PRO_SCENE_BASE_LEAD_IN_HEIGHT =
  PERPS_PRO_HEADER_HEIGHT + PERPS_PRO_MARKET_BAR_HEIGHT;
const PERPS_PRO_REGION_ALERT_BOTTOM_SPACING = 4;

const isReusableRegionAlertLayout = ({
  containerWidth,
  layout,
}: {
  containerWidth: number;
  layout: PerpsRegionAlertLayout | null | undefined;
}) => {
  if (!layout || layout.height <= 0 || layout.width <= 0) {
    return false;
  }
  const expectedWidth =
    containerWidth - PERPS_REGION_ALERT_HORIZONTAL_MARGIN * 2;
  return Math.abs(layout.width - expectedWidth) <= 1;
};

export const PerpsProScene: React.FC<{
  historyEnabled?: boolean;
  initialRegionAlertLayout?: PerpsRegionAlertLayout | null;
  isModeSwitching: boolean;
  onOpenHistory?: (hasPendingFunding: boolean) => void;
  onSwitchToSimple: () => void;
}> = ({
  historyEnabled = false,
  initialRegionAlertLayout = null,
  isModeSwitching,
  onOpenHistory = () => undefined,
  onSwitchToSimple,
}) => {
  const { width } = useWindowDimensions();
  const { colors2024, styles } = useTheme2024({ getStyle });
  const infoTabsLeadGradient = useMemo(
    () => getPerpsProInfoTabsGradientColors(colors2024),
    [colors2024],
  );
  const { i18n, t } = useTranslation();
  const scene = usePerpsProScene();
  const announcement = usePerpsAnnouncement();
  const activeAsset = useActiveAssetSubscription(
    scene.currentMarket?.canonicalCoin ?? '',
    { enabled: scene.klineEnabled, trackContextFreshness: true },
  );
  const leverageUpdate = usePerpsProLeverageUpdate({
    refreshActiveAssetData: activeAsset.refreshActiveAssetData,
  });
  const bboBook = usePerpsProBboBook({
    coin: scene.currentMarket?.canonicalCoin ?? '',
    enabled: scene.realtimeEnabled && scene.tradeConfigurationReady,
  });
  const trade = usePerpsProTrade({
    accountLeverageConfiguration: scene.accountLeverageConfiguration,
    activeAssetData: activeAsset.activeAssetData,
    bboBook: bboBook.book,
    bboPrices: bboBook.prices,
    bboSessionKey: bboBook.sessionKey,
    bboStatus: bboBook.status,
    executionActive: scene.executionActive && !isModeSwitching,
    routeFocused: scene.routeFocused,
    leveragePending: leverageUpdate.pending,
    market: scene.currentMarket,
    tradeConfigurationReady: scene.tradeConfigurationReady,
    zeroAddressLeverageBaseline: scene.zeroAddressLeverageBaseline,
    refreshActiveAssetData: activeAsset.refreshActiveAssetData,
    updateLeverageRequest: leverageUpdate.update,
  });
  const [requestedInfoTab, setRequestedInfoTab] =
    useState<PerpsProInfoTab | null>(null);
  const [previewInfoTab, setPreviewInfoTab] = useState<PerpsProInfoTab | null>(
    null,
  );
  const [committedInfoTab, setCommittedInfoTab] =
    useState<PerpsProInfoTab | null>(null);
  const infoTabRequestIdRef = useRef(0);
  const info = usePerpsProInfoPanel(
    scene.currentMarket?.canonicalCoin ?? '',
    requestedInfoTab,
    scene.fundingHistoryEnabled,
  );
  const infoTabIndicatorPosition = useSharedValue(
    Math.max(0, PERPS_PRO_INFO_TABS.indexOf(info.activeInfoTab ?? 'positions')),
  );
  const lastNativeInfoTabRef = useRef<PerpsProInfoTab | null>(
    info.activeInfoTab,
  );
  const infoTabWriteGenerationRef = useRef(0);
  const latestInfoTabWriteRef = useRef<{
    generation: number;
    settled: boolean;
    tab: PerpsProInfoTab;
  } | null>(null);
  const infoTabWriteMountedRef = useRef(true);
  const [infoTabWriteResolutionRevision, setInfoTabWriteResolutionRevision] =
    useState(0);
  useEffect(() => {
    infoTabWriteMountedRef.current = true;
    return () => {
      infoTabWriteMountedRef.current = false;
      latestInfoTabWriteRef.current = null;
    };
  }, []);
  usePerpsFundingHistoryJournal({ enabled: scene.fundingHistoryEnabled });
  const positionActions = usePerpsProPositionActions({
    accountIdentity: info.accountIdentity,
    leveragePending: leverageUpdate.pending,
    updateLeverageRequest: leverageUpdate.update,
  });
  const manageMargin = usePerpsProManageMargin();
  const positionTpSl = usePerpsProPositionTpSl(
    info.accountIdentity,
    trade.amountUnit,
  );
  const cancelOrders = usePerpsProCancelOrders();
  const cancelTwap = usePerpsProCancelTwap(
    info.accountIdentity,
    scene.executionActive && !isModeSwitching,
  );
  const [twapDetail, setTwapDetail] = useState<PerpsTwapRecord | null>(null);
  useEffect(() => {
    setTwapDetail(null);
  }, [info.accountIdentity, scene.routeFocused]);

  const openOrderEdit = usePerpsProOpenOrderEdit(
    info.accountIdentity,
    trade.amountUnit,
  );
  const openOpenOrderEdit = openOrderEdit.open;
  const isOpenOrderEditUnavailable = openOrderEdit.isEditUnavailable;
  const closeAll = usePerpsProCloseAll(info.accountIdentity);
  const transfer = usePerpsProTransfer(info.accountIdentity);
  const {
    setActiveInfoTab,
    setHideOtherOpenOrderSymbols,
    setHideOtherPositionSymbols,
  } = info;
  const headerCollapse = usePerpsProHeaderCollapse();
  const infoScrollBridge = usePerpsProInfoScrollBridge(
    info.activeInfoTab ?? 'account',
  );
  useEffect(
    () =>
      registerPerpsProKeyboardTradeScroll(distance => {
        runOnUI((delta: number) => {
          'worklet';
          const index = infoScrollBridge.activeIndex.value;
          const target = infoScrollBridge.targets[index];
          if (!target || infoScrollBridge.pageGestureActive.value) {
            return;
          }
          const offset = getPerpsProInfoBridgeOffset({
            maxOffset: target.maxOffset.value,
            offset: target.offset.value,
            delta,
          });
          interruptPerpsProInfoScrollBridge(infoScrollBridge);
          scrollPerpsProInfoBridgeTarget(infoScrollBridge, index, offset);
        })(distance);
      }),
    [infoScrollBridge],
  );
  const androidScrollCoordinator = usePerpsProAndroidSceneScrollCoordinator({
    controller: infoScrollBridge,
    enabled: Platform.OS === 'android' && info.activeInfoTab != null,
  });
  const infoScrollInterruptionGesture = useMemo(
    () =>
      Gesture.Manual().onTouchesDown((_event, stateManager) => {
        'worklet';
        interruptPerpsProInfoScrollBridge(infoScrollBridge);
        stateManager.fail();
      }),
    [infoScrollBridge],
  );
  const sceneScrollGesture =
    Platform.OS === 'android'
      ? androidScrollCoordinator.gesture
      : infoScrollInterruptionGesture;
  const marketSelectorRef = useRef<PerpsProMarketSelectorHandle>(null);
  const infoPagerRef = useRef<PerpsProInfoPagerHandle>(null);
  const [klineOpen, setKlineOpen] = useState(false);
  const safeAreaInsets = useSafeAreaInsets();
  const [klineActivated, setKlineActivated] = useState(false);
  const [appState, setAppState] = useState<AppStateStatus>(
    AppState.currentState,
  );
  const [fundingOverlay, setFundingOverlay] =
    useState<FundingOverlayState | null>(null);
  const [unifiedEnableIntent, setUnifiedEnableIntent] =
    useState<UnifiedEnableIntent | null>(null);
  const [mainColumnHeight, setMainColumnHeight] = useState(
    PERPS_PRO_MAIN_COLUMN_HEIGHT,
  );
  const [tradeRowHeight, setTradeRowHeight] = useState(
    PERPS_PRO_MAIN_COLUMN_HEIGHT + 8,
  );
  const [measuredRegionAlertLayout, setMeasuredRegionAlertLayout] = useState<
    (PerpsRegionAlertLayout & { key: string }) | null
  >(null);
  const [measuredAnnouncementLayout, setMeasuredAnnouncementLayout] = useState<{
    height: number;
    key: string;
  } | null>(null);
  const [scrollViewportHeight, setScrollViewportHeight] = useState(0);
  const fundingOverlayAccountIdentityRef = useRef(info.accountIdentity);
  const fundingActionContextRef = useRef({
    accountIdentity: info.accountIdentity,
    fundingAccountValue: info.fundingAccountValue,
    fundingAccountValueReady: info.fundingAccountValueReady,
    userAbstraction: info.userAbstraction,
  });
  fundingActionContextRef.current = {
    accountIdentity: info.accountIdentity,
    fundingAccountValue: info.fundingAccountValue,
    fundingAccountValueReady: info.fundingAccountValueReady,
    userAbstraction: info.userAbstraction,
  };

  useEffect(() => {
    if (fundingOverlayAccountIdentityRef.current === info.accountIdentity) {
      return;
    }
    fundingOverlayAccountIdentityRef.current = info.accountIdentity;
    setFundingOverlay(null);
    setUnifiedEnableIntent(null);
  }, [info.accountIdentity]);
  const dismissKeyboardThen = usePerpsProDismissKeyboard();
  const getOrderBookPriceIntent = trade.getOrderBookPriceIntent;
  const startOrderBookPriceIntent = useCallback(() => {
    const intent = getOrderBookPriceIntent();
    if (intent.type === 'dismissKeyboard') {
      Keyboard.dismiss();
    }
    return intent;
  }, [getOrderBookPriceIntent]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);
  const toggleKline = useCallback(() => {
    setKlineActivated(true);
    setKlineOpen(open => !open);
  }, []);
  const closeKline = useCallback(() => setKlineOpen(false), []);
  const closeFundingOverlay = useCallback(() => setFundingOverlay(null), []);
  const openDeposit = useCallback(
    () => setFundingOverlay({ mode: 'deposit', targetAsset: 'USDC' }),
    [],
  );
  const openWithdraw = useCallback(
    () => setFundingOverlay({ mode: 'withdraw', targetAsset: 'USDC' }),
    [],
  );
  const openDepositFromFunding = useCallback(
    () =>
      setFundingOverlay(current =>
        current?.mode === 'swap'
          ? { ...current, depositVisible: true }
          : current,
      ),
    [],
  );
  const closeDepositFromFunding = useCallback(
    () =>
      setFundingOverlay(current =>
        current?.mode === 'swap'
          ? { ...current, depositVisible: false }
          : current,
      ),
    [],
  );
  const openSwap = useCallback((targetAsset: PerpsQuoteAsset) => {
    setFundingOverlay(
      targetAsset === 'USDC'
        ? {
            depositVisible: false,
            mode: 'swap',
            sourceAsset: 'USDC',
            targetAsset,
          }
        : { depositVisible: false, mode: 'swap', targetAsset },
    );
  }, []);
  const tradeAddFundsAction = useMemo(
    () =>
      resolvePerpsProTradeAddFundsAction({
        fundingAccountValue: info.fundingAccountValue,
        fundingAccountValueReady: info.fundingAccountValueReady,
        quoteAsset: scene.currentMarket?.quoteAsset ?? 'USDC',
      }),
    [
      info.fundingAccountValue,
      info.fundingAccountValueReady,
      scene.currentMarket?.quoteAsset,
    ],
  );
  const executeTradeAddFundsIntent = useCallback(
    async (intent: TradeAddFundsIntent) => {
      const initialContext = fundingActionContextRef.current;
      const initialAction = resolvePerpsProTradeAddFundsAction({
        fundingAccountValue: initialContext.fundingAccountValue,
        fundingAccountValueReady: initialContext.fundingAccountValueReady,
        quoteAsset: intent.quoteAsset,
      });
      if (
        initialContext.accountIdentity !== intent.accountIdentity ||
        !initialAction.isReady ||
        initialAction.mode !== intent.mode ||
        initialAction.targetAsset !== intent.targetAsset
      ) {
        return;
      }

      if (intent.mode === 'deposit') {
        setFundingOverlay({
          mode: 'deposit',
          targetAsset: intent.targetAsset,
        });
        return;
      }

      try {
        await ensurePerpsActionApproval(intent.account, { builderFee: false });
      } catch (error) {
        if (isPerpsActionUserCancelled(error)) {
          return;
        }
        showToast(
          error instanceof Error
            ? error.message
            : 'Failed to approve Perps Agent',
          'error',
        );
        return;
      }

      const currentContext = fundingActionContextRef.current;
      const currentAction = resolvePerpsProTradeAddFundsAction({
        fundingAccountValue: currentContext.fundingAccountValue,
        fundingAccountValueReady: currentContext.fundingAccountValueReady,
        quoteAsset: intent.quoteAsset,
      });
      if (
        currentContext.accountIdentity !== intent.accountIdentity ||
        !currentAction.isReady ||
        currentAction.mode !== 'swap' ||
        currentAction.targetAsset !== intent.targetAsset
      ) {
        return;
      }
      if (isPerpsUnifiedCollateralMode(currentContext.userAbstraction)) {
        openSwap(intent.targetAsset);
        return;
      }
      setUnifiedEnableIntent({
        account: intent.account,
        accountIdentity: intent.accountIdentity,
        targetAsset: intent.targetAsset,
      });
    },
    [openSwap],
  );
  const openTradeAddFunds = useCallback(() => {
    if (!tradeAddFundsAction.isReady || !info.currentAccount) {
      return;
    }

    const intent: TradeAddFundsIntent = {
      account: info.currentAccount,
      accountIdentity: info.accountIdentity,
      mode: tradeAddFundsAction.mode,
      quoteAsset: scene.currentMarket?.quoteAsset ?? 'USDC',
      targetAsset: tradeAddFundsAction.targetAsset,
    };
    dismissKeyboardThen(() => {
      executeTradeAddFundsIntent(intent);
    });
  }, [
    dismissKeyboardThen,
    executeTradeAddFundsIntent,
    info.accountIdentity,
    info.currentAccount,
    scene.currentMarket?.quoteAsset,
    tradeAddFundsAction,
  ]);
  const closeUnifiedEnable = useCallback(() => {
    setUnifiedEnableIntent(null);
  }, []);
  const confirmUnifiedEnable = useCallback(async () => {
    const intent = unifiedEnableIntent;
    if (!intent) {
      return;
    }
    const currentContext = fundingActionContextRef.current;
    const currentAction = resolvePerpsProTradeAddFundsAction({
      fundingAccountValue: currentContext.fundingAccountValue,
      fundingAccountValueReady: currentContext.fundingAccountValueReady,
      quoteAsset: intent.targetAsset,
    });
    if (
      currentContext.accountIdentity !== intent.accountIdentity ||
      !currentAction.isReady ||
      currentAction.mode !== 'swap'
    ) {
      setUnifiedEnableIntent(null);
      return;
    }
    if (isPerpsUnifiedCollateralMode(currentContext.userAbstraction)) {
      setUnifiedEnableIntent(null);
      openSwap(intent.targetAsset);
      return;
    }
    try {
      await executeEnablePerpsUnifiedAccount(intent.account);
      const latestContext = fundingActionContextRef.current;
      const latestAction = resolvePerpsProTradeAddFundsAction({
        fundingAccountValue: latestContext.fundingAccountValue,
        fundingAccountValueReady: latestContext.fundingAccountValueReady,
        quoteAsset: intent.targetAsset,
      });
      if (
        latestContext.accountIdentity !== intent.accountIdentity ||
        !latestAction.isReady ||
        latestAction.mode !== 'swap'
      ) {
        setUnifiedEnableIntent(null);
        return;
      }
      setUnifiedEnableIntent(null);
      showToast('Unified Account enabled', 'success');
      openSwap(intent.targetAsset);
    } catch (error) {
      if (isPerpsActionUserCancelled(error)) {
        return;
      }
      showToast(
        error instanceof Error
          ? error.message
          : 'Failed to enable Unified Account',
        'error',
      );
    }
  }, [openSwap, unifiedEnableIntent]);
  const openMarketSelector = useCallback(
    () => dismissKeyboardThen(() => marketSelectorRef.current?.present()),
    [dismissKeyboardThen],
  );
  const selectMarketByCoin = scene.selectMarketByCoin;
  const selectCardMarket = useCallback(
    async (coin: string) => {
      const selected = await selectMarketByCoin(coin);
      if (selected) {
        infoPagerRef.current?.scrollActiveToOffset(0);
      }
      return selected;
    },
    [selectMarketByCoin],
  );
  const toggleHideOtherPositionSymbols = useCallback(
    () => setHideOtherPositionSymbols(value => !value),
    [setHideOtherPositionSymbols],
  );
  const toggleHideOtherOpenOrderSymbols = useCallback(
    () => setHideOtherOpenOrderSymbols(value => !value),
    [setHideOtherOpenOrderSymbols],
  );
  const columnLayout = useMemo(() => getPerpsProColumnLayout(width), [width]);
  const { gap, orderBookWidth, tradeWidth } = columnLayout;
  const orderBookColumnStyle = useMemo<ViewStyle>(
    () => ({ width: orderBookWidth }),
    [orderBookWidth],
  );
  const tradeColumnStyle = useMemo<ViewStyle>(
    () => ({ width: tradeWidth }),
    [tradeWidth],
  );
  const columnsStyle = useMemo<ViewStyle>(() => ({ gap }), [gap]);
  const updateMainColumnHeight = useCallback((event: LayoutChangeEvent) => {
    const measured = Math.max(
      PERPS_PRO_MAIN_COLUMN_HEIGHT,
      Math.ceil(event.nativeEvent.layout.height),
    );
    setMainColumnHeight(current =>
      Math.abs(current - measured) > 1 ? measured : current,
    );
  }, []);
  const updateTradeRowHeight = useCallback((event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.height);
    if (measured <= 0) {
      return;
    }
    setTradeRowHeight(current =>
      Math.abs(current - measured) > 1 ? measured : current,
    );
  }, []);
  const marketWarning = resolvePerpsMarketWarning({
    hasPermission: trade.hasPermission,
    dayNtlVlm: activeAsset.displayAssetCtx?.dayNtlVlm,
  });
  const warningLayoutKey = marketWarning
    ? `${marketWarning}:${t(
        PERPS_MARKET_WARNING_MESSAGES[marketWarning],
      )}:${width}`
    : '';
  const warningLayoutKeyRef = useRef(warningLayoutKey);
  warningLayoutKeyRef.current = warningLayoutKey;
  // The Simple screen only supplies a region warning measurement. Never use
  // it for a different message, locale, or content width.
  const initialRegionAlertKeyRef = useRef(
    marketWarning === 'region' ? warningLayoutKey : null,
  );
  const updateRegionAlertLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = Math.ceil(event.nativeEvent.layout.height);
      const measuredWidth = Math.ceil(event.nativeEvent.layout.width);
      if (
        warningLayoutKeyRef.current !== warningLayoutKey ||
        height <= 0 ||
        measuredWidth <= 0
      ) {
        return;
      }
      setMeasuredRegionAlertLayout(current => {
        if (
          current?.key === warningLayoutKey &&
          Math.abs(current.height - height) <= 1 &&
          Math.abs(current.width - measuredWidth) <= 1
        ) {
          return current;
        }
        return { height, width: measuredWidth, key: warningLayoutKey };
      });
    },
    [warningLayoutKey],
  );
  const announcementLayoutKey = announcement
    ? `${announcement.id}:${i18n.language}:${width}`
    : '';
  const updateAnnouncementLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = Math.ceil(event.nativeEvent.layout.height);
      if (!announcementLayoutKey || height <= 0) {
        return;
      }
      setMeasuredAnnouncementLayout(current =>
        current?.key === announcementLayoutKey &&
        Math.abs(current.height - height) <= 1
          ? current
          : { height, key: announcementLayoutKey },
      );
    },
    [announcementLayoutKey],
  );
  const updateScrollViewportHeight = useCallback((event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.height);
    if (measured <= 0) {
      return;
    }
    setScrollViewportHeight(current =>
      Math.abs(current - measured) > 1 ? measured : current,
    );
  }, []);
  const showWarningAlert = marketWarning !== null;
  const reusableMeasuredRegionAlertLayout =
    measuredRegionAlertLayout?.key === warningLayoutKey &&
    isReusableRegionAlertLayout({
      containerWidth: width,
      layout: measuredRegionAlertLayout,
    })
      ? measuredRegionAlertLayout
      : null;
  const reusableInitialRegionAlertLayout =
    marketWarning === 'region' &&
    initialRegionAlertKeyRef.current === warningLayoutKey &&
    isReusableRegionAlertLayout({
      containerWidth: width,
      layout: initialRegionAlertLayout,
    })
      ? initialRegionAlertLayout
      : null;
  const regionAlertLayout =
    reusableMeasuredRegionAlertLayout ?? reusableInitialRegionAlertLayout;
  const regionAlertExtent = showWarningAlert
    ? PERPS_REGION_ALERT_HEADER_SPACING +
      (regionAlertLayout?.height ?? 0) +
      PERPS_PRO_REGION_ALERT_BOTTOM_SPACING
    : 0;
  // The global region warning sits between the header and the market bar; a
  // market's own warning sits below its market bar. Neither sticks: both
  // scroll with the scene lead-in.
  const warningAboveMarket = marketWarning === 'region';
  const regionAboveMarketExtent =
    showWarningAlert && warningAboveMarket ? regionAlertExtent : 0;
  // The announcement follows the region warning above the market bar.
  const announcementHeight =
    measuredAnnouncementLayout?.key === announcementLayoutKey
      ? measuredAnnouncementLayout.height
      : null;
  const announcementTopSpacing = regionAboveMarketExtent
    ? PERPS_PRO_REGION_ALERT_BOTTOM_SPACING
    : PERPS_REGION_ALERT_HEADER_SPACING;
  const announcementExtent = announcement
    ? announcementTopSpacing +
      (announcementHeight ?? 0) +
      PERPS_PRO_REGION_ALERT_BOTTOM_SPACING
    : 0;
  const positionedOverlaysReady =
    (!showWarningAlert || !!regionAlertLayout) &&
    (!announcement || announcementHeight != null);
  const sceneLeadInHeight =
    PERPS_PRO_SCENE_BASE_LEAD_IN_HEIGHT +
    regionAlertExtent +
    announcementExtent;
  const marketNaturalAnchorY = getPerpsProMarketNaturalAnchor({
    headerHeight: PERPS_PRO_HEADER_HEIGHT,
    regionAlertExtent: regionAboveMarketExtent + announcementExtent,
  });
  const warningAlertNaturalTop = warningAboveMarket
    ? PERPS_PRO_HEADER_HEIGHT
    : PERPS_PRO_HEADER_HEIGHT +
      announcementExtent +
      PERPS_PRO_MARKET_BAR_HEIGHT;
  const announcementNaturalTop =
    PERPS_PRO_HEADER_HEIGHT + regionAboveMarketExtent;
  const infoTabsNaturalAnchor = getPerpsProInfoTabsNaturalAnchor({
    leadInHeight: sceneLeadInHeight,
    tradeRowHeight,
  });
  const androidScenePresentation = usePerpsProAndroidScenePresentation({
    enabled: Platform.OS === 'android' && info.activeInfoTab != null,
    infoTabsAnchorY: infoTabsNaturalAnchor,
    marketBarHeight: PERPS_PRO_MARKET_BAR_HEIGHT,
    marketNaturalAnchorY,
    sceneLeadInHeight,
    announcementNaturalTop,
    warningAlertNaturalTop,
    scrollOffset: androidScrollCoordinator.visualOffset,
  });
  const scrollContentMinimumHeightStyle = useMemo<ViewStyle | null>(
    () =>
      scrollViewportHeight > 0
        ? {
            minHeight: getPerpsProInfoSectionMinimumContentHeight({
              infoTabsNaturalAnchor,
              marketBarHeight: PERPS_PRO_MARKET_BAR_HEIGHT,
              viewportHeight: scrollViewportHeight,
            }),
          }
        : null,
    [infoTabsNaturalAnchor, scrollViewportHeight],
  );
  // The docked K-line covers the viewport bottom; keep every row reachable.
  const klinePanelInset = klineOpen
    ? getPerpsProKlinePanelHeight(safeAreaInsets.bottom)
    : 0;
  const scrollContentStyles = useMemo<
    Record<PerpsProInfoTab, ViewStyle[]>
  >(() => {
    // Short tabs keep the one-page minimum; long tabs end a fixed gap below
    // their last row.
    const style: ViewStyle[] = [
      styles.scrollContent,
      ...(scrollContentMinimumHeightStyle
        ? [scrollContentMinimumHeightStyle]
        : []),
      {
        paddingBottom: PERPS_PRO_INFO_SECTION_BOTTOM_PADDING + klinePanelInset,
      },
    ];
    return { account: style, positions: style, openOrders: style };
  }, [klinePanelInset, scrollContentMinimumHeightStyle, styles.scrollContent]);
  const marketTranslateY = useMemo(
    () =>
      createPerpsProMarketTranslateY({
        headerMarketTranslateY: headerCollapse.marketTranslateY,
        naturalAnchorY: marketNaturalAnchorY,
        scrollY: headerCollapse.scrollY,
      }),
    [
      headerCollapse.marketTranslateY,
      headerCollapse.scrollY,
      marketNaturalAnchorY,
    ],
  );
  const warningAlertTranslateY = useMemo(
    () => Animated.subtract(warningAlertNaturalTop, headerCollapse.scrollY),
    [headerCollapse.scrollY, warningAlertNaturalTop],
  );
  const regionAlertLeadInStyle = useMemo<ViewStyle | null>(
    () => (showWarningAlert ? { height: regionAlertExtent } : null),
    [regionAlertExtent, showWarningAlert],
  );
  const announcementTranslateY = useMemo(
    () => Animated.subtract(announcementNaturalTop, headerCollapse.scrollY),
    [announcementNaturalTop, headerCollapse.scrollY],
  );
  const announcementLeadInStyle = useMemo<ViewStyle | null>(
    () => (announcement ? { height: announcementExtent } : null),
    [announcement, announcementExtent],
  );
  const infoTabsTranslateY = useMemo(
    () =>
      createPerpsProInfoTabsTranslateY({
        anchorY: infoTabsNaturalAnchor,
        marketBarHeight: PERPS_PRO_MARKET_BAR_HEIGHT,
        marketTranslateY,
        scrollY: headerCollapse.scrollY,
      }),
    [headerCollapse.scrollY, marketTranslateY, infoTabsNaturalAnchor],
  );
  const openHistory = useCallback(
    () => onOpenHistory(info.pendingFundingCount > 0),
    [info.pendingFundingCount, onOpenHistory],
  );
  const isMarketLoading =
    !scene.currentMarket &&
    (scene.marketDataStatus === 'idle' ||
      scene.marketDataStatus === 'loading' ||
      (scene.isResolvingMarket && !scene.navigationMarketUnavailable));
  const tradeLeadInSpacerStyle = useMemo<ViewStyle>(
    () => ({ height: tradeRowHeight }),
    [tradeRowHeight],
  );
  const renderScrollLeadIn = useCallback(
    (tab: PerpsProInfoTab, active: boolean) => {
      const warningAlertSlot = (
        <View
          style={regionAlertLeadInStyle}
          testID={
            active
              ? 'perps-pro-region-alert-slot'
              : `perps-pro-region-alert-slot-${tab}`
          }
        />
      );
      return (
        <View
          style={styles.scrollLeadIn}
          testID={
            active
              ? 'perps-pro-scroll-lead-in'
              : `perps-pro-scroll-lead-in-${tab}`
          }>
          <View
            style={styles.headerLeadInSpacer}
            testID={
              active
                ? 'perps-pro-header-lead-in-spacer'
                : `perps-pro-header-lead-in-spacer-${tab}`
            }
          />
          {showWarningAlert && warningAboveMarket ? warningAlertSlot : null}
          {announcementLeadInStyle ? (
            <View
              style={announcementLeadInStyle}
              testID={
                active
                  ? 'perps-pro-announcement-slot'
                  : `perps-pro-announcement-slot-${tab}`
              }
            />
          ) : null}
          <View
            style={styles.marketLeadInSpacer}
            testID={
              active
                ? 'perps-pro-market-lead-in-spacer'
                : `perps-pro-market-lead-in-spacer-${tab}`
            }
          />
          {showWarningAlert && !warningAboveMarket ? warningAlertSlot : null}
          <View
            style={tradeLeadInSpacerStyle}
            testID={
              active
                ? 'perps-pro-trade-lead-in-spacer'
                : `perps-pro-trade-lead-in-spacer-${tab}`
            }
          />
          <LinearGradient
            colors={infoTabsLeadGradient}
            style={styles.infoTabsSpacer}
            testID={
              active
                ? 'perps-pro-info-tabs-spacer'
                : `perps-pro-info-tabs-spacer-${tab}`
            }
          />
        </View>
      );
    },
    [
      announcementLeadInStyle,
      infoTabsLeadGradient,
      regionAlertLeadInStyle,
      showWarningAlert,
      warningAboveMarket,
      styles.headerLeadInSpacer,
      styles.infoTabsSpacer,
      styles.marketLeadInSpacer,
      styles.scrollLeadIn,
      tradeLeadInSpacerStyle,
    ],
  );

  const rowsByTab = useMemo<Record<PerpsProInfoTab, PerpsProSceneRow[]>>(() => {
    const positionsControlsSpacerRow: PerpsProSceneRow = {
      key: 'positions-controls',
      tab: 'positions',
      type: 'controls',
    };
    const accountRows: PerpsProSceneRow[] = [];
    if (info.accountState === 'ready') {
      // Asset rows render inside the summary card (Figma 86609:327475).
      accountRows.push({
        account: info.account,
        key: 'account-summary',
        type: 'account-summary',
      });
    } else {
      accountRows.push({
        key: 'account-state',
        state: info.accountState,
        type: 'account-state',
      });
    }

    const positionDataRows: PerpsProSceneRow[] = info.positions.map(
      position => ({
        key: `position:${info.accountIdentity}:${position.key}`,
        position,
        type: 'position',
      }),
    );
    const positionRows: PerpsProSceneRow[] =
      info.positionCollectionPresentation === 'authoritativeEmpty'
        ? [{ key: 'positions-empty', type: 'positions-empty' }]
        : info.positionCollectionPresentation === 'filteredEmpty'
        ? [
            positionsControlsSpacerRow,
            { key: 'positions-empty', type: 'positions-empty' },
          ]
        : info.positionCollectionPresentation === 'populated'
        ? [positionsControlsSpacerRow, ...positionDataRows]
        : [positionsControlsSpacerRow];

    const openOrderDataRows: PerpsProSceneRow[] =
      info.openOrderCategory === 'twap'
        ? info.twaps.map(order => ({
            key: `twap:${info.accountIdentity}:${order.key}`,
            order,
            type: 'twap',
          }))
        : info.openOrders.map(order => ({
            key: `open-order:${info.accountIdentity}:${order.key}`,
            order,
            type: 'open-order',
          }));
    const openOrderRows: PerpsProSceneRow[] = [
      {
        key: 'open-orders-controls',
        tab: 'openOrders',
        type: 'controls',
      },
      ...openOrderDataRows,
      ...(info.openOrderCategory === 'twap'
        ? info.twapReadiness !== 'ready'
          ? [{ key: 'twap-state', type: 'twap-state' } as const]
          : !openOrderDataRows.length
          ? [{ key: 'open-orders-empty', type: 'open-orders-empty' } as const]
          : []
        : info.openOrderCollectionPresentation === 'authoritativeEmpty' ||
          info.openOrderCollectionPresentation === 'filteredEmpty'
        ? [{ key: 'open-orders-empty', type: 'open-orders-empty' } as const]
        : []),
    ];

    return {
      account: accountRows,
      positions: positionRows,
      openOrders: openOrderRows,
    };
  }, [
    info.account,
    info.accountIdentity,
    info.accountState,
    info.openOrderCollectionPresentation,
    info.openOrderCategory,
    info.twaps,
    info.twapReadiness,
    info.openOrders,
    info.positionCollectionPresentation,
    info.positions,
  ]);
  const renderTrade = useCallback(() => {
    if (scene.currentMarket) {
      const supportsTradePriceSelection =
        (trade.form.orderType === 'limit' && !trade.form.bboEnabled) ||
        trade.form.orderType === 'conditional';
      const supportsFocusedTpSlInteraction = trade.tpSl.focusedLeg != null;
      const orderBookPriceInteractionEnabled =
        scene.tradeConfigurationReady &&
        (supportsTradePriceSelection || supportsFocusedTpSlInteraction);
      return (
        <View onLayout={updateTradeRowHeight}>
          <View style={[styles.columns, columnsStyle]}>
            <View style={orderBookColumnStyle}>
              <PerpsProRealtimeOrderBook
                amountUnit={trade.amountUnit}
                enabled={scene.orderBookSubscriptionEnabled}
                height={mainColumnHeight}
                market={scene.currentMarket}
                onSelectTickOption={scene.selectTickOption}
                onSelectPrice={
                  orderBookPriceInteractionEnabled
                    ? (price, intent) => {
                        const outcome = trade.selectOrderBookPrice(
                          price,
                          scene.currentMarket!.marketKey,
                          intent,
                        );
                        if (
                          outcome === 'accepted' ||
                          outcome === 'invalidPrice'
                        ) {
                          triggerPerpsProLightHaptic();
                        }
                      }
                    : undefined
                }
                onSelectPriceIntentStart={startOrderBookPriceIntent}
                precision={scene.precision}
                publicationEnabled={scene.realtimeEnabled}
                selectedTickOption={scene.selectedTickOption}
                tickOptions={scene.tickOptions}
              />
            </View>
            <View onLayout={updateMainColumnHeight} style={tradeColumnStyle}>
              <PerpsProTradeForm
                columnLayout={columnLayout}
                addFundsMode={tradeAddFundsAction.mode}
                configurationReady={scene.tradeConfigurationReady}
                controller={trade}
                onAddFunds={openTradeAddFunds}
              />
            </View>
          </View>
        </View>
      );
    }
    if (isMarketLoading) {
      return (
        <View onLayout={updateTradeRowHeight}>
          <PerpsProSceneSkeleton
            gap={gap}
            orderBookWidth={orderBookWidth}
            tradeWidth={tradeWidth}
          />
        </View>
      );
    }
    return (
      <View onLayout={updateTradeRowHeight} style={styles.empty}>
        <Text style={styles.emptyText}>
          {t('page.perps.pro.common.unavailable')}
        </Text>
        {scene.marketDataStatus === 'error' ||
        scene.navigationMarketUnavailable ? (
          <Pressable
            accessibilityLabel={t('page.perps.pro.common.retry')}
            accessibilityRole="button"
            onPress={scene.retryMarketData}
            style={styles.retryButton}>
            <Text style={styles.retryText}>
              {t('page.perps.pro.common.retry')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }, [
    columnLayout,
    columnsStyle,
    gap,
    isMarketLoading,
    mainColumnHeight,
    openTradeAddFunds,
    orderBookColumnStyle,
    orderBookWidth,
    scene,
    startOrderBookPriceIntent,
    styles,
    t,
    trade,
    tradeAddFundsAction.mode,
    tradeColumnStyle,
    tradeWidth,
    updateMainColumnHeight,
    updateTradeRowHeight,
  ]);

  const setTradeOrderType = trade.setOrderType;
  const showPositionsControls =
    info.positionCollectionPresentation !== 'authoritativeEmpty';
  const addTwap = useCallback(() => {
    setTradeOrderType('twap');
    runOnUI(() => {
      'worklet';
      interruptPerpsProInfoScrollBridge(infoScrollBridge);
      scrollPerpsProInfoBridgeTarget(
        infoScrollBridge,
        infoScrollBridge.activeIndex.value,
        0,
      );
    })();
  }, [infoScrollBridge, setTradeOrderType]);
  const {
    openOrderCategory,
    openOrderCommandCandidates,
    setOpenOrderCategory,
  } = info;
  const cancelAllOpenOrders = useCallback(() => {
    if (openOrderCategory !== 'twap') {
      cancelOrders.confirmCancelAll(
        openOrderCommandCandidates,
        openOrderCategory,
      );
    }
  }, [cancelOrders, openOrderCategory, openOrderCommandCandidates]);
  const infoControlsPanels = useMemo(
    () => ({
      openOrders: (
        <PerpsProOpenOrdersControls
          twapCount={info.twapCount}
          onAddTwap={addTwap}
          basicCount={info.openOrderCounts.basic}
          category={openOrderCategory}
          conditionalCount={info.openOrderCounts.conditional}
          hideOtherSymbols={info.hideOtherOpenOrderSymbols}
          isCancelAllPending={cancelOrders.isCancelAllPending}
          onCancelAll={cancelAllOpenOrders}
          onSetCategory={setOpenOrderCategory}
          onToggleHideOtherSymbols={toggleHideOtherOpenOrderSymbols}
        />
      ),
      positions: showPositionsControls ? (
        <PerpsProPositionsControls
          actionDisabled={info.allPositionsCount === 0}
          actionPending={closeAll.pending}
          hideOtherSymbols={info.hideOtherPositionSymbols}
          onCloseAll={closeAll.requestCloseAll}
          onToggleHideOtherSymbols={toggleHideOtherPositionSymbols}
        />
      ) : null,
    }),
    [
      addTwap,
      cancelAllOpenOrders,
      cancelOrders.isCancelAllPending,
      closeAll.pending,
      closeAll.requestCloseAll,
      info.allPositionsCount,
      info.hideOtherOpenOrderSymbols,
      info.hideOtherPositionSymbols,
      info.openOrderCounts.basic,
      info.openOrderCounts.conditional,
      info.twapCount,
      openOrderCategory,
      setOpenOrderCategory,
      showPositionsControls,
      toggleHideOtherOpenOrderSymbols,
      toggleHideOtherPositionSymbols,
    ],
  );

  const renderItem = useCallback<ListRenderItem<PerpsProSceneRow>>(
    ({ item }) => {
      switch (item.type) {
        case 'account-state':
          return (
            <PerpsProAccountState
              onRetry={info.retryAccount}
              state={item.state}
            />
          );
        case 'account-summary':
          return (
            <PerpsProAccountSummary
              account={item.account}
              onDeposit={openDeposit}
              onSwap={openSwap}
              onTransfer={transfer.open}
              onWithdraw={openWithdraw}
            />
          );
        case 'controls':
          // Android draws controls outside the vertical list. Keep their
          // original row height so content and page offsets stay unchanged.
          return (
            <View
              testID={`perps-pro-${item.tab}-controls-row`}
              style={
                item.tab === 'positions'
                  ? styles.positionsControlsRow
                  : styles.openOrdersControlsRow
              }>
              {Platform.OS === 'android' ? null : infoControlsPanels[item.tab]}
            </View>
          );
        case 'positions-empty':
          return (
            <PerpsProEmptyState
              message={t('page.perps.pro.positions.empty')}
              testID="perps-pro-positions-empty"
            />
          );
        case 'position':
          return (
            <PerpsProPositionCard
              accountIdentity={info.accountIdentity}
              onClose={positionActions.openCloseEditor}
              onEditLeverage={positionActions.openLeverageEditor}
              onEditTpSl={positionTpSl.open}
              onManageMargin={manageMargin.open}
              onPressMarket={selectCardMarket}
              position={item.position}
            />
          );
        case 'twap':
          return (
            <PerpsProTwapCard
              order={item.order}
              amountUnit={trade.amountUnit}
              now={Date.now()}
              active={
                scene.routeFocused &&
                (requestedInfoTab ?? info.activeInfoTab) === 'openOrders' &&
                !twapDetail
              }
              onDetail={setTwapDetail}
              onEnd={cancelTwap.request}
            />
          );
        case 'twap-state':
          return (
            <Pressable onPress={info.retryTwaps}>
              <PerpsProEmptyState
                testID="perps-pro-twap-state"
                message={t(
                  info.twapReadiness === 'error'
                    ? 'page.perps.pro.twap.loadError'
                    : 'page.perps.pro.common.loading',
                )}
              />
            </Pressable>
          );
        case 'open-orders-empty':
          return (
            <PerpsProEmptyState
              message={t('page.perps.pro.openOrders.empty')}
              testID="perps-pro-open-orders-empty"
            />
          );
        case 'open-order': {
          const position = info.allPositionsByCoin.get(item.order.coin) ?? null;
          const editPosition = isRelevantOpenOrderEditPosition(
            item.order,
            position,
          )
            ? position
            : null;
          return (
            <PerpsProOpenOrderCard
              amountUnit={trade.amountUnit}
              cancelPending={cancelOrders.isOrderPending(item.order.oid)}
              editEnabled={
                !!item.order.editKind && !isOpenOrderEditUnavailable(item.order)
              }
              onCancel={cancelOrders.confirmCancelOrder}
              onEdit={order => openOpenOrderEdit(order, editPosition)}
              onPressMarket={selectCardMarket}
              order={item.order}
            />
          );
        }
      }
    },
    [
      cancelOrders,
      cancelTwap.request,
      twapDetail,
      requestedInfoTab,
      scene.routeFocused,
      infoControlsPanels,
      styles.openOrdersControlsRow,
      styles.positionsControlsRow,
      trade.amountUnit,
      info,
      manageMargin.open,
      isOpenOrderEditUnavailable,
      openDeposit,
      openSwap,
      openWithdraw,
      positionActions.openLeverageEditor,
      positionActions.openCloseEditor,
      positionTpSl.open,
      openOpenOrderEdit,
      selectCardMarket,
      t,
      transfer.open,
    ],
  );

  const tradeTranslateY = useMemo(
    () => Animated.subtract(sceneLeadInHeight, headerCollapse.scrollY),
    [headerCollapse.scrollY, sceneLeadInHeight],
  );
  const infoStickyOffset = Math.max(
    infoTabsNaturalAnchor - PERPS_PRO_MARKET_BAR_HEIGHT,
    0,
  );
  const settledInfoTab =
    info.activeInfoTab == null ? null : committedInfoTab ?? info.activeInfoTab;
  const displayedInfoTab = requestedInfoTab ?? previewInfoTab ?? settledInfoTab;
  // Both native pagers can select or reattach a page before a conditionally
  // prepared FlatList is ready. Keep all three list refs stable so preparePages
  // can apply the shared offset before the page becomes active.
  const keepAllInfoTabListsMounted = true;
  // Android ViewPager2 otherwise uses its device-dependent RecyclerView cache.
  // Retain this fixed three-page set to prevent a page from being rebound with
  // native scrollY=0 while the shared scene offset still points at its lead-in.
  const infoPagerOffscreenPageLimit =
    Platform.OS === 'android' ? PERPS_PRO_INFO_TABS.length - 1 : undefined;
  const requestInfoTab = useCallback(
    (tab: PerpsProInfoTab) => {
      if (tab === displayedInfoTab) {
        return;
      }
      const requestId = ++infoTabRequestIdRef.current;
      if (tab === settledInfoTab) {
        setRequestedInfoTab(null);
        infoPagerRef.current?.returnToPage(tab, requestId);
        return;
      }
      setRequestedInfoTab(tab);
      // All three lists are retained. Send the intent now so a delayed native
      // callback cannot cancel a newer press while it waits for a JS frame.
      infoPagerRef.current?.setPage(tab, requestId);
    },
    [displayedInfoTab, settledInfoTab],
  );
  const finishInfoTabRequest = useCallback((requestId: number) => {
    if (requestId !== infoTabRequestIdRef.current) {
      return;
    }
    setRequestedInfoTab(null);
    setPreviewInfoTab(null);
  }, []);
  const commitInfoTab = useCallback(
    (tab: PerpsProInfoTab, requestId: number) => {
      if (requestId !== infoTabRequestIdRef.current) {
        return;
      }
      setRequestedInfoTab(null);
      setPreviewInfoTab(null);
      setCommittedInfoTab(tab);
      lastNativeInfoTabRef.current = tab;
      const generation = infoTabWriteGenerationRef.current + 1;
      infoTabWriteGenerationRef.current = generation;
      const write = { generation, settled: false, tab };
      latestInfoTabWriteRef.current = write;
      const settleWrite = () => {
        if (
          !infoTabWriteMountedRef.current ||
          latestInfoTabWriteRef.current?.generation !== generation
        ) {
          return;
        }
        write.settled = true;
        setInfoTabWriteResolutionRevision(revision => revision + 1);
      };
      let persistence: unknown;
      try {
        persistence = setActiveInfoTab(tab);
      } catch {
        settleWrite();
        return;
      }
      if (
        persistence &&
        (typeof persistence === 'object' ||
          typeof persistence === 'function') &&
        typeof (persistence as PromiseLike<unknown>).then === 'function'
      ) {
        Promise.resolve(persistence).then(settleWrite, settleWrite);
        return;
      }
      settleWrite();
    },
    [setActiveInfoTab],
  );
  useEffect(() => {
    const rawActiveInfoTab = info.activeInfoTab;
    if (rawActiveInfoTab == null) {
      latestInfoTabWriteRef.current = null;
      lastNativeInfoTabRef.current = null;
      infoTabRequestIdRef.current += 1;
      setRequestedInfoTab(null);
      setPreviewInfoTab(null);
      setCommittedInfoTab(null);
      return;
    }
    const latestWrite = latestInfoTabWriteRef.current;
    if (latestWrite && !latestWrite.settled) {
      return;
    }
    if (latestWrite) {
      latestInfoTabWriteRef.current = null;
      if (rawActiveInfoTab === lastNativeInfoTabRef.current) {
        setCommittedInfoTab(null);
        return;
      }
    } else if (rawActiveInfoTab === lastNativeInfoTabRef.current) {
      if (committedInfoTab === rawActiveInfoTab) {
        setCommittedInfoTab(null);
      }
      return;
    }
    lastNativeInfoTabRef.current = rawActiveInfoTab;
    const requestId = ++infoTabRequestIdRef.current;
    setRequestedInfoTab(null);
    setPreviewInfoTab(null);
    setCommittedInfoTab(null);
    infoPagerRef.current?.syncPageWithoutAnimation?.(
      rawActiveInfoTab,
      requestId,
    );
  }, [committedInfoTab, info.activeInfoTab, infoTabWriteResolutionRevision]);
  const beginInfoPageDrag = useCallback((requestId: number) => {
    if (requestId === infoTabRequestIdRef.current) {
      setRequestedInfoTab(null);
    }
  }, []);
  const marketBarContent = isMarketLoading ? (
    <PerpsProMarketBarSkeleton />
  ) : (
    <PerpsProMarketBar
      market={scene.currentMarket}
      klineOpen={klineOpen}
      onToggleKline={toggleKline}
      onPress={openMarketSelector}
    />
  );
  const tradeOverlayContent = (
    <PerpsProTradeScrollBridge
      controller={infoScrollBridge}
      enabled={info.activeInfoTab != null}
      height={tradeRowHeight}>
      {renderTrade()}
    </PerpsProTradeScrollBridge>
  );
  const infoTabsContent = displayedInfoTab ? (
    <PerpsProInfoTabs
      activeTab={displayedInfoTab}
      historyEnabled={historyEnabled && info.accountState !== 'noAccount'}
      indicatorPosition={infoTabIndicatorPosition}
      onChange={requestInfoTab}
      onHistoryPress={openHistory}
      openOrdersCount={info.allOpenOrdersCount}
      pendingFundingCount={info.pendingFundingCount}
      positionsCount={info.allPositionsCount}
    />
  ) : null;
  const SceneOverlayView =
    Platform.OS === 'android' ? Reanimated.View : Animated.View;
  const tradeOverlayMotionStyle =
    Platform.OS === 'android'
      ? androidScenePresentation.tradeAnimatedStyle
      : { transform: [{ translateY: tradeTranslateY }] };
  const headerOverlayMotionStyle =
    Platform.OS === 'android'
      ? androidScenePresentation.headerAnimatedStyle
      : {
          opacity: headerCollapse.headerOpacity,
          transform: [{ translateY: headerCollapse.headerTranslateY }],
        };
  const regionAlertMotionStyle =
    Platform.OS === 'android'
      ? androidScenePresentation.regionAlertAnimatedStyle
      : { transform: [{ translateY: warningAlertTranslateY }] };
  const warningAlert = marketWarning ? (
    <PerpsWarningAlert
      key={warningLayoutKey}
      warning={marketWarning}
      bottomSpacing={PERPS_PRO_REGION_ALERT_BOTTOM_SPACING}
      onLayout={updateRegionAlertLayout}
      topSpacing={PERPS_REGION_ALERT_HEADER_SPACING}
    />
  ) : null;
  const announcementMotionStyle =
    Platform.OS === 'android'
      ? androidScenePresentation.announcementAnimatedStyle
      : { transform: [{ translateY: announcementTranslateY }] };
  const announcementBanner = announcement ? (
    <PerpsAnnouncementBanner
      key={announcement.id}
      event={announcement}
      onLayout={updateAnnouncementLayout}
      onOpenMarket={selectCardMarket}
      style={[styles.announcement, { marginTop: announcementTopSpacing }]}
    />
  ) : null;
  const marketOverlayMotionStyle =
    Platform.OS === 'android'
      ? androidScenePresentation.marketAnimatedStyle
      : { transform: [{ translateY: marketTranslateY }] };
  const infoTabsOverlayMotionStyle =
    Platform.OS === 'android'
      ? androidScenePresentation.infoTabsAnimatedStyle
      : { transform: [{ translateY: infoTabsTranslateY }] };

  const renderInfoControlsOverlay = useCallback(
    (tab: PerpsProInfoTab) => {
      if (
        !positionedOverlaysReady ||
        tab === 'account' ||
        !infoControlsPanels[tab]
      ) {
        return null;
      }
      return (
        <PerpsProInfoControlsOverlay
          backgroundColor={colors2024['neutral-bg-0']}>
          <View
            style={
              tab === 'positions'
                ? styles.positionsControlsRow
                : styles.openOrdersControlsRow
            }>
            {infoControlsPanels[tab]}
          </View>
        </PerpsProInfoControlsOverlay>
      );
    },
    [
      colors2024,
      infoControlsPanels,
      positionedOverlaysReady,
      styles.openOrdersControlsRow,
      styles.positionsControlsRow,
    ],
  );
  const infoStickyHeaderIndices = useMemo(
    () =>
      Platform.OS === 'android'
        ? undefined
        : {
            // 0 is each list's lead-in header; the controls are the first row.
            openOrders: rowsByTab.openOrders[0]?.type === 'controls' ? [1] : [],
            positions: rowsByTab.positions[0]?.type === 'controls' ? [1] : [],
          },
    [rowsByTab],
  );
  const androidInfoTabsTranslateY = androidScenePresentation.infoTabsTranslateY;
  const infoStickyHeaderContext = useMemo<PerpsProInfoStickyHeaderContextValue>(
    () =>
      Platform.OS === 'android'
        ? {
            platform: 'android',
            tabsTop: androidInfoTabsTranslateY,
          }
        : { platform: 'ios', tabsTop: infoTabsTranslateY },
    [androidInfoTabsTranslateY, infoTabsTranslateY],
  );

  return (
    <PerpsProFieldExplanationProvider>
      <GestureDetector gesture={sceneScrollGesture}>
        <View collapsable={false} style={styles.container}>
          {settledInfoTab ? (
            <PerpsProInfoStickyHeaderContext.Provider
              value={infoStickyHeaderContext}>
              <PerpsProInfoPager
                activeTab={settledInfoTab}
                authorizeNativePageGestures={Platform.OS === 'android'}
                contentContainerStyle={scrollContentStyles}
                data={rowsByTab}
                getActiveScrollOffset={headerCollapse.getScrollOffset}
                initialRequestId={infoTabRequestIdRef.current}
                keepAllTabsMounted={keepAllInfoTabListsMounted}
                indicatorPosition={infoTabIndicatorPosition}
                nativeVerticalScrollEnabled={Platform.OS !== 'android'}
                offscreenPageLimit={infoPagerOffscreenPageLimit}
                onActivateOffset={headerCollapse.syncScrollOffset}
                onActiveScroll={
                  Platform.OS === 'android'
                    ? undefined
                    : headerCollapse.onScroll
                }
                onLayout={updateScrollViewportHeight}
                onPageDragStart={beginInfoPageDrag}
                onPagePreview={setPreviewInfoTab}
                onPageRequestFinished={finishInfoTabRequest}
                onPageSelected={commitInfoTab}
                ref={infoPagerRef}
                renderItem={renderItem}
                renderListHeader={renderScrollLeadIn}
                renderPageOverlay={
                  Platform.OS === 'android'
                    ? renderInfoControlsOverlay
                    : undefined
                }
                requestedTab={requestedInfoTab}
                scrollBridge={infoScrollBridge}
                stickyHeaderIndices={infoStickyHeaderIndices}
                stickyOffset={infoStickyOffset}
                style={styles.scroll}
              />
            </PerpsProInfoStickyHeaderContext.Provider>
          ) : null}
          <SceneOverlayView
            style={[styles.tradeOverlay, tradeOverlayMotionStyle]}
            testID="perps-pro-trade-overlay">
            {tradeOverlayContent}
          </SceneOverlayView>
          <SceneOverlayView
            style={[styles.headerClip, headerOverlayMotionStyle]}
            testID="perps-pro-header-overlay">
            <PerpsProHeader
              isModeSwitching={isModeSwitching}
              onSwitchToSimple={onSwitchToSimple}
            />
          </SceneOverlayView>
          {marketWarning ? (
            <SceneOverlayView
              style={[styles.regionAlertOverlay, regionAlertMotionStyle]}
              testID="perps-pro-region-alert-overlay">
              {Platform.OS === 'ios' && positionedOverlaysReady ? (
                // Like Trade, a drag that starts on the scrolling alert must
                // scroll the scene on iOS. Android uses the scene-wide Pan.
                <PerpsProOverlayScrollBridge
                  controller={infoScrollBridge}
                  height={regionAlertExtent}
                  testID="perps-pro-region-alert-scroll-bridge">
                  {warningAlert}
                </PerpsProOverlayScrollBridge>
              ) : (
                warningAlert
              )}
            </SceneOverlayView>
          ) : null}
          {announcementBanner ? (
            <SceneOverlayView
              style={[styles.regionAlertOverlay, announcementMotionStyle]}
              testID="perps-pro-announcement-overlay">
              {Platform.OS === 'ios' && positionedOverlaysReady ? (
                <PerpsProOverlayScrollBridge
                  controller={infoScrollBridge}
                  height={announcementExtent}
                  testID="perps-pro-announcement-scroll-bridge">
                  {announcementBanner}
                </PerpsProOverlayScrollBridge>
              ) : (
                announcementBanner
              )}
            </SceneOverlayView>
          ) : null}
          {positionedOverlaysReady ? (
            <>
              <SceneOverlayView
                style={[styles.marketOverlay, marketOverlayMotionStyle]}
                testID="perps-pro-market-overlay">
                {marketBarContent}
              </SceneOverlayView>
              {settledInfoTab && displayedInfoTab ? (
                <SceneOverlayView
                  style={[styles.infoTabsOverlay, infoTabsOverlayMotionStyle]}
                  testID="perps-pro-info-tabs-overlay">
                  {Platform.OS === 'android' ? (
                    infoTabsContent
                  ) : (
                    <PerpsProOverlayScrollBridge
                      controller={infoScrollBridge}
                      height={PERPS_PRO_INFO_TABS_HEIGHT}
                      testID="perps-pro-info-tabs-scroll-bridge">
                      {infoTabsContent}
                    </PerpsProOverlayScrollBridge>
                  )}
                </SceneOverlayView>
              ) : null}
            </>
          ) : null}
        </View>
      </GestureDetector>
      <PerpsProMarketSelector
        currentMarketKey={scene.currentMarket?.marketKey ?? null}
        onClose={scene.cancelPendingMarketSelection}
        onPrefetch={scene.prefetchMarket}
        onRealtimeIntentCancel={scene.cancelMarketRealtimeIntent}
        onRealtimeIntentStart={scene.startMarketRealtimeIntent}
        onSelect={scene.selectMarket}
        ref={marketSelectorRef}
      />
      <PerpsProAccountSelectorLayer />
      <EnableUnifiedAccountPopup
        visible={!!unifiedEnableIntent}
        onClose={closeUnifiedEnable}
        onConfirm={confirmUnifiedEnable}
      />
      {scene.currentMarket ? (
        // Docked panel, not a modal: page navigation stays available.
        <PerpsProKlineSheet
          enabled={
            klineActivated && scene.klineEnabled && appState === 'active'
          }
          market={scene.currentMarket}
          onClose={closeKline}
          position={
            info.allPositionsByCoin.get(scene.currentMarket.canonicalCoin) ??
            null
          }
          preloadEnabled={scene.klineEnabled && appState === 'active'}
          visible={klineOpen}
        />
      ) : null}
      {fundingOverlay ? (
        <PerpsProSheetNavigationBoundary
          active
          dismiss={closeFundingOverlay}
          edgeDismissible={false}>
          <PerpsProFundingOverlay
            depositFromSwapVisible={
              fundingOverlay.mode === 'swap' && fundingOverlay.depositVisible
            }
            mode={fundingOverlay.mode}
            onClose={closeFundingOverlay}
            onCloseDeposit={closeDepositFromFunding}
            onOpenDeposit={openDepositFromFunding}
            sourceAsset={
              fundingOverlay.mode === 'swap'
                ? fundingOverlay.sourceAsset
                : undefined
            }
            targetAsset={fundingOverlay.targetAsset}
          />
        </PerpsProSheetNavigationBoundary>
      ) : null}
      {fundingOverlay?.mode === 'swap' && fundingOverlay.depositVisible ? (
        <PerpsProSheetNavigationBoundary
          active
          dismiss={closeDepositFromFunding}
          edgeDismissible={false}>
          {null}
        </PerpsProSheetNavigationBoundary>
      ) : null}
      <PerpsProTransferSheet
        available={transfer.editor?.available ?? '0'}
        onClose={transfer.close}
        onConfirm={transfer.confirm}
        pending={transfer.pending}
        visible={!!transfer.editor}
      />
      <PerpsProCancelConfirmationModal
        confirmation={cancelOrders.confirmation}
        onCancel={cancelOrders.dismissConfirmation}
        onConfirm={cancelOrders.confirmCancellation}
      />
      {openOrderEdit.editor?.category === 'basic' ? (
        <PerpsProBasicOrderEditSheet
          coveredByReview={!!openOrderEdit.review}
          editor={openOrderEdit.editor}
          onClose={openOrderEdit.close}
          onReview={openOrderEdit.requestBasicReview}
          reviewRequesting={openOrderEdit.reviewRequesting}
          visible
        />
      ) : null}
      {openOrderEdit.editor?.category === 'conditional' ? (
        <PerpsProConditionalOrderEditSheet
          coveredByReview={!!openOrderEdit.review}
          editor={openOrderEdit.editor}
          onClose={openOrderEdit.close}
          onReview={openOrderEdit.requestConditionalReview}
          position={
            info.allPositionsByCoin.get(openOrderEdit.editor.order.coin) ??
            openOrderEdit.editor.position
          }
          reviewRequesting={openOrderEdit.reviewRequesting}
          visible
        />
      ) : null}
      {openOrderEdit.editor ? (
        <PerpsProOpenOrderEditConfirmationSheet
          editor={openOrderEdit.editor}
          onClose={openOrderEdit.closeReview}
          onConfirm={openOrderEdit.confirm}
          onToggleSkipConfirmation={openOrderEdit.toggleSkipConfirmation}
          pending={openOrderEdit.pending}
          review={openOrderEdit.review}
          skipConfirmation={openOrderEdit.skipConfirmation}
        />
      ) : null}
      <PerpsProCloseAllConfirmationModal
        confirmation={closeAll.confirmation}
        onCancel={closeAll.dismissConfirmation}
        onConfirm={closeAll.confirmCloseAll}
        pending={closeAll.pending}
      />
      <PerpsProLeverageSheet
        currentLeverage={positionActions.leverageEditor?.position.leverage ?? 1}
        maxLeverage={positionActions.leverageEditor?.position.maxLeverage ?? 1}
        onClose={positionActions.closeLeverageEditor}
        onConfirm={positionActions.updateLeverage}
        pending={leverageUpdate.pending}
        visible={!!positionActions.leverageEditor}
      />
      {manageMargin.editor && manageMargin.view ? (
        <PerpsProManageMarginSheet
          dirty={manageMargin.dirty}
          draft={manageMargin.draft}
          onBeginEditing={manageMargin.beginEditing}
          onChangeDraft={manageMargin.changeDraft}
          onClose={manageMargin.close}
          onConfirm={manageMargin.confirm}
          onSelectTarget={manageMargin.selectTarget}
          pending={manageMargin.pending}
          view={manageMargin.view}
          visible
        />
      ) : null}
      {positionTpSl.editor ? (
        <PerpsProPositionTpSlSheets
          amountUnit={positionTpSl.editor.amountUnit}
          cancelAllOids={positionTpSl.cancelAllOids}
          cancelingOids={positionTpSl.cancelingOids}
          confirmedCancelledOids={positionTpSl.confirmedCancelledOids}
          defaultTab={positionTpSl.editor.defaultTab}
          market={positionTpSl.editor.market}
          onCancelAllOrders={positionTpSl.cancelAllOrders}
          onCancelOrder={positionTpSl.cancelOrder}
          onClose={positionTpSl.close}
          onReview={positionTpSl.requestReview}
          pending={positionTpSl.pending}
          position={
            info.positions.find(
              position => position.key === positionTpSl.editor?.position.key,
            ) ?? positionTpSl.editor.position
          }
          review={positionTpSl.review}
          onCloseReview={positionTpSl.closeReview}
          onConfirm={positionTpSl.confirm}
          onToggleSkipConfirmation={positionTpSl.toggleSkipConfirmation}
          skipConfirmation={positionTpSl.skipConfirmation}
          reviewRequesting={positionTpSl.reviewRequesting}
          settlement={positionTpSl.settlement}
          submissionPending={positionTpSl.submissionPending}
          visible
        />
      ) : null}
      {positionActions.closeEditor ? (
        <PerpsProClosePositionSheet
          amountUnit={trade.amountUnit}
          market={positionActions.closeEditor.market}
          onClose={positionActions.closeCloseEditor}
          onReview={positionActions.reviewClose}
          position={positionActions.closeEditor.position}
          coveredByReview={!!positionActions.closeReview}
          visible
        />
      ) : null}
      {positionActions.closeEditor && positionActions.closeReview ? (
        <PerpsProCloseConfirmationSheet
          amountUnit={trade.amountUnit}
          draft={positionActions.closeReview}
          market={positionActions.closeEditor.market}
          onClose={positionActions.cancelCloseReview}
          onConfirm={positionActions.confirmClose}
          onToggleSkipConfirmation={positionActions.toggleSkipCloseConfirmation}
          pending={positionActions.closePending}
          position={positionActions.closeEditor.position}
          skipConfirmation={positionActions.skipCloseConfirmation}
          visible
        />
      ) : null}
      <PerpsProOrderConfirmationSheet
        command={
          trade.review?.type === 'scaleOrder' ||
          trade.review?.type === 'twapOrder'
            ? null
            : trade.review
        }
        estimatedLiquidation={trade.estimatedLiquidation}
        market={trade.market}
        onClose={trade.closeReview}
        onConfirm={trade.confirmReview}
        onToggleSkip={() => trade.setSkipConfirmation(value => !value)}
        pending={trade.pending}
        skipConfirmation={trade.skipConfirmation}
      />
      <PerpsProTwapOrderConfirmationSheet
        command={trade.review?.type === 'twapOrder' ? trade.review : null}
        onClose={trade.closeReview}
        onConfirm={trade.confirmReview}
        onToggleSkip={() => trade.setSkipConfirmation(value => !value)}
        pending={trade.pending}
        skipConfirmation={trade.skipConfirmation}
      />
      <PerpsProScaleOrderConfirmationSheet
        onDismissed={trade.onScaleReviewDismissed}
        command={trade.review?.type === 'scaleOrder' ? trade.review : null}
        onClose={trade.closeReview}
        onConfirm={trade.confirmReview}
        pending={trade.pending}
      />
      {twapDetail ? (
        <PerpsProTwapDetailSheet
          key={`${info.accountIdentity}:${twapDetail.key}`}
          order={twapDetail}
          onClose={() => setTwapDetail(null)}
        />
      ) : null}
      <PerpsProEndTwapModal
        confirmation={cancelTwap.command}
        pending={cancelTwap.pending}
        onCancel={cancelTwap.close}
        onConfirm={cancelTwap.confirm}
      />
      <PerpsProSheetGlobalEdgeTarget />
    </PerpsProFieldExplanationProvider>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  headerClip: {
    height: PERPS_PRO_HEADER_HEIGHT,
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 5,
  },
  announcement: {
    marginBottom: PERPS_PRO_REGION_ALERT_BOTTOM_SPACING,
    marginHorizontal: PERPS_REGION_ALERT_HORIZONTAL_MARGIN,
  },
  regionAlertOverlay: {
    backgroundColor: colors2024['neutral-bg-1'],
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    // Below the header and the sticky market bar it scrolls under.
    zIndex: 2,
  },
  marketOverlay: {
    height: PERPS_PRO_MARKET_BAR_HEIGHT,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 3,
  },
  infoTabsOverlay: {
    height: PERPS_PRO_INFO_TABS_HEIGHT,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 2,
  },
  tradeOverlay: {
    backgroundColor: colors2024['neutral-bg-1'],
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 1,
  },
  infoTabsSpacer: { height: PERPS_PRO_INFO_TABS_PLACEHOLDER_HEIGHT },
  // Opaque bg-0, as the list, so stuck controls cover the cards below.
  positionsControlsRow: {
    backgroundColor: colors2024['neutral-bg-0'],
    height: PERPS_PRO_POSITIONS_CONTROLS_HEIGHT,
    overflow: 'hidden',
  },
  openOrdersControlsRow: {
    backgroundColor: colors2024['neutral-bg-0'],
    height: PERPS_PRO_OPEN_ORDERS_CONTROLS_HEIGHT,
    overflow: 'hidden',
  },
  scroll: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  // The info list sits on bg-0 (Figma 86609:327462); the lead-in under the
  // overlays stays bg-1.
  scrollContent: {
    backgroundColor: colors2024['neutral-bg-0'],
    flexGrow: 1,
  },
  scrollLeadIn: { backgroundColor: colors2024['neutral-bg-1'] },
  headerLeadInSpacer: { height: PERPS_PRO_HEADER_HEIGHT },
  marketLeadInSpacer: { height: PERPS_PRO_MARKET_BAR_HEIGHT },
  columns: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  empty: {
    alignItems: 'center',
    gap: 12,
    height: 516,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyText: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  retryButton: {
    alignItems: 'center',
    backgroundColor: colors2024['neutral-bg-2'],
    borderRadius: 8,
    borderCurve: 'continuous',
    height: 36,
    justifyContent: 'center',
    minWidth: 88,
    paddingHorizontal: 16,
  },
  retryText: {
    color: colors2024['blue-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
}));
