// These isolated scene tests replace child sheets and action controllers.
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('../components/twap/PerpsProTwapCard', () => ({
  PerpsProTwapCard: () => null,
}));
jest.mock('../components/twap/PerpsProTwapDetailSheet', () => ({
  PerpsProTwapDetailSheet: () => null,
}));
jest.mock('../components/twap/PerpsProEndTwapModal', () => ({
  PerpsProEndTwapModal: () => null,
}));
jest.mock('../components/trade/PerpsProTwapOrderConfirmationSheet', () => ({
  PerpsProTwapOrderConfirmationSheet: () => null,
}));
jest.mock('./usePerpsProCancelTwap', () => ({
  usePerpsProCancelTwap: () => ({
    command: null,
    pending: false,
    request: jest.fn(),
    close: jest.fn(),
    confirm: jest.fn(),
  }),
}));
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import React from 'react';
import {
  AppState,
  Keyboard,
  Platform,
  StyleSheet,
  type AppStateStatus,
  type LayoutChangeEvent,
} from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';

let mockIsLight = true;
let mockAnnouncement: { id: string } | null = null;
const mockUsePerpsProScene = jest.fn();
const mockUsePerpsProInfoPanel = jest.fn();
const mockMarketSelectorPresent = jest.fn();
const mockOrderBookRender = jest.fn();
const mockOrderBookProps = jest.fn();
const mockTradeFormProps = jest.fn();
const mockFundingOverlayProps = jest.fn();
const mockEnableUnifiedProps = jest.fn();
const mockExecuteEnableUnified = jest.fn(async () => undefined);
const mockEnsurePerpsActionApproval = jest.fn(async () => undefined);
const mockIsPerpsActionUserCancelled = jest.fn(() => false);
const mockShowToast = jest.fn();
const mockDismissKeyboardThen = jest.fn((action: () => void) => action());
const mockConfirmCancelAll = jest.fn();
const mockConfirmCancelOrder = jest.fn();
const mockRequestCloseAll = jest.fn();
const mockKlineProps = jest.fn();
const mockUsePerpsProPositionActions = jest.fn();
const mockUsePerpsProPositionTpSl = jest.fn();
const mockUsePerpsProOpenOrderEdit = jest.fn();
const mockOpenOrderCardProps = jest.fn();
const mockConditionalOrderEditSheetProps = jest.fn();
const mockClosePositionSheetProps = jest.fn();
const mockCloseConfirmationSheetProps = jest.fn();
const mockSelectOrderBookPrice = jest.fn();
const mockGetOrderBookPriceIntent = jest.fn();
const mockTriggerImpact = jest.fn();
const mockInfoPagerSetPage = jest.fn();
const mockInfoPagerSetPageWithoutAnimation = jest.fn();
let mockQueueInfoCallbacks = false;
const mockInfoCallbacks: Array<() => unknown> = [];
let mockManualTouchesDown:
  | ((event: unknown, stateManager: { fail: () => void }) => void)
  | null = null;
let mockTradeHasPermission = true;
let mockLiveVolume: string | undefined;
let mockLocale = 'en';
let mockTradeFocusedLeg: 'sl' | 'tp' | null = null;
let mockOrderBookPriceIntent:
  | { type: 'attachedTpSlPrice'; leg: 'sl' | 'tp' }
  | { type: 'dismissKeyboard' }
  | { type: 'tradePrice' } = { type: 'tradePrice' };
let mockOrderBookSelectionOutcome: 'accepted' | 'invalidPrice' | 'rejected' =
  'accepted';
const initialPlatform = Platform.OS;
const infoPlatforms = ['ios', 'android'] as const;
let mockTradeForm: {
  bboEnabled: boolean;
  orderType: 'conditional' | 'limit' | 'market';
} = { bboEnabled: false, orderType: 'market' };

jest.mock('react-native-pager-view', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return ReactModule.forwardRef(
    (
      {
        children,
        onLayout,
        ...props
      }: {
        children: React.ReactNode;
        onLayout?: (event: LayoutChangeEvent) => void;
      },
      ref: React.Ref<unknown>,
    ) => {
      ReactModule.useImperativeHandle(ref, () => ({
        setPage: mockInfoPagerSetPage,
        setPageWithoutAnimation: mockInfoPagerSetPageWithoutAnimation,
      }));
      ReactModule.useEffect(() => {
        onLayout?.({
          nativeEvent: { layout: { width: 393, height: 600, x: 0, y: 0 } },
        } as LayoutChangeEvent);
      }, []);
      return ReactModule.createElement(View, { ...props, onLayout }, children);
    },
  );
});

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  const useSharedValue = (value: unknown) =>
    ReactModule.useRef({ value }).current;
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Component: React.ComponentType) => Component,
      ScrollView: ReactNative.ScrollView,
      Text: ReactNative.Text,
      useSharedValue,
      View: ReactNative.View,
    },
    cancelAnimation: jest.fn(),
    makeMutable: (value: unknown) => ({ value }),
    dispatchCommand: (
      ref: { current: Record<string, (...args: unknown[]) => void> },
      name: string,
      args: unknown[],
    ) => ref.current[name](...args),
    runOnUI: (callback: (...args: unknown[]) => unknown) => callback,
    Easing: { bezier: jest.fn(() => 'ease-out') },
    ReduceMotion: { System: 'system' },
    runOnJS:
      (callback: (...args: unknown[]) => unknown) =>
      (...args: unknown[]) => {
        if (mockQueueInfoCallbacks) {
          mockInfoCallbacks.push(() => callback(...args));
        } else {
          return callback(...args);
        }
      },
    scrollTo: jest.fn(),
    useAnimatedRef: () => {
      const ref = (component?: unknown) => {
        ref.current = component ?? null;
        return 0;
      };
      ref.current = null;
      ref.observe = jest.fn(() => jest.fn());
      return ref;
    },
    useAnimatedReaction: jest.fn(),
    useAnimatedScrollHandler: () => jest.fn(),
    useAnimatedStyle: (factory: () => object) => factory(),
    useEvent:
      (handler: (event: object) => void, eventNames?: string[]) =>
      (event: { nativeEvent?: object }) =>
        handler({
          ...(event.nativeEvent ?? event),
          eventName: eventNames?.[0] ?? 'onPageScroll',
        }),
    useScrollViewOffset: (_ref: unknown, offset: unknown) => offset,
    useSharedValue,
    withDecay: jest.fn(({ velocity }: { velocity: number }) => velocity),
    withTiming: (target: number) => target,
  };
});

jest.mock('./usePerpsProAndroidScenePresentation', () => ({
  usePerpsProAndroidScenePresentation: ({
    infoTabsAnchorY,
    marketNaturalAnchorY,
    sceneLeadInHeight,
  }: {
    infoTabsAnchorY: number;
    marketNaturalAnchorY: number;
    sceneLeadInHeight: number;
  }) => ({
    headerAnimatedStyle: {
      opacity: 1,
      transform: [{ translateY: 0 }],
    },
    infoTabsAnimatedStyle: {
      transform: [{ translateY: infoTabsAnchorY }],
    },
    infoTabsTranslateY: { value: infoTabsAnchorY },
    marketAnimatedStyle: {
      transform: [{ translateY: marketNaturalAnchorY }],
    },
    announcementAnimatedStyle: {
      transform: [{ translateY: marketNaturalAnchorY }],
    },
    regionAlertAnimatedStyle: {
      transform: [{ translateY: marketNaturalAnchorY }],
    },
    tradeAnimatedStyle: {
      transform: [{ translateY: sceneLeadInHeight }],
    },
  }),
}));

jest.mock('@/screens/PerpsShared/components/PerpsWarningAlert', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PERPS_WARNING_ALERT_HEADER_SPACING: 8,
    PERPS_WARNING_ALERT_HORIZONTAL_MARGIN: 16,
    PerpsWarningAlert: (props: { warning: string }) =>
      ReactModule.createElement(View, {
        ...props,
        testID:
          props.warning === 'region'
            ? 'perps-region-alert'
            : 'perps-low-volume-alert',
      }),
  };
});

const mockUsePerpsAnnouncement = jest.fn(
  (_currentCoin?: string) => mockAnnouncement,
);
jest.mock('@/hooks/perps/usePerpsAnnouncement', () => ({
  usePerpsAnnouncement: (currentCoin?: string) =>
    mockUsePerpsAnnouncement(currentCoin),
}));

jest.mock('@/screens/PerpsShared/components/PerpsAnnouncementBanner', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PERPS_ANNOUNCEMENT_BANNER_HEIGHT: 42,
    PerpsAnnouncementBanner: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'perps-announcement-banner',
      }),
  };
});

jest.mock('@/hooks/perps/subscriptions/useActiveAssetSubscription', () => ({
  useActiveAssetSubscription: () => ({
    displayAssetCtx:
      mockLiveVolume == null ? null : { dayNtlVlm: mockLiveVolume },
    activeAssetData: null,
    refreshActiveAssetData: jest.fn(async () => null),
  }),
}));

jest.mock('@/hooks/perps/funding/usePerpsFundingHistoryJournal', () => ({
  usePerpsFundingHistoryJournal: jest.fn(),
}));

jest.mock('@/hooks/perps/actions/actionError', () => ({
  isPerpsActionUserCancelled: (...args: unknown[]) =>
    mockIsPerpsActionUserCancelled(...args),
}));

jest.mock('@/hooks/perps/actions/perpsActionApproval', () => ({
  ensurePerpsActionApproval: (...args: unknown[]) =>
    mockEnsurePerpsActionApproval(...args),
}));

jest.mock('@/hooks/perps/actions/enableUnifiedAccount', () => ({
  executeEnablePerpsUnifiedAccount: (...args: unknown[]) =>
    mockExecuteEnableUnified(...args),
  isPerpsUnifiedCollateralMode: (value: string) =>
    value === 'unifiedAccount' || value === 'portfolioMargin',
}));

jest.mock('@/hooks/perps/showToast', () => ({
  showToast: (...args: unknown[]) => mockShowToast(...args),
}));

jest.mock('@/screens/Perps/components/EnableUnifiedAccountPopup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    EnableUnifiedAccountPopup: (props: object) => {
      mockEnableUnifiedProps(props);
      return ReactModule.createElement(View, {
        testID: 'enable-unified-account-popup',
      });
    },
  };
});

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({ setOptions: jest.fn() }),
}));

jest.mock('@/hooks/useAppGesture', () => ({
  useHandleBackPressClosable: jest.fn(),
}));

jest.mock('@/utils/common', () => ({
  triggerImpact: (...args: unknown[]) => mockTriggerImpact(...args),
}));

jest.mock('react-native-screens', () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('react-native-gesture-handler', () => {
  const panGesture: Record<string, jest.Mock> = {};
  [
    'activeOffsetX',
    'failOffsetY',
    'manualActivation',
    'maxPointers',
    'runOnJS',
    'shouldCancelWhenOutside',
  ].forEach(method => {
    panGesture[method] = jest.fn(() => panGesture);
  });
  [
    'onEnd',
    'onFinalize',
    'onStart',
    'onTouchesDown',
    'onTouchesMove',
    'onUpdate',
  ].forEach(method => {
    panGesture[method] = jest.fn(() => panGesture);
  });
  const manualGesture: Record<string, jest.Mock> = {};
  manualGesture.onTouchesDown = jest.fn(callback => {
    mockManualTouchesDown = callback;
    return manualGesture;
  });
  return {
    Gesture: {
      Manual: () => manualGesture,
      Pan: () => panGesture,
      Tap: () => {
        const tap: Record<string, jest.Mock> = {};
        for (const method of [
          'maxDistance',
          'runOnJS',
          'onBegin',
          'onEnd',
          'onFinalize',
        ]) {
          tap[method] = jest.fn(() => tap);
        }
        return tap;
      },
      Exclusive: (...gestures: unknown[]) => gestures,
    },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('@/assets2024/icons/perps/IconHistoryCC.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/common/checkbox-empty-cc.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/common/checkbox-filled-brand.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});
jest.mock('@/assets2024/icons/perps/PerpsProInfoCheckboxChecked.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProEmptyLight.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProEmptyDark.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/components/Typography', () => ({
  AnimatedText: require('react-native').Text,
  Text: require('react-native').Text,
}));

jest.mock(
  '@/screens/PerpsShared/components/PerpsPortfolioBreakdownExplanation',
  () => ({
    useShowPerpsPortfolioBreakdown: () => ({
      showPortfolioBreakdown: jest.fn(),
    }),
  }),
);

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colors2024 = new Proxy(
      {},
      {
        get: (_target, key) => String(key),
      },
    );
    return {
      colors2024,
      isLight: mockIsLight,
      styles: getStyle({ colors2024, isLight: mockIsLight }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (mockLocale === 'en' ? key : `${mockLocale}:${key}`),
  }),
}));

jest.mock('../components/account/PerpsProAccountSkeleton', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProAccountSkeleton: () =>
      ReactModule.createElement(View, { testID: 'account-skeleton' }),
  };
});

jest.mock('../components/account/PerpsProAccountAssetRow', () => {
  const ReactModule = require('react');
  const { Pressable } = require('react-native');
  return {
    PerpsProAccountAssetRow: ({
      asset,
      onSwap,
    }: {
      asset: { coin: string; key: string };
      onSwap: (coin: string) => void;
    }) =>
      ReactModule.createElement(Pressable, {
        onPress: () => onSwap(asset.coin),
        testID: `account-asset-${asset.key}`,
      }),
  };
});

jest.mock('../components/account/PerpsProFundingOverlay', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProFundingOverlay: (props: object) => {
      mockFundingOverlayProps(props);
      return ReactModule.createElement(View, { testID: 'funding-overlay' });
    },
  };
});

jest.mock('../components/account/PerpsProTransferSheet', () => ({
  PerpsProTransferSheet: () => null,
}));

jest.mock('../components/positions/PerpsProPositionCard', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProPositionCard: () =>
      ReactModule.createElement(View, { testID: 'position-card' }),
  };
});

jest.mock('../components/positions/PerpsProLeverageSheet', () => ({
  PerpsProLeverageSheet: () => null,
}));

jest.mock('../components/positions/PerpsProManageMarginSheet', () => ({
  PerpsProManageMarginSheet: () => null,
}));

jest.mock(
  '../components/positions/PerpsProPositionTpSlConfirmationSheet',
  () => ({ PerpsProPositionTpSlConfirmationSheet: () => null }),
);

jest.mock('../components/positions/PerpsProPositionTpSlSheet', () => ({
  PerpsProPositionTpSlSheet: () => null,
}));

jest.mock('../components/positions/PerpsProClosePositionSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProClosePositionSheet: (props: object) => {
      mockClosePositionSheetProps(props);
      return ReactModule.createElement(View, {
        testID: 'close-position-sheet',
      });
    },
  };
});

jest.mock('../components/positions/PerpsProCloseConfirmationSheet', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProCloseConfirmationSheet: (props: object) => {
      mockCloseConfirmationSheetProps(props);
      return ReactModule.createElement(View, {
        testID: 'close-confirmation-sheet',
      });
    },
  };
});

jest.mock('../components/positions/PerpsProCloseAllConfirmationModal', () => ({
  PerpsProCloseAllConfirmationModal: () => null,
}));

jest.mock('../components/open-orders/PerpsProCancelConfirmationModal', () => ({
  PerpsProCancelConfirmationModal: () => null,
}));

jest.mock('../components/open-orders/PerpsProBasicOrderEditSheet', () => ({
  PerpsProBasicOrderEditSheet: () => null,
}));

jest.mock(
  '../components/open-orders/PerpsProConditionalOrderEditSheet',
  () => ({
    PerpsProConditionalOrderEditSheet: (props: object) => {
      mockConditionalOrderEditSheetProps(props);
      return null;
    },
  }),
);

jest.mock(
  '../components/open-orders/PerpsProOpenOrderEditConfirmationSheet',
  () => ({ PerpsProOpenOrderEditConfirmationSheet: () => null }),
);

jest.mock('../components/open-orders/PerpsProOpenOrderCard', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProOpenOrderCard: (props: object) => {
      mockOpenOrderCardProps(props);
      return ReactModule.createElement(View, { testID: 'open-order-card' });
    },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0, top: 0 }),
}));

jest.mock('../components/chart/PerpsProKlineSheet', () => {
  const ReactModule = require('react');
  const { Pressable } = require('react-native');
  return {
    getPerpsProKlinePanelHeight: () => 302,
    PerpsProKlineSheet: (props: {
      enabled: boolean;
      onClose: () => void;
      preloadEnabled: boolean;
      visible: boolean;
    }) => {
      mockKlineProps(props);
      return ReactModule.createElement(Pressable, {
        onPress: props.onClose,
        testID: 'kline-sheet',
      });
    },
  };
});

jest.mock('../components/common/usePerpsProDismissKeyboard', () => ({
  usePerpsProDismissKeyboard: () => mockDismissKeyboardThen,
}));

jest.mock('../components/common/PerpsProFieldExplanationProvider', () => ({
  PerpsProFieldExplanationProvider: ({ children }: { children: unknown }) =>
    children,
}));

jest.mock('../components/header/PerpsProHeader', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProHeader: (props: object) =>
      ReactModule.createElement(View, { ...props, testID: 'pro-header' }),
  };
});

jest.mock('../components/header/PerpsProAccountSelectorLayer', () => ({
  PerpsProAccountSelectorLayer: () => null,
}));

jest.mock('../components/header/usePerpsProHeaderCollapse', () => ({
  usePerpsProHeaderCollapse: () => {
    const { Animated } = require('react-native');
    return {
      getScrollOffset: () => 0,
      headerOpacity: 1,
      headerTranslateY: 0,
      marketTranslateY: 56,
      onScroll: jest.fn(),
      scrollY: new Animated.Value(0),
      syncScrollOffset: jest.fn(),
    };
  },
}));

jest.mock('../components/loading/PerpsProSceneSkeleton', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProMarketBarSkeleton: () =>
      ReactModule.createElement(View, { testID: 'market-bar-skeleton' }),
    PerpsProSceneSkeleton: () =>
      ReactModule.createElement(View, { testID: 'scene-skeleton' }),
  };
});

jest.mock('../components/market/PerpsProMarketBar', () => {
  const ReactModule = require('react');
  const { Pressable } = require('react-native');
  return {
    PERPS_PRO_MARKET_BAR_HEIGHT: 40,
    PerpsProMarketBar: ({
      onPress,
      onToggleKline,
    }: {
      onPress: () => void;
      onToggleKline: () => void;
    }) =>
      ReactModule.createElement(
        ReactModule.Fragment,
        null,
        ReactModule.createElement(Pressable, {
          onPress,
          testID: 'market-bar',
        }),
        ReactModule.createElement(Pressable, {
          onPress: onToggleKline,
          testID: 'kline-trigger',
        }),
      ),
  };
});

jest.mock('../components/market/PerpsProMarketSelector', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProMarketSelector: ReactModule.forwardRef(
      (_props: object, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          present: mockMarketSelectorPresent,
        }));
        return ReactModule.createElement(View, { testID: 'market-selector' });
      },
    ),
  };
});

jest.mock('../components/trade/PerpsProTradeForm', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProTradeForm: (props: object) => {
      mockTradeFormProps(props);
      return ReactModule.createElement(View, { testID: 'trade-form' });
    },
  };
});

jest.mock('../components/trade/PerpsProOrderConfirmationSheet', () => ({
  PerpsProOrderConfirmationSheet: () => null,
}));
jest.mock('../components/trade/PerpsProScaleOrderConfirmationSheet', () => ({
  PerpsProScaleOrderConfirmationSheet: () => null,
}));

jest.mock('./PerpsProRealtimeOrderBook', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProRealtimeOrderBook: (props: object) => {
      mockOrderBookRender();
      mockOrderBookProps(props);
      return ReactModule.createElement(View, {
        testID: 'realtime-order-book',
      });
    },
  };
});

jest.mock('./usePerpsProScene', () => ({
  usePerpsProScene: mockUsePerpsProScene,
}));

jest.mock('./usePerpsProBboBook', () => ({
  usePerpsProBboBook: () => ({
    book: null,
    prices: { asks1: null, asks5: null, bids1: null, bids5: null },
    sessionKey: null,
    status: 'loading',
  }),
}));

jest.mock('./usePerpsProTrade', () => ({
  usePerpsProTrade: ({ market }: { market: unknown }) => ({
    amountUnit: 'quote',
    closeReview: jest.fn(),
    confirmReview: jest.fn(),
    form: mockTradeForm,
    getOrderBookPriceIntent: () => mockGetOrderBookPriceIntent(),
    hasPermission: mockTradeHasPermission,
    leverage: 1,
    marginMode: 'isolated',
    market,
    pending: false,
    review: null,
    selectOrderBookPrice: (...args: unknown[]) =>
      mockSelectOrderBookPrice(...args),
    setPrice: jest.fn(),
    setSkipConfirmation: jest.fn(),
    skipConfirmation: false,
    tpSl: { focusedLeg: mockTradeFocusedLeg },
  }),
}));

jest.mock('./usePerpsProLeverageUpdate', () => ({
  usePerpsProLeverageUpdate: () => ({
    pending: false,
    update: jest.fn(async () => true),
  }),
}));

jest.mock('./usePerpsProInfoPanel', () => ({
  usePerpsProInfoPanel: mockUsePerpsProInfoPanel,
}));

jest.mock('./usePerpsProCancelOrders', () => ({
  usePerpsProCancelOrders: () => ({
    confirmation: null,
    confirmCancellation: jest.fn(),
    confirmCancelAll: mockConfirmCancelAll,
    confirmCancelOrder: mockConfirmCancelOrder,
    dismissConfirmation: jest.fn(),
    isCancelAllPending: false,
    isOrderPending: () => false,
  }),
}));

jest.mock('./usePerpsProOpenOrderEdit', () => ({
  usePerpsProOpenOrderEdit: mockUsePerpsProOpenOrderEdit,
}));

jest.mock('./usePerpsProCloseAll', () => ({
  usePerpsProCloseAll: () => ({
    confirmation: null,
    confirmCloseAll: jest.fn(),
    dismissConfirmation: jest.fn(),
    pending: false,
    requestCloseAll: mockRequestCloseAll,
  }),
}));

jest.mock('./usePerpsProPositionActions', () => ({
  usePerpsProPositionActions: mockUsePerpsProPositionActions,
}));

jest.mock('./usePerpsProManageMargin', () => ({
  usePerpsProManageMargin: () => ({
    beginEditing: jest.fn(),
    changeDraft: jest.fn(),
    close: jest.fn(),
    confirm: jest.fn(),
    dirty: false,
    draft: '',
    editor: null,
    open: jest.fn(),
    pending: false,
    selectTarget: jest.fn(),
    view: null,
  }),
}));

jest.mock('./usePerpsProPositionTpSl', () => ({
  usePerpsProPositionTpSl: mockUsePerpsProPositionTpSl,
}));

jest.mock('./usePerpsProTransfer', () => ({
  usePerpsProTransfer: () => ({
    close: jest.fn(),
    confirm: jest.fn(),
    editor: null,
    open: jest.fn(),
    pending: false,
  }),
}));

const { PerpsProScene } =
  require('./PerpsProScene') as typeof import('./PerpsProScene');

const createSceneState = (overrides: Record<string, unknown> = {}) => ({
  accountLeverageConfiguration: null,
  cancelPendingMarketSelection: jest.fn(),
  currentMarket: null,
  executionActive: false,
  routeFocused: true,
  fundingHistoryEnabled: false,
  isResolvingMarket: false,
  navigationMarketUnavailable: false,
  klineEnabled: false,
  marketDataStatus: 'success',
  precision: null,
  prefetchMarket: jest.fn(),
  orderBookSubscriptionEnabled: false,
  realtimeEnabled: false,
  retryMarketData: jest.fn(),
  selectMarket: jest.fn(),
  selectMarketByCoin: jest.fn(async () => true),
  selectTickOption: jest.fn(),
  selectedTickOption: null,
  tickOptions: [],
  tradeConfigurationReady: false,
  zeroAddressLeverageBaseline: null,
  ...overrides,
});

const createInfoState = (overrides: Record<string, unknown> = {}) => {
  const openOrders = (overrides.openOrders ?? []) as unknown[];
  const positions = (overrides.positions ?? []) as unknown[];
  return {
    account: { assets: [], mode: 'standard' },
    accountIdentity: 'test-account',
    accountState: 'loading',
    activeInfoTab: 'account',
    allOpenOrdersCount: 0,
    allPositionsCount: 0,
    allPositionsByCoin: new Map(),
    currentAccount: null,
    fundingAccountValue: null,
    fundingAccountValueReady: false,
    hideOtherOpenOrderSymbols: false,
    hideOtherPositionSymbols: false,
    openOrderCategory: 'basic',
    openOrderCollectionPresentation:
      overrides.openOrderCollectionPresentation ??
      (openOrders.length > 0 ? 'populated' : 'unresolved'),
    openOrderCommandCandidates: [],
    openOrderCounts: { basic: 0, conditional: 0, unsupported: 0 },
    openOrders,
    pendingFundingCount: 0,
    positionCollectionPresentation:
      overrides.positionCollectionPresentation ??
      (positions.length > 0 ? 'populated' : 'unresolved'),
    positions,
    retryAccount: jest.fn(),
    setActiveInfoTab: jest.fn(),
    setHideOtherOpenOrderSymbols: jest.fn(),
    setHideOtherPositionSymbols: jest.fn(),
    setOpenOrderCategory: jest.fn(),
    userAbstraction: 'default',
    userAbstractionReady: false,
    ...overrides,
  };
};

const createDeferred = () => {
  let resolve!: () => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
};

const createPositionActionsState = (
  overrides: Record<string, unknown> = {},
) => ({
  cancelCloseReview: jest.fn(),
  closeCloseEditor: jest.fn(),
  closeEditor: null,
  closePending: false,
  closeReview: null,
  closeLeverageEditor: jest.fn(),
  confirmClose: jest.fn(),
  leverageEditor: null,
  leveragePending: false,
  openCloseEditor: jest.fn(),
  openLeverageEditor: jest.fn(),
  reviewClose: jest.fn(),
  skipCloseConfirmation: false,
  toggleSkipCloseConfirmation: jest.fn(),
  updateLeverage: jest.fn(),
  ...overrides,
});

// Region and market warnings scroll with the lead-in; read each overlay's
// current translateY whether it is a number (Android mock) or Animated value.
const getOverlayTranslateY = (testID: string) => {
  const value = StyleSheet.flatten(screen.getByTestId(testID).props.style)
    ?.transform?.[0]?.translateY as unknown as
    | number
    | { __getValue: () => number };
  return typeof value === 'number' ? value : value.__getValue();
};
const getLeadInSlotOrder = () =>
  screen
    .getByTestId('perps-pro-scroll-lead-in')
    .children.map(child =>
      typeof child === 'string' ? child : child.props.testID,
    );

describe('PerpsProScene market loading states', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsLight = true;
    mockAnnouncement = null;
    mockQueueInfoCallbacks = false;
    mockInfoCallbacks.splice(0);
    mockDismissKeyboardThen.mockReset();
    mockDismissKeyboardThen.mockImplementation(action => action());
    mockIsPerpsActionUserCancelled.mockReturnValue(false);
    mockGetOrderBookPriceIntent.mockImplementation(
      () => mockOrderBookPriceIntent,
    );
    mockSelectOrderBookPrice.mockImplementation(
      () => mockOrderBookSelectionOutcome,
    );
    mockTradeHasPermission = true;
    mockLiveVolume = undefined;
    mockLocale = 'en';
    mockTradeFocusedLeg = null;
    mockOrderBookPriceIntent = { type: 'tradePrice' };
    mockOrderBookSelectionOutcome = 'accepted';
    mockTradeForm = { bboEnabled: false, orderType: 'market' };
    mockManualTouchesDown = null;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
    });
    mockUsePerpsProInfoPanel.mockReturnValue(createInfoState());
    mockUsePerpsProPositionActions.mockReturnValue(
      createPositionActionsState(),
    );
    mockUsePerpsProPositionTpSl.mockReturnValue({
      cancelOrder: jest.fn(),
      cancelingOids: [],
      confirmedCancelledOids: [],
      close: jest.fn(),
      closeReview: jest.fn(),
      confirm: jest.fn(),
      editor: null,
      isEditUnavailable: () => false,
      open: jest.fn(),
      pending: false,
      requestReview: jest.fn(),
      review: null,
    });
    mockUsePerpsProOpenOrderEdit.mockReturnValue({
      close: jest.fn(),
      closeReview: jest.fn(),
      confirm: jest.fn(),
      editor: null,
      isEditUnavailable: () => false,
      open: jest.fn(),
      pending: false,
      requestBasicReview: jest.fn(),
      requestConditionalReview: jest.fn(),
      review: null,
      skipConfirmation: false,
      toggleSkipConfirmation: jest.fn(),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: initialPlatform,
    });
  });

  it('offers retry when the exact stock market is absent from a completed catalogue', () => {
    const retryMarketData = jest.fn();
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        isResolvingMarket: true,
        navigationMarketUnavailable: true,
        retryMarketData,
      }),
    );
    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.queryByTestId('scene-skeleton')).toBeNull();
    fireEvent.press(screen.getByLabelText('page.perps.pro.common.retry'));
    expect(retryMarketData).toHaveBeenCalledTimes(1);
  });

  it('keeps the full skeleton while a ready catalogue resolves its market', () => {
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        isResolvingMarket: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('market-bar-skeleton')).toBeTruthy();
    expect(screen.getByTestId('scene-skeleton')).toBeTruthy();
    expect(screen.queryByText('page.perps.pro.common.unavailable')).toBeNull();
    expect(mockUsePerpsProPositionTpSl).toHaveBeenCalledWith(
      'test-account',
      'quote',
    );
  });

  it('mounts the info pager for the resolved tab without exposing a fallback page', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'ios',
    });
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: null }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.queryByTestId('perps-pro-info-pager')).toBeNull();
    expect(screen.queryByTestId('perps-pro-info-tabs-overlay')).toBeNull();
    expect(
      screen.getByTestId('perps-pro-trade-scroll-bridge').props.scrollEnabled,
    ).toBe(false);

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: 'positions' }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('perps-pro-info-pager').props.initialPage).toBe(
      0,
    );
    expect(
      screen.getByTestId('perps-pro-info-pager').props.offscreenPageLimit,
    ).toBeUndefined();
    expect(screen.getByTestId('perps-pro-info-tabs-overlay')).toBeOnTheScreen();
    expect(
      screen.getByTestId('perps-pro-trade-scroll-bridge').props.scrollEnabled,
    ).toBe(true);
    expect(
      screen.getByTestId('perps-pro-scroll-account', {
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();
  });

  it('observes a new touch without taking ownership from child gestures', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    const stateManager = { fail: jest.fn() };

    act(() => mockManualTouchesDown?.({}, stateManager));

    expect(stateManager.fail).toHaveBeenCalledTimes(1);
  });

  it('renders the order-book and static trade frame before account trade configuration is ready', () => {
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        orderBookSubscriptionEnabled: true,
        realtimeEnabled: true,
        tradeConfigurationReady: false,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.queryByTestId('scene-skeleton')).toBeNull();
    expect(screen.getByTestId('realtime-order-book')).toBeTruthy();
    expect(screen.getByTestId('trade-form')).toBeTruthy();
    expect(mockOrderBookProps.mock.lastCall?.[0]).toMatchObject({
      enabled: true,
      publicationEnabled: true,
    });
    expect(mockTradeFormProps.mock.lastCall?.[0]).toMatchObject({
      configurationReady: false,
    });
    expect(mockOrderBookProps.mock.lastCall?.[0].onSelectPrice).toBeUndefined();
  });

  it('routes an explicit Conditional order-book selection to Trigger Price', () => {
    mockTradeForm = { bboEnabled: false, orderType: 'conditional' };
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        tradeConfigurationReady: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const onSelectPrice = mockOrderBookProps.mock.lastCall?.[0].onSelectPrice;
    expect(onSelectPrice).toEqual(expect.any(Function));
    act(() => onSelectPrice('101.23', { type: 'tradePrice' }));
    expect(mockSelectOrderBookPrice).toHaveBeenCalledWith(
      '101.23',
      'hyperliquid::BTC',
      { type: 'tradePrice' },
    );
    expect(mockTriggerImpact).toHaveBeenCalledWith({
      enableVibrateFallback: false,
      ignoreAndroidSystemSettings: false,
    });
  });

  it('dismisses the keyboard for a frozen non-price input intent', () => {
    mockTradeFocusedLeg = 'tp';
    mockOrderBookPriceIntent = { type: 'dismissKeyboard' };
    mockTradeForm = { bboEnabled: false, orderType: 'limit' };
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        tradeConfigurationReady: true,
      }),
    );
    const dismiss = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(() => undefined);

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const startIntent =
      mockOrderBookProps.mock.lastCall?.[0].onSelectPriceIntentStart;
    expect(startIntent()).toEqual({ type: 'dismissKeyboard' });
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(mockSelectOrderBookPrice).not.toHaveBeenCalled();
    expect(mockTriggerImpact).not.toHaveBeenCalled();
  });

  it('vibrates once for an empty order-book level without writing a price', () => {
    mockTradeForm = { bboEnabled: false, orderType: 'limit' };
    mockOrderBookSelectionOutcome = 'invalidPrice';
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        tradeConfigurationReady: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const onSelectPrice = mockOrderBookProps.mock.lastCall?.[0].onSelectPrice;
    act(() => onSelectPrice(null, { type: 'tradePrice' }));
    expect(mockSelectOrderBookPrice).toHaveBeenCalledWith(
      null,
      'hyperliquid::BTC',
      { type: 'tradePrice' },
    );
    expect(mockTriggerImpact).toHaveBeenCalledTimes(1);

    mockTriggerImpact.mockClear();
    mockOrderBookSelectionOutcome = 'rejected';
    act(() => onSelectPrice('99', { type: 'tradePrice' }));
    expect(mockTriggerImpact).not.toHaveBeenCalled();
  });

  it.each([
    ['Unified', 'unified', 'unifiedAccount'],
    ['Portfolio Margin', 'portfolioMargin', 'portfolioMargin'],
  ] as const)(
    'approves Agent before routing %s non-USDC Trade add-funds to the current quote Swap',
    async (_label, accountMode, userAbstraction) => {
      let resolveApproval: (() => void) | undefined;
      mockEnsurePerpsActionApproval.mockImplementationOnce(
        () =>
          new Promise<void>(resolve => {
            resolveApproval = resolve;
          }),
      );
      const account = { address: '0x1', type: 'PrivateKeyring' };
      mockUsePerpsProInfoPanel.mockReturnValue(
        createInfoState({
          account: { assets: [], mode: accountMode },
          currentAccount: account,
          fundingAccountValue: '12',
          fundingAccountValueReady: true,
          userAbstraction,
          userAbstractionReady: true,
        }),
      );
      mockUsePerpsProScene.mockReturnValue(
        createSceneState({
          currentMarket: {
            canonicalCoin: 'DOGE-USDE',
            marketKey: 'hyperliquid::DOGE-USDE',
            marketData: { maxLeverage: 10, onlyIsolated: false },
            quoteAsset: 'USDE',
          },
          tradeConfigurationReady: true,
        }),
      );

      render(
        <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
      );

      expect(mockTradeFormProps.mock.lastCall?.[0]).toMatchObject({
        addFundsMode: 'swap',
      });
      act(() => {
        mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
      });
      expect(mockEnsurePerpsActionApproval).toHaveBeenCalledWith(account, {
        builderFee: false,
      });
      expect(mockFundingOverlayProps).not.toHaveBeenCalled();

      await act(async () => {
        resolveApproval?.();
        await Promise.resolve();
      });
      expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
        mode: 'swap',
        targetAsset: 'USDE',
      });
      expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
        visible: false,
      });
    },
  );

  it('drops a frozen Deposit tap when the account changes before keyboard dismissal', () => {
    let pendingAction: (() => void) | null = null;
    mockDismissKeyboardThen.mockImplementation(action => {
      pendingAction = action;
    });
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: { address: '0x1', type: 'PrivateKeyring' },
        fundingAccountValue: '0',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    act(() => mockTradeFormProps.mock.lastCall?.[0].onAddFunds());
    expect(mockFundingOverlayProps).not.toHaveBeenCalled();

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-b',
        currentAccount: { address: '0x2', type: 'PrivateKeyring' },
        fundingAccountValue: '0',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    act(() => pendingAction?.());

    expect(mockEnsurePerpsActionApproval).not.toHaveBeenCalled();
    expect(mockFundingOverlayProps).not.toHaveBeenCalled();
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
  });

  it('keeps the tap-time quote while keyboard dismissal is pending', async () => {
    let pendingAction: (() => void) | null = null;
    mockDismissKeyboardThen.mockImplementation(action => {
      pendingAction = action;
    });
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    act(() => mockTradeFormProps.mock.lastCall?.[0].onAddFunds());
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDH',
          marketKey: 'hyperliquid::DOGE-USDH',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDH',
        },
        tradeConfigurationReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      pendingAction?.();
      await Promise.resolve();
    });

    expect(mockEnsurePerpsActionApproval).toHaveBeenCalledWith(account, {
      builderFee: false,
    });
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: true,
    });
    await act(async () => {
      await mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
    });
    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      mode: 'swap',
      targetAsset: 'USDE',
    });
  });

  it('prompts a standard account to enable Unified Account before USDE Swap', async () => {
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(mockTradeFormProps.mock.lastCall?.[0]).toMatchObject({
      addFundsMode: 'swap',
    });
    await act(async () => {
      await mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });
    expect(mockEnsurePerpsActionApproval).toHaveBeenCalledWith(account, {
      builderFee: false,
    });
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: true,
    });

    await act(async () => {
      await mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
    });
    expect(mockExecuteEnableUnified).toHaveBeenCalledWith(account);
    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      mode: 'swap',
      targetAsset: 'USDE',
    });
  });

  it.each([
    ['user cancellation', true, 'User cancelled'],
    ['non-cancellation failure', false, 'Enable failed'],
  ] as const)(
    'keeps the Unified prompt open without opening Swap after %s',
    async (_label, isCancellation, message) => {
      const account = { address: '0x1', type: 'PrivateKeyring' };
      const error = new Error(message);
      mockExecuteEnableUnified.mockRejectedValueOnce(error);
      mockIsPerpsActionUserCancelled.mockReturnValueOnce(isCancellation);
      mockUsePerpsProInfoPanel.mockReturnValue(
        createInfoState({
          currentAccount: account,
          fundingAccountValue: '12',
          fundingAccountValueReady: true,
          userAbstraction: 'default',
          userAbstractionReady: true,
        }),
      );
      mockUsePerpsProScene.mockReturnValue(
        createSceneState({
          currentMarket: {
            canonicalCoin: 'DOGE-USDE',
            marketKey: 'hyperliquid::DOGE-USDE',
            marketData: { maxLeverage: 10, onlyIsolated: false },
            quoteAsset: 'USDE',
          },
          tradeConfigurationReady: true,
        }),
      );

      render(
        <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
      );
      await act(async () => {
        mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
        await Promise.resolve();
      });
      expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
        visible: true,
      });

      await act(async () => {
        await mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
      });

      expect(mockExecuteEnableUnified).toHaveBeenCalledWith(account);
      expect(mockFundingOverlayProps).not.toHaveBeenCalled();
      expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
        visible: true,
      });
      if (isCancellation) {
        expect(mockShowToast).not.toHaveBeenCalled();
      } else {
        expect(mockShowToast).toHaveBeenCalledWith(message, 'error');
      }
    },
  );

  it.each([
    ['zero value', '0', true],
    ['unready value', '12', false],
  ] as const)(
    'drops a pending Unified confirmation after the funding fact becomes %s',
    async (_label, fundingAccountValue, fundingAccountValueReady) => {
      const account = { address: '0x1', type: 'PrivateKeyring' };
      const readyInfo = createInfoState({
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      });
      mockUsePerpsProInfoPanel.mockReturnValue(readyInfo);
      mockUsePerpsProScene.mockReturnValue(
        createSceneState({
          currentMarket: {
            canonicalCoin: 'DOGE-USDE',
            marketKey: 'hyperliquid::DOGE-USDE',
            marketData: { maxLeverage: 10, onlyIsolated: false },
            quoteAsset: 'USDE',
          },
          tradeConfigurationReady: true,
        }),
      );
      const view = render(
        <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
      );
      await act(async () => {
        await mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
      });
      expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
        visible: true,
      });

      mockUsePerpsProInfoPanel.mockReturnValue(
        createInfoState({
          currentAccount: account,
          fundingAccountValue,
          fundingAccountValueReady,
          userAbstraction: 'default',
          userAbstractionReady: true,
        }),
      );
      view.rerender(
        <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
      );
      await act(async () => {
        await mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
      });

      expect(mockExecuteEnableUnified).not.toHaveBeenCalled();
      expect(mockFundingOverlayProps).not.toHaveBeenCalled();
      expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
        visible: false,
      });
    },
  );

  it('skips a redundant Unified mutation when the account mode changes before confirmation', async () => {
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      await mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: true,
    });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        account: { assets: [], mode: 'unified' },
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'unifiedAccount',
        userAbstractionReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      await mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
    });

    expect(mockExecuteEnableUnified).not.toHaveBeenCalled();
    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      mode: 'swap',
      targetAsset: 'USDE',
    });
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
  });

  it('routes a ready zero-value non-USDC account to Deposit without continuing into Unified', async () => {
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        currentAccount: account,
        fundingAccountValue: '0',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(mockTradeFormProps.mock.lastCall?.[0]).toMatchObject({
      addFundsMode: 'deposit',
    });
    await act(async () => {
      await mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });
    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      mode: 'deposit',
      targetAsset: 'USDC',
    });
    expect(mockEnsurePerpsActionApproval).not.toHaveBeenCalled();
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });

    act(() => mockFundingOverlayProps.mock.lastCall?.[0].onClose());

    expect(mockEnsurePerpsActionApproval).not.toHaveBeenCalled();
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
  });

  it('does not execute an add-funds route before the funding fact is ready', async () => {
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        currentAccount: { address: '0x1', type: 'PrivateKeyring' },
        fundingAccountValue: '12',
        fundingAccountValueReady: false,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    await act(async () => {
      await mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });

    expect(mockEnsurePerpsActionApproval).not.toHaveBeenCalled();
    expect(mockFundingOverlayProps).not.toHaveBeenCalled();
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
  });

  it('drops a pending Standard funding continuation when the account identity changes', async () => {
    let resolveApproval: (() => void) | undefined;
    mockEnsurePerpsActionApproval.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveApproval = resolve;
        }),
    );
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    act(() => {
      mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-b',
        currentAccount: { address: '0x2', type: 'PrivateKeyring' },
        fundingAccountValue: '20',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      resolveApproval?.();
      await Promise.resolve();
    });

    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
    expect(mockFundingOverlayProps).not.toHaveBeenCalled();
  });

  it('drops a pending funding continuation when the live funding value is no longer positive', async () => {
    let resolveApproval: (() => void) | undefined;
    mockEnsurePerpsActionApproval.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveApproval = resolve;
        }),
    );
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    act(() => {
      mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: account,
        fundingAccountValue: '0',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      resolveApproval?.();
      await Promise.resolve();
    });

    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
    expect(mockFundingOverlayProps).not.toHaveBeenCalled();
  });

  it('freezes the account and quote while Standard Agent approval is pending', async () => {
    let resolveApproval: (() => void) | undefined;
    mockEnsurePerpsActionApproval.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveApproval = resolve;
        }),
    );
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    const usdeScene = createSceneState({
      currentMarket: {
        canonicalCoin: 'DOGE-USDE',
        marketKey: 'hyperliquid::DOGE-USDE',
        marketData: { maxLeverage: 10, onlyIsolated: false },
        quoteAsset: 'USDE',
      },
      tradeConfigurationReady: true,
    });
    mockUsePerpsProScene.mockReturnValue(usdeScene);
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    act(() => {
      mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });

    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDH',
          marketKey: 'hyperliquid::DOGE-USDH',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDH',
        },
        tradeConfigurationReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      resolveApproval?.();
      await Promise.resolve();
    });

    await act(async () => {
      await mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
    });
    expect(mockEnsurePerpsActionApproval).toHaveBeenCalledWith(account, {
      builderFee: false,
    });
    expect(mockExecuteEnableUnified).toHaveBeenCalledWith(account);
    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      mode: 'swap',
      targetAsset: 'USDE',
    });
  });

  it('does not open a frozen Swap after the account changes during Unified confirmation', async () => {
    let resolveUnifiedEnable: (() => void) | undefined;
    mockExecuteEnableUnified.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveUnifiedEnable = resolve;
        }),
    );
    const account = { address: '0x1', type: 'PrivateKeyring' };
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-a',
        currentAccount: account,
        fundingAccountValue: '12',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'DOGE-USDE',
          marketKey: 'hyperliquid::DOGE-USDE',
          marketData: { maxLeverage: 10, onlyIsolated: false },
          quoteAsset: 'USDE',
        },
        tradeConfigurationReady: true,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      await mockTradeFormProps.mock.lastCall?.[0].onAddFunds();
    });
    let enablePromise: Promise<void> | undefined;
    act(() => {
      enablePromise = mockEnableUnifiedProps.mock.lastCall?.[0].onConfirm();
    });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountIdentity: 'account-b',
        currentAccount: { address: '0x2', type: 'PrivateKeyring' },
        fundingAccountValue: '20',
        fundingAccountValueReady: true,
        userAbstraction: 'default',
        userAbstractionReady: true,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      resolveUnifiedEnable?.();
      await enablePromise;
    });

    expect(mockFundingOverlayProps).not.toHaveBeenCalled();
    expect(mockEnableUnifiedProps.mock.lastCall?.[0]).toMatchObject({
      visible: false,
    });
  });

  it('keeps the close editor mounted under the confirmation sheet', () => {
    const closeEditor = {
      account: { address: '0x1', type: 'watch' },
      market: {
        displayBase: 'BTC',
        displayPair: 'BTCUSDC',
        markPrice: '60000',
        midPrice: '60000',
        pxDecimals: 0,
        quoteAsset: 'USDC',
        sourceTag: 'xyz',
        szDecimals: 4,
      },
      position: {
        baseSize: '1',
        coin: 'BTC',
        direction: 'long',
        key: 'BTC',
        leverage: 5,
      },
    };
    const closeReview = {
      inputSource: 'slider',
      limitPrice: null,
      midPrice: '60000',
      orderType: 'market',
      percent: 100,
      referencePrice: '60000',
      size: '1',
    };
    mockUsePerpsProPositionActions.mockReturnValue(
      createPositionActionsState({ closeEditor, closeReview }),
    );
    mockUsePerpsProScene.mockReturnValue(createSceneState());

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('close-position-sheet')).toBeTruthy();
    expect(screen.getByTestId('close-confirmation-sheet')).toBeTruthy();
    expect(mockClosePositionSheetProps.mock.lastCall?.[0]).toMatchObject({
      coveredByReview: true,
      visible: true,
    });
    expect(mockCloseConfirmationSheetProps.mock.lastCall?.[0]).toMatchObject({
      market: expect.objectContaining({ sourceTag: 'xyz' }),
      visible: true,
    });
  });

  it('keeps one fixed scroll owner and reserves stable overlay lead-in geometry', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const scroll = screen.getByTestId('perps-pro-scroll');
    const tradeScrollBridge = screen.getByTestId(
      'perps-pro-trade-scroll-bridge',
    );
    expect(scroll.props.stickyHeaderIndices).toEqual([]);
    expect(StyleSheet.flatten(scroll.props.style)?.transform).toBeUndefined();
    expect(tradeScrollBridge.props.keyboardShouldPersistTaps).toBe('handled');
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-trade-overlay').props.style,
      ),
    ).toMatchObject({ backgroundColor: 'neutral-bg-1', zIndex: 1 });
    expect(screen.getAllByTestId('perps-pro-trade-scroll-bridge')).toHaveLength(
      1,
    );
    expect(screen.getByTestId('pro-header').props).not.toHaveProperty(
      'showBottomDivider',
    );
    fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { height: 700, width: 393, x: 0, y: 0 } },
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-scroll').props.contentContainerStyle,
      ),
    ).toMatchObject({ minHeight: 1200 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-header-lead-in-spacer').props.style,
      ),
    ).toMatchObject({ height: 56 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-lead-in-spacer').props.style,
      ),
    ).toMatchObject({ height: 40 });
    const marketOverlayStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-market-overlay').props.style,
    );
    const marketTranslateY = marketOverlayStyle?.transform?.[0]
      ?.translateY as unknown as number | { __getValue: () => number };
    expect(marketOverlayStyle).toEqual(expect.objectContaining({ height: 40 }));
    expect(
      typeof marketTranslateY === 'number'
        ? marketTranslateY
        : marketTranslateY.__getValue(),
    ).toBe(56);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-info-tabs-spacer').props.style,
      ),
    ).toMatchObject({ height: 64 });
    const infoTabsOverlayStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-info-tabs-overlay').props.style,
    );
    expect(infoTabsOverlayStyle).toEqual(
      expect.objectContaining({ height: 44 }),
    );
    const infoTabsTranslateY = infoTabsOverlayStyle?.transform?.[0]
      ?.translateY as unknown as number | { __getValue: () => number };
    expect(
      typeof infoTabsTranslateY === 'number'
        ? infoTabsTranslateY
        : infoTabsTranslateY.__getValue(),
    ).toBe(540);
    expect(
      screen.getByTestId('perps-pro-info-tabs-spacer').children,
    ).toHaveLength(0);
    expect(screen.getAllByTestId('perps-pro-info-tab-account')).toHaveLength(1);
    // Controls are a sticky row of their own page, so they swipe with it.
    const openOrdersControls = screen.getByTestId(
      'perps-pro-open-orders-controls',
      { includeHiddenElements: true },
    );
    expect(
      within(
        screen.getByTestId('perps-pro-info-page-openOrders', {
          includeHiddenElements: true,
        }),
      ).getByTestId('perps-pro-open-orders-controls', {
        includeHiddenElements: true,
      }),
    ).toBe(openOrdersControls);
    const rowHeights: unknown[] = [];
    for (let node = openOrdersControls.parent; node; node = node.parent) {
      rowHeights.push(StyleSheet.flatten(node.props.style)?.height);
    }
    // The row keeps the controls' fixed height on an opaque list background.
    expect(rowHeights).toContain(74);
  });

  it('puts the entire iOS info tab strip inside a native scroll bridge', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    const onOpenHistory = jest.fn();

    render(
      <PerpsProScene
        historyEnabled
        isModeSwitching={false}
        onOpenHistory={onOpenHistory}
        onSwitchToSimple={jest.fn()}
      />,
    );

    const bridge = screen.getByTestId('perps-pro-info-tabs-scroll-bridge');
    expect(bridge.props.scrollEnabled).toBe(true);
    expect(StyleSheet.flatten(bridge.props.style)).toMatchObject({
      height: 44,
    });
    for (const tab of ['positions', 'openOrders', 'account']) {
      expect(
        within(bridge).getByTestId(`perps-pro-info-tab-${tab}`),
      ).toBeOnTheScreen();
    }

    fireEvent.press(within(bridge).getByTestId('perps-pro-history'));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    fireEvent.press(
      within(bridge).getByTestId('perps-pro-info-tab-openOrders'),
    );
    expect(mockInfoPagerSetPage).toHaveBeenCalledWith(1);
  });

  it('uses one Android scene gesture owner and a shared Trade offset', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    mockUsePerpsProScene.mockReturnValue(createSceneState());

    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const scroll = screen.getByTestId('perps-pro-scroll');
    expect(scroll.props.scrollEnabled).toBe(false);
    expect(
      screen.queryByTestId('perps-pro-info-tabs-scroll-bridge'),
    ).toBeNull();
    expect(screen.getByTestId('perps-pro-info-tab-account')).toBeOnTheScreen();
    expect(
      screen.getByTestId('perps-pro-scroll-positions', {
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByTestId('perps-pro-info-pager').props.offscreenPageLimit,
    ).toBe(2);
    expect(
      screen.getByTestId('perps-pro-trade-scroll-bridge').props.scrollEnabled,
    ).toBe(false);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-trade-overlay').props.style,
      )?.transform,
    ).toEqual([{ translateY: 96 }]);

    view.unmount();
  });

  it.each(['positions', 'openOrders'] as const)(
    'keeps Android %s controls outside the vertical list and attached to the tabs',
    tab => {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: 'android',
      });
      mockUsePerpsProScene.mockReturnValue(createSceneState());
      mockUsePerpsProInfoPanel.mockReturnValue(
        createInfoState({ activeInfoTab: tab }),
      );
      render(
        <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
      );

      const controlsId = `perps-pro-${
        tab === 'positions' ? 'positions' : 'open-orders'
      }-controls`;
      const page = within(screen.getByTestId(`perps-pro-info-page-${tab}`));
      const scroll = screen.getByTestId('perps-pro-scroll');
      expect(page.getAllByTestId(controlsId)).toHaveLength(1);
      expect(within(scroll).queryByTestId(controlsId)).toBeNull();
      expect(scroll.props.StickyHeaderComponent).toBeUndefined();
      expect(scroll.props.stickyHeaderIndices).toEqual([]);

      const placeholder = within(scroll).getByTestId(
        `perps-pro-${tab}-controls-row`,
      );
      expect(placeholder.children).toHaveLength(0);
      expect(StyleSheet.flatten(placeholder.props.style).height).toBe(
        tab === 'positions' ? 48 : 74,
      );
      const overlay = page.getByTestId('perps-pro-info-controls-overlay');
      expect(within(overlay).getByTestId(controlsId)).toBeOnTheScreen();
      expect(overlay.props.pointerEvents).toBe('box-none');
      const overlayStyle = StyleSheet.flatten(overlay.props.style);
      const tabsStyle = StyleSheet.flatten(
        screen.getByTestId('perps-pro-info-tabs-overlay').props.style,
      );
      expect(overlayStyle).toMatchObject({
        backgroundColor: StyleSheet.flatten(placeholder.props.style)
          .backgroundColor,
        paddingTop: tabsStyle.height,
        position: 'absolute',
        top: 0,
        transform: tabsStyle.transform,
      });
    },
  );

  it('animates adjacent info tabs and persists only after Pager selection', () => {
    const setActiveInfoTab = jest.fn();
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ setActiveInfoTab }),
    );
    const animationFrame = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback(0);
        return 1;
      });

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-info-tab-openOrders'));
    expect(mockInfoPagerSetPage).toHaveBeenCalledWith(1);
    expect(setActiveInfoTab).not.toHaveBeenCalled();
    expect(mockUsePerpsProInfoPanel).toHaveBeenLastCalledWith(
      expect.any(String),
      'openOrders',
      false,
    );

    fireEvent(screen.getByTestId('perps-pro-info-pager'), 'pageSelected', {
      nativeEvent: { position: 1 },
    });
    expect(setActiveInfoTab).toHaveBeenCalledWith('openOrders');
    animationFrame.mockRestore();
  });

  it('keeps the settled info tab when a rapid reverse press supersedes an in-flight page', () => {
    const setActiveInfoTab = jest.fn(() => new Promise<void>(() => undefined));
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ setActiveInfoTab }),
    );
    const animationFrame = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback(0);
        return 1;
      });

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('perps-pro-info-tab-openOrders'));
    expect(mockInfoPagerSetPage).toHaveBeenLastCalledWith(1);

    fireEvent.press(screen.getByTestId('perps-pro-info-tab-account'));
    expect(mockInfoPagerSetPageWithoutAnimation).not.toHaveBeenCalled();
    expect(mockInfoPagerSetPage).toHaveBeenCalledTimes(1);

    const pager = screen.getByTestId('perps-pro-info-pager');
    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
    expect(mockInfoPagerSetPage).toHaveBeenLastCalledWith(2);
    expect(setActiveInfoTab).not.toHaveBeenCalled();

    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 2 } });
    expect(setActiveInfoTab).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });

    animationFrame.mockRestore();
  });

  it('preserves a newer click while an older native commit waits on JS', () => {
    const setActiveInfoTab = jest.fn(() => new Promise<void>(() => undefined));
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ setActiveInfoTab }),
    );
    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    const pager = screen.getByTestId('perps-pro-info-pager');
    fireEvent.press(screen.getByTestId('perps-pro-info-tab-openOrders'));
    mockQueueInfoCallbacks = true;
    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
    fireEvent.press(screen.getByTestId('perps-pro-info-tab-positions'));
    expect(mockInfoPagerSetPage).toHaveBeenLastCalledWith(0);
    act(() => mockInfoCallbacks.splice(0).forEach(callback => callback()));
    expect(setActiveInfoTab).not.toHaveBeenCalled();
    expect(mockUsePerpsProInfoPanel).toHaveBeenLastCalledWith(
      expect.any(String),
      'positions',
      false,
    );
    expect(
      screen.getByTestId('perps-pro-info-tab-positions').props
        .accessibilityState,
    ).toEqual({ selected: true });
    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 0 } });
    act(() => mockInfoCallbacks.splice(0).forEach(callback => callback()));
    expect(setActiveInfoTab.mock.calls).toEqual([['positions']]);
  });

  it('persists both selections when native pages reverse before React rerenders', () => {
    const setActiveInfoTab = jest.fn(() => new Promise<void>(() => undefined));
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ setActiveInfoTab }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    const pager = screen.getByTestId('perps-pro-info-pager');

    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 2 } });

    expect(setActiveInfoTab.mock.calls).toEqual([['openOrders'], ['account']]);
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });
  });

  it('ignores stale preference echoes until the latest native tab write settles', async () => {
    const openOrdersWrite = createDeferred();
    const accountWrite = createDeferred();
    const setActiveInfoTab = jest
      .fn()
      .mockReturnValueOnce(openOrdersWrite.promise)
      .mockReturnValueOnce(accountWrite.promise);
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: 'account', setActiveInfoTab }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    const pager = screen.getByTestId('perps-pro-info-pager');

    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 2 } });
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: 'openOrders', setActiveInfoTab }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });
    expect(mockInfoPagerSetPageWithoutAnimation).not.toHaveBeenCalled();

    await act(async () => {
      openOrdersWrite.resolve();
      await openOrdersWrite.promise;
    });
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: 'account', setActiveInfoTab }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    await act(async () => {
      accountWrite.resolve();
      await accountWrite.promise;
    });

    expect(mockInfoPagerSetPageWithoutAnimation).not.toHaveBeenCalled();
    expect(setActiveInfoTab.mock.calls).toEqual([['openOrders'], ['account']]);
  });

  it('realigns the native pager only after the latest preference write rolls back', async () => {
    const write = createDeferred();
    const setActiveInfoTab = jest.fn(() => write.promise);
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: 'account', setActiveInfoTab }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    const pager = screen.getByTestId('perps-pro-info-pager');

    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ activeInfoTab: 'account', setActiveInfoTab }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(
      screen.getByTestId('perps-pro-info-tab-openOrders').props
        .accessibilityState,
    ).toEqual({ selected: true });
    expect(mockInfoPagerSetPageWithoutAnimation).not.toHaveBeenCalled();

    await act(async () => {
      write.resolve();
      await write.promise;
    });

    expect(mockInfoPagerSetPageWithoutAnimation).toHaveBeenCalledWith(2);
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });
  });

  it('previews the top info tab during a drag without persisting it', () => {
    const setActiveInfoTab = jest.fn();
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ setActiveInfoTab }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const pager = screen.getByTestId('perps-pro-info-pager');
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent(pager, 'pageScroll', {
      nativeEvent: { offset: 0.49, position: 1 },
    });
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent(pager, 'pageScrollStateChanged', {
      nativeEvent: { pageScrollState: 'dragging' },
    });
    fireEvent(pager, 'pageScroll', {
      nativeEvent: { offset: 0.45, position: 1 },
    });
    expect(
      screen.getByTestId('perps-pro-info-tab-openOrders').props
        .accessibilityState,
    ).toMatchObject({ selected: true });
    expect(setActiveInfoTab).not.toHaveBeenCalled();

    fireEvent(pager, 'pageScroll', {
      nativeEvent: { offset: 0.55, position: 1 },
    });
    expect(
      screen.getByTestId('perps-pro-info-tab-account').props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent(pager, 'pageScrollStateChanged', {
      nativeEvent: { pageScrollState: 'settling' },
    });
    fireEvent(pager, 'pageScroll', {
      nativeEvent: { offset: 0.45, position: 1 },
    });
    expect(
      screen.getByTestId('perps-pro-info-tab-openOrders').props
        .accessibilityState,
    ).toMatchObject({ selected: true });
    expect(setActiveInfoTab).not.toHaveBeenCalled();

    fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
    expect(setActiveInfoTab).toHaveBeenCalledTimes(1);
    expect(setActiveInfoTab).toHaveBeenCalledWith('openOrders');
  });

  it('presents the prewarmed selector without rerendering the scene content', () => {
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('market-selector')).toBeTruthy();
    expect(screen.getByTestId('realtime-order-book')).toBeTruthy();
    expect(mockMarketSelectorPresent).not.toHaveBeenCalled();
    const orderBookRendersBeforeOpen = mockOrderBookRender.mock.calls.length;

    fireEvent.press(screen.getByTestId('market-bar'));

    expect(mockMarketSelectorPresent).toHaveBeenCalledTimes(1);
    expect(mockOrderBookRender).toHaveBeenCalledTimes(
      orderBookRendersBeforeOpen,
    );
  });

  it('shares the warning slot, prioritizes region, and remeasures a changed message', () => {
    mockLiveVolume = '49999';
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
      }),
    );
    const scene = (
      <PerpsProScene
        initialRegionAlertLayout={{
          height: 42,
          width: getDimensionsSnapshot('window').width - 32,
        }}
        isModeSwitching={false}
        onSwitchToSimple={jest.fn()}
      />
    );
    const view = render(scene);
    const layout = (testID: string, height: number) =>
      fireEvent(screen.getByTestId(testID), 'layout', {
        nativeEvent: {
          layout: {
            height,
            width: getDimensionsSnapshot('window').width - 32,
            x: 16,
            y: 0,
          },
        },
      });
    const slotHeight = () =>
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-region-alert-slot').props.style,
      ).height;

    expect(screen.getByTestId('perps-low-volume-alert')).toBeOnTheScreen();
    // The region measurement from Simple cannot position a different warning.
    expect(screen.queryByTestId('perps-pro-market-overlay')).toBeNull();
    layout('perps-low-volume-alert', 60);
    expect(slotHeight()).toBe(72);
    expect(screen.getByTestId('perps-pro-market-overlay')).toBeOnTheScreen();
    // A market's own warning sits below its market bar and scrolls away.
    expect(getLeadInSlotOrder().slice(0, 3)).toEqual([
      'perps-pro-header-lead-in-spacer',
      'perps-pro-market-lead-in-spacer',
      'perps-pro-region-alert-slot',
    ]);
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(56);
    expect(getOverlayTranslateY('perps-pro-region-alert-overlay')).toBe(96);
    expect(screen.getByTestId('trade-form')).toBeOnTheScreen();

    mockTradeHasPermission = false;
    view.rerender(React.cloneElement(scene));
    expect(screen.queryByTestId('perps-low-volume-alert')).toBeNull();
    expect(screen.getByTestId('perps-region-alert')).toBeOnTheScreen();
    expect(screen.queryByTestId('perps-pro-market-overlay')).toBeNull();
    layout('perps-region-alert', 42);
    expect(slotHeight()).toBe(54);

    mockLocale = 'zh-CN';
    view.rerender(React.cloneElement(scene));
    expect(screen.queryByTestId('perps-pro-market-overlay')).toBeNull();
    layout('perps-region-alert', 60);
    expect(slotHeight()).toBe(72);

    mockTradeHasPermission = true;
    for (const volume of ['0', '50000', undefined]) {
      mockLiveVolume = volume;
      view.rerender(React.cloneElement(scene));
      expect(screen.queryByTestId('perps-low-volume-alert')).toBeNull();
      expect(screen.queryByTestId('perps-region-alert')).toBeNull();
      expect(screen.queryByTestId('perps-pro-region-alert-slot')).toBeNull();
      expect(screen.getByTestId('perps-pro-market-overlay')).toBeOnTheScreen();
    }
  });

  it('stacks the announcement above the Market and shifts a market warning below it', () => {
    mockLiveVolume = '49999';
    mockAnnouncement = { id: 'event-1' };
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    // A listing for the open market is filtered out by the hook.
    expect(mockUsePerpsAnnouncement).toHaveBeenLastCalledWith('BTC');
    const layout = (testID: string, height: number) =>
      fireEvent(screen.getByTestId(testID), 'layout', {
        nativeEvent: {
          layout: {
            height,
            width: getDimensionsSnapshot('window').width - 32,
            x: 16,
            y: 0,
          },
        },
      });

    // The announcement has a fixed height: only the warning is measured.
    layout('perps-low-volume-alert', 60);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-announcement-slot').props.style,
      ).height,
    ).toBe(54);
    expect(getLeadInSlotOrder().slice(0, 4)).toEqual([
      'perps-pro-header-lead-in-spacer',
      'perps-pro-announcement-slot',
      'perps-pro-market-lead-in-spacer',
      'perps-pro-region-alert-slot',
    ]);
    expect(getOverlayTranslateY('perps-pro-announcement-overlay')).toBe(56);
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(110);
    expect(getOverlayTranslateY('perps-pro-region-alert-overlay')).toBe(150);

    // Dismissing it closes the gap it held.
    mockAnnouncement = null;
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.queryByTestId('perps-pro-announcement-slot')).toBeNull();
    expect(screen.queryByTestId('perps-pro-announcement-overlay')).toBeNull();
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(56);
    expect(getOverlayTranslateY('perps-pro-region-alert-overlay')).toBe(96);
  });

  it('places the measured region alert above the Market and outside Trade', () => {
    mockTradeHasPermission = false;
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
      }),
    );

    render(
      <PerpsProScene
        initialRegionAlertLayout={{
          height: 52,
          width: getDimensionsSnapshot('window').width - 32,
        }}
        isModeSwitching={false}
        onSwitchToSimple={jest.fn()}
      />,
    );

    expect(screen.getByTestId('perps-pro-region-alert-slot')).toBeTruthy();
    expect(screen.getByTestId('perps-pro-region-alert-overlay')).toBeTruthy();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-region-alert-overlay').props.style,
      ),
    ).toMatchObject({
      backgroundColor: 'neutral-bg-1',
      left: 0,
      right: 0,
      zIndex: 2,
    });
    expect(screen.getByTestId('realtime-order-book')).toBeTruthy();
    expect(screen.getByTestId('trade-form')).toBeTruthy();
    expect(screen.getByTestId('pro-header').props).not.toHaveProperty(
      'showBottomDivider',
    );

    expect(screen.getByTestId('perps-region-alert').props.bottomSpacing).toBe(
      4,
    );
    expect(screen.getByTestId('perps-region-alert').props.topSpacing).toBe(8);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-region-alert-slot').props.style,
      ),
    ).toMatchObject({ height: 64 });
    // The global warning sits between header and market and scrolls away;
    // the market keeps its own sticky rule below it.
    expect(getLeadInSlotOrder().slice(0, 3)).toEqual([
      'perps-pro-header-lead-in-spacer',
      'perps-pro-region-alert-slot',
      'perps-pro-market-lead-in-spacer',
    ]);
    expect(getOverlayTranslateY('perps-pro-region-alert-overlay')).toBe(56);
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(120);
    fireEvent.press(screen.getByTestId('market-bar'));
    expect(mockMarketSelectorPresent).toHaveBeenCalledTimes(1);

    fireEvent(screen.getByTestId('perps-region-alert'), 'layout', {
      nativeEvent: {
        layout: {
          height: 52.25,
          width: getDimensionsSnapshot('window').width - 32,
          x: 16,
          y: 56,
        },
      },
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-region-alert-slot').props.style,
      ),
    ).toMatchObject({ height: 65 });
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(121);
  });

  it('uses the account restriction before the current market resolves', () => {
    mockTradeHasPermission = false;
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({ isResolvingMarket: true }),
    );

    render(
      <PerpsProScene
        initialRegionAlertLayout={{
          height: 34,
          width: getDimensionsSnapshot('window').width - 32,
        }}
        isModeSwitching={false}
        onSwitchToSimple={jest.fn()}
      />,
    );

    expect(screen.getByTestId('perps-region-alert')).toBeOnTheScreen();
    expect(screen.getByTestId('pro-header').props).not.toHaveProperty(
      'showBottomDivider',
    );
    expect(screen.getByTestId('market-bar-skeleton')).toBeOnTheScreen();
    expect(getOverlayTranslateY('perps-pro-region-alert-overlay')).toBe(56);
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(102);
  });

  it('waits for the restricted alert measurement before painting positioned overlays', () => {
    mockTradeHasPermission = false;
    mockUsePerpsProScene.mockReturnValue(createSceneState());

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('perps-region-alert')).toBeOnTheScreen();
    expect(screen.queryByTestId('perps-pro-market-overlay')).toBeNull();
    expect(screen.queryByTestId('perps-pro-info-tabs-overlay')).toBeNull();

    fireEvent(screen.getByTestId('perps-region-alert'), 'layout', {
      nativeEvent: {
        layout: {
          height: 52,
          width: getDimensionsSnapshot('window').width - 32,
          x: 16,
          y: 56,
        },
      },
    });

    expect(getOverlayTranslateY('perps-pro-region-alert-overlay')).toBe(56);
    expect(getOverlayTranslateY('perps-pro-market-overlay')).toBe(120);
    expect(screen.getByTestId('perps-pro-info-tabs-overlay')).toBeOnTheScreen();
  });

  it('rejects a cached restricted alert measurement from another width', () => {
    mockTradeHasPermission = false;
    mockUsePerpsProScene.mockReturnValue(createSceneState());

    render(
      <PerpsProScene
        initialRegionAlertLayout={{ height: 52, width: 100 }}
        isModeSwitching={false}
        onSwitchToSimple={jest.fn()}
      />,
    );

    expect(screen.queryByTestId('perps-pro-market-overlay')).toBeNull();
  });

  it('opens the K-line sheet from its dedicated market action', () => {
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        klineEnabled: true,
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    fireEvent.press(screen.getByTestId('kline-trigger'));
    expect(screen.getByTestId('kline-sheet')).toBeTruthy();
    expect(screen.getByTestId('realtime-order-book')).toBeTruthy();
  });

  it('prewarms K-line without WS and keeps the same host after close', () => {
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        klineEnabled: true,
      }),
    );
    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('kline-sheet')).toBeTruthy();
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({
      enabled: false,
      preloadEnabled: true,
      visible: false,
    });

    fireEvent.press(screen.getByTestId('kline-trigger'));
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({
      enabled: true,
      visible: true,
    });

    fireEvent.press(screen.getByTestId('kline-sheet'));
    expect(screen.getByTestId('kline-sheet')).toBeTruthy();
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({
      enabled: true,
      visible: false,
    });

    fireEvent.press(screen.getByTestId('kline-trigger'));
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({ visible: true });

    // The market icon toggles the docked panel closed again.
    fireEvent.press(screen.getByTestId('kline-trigger'));
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({ visible: false });
  });

  it('stops the retained Candle Feed while the app is in background', () => {
    let onAppStateChange: ((state: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, cb) => {
      if (event === 'change') {
        onAppStateChange = cb;
      }
      return { remove: jest.fn() } as never;
    });
    mockUsePerpsProScene.mockReturnValue(
      createSceneState({
        currentMarket: {
          canonicalCoin: 'BTC',
          marketKey: 'hyperliquid::BTC',
          marketData: { maxLeverage: 40, onlyIsolated: false },
          quoteAsset: 'USDC',
        },
        klineEnabled: true,
      }),
    );
    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('kline-trigger'));

    act(() => onAppStateChange?.('background'));
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({
      enabled: false,
      preloadEnabled: false,
    });

    act(() => onAppStateChange?.('active'));
    expect(mockKlineProps.mock.lastCall?.[0]).toMatchObject({
      enabled: true,
      preloadEnabled: true,
    });
  });

  it('renders the zero-value Account Summary as ready without an empty illustration', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        account: {
          assets: [],
          diagnostics: {
            complete: true,
            unresolvedDexes: [],
            unpricedNonZeroAssets: [],
          },
          metrics: [],
          mode: 'standard',
          primaryKey: 'balance',
          primaryValue: '0',
          titleKey: 'perpsAccountSummary',
          unrealizedPnl: '0',
        },
        accountState: 'ready',
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.getByTestId('perps-pro-account-summary')).toBeTruthy();
    expect(screen.getAllByText('$0.00')).toHaveLength(2);
    expect(screen.getByText('page.perps.pro.account.deposit')).toBeTruthy();
    expect(screen.getByText('page.perps.pro.account.withdraw')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-account-state-empty')).toBeNull();
  });

  it('opens the Unified USDC Account action as an editable source Swap', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        account: {
          assets: [
            {
              action: 'swap',
              available: '10',
              coin: 'USDC',
              fullName: 'USD Coin',
              key: 'unified:0',
              ledger: 'unified',
              total: '10',
              usdValue: '10',
            },
          ],
          diagnostics: {
            complete: true,
            unresolvedDexes: [],
            unpricedNonZeroAssets: [],
          },
          metrics: [],
          mode: 'unified',
          primaryKey: 'accountValue',
          primaryValue: '10',
          titleKey: 'accountSummary',
          unrealizedPnl: '0',
        },
        accountState: 'ready',
      }),
    );

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('account-asset-unified:0'));

    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      depositFromSwapVisible: false,
      mode: 'swap',
      sourceAsset: 'USDC',
      targetAsset: 'USDC',
    });
  });

  it('keeps Swap mounted while Deposit is topmost and restores Swap on Back', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        account: {
          assets: [
            {
              action: 'swap',
              available: '10',
              coin: 'USDC',
              fullName: 'USD Coin',
              key: 'unified:0',
              ledger: 'unified',
              total: '10',
              usdValue: '10',
            },
          ],
          diagnostics: {
            complete: true,
            unresolvedDexes: [],
            unpricedNonZeroAssets: [],
          },
          metrics: [],
          mode: 'unified',
          primaryKey: 'accountValue',
          primaryValue: '10',
          titleKey: 'accountSummary',
          unrealizedPnl: '0',
        },
        accountState: 'ready',
      }),
    );

    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('account-asset-unified:0'));

    const swapProps = mockFundingOverlayProps.mock.lastCall?.[0] as {
      depositFromSwapVisible: boolean;
      mode: string;
      onOpenDeposit: () => void;
    };
    act(() => swapProps.onOpenDeposit());

    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      depositFromSwapVisible: true,
      mode: 'swap',
    });

    const {
      getTopPerpsProSheetNavigationRegistration,
      requestDismissPerpsProSheet,
    } =
      require('../components/common/perpsProSheetNavigationRegistry') as typeof import('../components/common/perpsProSheetNavigationRegistry');
    const nestedDeposit = getTopPerpsProSheetNavigationRegistration();
    expect(nestedDeposit).not.toBeNull();
    act(() => requestDismissPerpsProSheet(nestedDeposit!));

    expect(screen.getByTestId('funding-overlay')).toBeTruthy();
    expect(mockFundingOverlayProps.mock.lastCall?.[0]).toMatchObject({
      depositFromSwapVisible: false,
      mode: 'swap',
    });

    act(() => swapProps.onOpenDeposit());
    const staleNestedClose = mockFundingOverlayProps.mock.lastCall?.[0]
      .onCloseDeposit as () => void;
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ accountIdentity: 'account-b', accountState: 'ready' }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.queryByTestId('funding-overlay')).toBeNull();

    act(staleNestedClose);
    expect(screen.queryByTestId('funding-overlay')).toBeNull();
  });

  it.each(infoPlatforms)('%s authoritative empty collections', platform => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: platform,
    });
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'positions',
        positionCollectionPresentation: 'authoritativeEmpty',
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      screen.getByTestId('perps-pro-positions-empty-illustration'),
    ).toBeTruthy();
    expect(screen.getByText('page.perps.pro.positions.empty')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-positions-controls')).toBeNull();

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'openOrders',
        openOrderCollectionPresentation: 'authoritativeEmpty',
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      screen.getByTestId('perps-pro-open-orders-empty-illustration'),
    ).toBeTruthy();
    expect(screen.getByText('page.perps.pro.openOrders.empty')).toBeTruthy();
    // TWAP remains reachable from an empty Open Orders collection.
    expect(screen.getByTestId('perps-pro-open-orders-controls')).toBeTruthy();
  });

  it.each(infoPlatforms)('%s filtered empty collections', platform => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: platform,
    });
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'positions',
        positions: [],
        positionCollectionPresentation: 'filteredEmpty',
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.getByTestId('perps-pro-positions-controls')).toBeTruthy();
    expect(screen.getByTestId('perps-pro-positions-empty')).toBeTruthy();

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'openOrders',
        openOrders: [],
        openOrderCollectionPresentation: 'filteredEmpty',
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.getByTestId('perps-pro-open-orders-controls')).toBeTruthy();
    expect(screen.getByTestId('perps-pro-open-orders-empty')).toBeTruthy();
  });

  it.each(infoPlatforms)('%s unresolved collections', platform => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: platform,
    });
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'positions',
        positionCollectionPresentation: 'unresolved',
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.getByTestId('perps-pro-positions-controls')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-positions-empty')).toBeNull();

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'openOrders',
        openOrderCollectionPresentation: 'unresolved',
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    expect(screen.getByTestId('perps-pro-open-orders-controls')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-open-orders-empty')).toBeNull();
  });

  it.each(infoPlatforms)('%s independent collection filters', platform => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: platform,
    });
    const setHideOtherPositionSymbols = jest.fn();
    const setHideOtherOpenOrderSymbols = jest.fn();
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'positions',
        hideOtherOpenOrderSymbols: false,
        hideOtherPositionSymbols: true,
        setHideOtherOpenOrderSymbols,
        setHideOtherPositionSymbols,
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const positionCheckbox = within(
      screen.getByTestId('perps-pro-positions-controls'),
    ).getByRole('checkbox');
    expect(positionCheckbox.props.accessibilityState).toEqual({
      checked: true,
    });
    fireEvent.press(positionCheckbox);
    expect(setHideOtherPositionSymbols).toHaveBeenCalledTimes(1);
    expect(setHideOtherOpenOrderSymbols).not.toHaveBeenCalled();
    expect(setHideOtherPositionSymbols.mock.calls[0][0](true)).toBe(false);

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'openOrders',
        hideOtherOpenOrderSymbols: false,
        hideOtherPositionSymbols: true,
        setHideOtherOpenOrderSymbols,
        setHideOtherPositionSymbols,
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const openOrderCheckbox = within(
      screen.getByTestId('perps-pro-open-orders-controls'),
    ).getByRole('checkbox');
    expect(openOrderCheckbox.props.accessibilityState).toEqual({
      checked: false,
    });
    fireEvent.press(openOrderCheckbox);
    expect(setHideOtherOpenOrderSymbols).toHaveBeenCalledTimes(1);
    expect(setHideOtherPositionSymbols).toHaveBeenCalledTimes(1);
    expect(setHideOtherOpenOrderSymbols.mock.calls[0][0](false)).toBe(true);
  });

  it('uses unfiltered positions for visible Open Order edit context', () => {
    const position = {
      baseSize: '2',
      coin: 'ETH',
      direction: 'long',
      entryPrice: '3000',
      key: 'ETH',
    };
    const order = {
      category: 'conditional',
      coin: 'ETH',
      editKind: 'triggerMarket',
      isPositionTpsl: true,
      key: 'conditional-eth',
      oid: 7,
      reduceOnly: true,
      side: 'sell',
    };
    const open = jest.fn();
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'openOrders',
        allOpenOrdersCount: 1,
        allPositionsByCoin: new Map([['ETH', position]]),
        hideOtherOpenOrderSymbols: false,
        hideOtherPositionSymbols: true,
        openOrderCategory: 'conditional',
        openOrderCounts: { basic: 0, conditional: 1, unsupported: 0 },
        openOrders: [order],
        positions: [],
      }),
    );
    mockUsePerpsProOpenOrderEdit.mockReturnValue({
      close: jest.fn(),
      closeReview: jest.fn(),
      confirm: jest.fn(),
      editor: { category: 'conditional', order, position: null },
      isEditUnavailable: () => false,
      open,
      pending: false,
      requestBasicReview: jest.fn(),
      requestConditionalReview: jest.fn(),
      review: null,
      skipConfirmation: false,
      toggleSkipConfirmation: jest.fn(),
    });

    render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    const openOrderCardProps = mockOpenOrderCardProps.mock.lastCall?.[0];
    act(() => openOrderCardProps.onEdit(order));
    expect(open).toHaveBeenCalledWith(order, position);
    expect(mockConditionalOrderEditSheetProps.mock.lastCall?.[0]).toMatchObject(
      { position },
    );
  });

  it('keeps a fixed trailing gap for populated and empty info tabs', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        account: {
          assets: [],
          diagnostics: {
            complete: true,
            unresolvedDexes: [],
            unpricedNonZeroAssets: [],
          },
          metrics: [],
          mode: 'standard',
          primaryKey: 'balance',
          primaryValue: '0',
          titleKey: 'perpsAccountSummary',
          unrealizedPnl: '0',
        },
        accountState: 'ready',
      }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );
    const scroll = screen.getByTestId('perps-pro-scroll');
    fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { height: 700, width: 393, x: 0, y: 0 } },
    });

    expect(
      StyleSheet.flatten(scroll.props.contentContainerStyle),
    ).toMatchObject({ minHeight: 1200, paddingBottom: 36 });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'positions',
        positions: [{ coin: 'BTC', key: 'BTC' }],
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-scroll').props.contentContainerStyle,
      ),
    ).toMatchObject({ minHeight: 1200, paddingBottom: 36 });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'openOrders',
        openOrders: [{ coin: 'BTC', key: 'order-1' }],
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-scroll').props.contentContainerStyle,
      ),
    ).toMatchObject({ minHeight: 1200, paddingBottom: 36 });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        activeInfoTab: 'positions',
        positionCollectionPresentation: 'authoritativeEmpty',
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-scroll').props.contentContainerStyle,
      ),
    ).toMatchObject({ minHeight: 1200, paddingBottom: 36 });

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({
        accountState: 'loading',
      }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-scroll').props.contentContainerStyle,
      ),
    ).toMatchObject({ minHeight: 1200, paddingBottom: 36 });
  });

  it('closes the local funding overlay when the active account changes', () => {
    mockUsePerpsProScene.mockReturnValue(createSceneState());
    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ accountIdentity: 'account-a', accountState: 'ready' }),
    );
    const view = render(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    fireEvent.press(screen.getByText('page.perps.pro.account.deposit'));
    expect(screen.getByTestId('funding-overlay')).toBeTruthy();

    mockUsePerpsProInfoPanel.mockReturnValue(
      createInfoState({ accountIdentity: 'account-b', accountState: 'ready' }),
    );
    view.rerender(
      <PerpsProScene isModeSwitching={false} onSwitchToSimple={jest.fn()} />,
    );

    expect(screen.queryByTestId('funding-overlay')).toBeNull();
  });
});
