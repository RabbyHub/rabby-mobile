import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PerpsSimpleScreen } from './PerpsSimpleScreen';

let mockHasPermission = true;
let mockIsLight = true;

jest.mock('@/constant', () => ({ APP_VERSIONS: { fromNative: 'test' } }));

jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return ({
    children,
    bgImageHeight,
    bgImageSource,
    noHeader,
    type,
  }: {
    children: React.ReactNode;
    bgImageHeight?: number;
    bgImageSource?: object;
    noHeader?: boolean;
    type?: string;
  }) =>
    ReactModule.createElement(
      View,
      {
        accessibilityLabel: `${String(noHeader)}:${String(type)}`,
        bgImageHeight,
        bgImageSource,
        testID: 'screen-container',
      },
      children,
    );
});

jest.mock('@/components2024/Button', () => ({ Button: () => null }));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: {},
    isLight: mockIsLight,
    styles: {
      container: {},
      emptyPadding: {},
      footer: {},
      footerBtnItem: {},
      footerBtns: {},
      longBtn: {},
      openPositionBtn: {},
      screenContainer: {},
      scrollContent: {},
      shortBtn: {},
    },
  }),
}));

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({}),
}));

jest.mock('@/hooks/perps/usePerpsState', () => ({
  usePerpsPositionAndOpenOrders: () => [],
  usePerpsStateActions: () => ({
    currentPerpsAccount: null,
    fetchClearinghouseState: jest.fn(),
    fetchMarketData: jest.fn(),
    handleActionApproveStatus: jest.fn(),
    handleDeleteAgent: jest.fn(),
    handleEnableUnifiedAccount: jest.fn(),
    handleSafeSetReference: jest.fn(),
    handleSafeSetUnifiedAccount: jest.fn(),
    handleWithdraw: jest.fn(),
    login: jest.fn(),
    logout: jest.fn(),
    refreshData: jest.fn(),
    setInitialized: jest.fn(),
  }),
}));

jest.mock('@/hooks/storeActivity/ScreenStoreActivityProvider', () => ({
  ScreenStoreActivityProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));

jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (
    store: (selector: (value: any) => any) => any,
    selector: (value: any) => any,
  ) => store(selector),
}));

jest.mock('@/hooks/perps/usePerpsStore', () => {
  const getState = () => ({
    currentClearinghouseState: null,
    hasPermission: mockHasPermission,
    isInitialized: false,
    isLogin: false,
    isMarketTickerReady: false,
    isUserDataReady: false,
    marketData: [],
    marketDataMap: {},
  });
  const perpsStore = (
    selector: (value: ReturnType<typeof getState>) => unknown,
  ) => selector(getState());
  perpsStore.getState = getState;
  return { perpsStore };
});

jest.mock('@/hooks/perps/runtime/usePerpsRuntimeStatus', () => ({
  usePerpsRuntimeStatus: () => ({ retry: jest.fn(), status: 'ready' }),
}));

jest.mock('@/hooks/perps/funding/usePerpsFundingHistoryJournal', () => ({
  usePerpsFundingHistoryJournal: jest.fn(),
}));

jest.mock('@/core/utils/startupDiagnostics', () => ({
  traceStartupDiagnostic: jest.fn(),
}));

jest.mock('@/utils/perps', () => ({
  checkPerpsReference: jest.fn(),
}));

jest.mock('@/utils/navigation', () => ({ naviPush: jest.fn() }));

jest.mock('ahooks', () => ({
  useMemoizedFn: (fn: unknown) => fn,
  useRequest: () => ({ data: false, mutate: jest.fn() }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0, top: 0 }),
}));

jest.mock('./components/PerpsHeaderTitle', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsSimpleHeader: () =>
      ReactModule.createElement(View, { testID: 'simple-page-header' }),
  };
});

jest.mock('./components/PerpsSkeletonLoader', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsSkeletonLoader: () =>
      ReactModule.createElement(View, { testID: 'simple-content' }),
  };
});

jest.mock('./components/PerpsPopupGroup', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsPopupGroup: () =>
      ReactModule.createElement(View, { testID: 'simple-popup-group' }),
  };
});

jest.mock(
  '@/screens/PerpsPro/components/common/PerpsProKeyboardAccessory',
  () => ({ PerpsProKeyboardAccessory: () => null }),
);
jest.mock('./components/PerpsAccountCard', () => ({
  PerpsAccountCard: () => null,
}));
jest.mock('./components/PerpsMarketSection/PerpsMarketHomeList', () => ({
  PerpsMarketHomeList: () => null,
}));
jest.mock('./components/PerpsPositionSection', () => ({
  PerpsPositionSection: () => null,
}));
jest.mock('./components/PerpsLimitOrdersSection', () => ({
  PerpsLimitOrdersSection: () => null,
}));
jest.mock('./components/PerpsRegionAlert', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PERPS_REGION_ALERT_HEADER_SPACING: 8,
    PerpsRegionAlert: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'perps-region-alert',
      }),
  };
});

jest.mock('../PerpsShared/components/PerpsAnnouncementBanner', () => ({
  PerpsAnnouncement: () => null,
}));

jest.mock('./hooks/usePerpsPopupState', () => ({
  usePerpsPopupState: () => [{}, jest.fn()],
}));
jest.mock('./hooks/usePerpsDeposit', () => ({
  usePerpsDeposit: () => ({ handleDeposit: jest.fn() }),
}));
jest.mock('../PerpsMarketDetail/hooks/usePerpsPosition', () => ({
  usePerpsPosition: () => ({
    handleCloseAllPositions: jest.fn(),
    handleStableCoinOrder: jest.fn(),
  }),
}));

describe('PerpsSimpleScreen', () => {
  beforeEach(() => {
    mockHasPermission = true;
    mockIsLight = true;
  });

  it('owns Safe Area directly and places the shared page header before content', () => {
    const screen = render(
      <PerpsSimpleScreen isModeSwitching={false} onSwitchToPro={jest.fn()} />,
    );

    expect(
      screen.getByTestId('screen-container').props.accessibilityLabel,
    ).toBe('true:bg0');
    expect(
      screen.getByTestId('screen-container').props.bgImageSource,
    ).toBeUndefined();
    expect(screen.getByTestId('simple-page-header')).toBeOnTheScreen();
    expect(screen.getByTestId('simple-content')).toBeOnTheScreen();
    expect(screen.getByTestId('simple-popup-group')).toBeOnTheScreen();
  });

  it('keeps the dark page on a plain bg1 with no background image', () => {
    mockIsLight = false;

    const screen = render(
      <PerpsSimpleScreen isModeSwitching={false} onSwitchToPro={jest.fn()} />,
    );

    expect(
      screen.getByTestId('screen-container').props.accessibilityLabel,
    ).toBe('true:bg1');
    expect(
      screen.getByTestId('screen-container').props.bgImageSource,
    ).toBeUndefined();
    expect(
      screen.getByTestId('screen-container').props.bgImageHeight,
    ).toBeUndefined();
  });

  it('forwards the restricted alert layout without adding page state', () => {
    mockHasPermission = false;
    const onRegionAlertLayout = jest.fn();
    const screen = render(
      <PerpsSimpleScreen
        isModeSwitching={false}
        onRegionAlertLayout={onRegionAlertLayout}
        onSwitchToPro={jest.fn()}
      />,
    );
    const event = {
      nativeEvent: { layout: { height: 52, width: 361, x: 16, y: 56 } },
    };

    fireEvent(screen.getByTestId('perps-region-alert'), 'layout', event);

    expect(onRegionAlertLayout).toHaveBeenCalledWith(event);
    expect(screen.getByTestId('perps-region-alert').props.topSpacing).toBe(8);
    // The same side inset as the cards below it.
    expect(
      screen.getByTestId('perps-region-alert').props.horizontalMargin,
    ).toBe(12);
  });
});
