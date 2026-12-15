import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { apisHomeTabIndex, HomeTabName } from '@/hooks/navigation';
import { E2E_ID } from '@/constant/e2e';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';
import { TabsTopHeader } from './OverviewTopHeader';
import type { HomeRefreshProjection } from '@/store/homePortfolio/refresh';

type TickerProps = React.ComponentProps<
  typeof import('@/components/Animated/RefreshNudgedTickerText').default
>;

const mockTickerRender = jest.fn<void, [TickerProps]>();
let mockTotalBalance = 100;
let mockCurrency = 'USD';
let mockRefreshing = false;
let mockChangeRefreshing = false;
let mockCurveRefreshing = false;
let mockChangePercent = '';
let mockThemeColor = '#123456';
let mockFeedbackPress: (() => void) | undefined;
const mockAddPresses: Array<(() => void) | undefined> = [];
const mockNavigateDeprecated = jest.fn();

// Exercise the real parent responder handler. Native RNGH/RN bubbling and
// Fabric screen retention are separately verified on devices, not by Jest.
// Ticker assertions cover the caller's memoized prop boundary, not native
// Reanimated updates or render/commit performance.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  Extrapolate: { CLAMP: 'clamp' },
  interpolate: () => 0,
  clamp: (value: number, lower: number, upper: number) =>
    Math.min(Math.max(value, lower), upper),
  useAnimatedStyle: (callback: () => object) => callback(),
  useSharedValue: (value: unknown) =>
    require('react').useRef({ value }).current,
  // `@/utils/styles` -> `@/core/dimensions` -> `@/hooks/useAppLayout` builds
  // its layout mutables at module scope.
  makeMutable: (value: unknown) => ({ value }),
}));
jest.mock('react-native-gesture-handler', () => ({
  TouchableOpacity: require('react-native').TouchableOpacity,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/assets2024/icons/common/IconSetting.svg', () => () => null);
jest.mock(
  '@/assets2024/icons/home/eye-cc.svg',
  () =>
    function MockEyeIcon() {
      return null;
    },
);
jest.mock('@/assets2024/icons/home/eye-close-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/perps/icon-switch-mode.svg', () => () => null);
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true }));
jest.mock('@/components/AppStatusBar', () => ({
  useSafeSetNavigationOptions: () => ({
    navigation: { navigateDeprecated: mockNavigateDeprecated },
  }),
}));
jest.mock('@/constant/layout', () => ({ RootNames: {} }));
jest.mock('@/hooks/version', () => ({
  useUpgradeInfo: () => ({ remoteVersion: { couldUpgrade: false } }),
}));
jest.mock('@/utils/currency', () => ({
  formatSmallCurrencyValueParts: (
    value: number,
    { currency }: { currency: string },
  ) => ({ text: `${currency} ${value}` }),
}));
jest.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({ currency: mockCurrency }),
}));
jest.mock('../hooks/useHideBalance', () => ({
  useHideBalance: () => ['SHOW', jest.fn()],
}));
jest.mock('../hooks/useHomeDrawerAnimate', () => ({
  useHomeDrawerOpacityStyle: () => ({
    opacityStyle: {},
    pullPercent: { value: 0 },
  }),
}));
jest.mock('@/hooks/reanimated', () => ({
  useValueFromSharedValue: (value: { value: unknown }) => value.value,
}));
let mockTabIndex = 0;
const mockIsHomeAssetTab = () =>
  require('../utils/homePager').getHomeBottomBarSlot(mockTabIndex, 4) === 1;
const mockTabIndexListeners = new Set<() => void>();
const setMockTabIndex = (nextTabIndex: number) => {
  mockTabIndex = nextTabIndex;
  mockTabIndexListeners.forEach(listener => listener());
};
jest.mock('@/hooks/navigation', () => ({
  apisHomeTabIndex: {
    svTabName: { value: 'overview' },
    svTabIndexDecimal: { value: 0 },
    setTabIndex: jest.fn(),
  },
  useIsHomeAssetTab: () =>
    require('react').useSyncExternalStore(
      (listener: () => void) => {
        mockTabIndexListeners.add(listener);
        return () => mockTabIndexListeners.delete(listener);
      },
      mockIsHomeAssetTab,
      mockIsHomeAssetTab,
    ),
  HomeTabName: { overview: 'overview', token: 'token' },
}));
jest.mock('@/store/tokens', () => ({
  __esModule: true,
  default: (selector: (state: object) => unknown) =>
    selector({ tokenDisplayMode: 'byAddress', setTokenDisplayMode: jest.fn() }),
}));
jest.mock('@/store/homePortfolio', () => ({
  isHomeProjectionWaitingForValue: () => false,
  useHomeBalanceProjection: () => ({
    balanceAvailability: 'ready',
    totalBalance: mockTotalBalance,
  }),
  useHome24hProjection: () => ({
    changeAvailability: 'ready',
    changeData: { changePercent: mockChangePercent, isLoss: false },
    changeActivity: { isActive: false },
  }),
  useHomeRefreshProjection: (
    select: (state: Partial<HomeRefreshProjection>) => unknown,
  ) =>
    select({
      isBalanceFetchingRemote: mockRefreshing,
      is24hChangeFetchingRemote: mockChangeRefreshing,
      isCurveFetchingRemote: mockCurveRefreshing,
      isAnyRemoteRefreshing:
        mockRefreshing || mockChangeRefreshing || mockCurveRefreshing,
    }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: any) => {
    // The real theme owner preserves styles until its theme/inset inputs change.
    return require('react').useMemo(() => {
      const color = mockThemeColor;
      const colors2024 = new Proxy({}, { get: () => color });
      return {
        colors2024,
        styles: getStyle.getStyles({ colors2024, classicalColors: colors2024 }),
      };
    }, [getStyle, mockThemeColor]);
  },
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/WebView/LocalWebView/LocalWebView', () => ({
  LocalWebView: () => null,
}));
jest.mock(
  '@/components2024/RotateLoadingCircle',
  () => () =>
    require('react').createElement(require('react-native').View, {
      testID: 'header-loading',
    }),
);
jest.mock('@/components/Animated/RefreshNudgedTickerText', () => ({
  __esModule: true,
  default: require('react').memo(function MockRefreshTicker(
    props: TickerProps,
  ) {
    mockTickerRender(props);
    return require('react').createElement(require('react-native').View, {
      testID: 'header-ticker',
    });
  }),
}));
jest.mock('../MultiHeaderRightHistory', () => ({
  MultiHeaderRightHistory: () => null,
}));
jest.mock('@/components/Screenshot/FeedbackHistory/HeaderEntry', () => ({
  FeedbackHistoryHeaderEntry: ({ onPress }: { onPress?: () => void }) => {
    mockFeedbackPress = onPress;
    return null;
  },
}));
jest.mock('@/screens/Address/AddressListScreenButton', () => ({
  AddressListScreenButton: ({ onPress }: { onPress?: () => void }) => {
    mockAddPresses.push(onPress);
    return null;
  },
}));
jest.mock('../utils/homeEntryAnalytics', () => ({
  trackHomeControlClick: jest.fn(),
}));

function getHeaderArea() {
  return screen.UNSAFE_root.find(
    node =>
      typeof node.props.onPress === 'function' &&
      StyleSheet.flatten(node.props.style)?.justifyContent === 'flex-end',
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  apisHomeTabIndex.svTabName.value = HomeTabName.overview;
  mockTabIndex = 0;
  mockTotalBalance = 100;
  mockCurrency = 'USD';
  mockRefreshing = false;
  mockChangeRefreshing = false;
  mockCurveRefreshing = false;
  mockChangePercent = '';
  mockThemeColor = '#123456';
  mockFeedbackPress = undefined;
  mockAddPresses.length = 0;
});

it('pauses the asset ticker on Ongoing and resumes it on NFT', () => {
  mockTabIndex = 3;
  render(<TabsTopHeader />);
  expect(mockTickerRender.mock.lastCall?.[0].active).toBe(true);
  act(() => setMockTabIndex(4));
  expect(mockTickerRender.mock.lastCall?.[0].active).toBe(false);
  act(() => setMockTabIndex(3));
  expect(mockTickerRender.mock.lastCall?.[0].active).toBe(true);
});

it('does not duplicate settings identifiers in the NFT header copy', () => {
  render(<TabsTopHeader isCopy />);
  expect(screen.queryByTestId(E2E_ID.home.settingsButton)).toBeNull();
  expect(screen.queryByTestId(E2E_ID.home.settingsButtonAssets)).toBeNull();
});

describe('Home header clicks', () => {
  it('reports the balance visibility after a tap on the eye', () => {
    render(<TabsTopHeader />);
    const MockEyeIcon = jest.requireMock(
      '@/assets2024/icons/home/eye-cc.svg',
    ) as React.FC;
    let eyeButton = screen.UNSAFE_getByType(MockEyeIcon).parent;
    while (eyeButton && typeof eyeButton.props.onPress !== 'function') {
      eyeButton = eyeButton.parent;
    }
    eyeButton!.props.onPress({ stopPropagation: jest.fn() });
    // The balance was shown, so the tap hides it.
    expect(trackHomeControlClick).toHaveBeenCalledWith('balance_visibility', {
      balance_visibility_after: 'hidden',
    });
  });

  // Only the form of the current pager page takes taps. Both settings entries
  // open Settings; only the overview's is reported.
  it.each([
    [E2E_ID.home.settingsButton, 0, true],
    [E2E_ID.home.settingsButtonAssets, 2, false],
  ])(
    'opens Settings from %s on page %s; reported: %s',
    (testID, pagerIndex, reported) => {
      apisHomeTabIndex.svTabIndexDecimal.value = pagerIndex;
      try {
        render(<TabsTopHeader />);
        fireEvent.press(screen.getByTestId(testID), {
          stopPropagation: jest.fn(),
        });
        expect(mockNavigateDeprecated).toHaveBeenCalledTimes(1);
        expect(jest.mocked(trackHomeControlClick).mock.calls).toEqual(
          reported ? [['header_settings']] : [],
        );
      } finally {
        apisHomeTabIndex.svTabIndexDecimal.value = 0;
      }
    },
  );

  it('reports Feedback and the overview Add, not the asset tabs Add', () => {
    render(<TabsTopHeader />);
    mockFeedbackPress?.();
    expect(trackHomeControlClick).toHaveBeenLastCalledWith('header_feedback');
    // One Add button per right-hand form, in order: the overview, then the
    // asset tabs, which reports nothing.
    const [overviewAdd, assetsAdd] = mockAddPresses;
    expect(assetsAdd).toBeUndefined();
    overviewAdd?.();
    expect(trackHomeControlClick).toHaveBeenLastCalledWith('header_add');
  });
});

it('does not switch Home to assets when a nested button press bubbles', () => {
  render(<TabsTopHeader />);
  const header = getHeaderArea();
  expect(header).toBeDefined();
  header.props.onPress({ target: 202, currentTarget: 101 });
  expect(apisHomeTabIndex.setTabIndex).not.toHaveBeenCalled();
});

it('still switches to assets when the empty header area itself is pressed', () => {
  render(<TabsTopHeader />);
  getHeaderArea().props.onPress({ target: 101, currentTarget: 101 });
  expect(apisHomeTabIndex.setTabIndex).toHaveBeenCalledTimes(1);
  expect(apisHomeTabIndex.setTabIndex).toHaveBeenCalledWith(1);
});

it('keeps the right-hand form slots box-none so the empty header still switches tabs', () => {
  render(<TabsTopHeader />);
  const rightSlots = screen.UNSAFE_root.findAll(node => {
    const style = StyleSheet.flatten(node.props.style);
    return (
      style?.justifyContent === 'flex-end' && style?.pointerEvents !== undefined
    );
  });
  // overview / token / defi+nft forms all stretch across the right-hand row.
  expect(rightSlots.length).toBeGreaterThanOrEqual(3);
  const pointerEvents = rightSlots.map(
    slot => StyleSheet.flatten(slot.props.style)?.pointerEvents,
  );
  // The settled overview form must let empty taps through. `auto` here would
  // swallow every tap between the title and the icons, so the Pressable below
  // could never switch to the Token tab (QA 1396).
  expect(pointerEvents).toContain('box-none');
  expect(pointerEvents).not.toContain('auto');
});

it('shows balance and 24h refresh activity independently of curve loading', () => {
  mockCurveRefreshing = true;
  const { rerender } = render(<TabsTopHeader />);
  expect(screen.queryAllByTestId('header-loading')).toHaveLength(0);

  mockRefreshing = true;
  rerender(<TabsTopHeader />);
  expect(screen.queryAllByTestId('header-loading').length).toBeGreaterThan(0);

  mockRefreshing = false;
  mockChangeRefreshing = true;
  rerender(<TabsTopHeader />);
  expect(screen.queryAllByTestId('header-loading').length).toBeGreaterThan(0);

  mockChangeRefreshing = false;
  rerender(<TabsTopHeader />);
  expect(screen.queryAllByTestId('header-loading')).toHaveLength(0);
});

it('does not rerender the ticker for unrelated refresh and change updates', () => {
  const { rerender } = render(<TabsTopHeader />);
  const ticker = screen.getByTestId('header-ticker');
  const initialProps = mockTickerRender.mock.calls[0][0];
  expect(initialProps.fontSizeByLength).toEqual({
    maxFontSize: 18,
    minFontSize: 18,
    threshold: 16,
  });

  mockRefreshing = true;
  mockChangePercent = '1.2%';
  rerender(<TabsTopHeader />);
  expect(screen.getByText('+1.2%')).toBeTruthy();

  mockRefreshing = false;
  mockChangePercent = '2.4%';
  rerender(<TabsTopHeader />);
  expect(screen.getByText('+2.4%')).toBeTruthy();
  expect(screen.getByTestId('header-ticker')).toBe(ticker);
  expect(mockTickerRender).toHaveBeenCalledTimes(1);
});

it('keeps balance and currency live through the same shared value', () => {
  const { rerender } = render(<TabsTopHeader />);
  const initialProps = mockTickerRender.mock.calls[0][0];
  const value = initialProps.value as { value: string };
  expect(value.value).toBe('USD 100');

  mockTotalBalance = 9876.54;
  rerender(<TabsTopHeader />);
  expect(value.value).toBe('USD 9876.54');

  mockCurrency = 'EUR';
  rerender(<TabsTopHeader />);
  expect(value.value).toBe('EUR 9876.54');

  mockTotalBalance = 0;
  rerender(<TabsTopHeader />);
  expect(value.value).toBe('EUR 0');
  expect(mockTickerRender).toHaveBeenCalledTimes(1);
});

it('updates the ticker style when the theme changes without replacing its value', () => {
  const { rerender } = render(<TabsTopHeader />);
  const initialProps = mockTickerRender.mock.calls[0][0];

  mockThemeColor = '#abcdef';
  rerender(<TabsTopHeader />);

  expect(mockTickerRender).toHaveBeenCalledTimes(2);
  const nextProps = mockTickerRender.mock.calls[1][0];
  expect(nextProps.value).toBe(initialProps.value);
  expect(nextProps.fontSizeByLength).toBe(initialProps.fontSizeByLength);
  expect(nextProps.style).not.toBe(initialProps.style);
  expect(StyleSheet.flatten(nextProps.style)?.color).toBe('#abcdef');
});

it('pauses the header ticker on overview, disables width animation, and toggles active only at the asset boundary', () => {
  const { act } = require('@testing-library/react-native');
  render(<TabsTopHeader />);
  const ticker = screen.getByTestId('header-ticker');
  expect(mockTickerRender).toHaveBeenCalledTimes(1);
  expect(mockTickerRender.mock.calls[0]?.[0].active).toBe(false);
  expect(mockTickerRender.mock.calls[0]?.[0].animateWidth).toBe(false);

  act(() => {
    setMockTabIndex(1);
  });
  expect(mockTickerRender).toHaveBeenCalledTimes(2);
  expect(mockTickerRender.mock.calls[1]?.[0].active).toBe(true);
  expect(screen.getByTestId('header-ticker')).toBe(ticker);

  // Moving between asset tabs keeps the boolean active state unchanged (zero rerender).
  act(() => {
    setMockTabIndex(2);
  });
  expect(mockTickerRender).toHaveBeenCalledTimes(2);

  act(() => {
    setMockTabIndex(0);
  });
  expect(mockTickerRender).toHaveBeenCalledTimes(3);
  expect(mockTickerRender.mock.calls[2]?.[0].active).toBe(false);
});
