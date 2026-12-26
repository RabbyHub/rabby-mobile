import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { apisHomeTabIndex, HomeTabName } from '@/hooks/navigation';
import { RootNames } from '@/constant/layout';
import { trackHomeControlClick } from '../utils/homeEntryAnalytics';
import { TabsTopHeader } from './OverviewTopHeader';
import type { HomeRefreshProjection } from '@/store/homePortfolio/refresh';

type TickerProps = React.ComponentProps<
  typeof import('@/components/Animated/RefreshNudgedTickerText').default
>;

const mockTickerRender = jest.fn<void, [TickerProps]>();
const mockPillRender = jest.fn<void, [Record<string, unknown>]>();
let mockBalanceAvailability = 'ready';
let mockTotalBalance = 100;
let mockCurrency = 'USD';
let mockRefreshing = false;
let mockChangeRefreshing = false;
let mockCurveRefreshing = false;
let mockChangePercent = '';
let mockThemeColor = '#123456';
const mockNavigateDeprecated = jest.fn();
const mockDispatch = jest.fn();
const mockToggleUseAllAccountsOnScene = jest.fn();
const mockSwitchSceneCurrentAccount = jest.fn(() => Promise.resolve());
const mockPendingSpinnerRender = jest.fn<void, [{ size?: number }]>();
let mockPendingTxCount = 0;
const mockPendingListeners = new Set<() => void>();
const setMockPendingTxCount = (next: number) => {
  mockPendingTxCount = next;
  mockPendingListeners.forEach(listener => listener());
};
let mockEffectiveHome: {
  mode: 'all' | 'single';
  singleAccount: {
    address: string;
    type: string;
    brandName: string;
    aliasName?: string;
  } | null;
  canUseAllMode: boolean;
  isUsingAllMode: boolean;
} = {
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
};
let mockStoreAccounts = [
  {
    address: '0x1111111111111111111111111111111111111111',
    type: 'HD Key Tree',
    brandName: 'Mnemonic',
    aliasName: 'Wallet 1',
  },
  {
    address: '0x2222222222222222222222222222222222222222',
    type: 'Simple Key Pair',
    brandName: 'Private Key',
    aliasName: 'Wallet 2',
  },
];

let mockHasGlass = false;
let mockPullPercent = 0;
let mockLastPreserveOpacity: boolean | undefined;

jest.mock('@/components2024/GlassSurface', () => ({
  get hasGlass() {
    return mockHasGlass;
  },
}));
jest.mock('@/hooks/useAppLayout', () => ({
  ...jest.requireActual('@/hooks/useAppLayout'),
  useSafeSizes: () => ({ safeHeaderTop: 59 }),
}));

// Exercise the real parent responder handler. Native RNGH/RN bubbling and
// Fabric screen retention are separately verified on devices, not by Jest.
// Ticker assertions cover the caller's memoized prop boundary, not native
// Reanimated updates or render/commit performance.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  Extrapolate: { CLAMP: 'clamp' },
  interpolate: (value: number, input: number[], output: number[]) => {
    const [in0, in1] = input;
    const [out0, out1] = output;
    if (in0 === in1) {
      return out0;
    }
    const raw = (value - in0) / (in1 - in0);
    const t = Math.min(Math.max(raw, 0), 1);
    return out0 + t * (out1 - out0);
  },
  clamp: (value: number, lower: number, upper: number) =>
    Math.min(Math.max(value, lower), upper),
  useAnimatedStyle: (callback: () => object) => callback(),
  useSharedValue: (value: unknown) =>
    require('react').useRef({ value }).current,
  withTiming: (value: unknown) => value,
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
jest.mock(
  '@/assets2024/icons/home/eye-cc.svg',
  () =>
    function MockEyeIcon() {
      return null;
    },
);
jest.mock('@/assets2024/icons/home/eye-close-cc.svg', () => () => null);
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true }));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackAddress: 'StackAddress',
    AddressList: 'AddressList',
    StackTransaction: 'StackTransaction',
    History: 'History',
    MultiAddressHistory: 'MultiAddressHistory',
  },
}));
jest.mock('@react-navigation/native', () => ({
  StackActions: {
    push: (name: string, params?: unknown) => ({
      type: 'PUSH',
      payload: { name, params },
    }),
  },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  storeApiAccountsSwitcher: {
    toggleUseAllAccountsOnScene: (...args: unknown[]) =>
      mockToggleUseAllAccountsOnScene(...args),
  },
  switchSceneCurrentAccount: (...args: unknown[]) =>
    mockSwitchSceneCurrentAccount(...args),
}));
jest.mock('../hooks/history', () => ({
  useHomePendingTxCount: () =>
    require('react').useSyncExternalStore(
      (listener: () => void) => {
        mockPendingListeners.add(listener);
        return () => mockPendingListeners.delete(listener);
      },
      () => mockPendingTxCount,
      () => mockPendingTxCount,
    ),
}));
jest.mock('./HomePending', () => ({
  HomePendingSpinner: (props: { size?: number }) => {
    mockPendingSpinnerRender(props);
    const ReactModule = require('react');
    const { View } = require('react-native');
    return ReactModule.createElement(View, {
      testID: 'home-header-pending-spinner',
      size: props.size,
    });
  },
}));
jest.mock('@/components/AccountSwitcher/AccountHeaderPill', () => ({
  AccountHeaderPill: require('react').memo(function MockAccountHeaderPill(
    props: Record<string, unknown>,
  ) {
    mockPillRender(props);
    const ReactModule = require('react');
    const { TouchableOpacity } = require('react-native');
    return ReactModule.createElement(TouchableOpacity, {
      testID: props.testID,
      onPress: props.onPress,
    });
  }),
}));
jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (
    store: { getState: () => unknown },
    selector: (state: unknown) => unknown,
  ) => selector(store.getState()),
}));
jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    useStore: {
      getState: () => ({ accounts: mockStoreAccounts }),
    },
  },
}));
jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () => mockEffectiveHome,
  getHomeEffectiveAddressSnapshot: () => mockEffectiveHome,
}));
jest.mock('@/utils/account', () => ({
  filterMyAccounts: (accounts: typeof mockStoreAccounts) => accounts,
}));
const mockFormatSmallCurrencyValueParts = jest.fn(
  (
    value: number,
    { currency }: { currency: string; decimalOverMillion?: number },
  ) => ({ text: `${currency} ${value}` }),
);
jest.mock('@/utils/currency', () => ({
  formatSmallCurrencyValueParts: (
    value: number,
    options: { currency: string; decimalOverMillion?: number },
  ) => mockFormatSmallCurrencyValueParts(value, options),
}));
jest.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({ currency: mockCurrency }),
}));
jest.mock('../hooks/useHideBalance', () => ({
  useHideBalance: () => ['SHOW', jest.fn()],
}));
jest.mock('../hooks/useHomeDrawerAnimate', () => ({
  useHomeDrawerOpacityStyle: (options?: { preserveOpacity?: boolean }) => {
    mockLastPreserveOpacity = options?.preserveOpacity;
    return {
      opacityStyle: { opacity: options?.preserveOpacity ? 1 : 0 },
      pullPercent: { value: mockPullPercent },
    };
  },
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
  useRabbyAppNavigation: () => ({
    navigateDeprecated: mockNavigateDeprecated,
    dispatch: mockDispatch,
  }),
  HomeTabName: { overview: 'overview', token: 'token' },
}));
jest.mock('@/store/homePortfolio', () => ({
  isHomeProjectionWaitingForValue: () => false,
  useHomeBalanceProjection: () => ({
    balanceAvailability: mockBalanceAvailability,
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
  apisHomeTabIndex.svTabIndexDecimal.value = 0;
  mockTabIndex = 0;
  mockHasGlass = false;
  mockPullPercent = 0;
  mockLastPreserveOpacity = undefined;
  mockPendingTxCount = 0;
  mockBalanceAvailability = 'ready';
  mockTotalBalance = 100;
  mockCurrency = 'USD';
  mockRefreshing = false;
  mockChangeRefreshing = false;
  mockCurveRefreshing = false;
  mockChangePercent = '';
  mockThemeColor = '#123456';
  mockEffectiveHome = {
    mode: 'all',
    singleAccount: null,
    canUseAllMode: true,
    isUsingAllMode: true,
  };
  mockStoreAccounts = [
    {
      address: '0x1111111111111111111111111111111111111111',
      type: 'HD Key Tree',
      brandName: 'Mnemonic',
      aliasName: 'Wallet 1',
    },
    {
      address: '0x2222222222222222222222222222222222222222',
      type: 'Simple Key Pair',
      brandName: 'Private Key',
      aliasName: 'Wallet 2',
    },
  ];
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

it('keeps a single active header on NFT', () => {
  mockTabIndex = 3;
  setMockPendingTxCount(1);
  render(<TabsTopHeader />);
  expect(screen.getAllByTestId('home-header-account-pill')).toHaveLength(1);
  expect(screen.getAllByTestId('home-header-pending-entry')).toHaveLength(1);
  expect(screen.getAllByTestId('home-header-right-area')).toHaveLength(1);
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

  it('renders the navigate AccountHeaderPill across tabs and opens Wallets screen on press', () => {
    render(<TabsTopHeader />);
    const pill = screen.getByTestId('home-header-account-pill');
    expect(pill).toBeTruthy();
    expect(mockPillRender).toHaveBeenCalledTimes(1);
    expect(mockPillRender.mock.calls[0]?.[0]).toMatchObject({
      variant: 'navigate',
      glass: true,
      isAllAccounts: true,
      align: 'flex-end',
    });

    fireEvent.press(pill);
    expect(trackHomeControlClick).toHaveBeenCalledWith('wallet_selector');
    expect(mockNavigateDeprecated).toHaveBeenCalledWith(
      RootNames.StackAddress,
      {
        screen: RootNames.AddressList,
        params: {},
      },
    );
  });

  it('renders single account info on the header pill when Home is in single-address mode', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: mockStoreAccounts[0]!,
      canUseAllMode: true,
      isUsingAllMode: false,
    };

    render(<TabsTopHeader />);
    expect(mockPillRender.mock.calls[0]?.[0]).toMatchObject({
      variant: 'navigate',
      isAllAccounts: false,
      account: mockStoreAccounts[0],
    });
  });

  it('keeps AccountHeaderPill memoized across unrelated balance and refresh rerenders', () => {
    const { rerender } = render(<TabsTopHeader />);
    expect(mockPillRender).toHaveBeenCalledTimes(1);

    mockTotalBalance = 9999;
    mockRefreshing = true;
    mockChangePercent = '3.5%';
    rerender(<TabsTopHeader />);

    expect(mockPillRender).toHaveBeenCalledTimes(1);
  });

  it('clips leftBox, keeps rightArea shrink-free without 50/50 split, and truncates long header texts to single line', () => {
    mockChangePercent = '12.34%';
    render(<TabsTopHeader />);

    const leftBoxStyle = StyleSheet.flatten(
      screen.getByTestId('home-header-left-box').props.style,
    );
    expect(leftBoxStyle).toMatchObject({
      flex: 1,
      minWidth: 0,
      overflow: 'hidden',
    });

    const rightAreaStyle = StyleSheet.flatten(
      screen.getByTestId('home-header-right-area').props.style,
    );
    expect(rightAreaStyle.flexShrink).toBe(0);
    expect(rightAreaStyle.flex).toBeUndefined();

    const titleNode = screen.getByText(
      'page.nextComponent.multiAddressHome.totalBalance',
    );
    expect(titleNode.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(titleNode.props.style)).toMatchObject({
      flexShrink: 1,
      minWidth: 0,
    });

    const percentNode = screen.getByText('+12.34%');
    expect(percentNode.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(percentNode.props.style)).toMatchObject({
      flexShrink: 1,
      minWidth: 0,
    });

    // 中间空白占位点击可跳转到资产 Tab
    fireEvent.press(screen.getByTestId('home-header-empty-spacer'), {
      target: 303,
      currentTarget: 303,
    });
    expect(apisHomeTabIndex.setTabIndex).toHaveBeenCalledWith(1);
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

it('only changes the active Android digit template when digit positions move', () => {
  mockTabIndex = 1;
  const { rerender } = render(<TabsTopHeader />);
  const { value, digitTemplate } = mockTickerRender.mock.calls[0][0];
  expect(digitTemplate).toBe('    000');
  mockTotalBalance = 123;
  rerender(<TabsTopHeader />);
  expect(mockTickerRender).toHaveBeenCalledTimes(1);
  expect(value.value).toBe('USD 123');
  mockTotalBalance = 12.5;
  rerender(<TabsTopHeader />);
  expect(mockTickerRender.mock.lastCall?.[0].digitTemplate).toBe('    00 0');
  expect(mockTickerRender.mock.lastCall?.[0].value).toBe(value);
  expect(value.value).toBe('USD 12.5');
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

describe('Home header pending entry (tabs 2-4)', () => {
  it('shows 18px spinner only on asset tabs when pendingTxCount > 0 without rerendering AccountHeaderPill', () => {
    const { act } = require('@testing-library/react-native');
    mockPendingTxCount = 2;
    render(<TabsTopHeader />);

    // Tab 1（Overview）即使有 pending 也不展示入口
    expect(screen.queryByTestId('home-header-pending-entry')).toBeNull();
    expect(mockPillRender).toHaveBeenCalledTimes(1);

    // 切到 Tab 2（Assets）且有 pending：展示 18px 旋转弧，位于地址胶囊左侧、间距 12
    act(() => {
      apisHomeTabIndex.svTabIndexDecimal.value = 1;
      setMockTabIndex(1);
    });
    expect(screen.getByTestId('home-header-pending-entry')).toBeTruthy();
    expect(screen.getByTestId('home-header-pending-spinner').props.size).toBe(
      18,
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('home-header-right-area').props.style,
      ).gap,
    ).toBe(12);
    expect(mockPillRender).toHaveBeenCalledTimes(1);

    // pending 清零后立刻隐藏，且不触发 AccountHeaderPill 重绘
    act(() => {
      setMockPendingTxCount(0);
    });
    expect(screen.queryByTestId('home-header-pending-entry')).toBeNull();
    expect(mockPillRender).toHaveBeenCalledTimes(1);
  });

  it('opens MultiAddressHistory in All Wallets mode and single-address History in Single Address mode', async () => {
    const { act } = require('@testing-library/react-native');
    mockTabIndex = 1;
    apisHomeTabIndex.svTabIndexDecimal.value = 1;
    mockPendingTxCount = 1;

    const { rerender } = render(<TabsTopHeader />);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('home-header-pending-entry'));
    });
    expect(mockToggleUseAllAccountsOnScene).toHaveBeenCalledWith(
      'MultiHistory',
      true,
    );
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'PUSH',
      payload: {
        name: RootNames.StackTransaction,
        params: {
          screen: RootNames.MultiAddressHistory,
          params: {},
        },
      },
    });

    jest.clearAllMocks();
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: mockStoreAccounts[0]!,
      canUseAllMode: true,
      isUsingAllMode: false,
    };
    rerender(<TabsTopHeader />);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('home-header-pending-entry'));
    });
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'History',
      mockStoreAccounts[0],
    );
    expect(mockToggleUseAllAccountsOnScene).not.toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'PUSH',
      payload: {
        name: RootNames.StackTransaction,
        params: {
          screen: RootNames.History,
          params: {
            currentAddress: mockStoreAccounts[0]!.address.toLowerCase(),
          },
        },
      },
    });
  });

  it('prevents duplicate History pushes on rapid double tap in Single Address mode', async () => {
    const { act } = require('@testing-library/react-native');
    mockTabIndex = 1;
    apisHomeTabIndex.svTabIndexDecimal.value = 1;
    mockPendingTxCount = 1;
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: mockStoreAccounts[0]!,
      canUseAllMode: true,
      isUsingAllMode: false,
    };

    let resolveSwitch: (() => void) | null = null;
    mockSwitchSceneCurrentAccount.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveSwitch = resolve;
        }),
    );

    render(<TabsTopHeader />);
    const pendingBtn = screen.getByTestId('home-header-pending-entry');

    // 在切址异步未完成时连点两次，只允许推入一次 History
    fireEvent.press(pendingBtn);
    fireEvent.press(pendingBtn);

    await act(async () => {
      resolveSwitch?.();
      await Promise.resolve();
    });

    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('does not jump back to Token tab when tapping empty rightArea on DeFi or NFT tab', () => {
    mockTabIndex = 2;
    apisHomeTabIndex.svTabIndexDecimal.value = 2;
    render(<TabsTopHeader />);

    const rightArea = screen.getByTestId('home-header-right-area');
    fireEvent.press(rightArea, { target: rightArea, currentTarget: rightArea });
    expect(apisHomeTabIndex.setTabIndex).not.toHaveBeenCalled();

    apisHomeTabIndex.svTabIndexDecimal.value = 3;
    fireEvent.press(rightArea, { target: rightArea, currentTarget: rightArea });
    expect(apisHomeTabIndex.setTabIndex).not.toHaveBeenCalled();
  });

  it('keeps opacity 1 and translates offscreen on second floor when Liquid Glass is active', () => {
    const { HOME_TOP_HEADER_SIZES } = require('@/constant/home');

    mockHasGlass = true;
    mockPullPercent = -100;
    const glassTree = render(<TabsTopHeader />);
    const glassRootStyle = StyleSheet.flatten(
      (glassTree.toJSON() as { props?: { style?: unknown } })?.props?.style,
    );
    expect(mockLastPreserveOpacity).toBe(true);
    expect(glassRootStyle.opacity).toBe(1);
    expect(glassRootStyle.height).toBe(HOME_TOP_HEADER_SIZES.topHeaderHeight);
    expect(glassRootStyle.transform).toEqual([
      {
        translateY: -(HOME_TOP_HEADER_SIZES.topHeaderHeight + 59 + 16),
      },
    ]);

    glassTree.unmount();

    mockHasGlass = false;
    mockPullPercent = -100;
    const nonGlassTree = render(<TabsTopHeader />);
    const nonGlassRootStyle = StyleSheet.flatten(
      (nonGlassTree.toJSON() as { props?: { style?: unknown } })?.props?.style,
    );
    expect(mockLastPreserveOpacity).toBe(false);
    expect(nonGlassRootStyle.height).toBe(0);
    expect(nonGlassRootStyle.transform).toBeUndefined();
  });

  it('hides decimals for balances over 1 million in the second tab header', () => {
    mockFormatSmallCurrencyValueParts.mockClear();
    mockTotalBalance = 1_234_567.89;

    render(<TabsTopHeader />);

    expect(mockFormatSmallCurrencyValueParts).toHaveBeenCalledWith(
      1_234_567.89,
      expect.objectContaining({
        formatMillion: false,
        decimalOverMillion: 0,
      }),
    );
  });

  it('renders -- instead of $0 in the asset tab header when balance fetch fails', () => {
    mockBalanceAvailability = 'error';
    mockTotalBalance = 0;

    render(<TabsTopHeader />);

    expect(mockTickerRender.mock.lastCall?.[0].value.value).toBe('--');
    expect(screen.queryByTestId('header-loading')).toBeNull();
  });
});
