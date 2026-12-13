import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import { RootNames } from '@/constant/layout';
import TransactionNavigator from './TransactionNavigator';

type CapturedScreen = {
  name: string;
  options:
    | NativeStackHeaderProps['options']
    | ((context: {
        route: NativeStackHeaderProps['route'];
        navigation: NativeStackHeaderProps['navigation'];
      }) => NativeStackHeaderProps['options']);
};
const mockScreens = new Map<string, CapturedScreen>();

// Capture the real navigator's first screen configuration without mounting the
// business screen. This is a component/config contract, not a native-stack or
// iOS transition test: device coverage must still check the cold-entry arrow.
jest.mock('../Bridge/BridgeDetailScreen', () => ({
  BridgeDetailScreen: () => null,
}));
jest.mock('@/screens/Approvals/components/Headers/ApprovalsHeader', () => ({
  ApprovalsHeader: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'approvals-header',
    }),
}));
jest.mock('@/utils/CustomNativeStackNavigator', () => ({
  createCustomNativeStackNavigator: () => ({
    Navigator: ({ children }: React.PropsWithChildren) => children,
    Screen: (props: CapturedScreen) => {
      if (!mockScreens.has(props.name)) {
        mockScreens.set(props.name, props);
      }
      return null;
    },
  }),
}));

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
// The header now decides whether it is the top-most route from the navigator
// state (QA 1483). `useIsFocused()` still flips only after the transition, so
// this mock keeps focus "true" while the top-route key is controlled per test.
const mockNavigationState = { topRouteKey: '' };
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigationState: (selector: Function) =>
    selector({
      index: 0,
      routes: [{ key: mockNavigationState.topRouteKey }],
    }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: '3rdParty', init: () => undefined },
}));
jest.mock('@/core/native/utils', () => ({ IS_IOS: true, IS_ANDROID: false }));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: Function } = {}) => {
    const { ThemeColors, ThemeColors2024 } = require('@/constant/theme');
    const theme = {
      colors: ThemeColors.light,
      colors2024: ThemeColors2024.light,
      isLight: true,
    };
    return { ...theme, styles: getStyle?.(theme) || {} };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: Function) => getStyle,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/navigation', () => ({
  useStackScreenConfig: () => ({
    mergeScreenOptions: (...options: object[]) => Object.assign({}, ...options),
    mergeScreenOptions2024: (options: object[]) =>
      Object.assign({}, ...options),
  }),
  HeaderBackPressable: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'custom-header-back',
    }),
  HeaderBackButton: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'custom-header-back',
    }),
}));
jest.mock('@/components/AccountSwitcher/SceneAccountHeaderPill', () => ({
  SceneAccountHeaderPill: (props: {
    forScene: string;
    variant?: string;
    disableSwitch?: boolean;
  }) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'header-account-switcher',
    }),
}));
jest.mock('../Swap/components/Header', () => ({
  SwapHeader: (props: { isForMultipleAddress: boolean }) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'swap-header-actions',
    }),
}));
jest.mock('../Bridge/components/BridgeHeader', () => ({
  BridgeHeader: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'bridge-header-actions',
    }),
}));
jest.mock('@/devtools/regressionScenarios/react', () => ({
  withRegressionScenario: (component: unknown) => component,
}));

// Screen bodies and unrelated headers must not run effects to supply options.
jest.mock('../Send/Send', () => ({
  __esModule: true,
  default: Object.assign(() => null, { ForMultipleAddress: () => null }),
}));
jest.mock('../Send/SubScreens/SelectPolyScreen/HeaderRight', () => ({
  SendHeaderRight: () => null,
}));
jest.mock('../GasAccount/components/HeaderRight', () => ({
  GasAccountHeader: () => null,
}));
jest.mock('../SwapBridge', () => ({
  __esModule: true,
  default: Object.assign(() => null, { ForMultipleAddress: () => null }),
}));
jest.mock('../SendNFT/SendNFT', () => () => null);
jest.mock('../Transaction/HistoryDetailScreen', () => ({
  HistoryDetailScreen: () => null,
}));
jest.mock('../Transaction/HistoryLocalDetailScreen', () => ({
  HistoryLocalDetailScreen: () => null,
}));
jest.mock('../Transaction/components/HistoryDetailHeader', () => ({
  HistoryDetailHeader: () => null,
}));
jest.mock('../Approvals', () => () => null);
jest.mock('../Receive/Receive', () => () => null);
jest.mock('../Receive/components/ReceiveHeader', () => ({
  ReceiveHeader: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'receive-header',
    }),
}));
jest.mock('../ConvertDust', () => ({ ConvertDustScreen: () => null }));
jest.mock('../MemeCoin/home/MemeCoinHomeScreen', () => ({
  MemeCoinHomeScreen: () => null,
}));
jest.mock('../MemeCoin/buy/MemeCoinBuyScreen', () => ({
  MemeCoinBuyScreen: () => null,
}));
jest.mock('../MemeCoin/execute/MemeCoinExecuteScreen', () => ({
  MemeCoinExecuteScreen: () => null,
}));
jest.mock('../MemeCoin/components/MemeCoinHeader', () => ({
  MemeCoinHeader: () => null,
}));
jest.mock('../GasAccount', () => ({ GasAccountScreen: () => null }));
jest.mock('../Transaction/MultiAddressHistory', () => ({
  __esModule: true,
  default: Object.assign(() => null, { ForSingleAddress: () => null }),
}));
jest.mock('../Transaction/components/HistoryListHeader', () => ({
  HistoryListHeader: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      ...props,
      testID: 'history-list-header',
    }),
}));
jest.mock('../GnosisQueue', () => ({ GnosisQueueScreen: () => null }));
jest.mock('../BatchRevoke/BatchRevoke', () => ({
  BatchRevokeScreen: () => null,
}));
jest.mock('../Perps/index', () => ({ PerpsOriginScreen: () => null }));
jest.mock('../PerpsMarketDetail', () => ({
  PerpsMarketDetailScreen: () => null,
}));
jest.mock('../PerpsMarketDetail/components/PerpsMarketDetailHeader', () => ({
  PerpsMarketDetailHeader: () => null,
}));
jest.mock('../PerpsHistory', () => ({ PerpsHistoryScreen: () => null }));
jest.mock('../PerpsProHistory', () => ({ PerpsProHistoryScreen: () => null }));
jest.mock('../PerpsProHistory/components/PerpsProHistoryHeader', () => ({
  PerpsProHistoryHeader: () => null,
}));
jest.mock('../PerpsSearch', () => ({ PerpsSearchScreen: () => null }));
jest.mock('../Lending/components/LendingHistory', () => () => null);
jest.mock('../Lending', () => () => null);
jest.mock('../Lending/components/Header', () => ({
  LendingHistoryHeader: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'lending-history',
    }),
}));
jest.mock('@/assets2024/icons/lending/IconAAVE.svg', () => () => null);

function getInitialHeader(
  name:
    | typeof RootNames.SwapBridge
    | typeof RootNames.MultiSwapBridge
    | typeof RootNames.Lending,
  activeTab?: 'swap' | 'bridge',
) {
  render(<TransactionNavigator />);
  const descriptor = mockScreens.get(name);
  expect(descriptor).toBeDefined();
  const navigation = {
    setParams: jest.fn(),
    isFocused: () => true,
    addListener: () => () => {},
  } as unknown as NativeStackHeaderProps['navigation'];
  const route = {
    key: `${name}-cold-entry`,
    name,
    params: activeTab ? { activeTab } : undefined,
  };
  mockNavigationState.topRouteKey = route.key;
  const options =
    typeof descriptor!.options === 'function'
      ? descriptor!.options({ route, navigation })
      : descriptor!.options;

  // A later screen effect cannot rescue the first descriptor in this test.
  expect(options.header).toEqual(expect.any(Function));
  const element = options.header!({ route, navigation, options });
  return { element, navigation };
}

describe('SwapBridge initial route header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  it.each([
    [RootNames.SwapBridge, false],
    [RootNames.MultiSwapBridge, true],
  ] as const)(
    '%s has the complete Swap header before its screen mounts',
    (name, multi) => {
      const { element, navigation } = getInitialHeader(name);
      const screen = render(<>{element}</>);

      expect(screen.getAllByTestId('custom-header-back')).toHaveLength(1);
      expect(screen.getByText('Swap')).toBeTruthy();
      expect(screen.getByText('Bridge')).toBeTruthy();
      const accountPill = screen.getByTestId('header-account-switcher');
      expect(accountPill.props.forScene).toBe('MakeTransactionAbout');
      expect(accountPill.props.variant).toBe('compact');
      expect(
        screen.getByTestId('swap-header-actions').props.isForMultipleAddress,
      ).toBe(multi);
      expect(screen.queryByTestId('bridge-header-actions')).toBeNull();

      fireEvent.press(screen.getByText('Bridge'));
      expect(navigation.setParams).toHaveBeenCalledWith({
        activeTab: 'bridge',
      });
    },
  );

  it.each([RootNames.SwapBridge, RootNames.MultiSwapBridge] as const)(
    '%s honors an initial Bridge route without an intermediate Swap header',
    name => {
      const { element, navigation } = getInitialHeader(name, 'bridge');
      const screen = render(<>{element}</>);

      expect(screen.getAllByTestId('custom-header-back')).toHaveLength(1);
      expect(screen.getByTestId('bridge-header-actions')).toBeTruthy();
      expect(screen.queryByTestId('swap-header-actions')).toBeNull();
      fireEvent.press(screen.getByText('Swap'));
      expect(navigation.setParams).toHaveBeenCalledWith({ activeTab: 'swap' });
    },
  );

  // Swap-again can leave an older SwapBridge route mounted under a newer one.
  // Only the top-most route may host the shared account/history cluster, and
  // that must be decided from navigator state rather than the focus event
  // (which only fires after the transition ends - QA 1483).
  it.each([RootNames.SwapBridge, RootNames.MultiSwapBridge] as const)(
    '%s hides the shared account/history cluster when a later route is on top',
    name => {
      const { element } = getInitialHeader(name);
      mockNavigationState.topRouteKey = 'later-swap-again-route';
      const screen = render(<>{element}</>);

      expect(screen.getAllByTestId('custom-header-back')).toHaveLength(1);
      expect(screen.queryByTestId('header-account-switcher')).toBeNull();
      expect(screen.queryByTestId('swap-header-actions')).toBeNull();
      expect(screen.queryByTestId('bridge-header-actions')).toBeNull();
    },
  );
});

describe('Lending initial route header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  it('has the complete Aave header before the Lending screen mounts', () => {
    const { element } = getInitialHeader(RootNames.Lending);
    const screen = render(<>{element}</>);

    expect(screen.getByText('Aave')).toBeTruthy();
    expect(screen.queryByText('Lending')).toBeNull();
    expect(screen.getAllByTestId('custom-header-back')).toHaveLength(1);
    const accountPill = screen.getByTestId('header-account-switcher');
    expect(accountPill.props.forScene).toBe('Lending');
    expect(accountPill.props.variant).toBe('compact');
    expect(screen.getByTestId('lending-history')).toBeTruthy();
  });
});

describe('ConvertDust initial route header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  // 验证 ConvertDust 头部渲染紧凑地址胶囊，并正确透传 disableAccountSwitch
  it.each([
    [undefined, false],
    [{ disableAccountSwitch: true }, true],
  ] as const)(
    'renders compact SceneAccountHeaderPill for MakeTransactionAbout (params=%p)',
    (params, expectedDisableSwitch) => {
      render(<TransactionNavigator />);
      const descriptor = mockScreens.get(RootNames.ConvertDust);
      expect(descriptor).toBeDefined();
      const navigation = {
        setParams: jest.fn(),
        canGoBack: () => true,
        isFocused: () => true,
        addListener: () => () => {},
      } as unknown as NativeStackHeaderProps['navigation'];
      const route = {
        key: 'convert-dust-cold-entry',
        name: RootNames.ConvertDust,
        params,
      } as unknown as NativeStackHeaderProps['route'];
      const options =
        typeof descriptor?.options === 'function'
          ? descriptor.options({ route, navigation })
          : descriptor?.options;

      expect(typeof options?.header).toBe('function');
      const screen = render(
        <>{options?.header?.({ route, navigation, options })}</>,
      );

      expect(screen.getAllByTestId('custom-header-back')).toHaveLength(1);
      expect(screen.getByText('page.convertDust.title')).toBeTruthy();
      const accountPill = screen.getByTestId('header-account-switcher');
      expect(accountPill.props.forScene).toBe('MakeTransactionAbout');
      expect(accountPill.props.variant).toBe('compact');
      expect(accountPill.props.disableSwitch).toBe(expectedDisableSwitch);
    },
  );
});

describe('History routes initial header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  function getRouteHeader(name: string, params?: Record<string, unknown>) {
    render(<TransactionNavigator />);
    const descriptor = mockScreens.get(name);
    expect(descriptor).toBeDefined();
    const navigation = {
      setParams: jest.fn(),
      canGoBack: () => true,
      isFocused: () => true,
      addListener: () => () => {},
    } as unknown as NativeStackHeaderProps['navigation'];
    const route = {
      key: `${name}-cold-entry`,
      name,
      params,
    } as unknown as NativeStackHeaderProps['route'];
    const options =
      typeof descriptor!.options === 'function'
        ? descriptor!.options({ route, navigation })
        : descriptor!.options;

    // The header must exist in the route descriptor, not in a later effect.
    expect(options.header).toEqual(expect.any(Function));
    return {
      element: options.header!({ route, navigation, options }),
      navigation,
    };
  }

  it('declares the multi-address list header props on the route', () => {
    const { element, navigation } = getRouteHeader(
      RootNames.MultiAddressHistory,
      {
        isInTokenDetail: true,
        tokenItem: { symbol: 'ETH' },
        headerIsSupportAccount: true,
        isShowAll: false,
      },
    );
    const screen = render(<>{element}</>);

    const header = screen.getByTestId('history-list-header');
    expect(header.props.isForMultipleAddress).toBe(true);
    expect(header.props.isInTokenDetail).toBe(true);
    expect(header.props.tokenItem.symbol).toBe('ETH');
    expect(header.props.headerIsSupportAccount).toBe(true);
    expect(header.props.isShowAll).toBe(false);

    header.props.onChangeShowAll(true);
    expect(navigation.setParams).toHaveBeenCalledWith({ isShowAll: true });
  });

  it('keeps the single-address list on its own scene without a filter', () => {
    const { element } = getRouteHeader(RootNames.History, {
      isForMultipleAddress: false,
    });
    const screen = render(<>{element}</>);

    const header = screen.getByTestId('history-list-header');
    expect(header.props.isForMultipleAddress).toBe(false);
    expect(header.props.headerIsSupportAccount).toBeUndefined();
  });

  it('passes headerIsSupportAccount=false when the screen disables the filter', () => {
    const { element } = getRouteHeader(RootNames.MultiAddressHistory, {
      headerIsSupportAccount: false,
    });
    const screen = render(<>{element}</>);

    expect(
      screen.getByTestId('history-list-header').props.headerIsSupportAccount,
    ).toBe(false);
  });
});

describe('Gnosis queue route header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  it('declares a rendered title component instead of a bare string', () => {
    render(<TransactionNavigator />);
    const descriptor = mockScreens.get(RootNames.GnosisTransactionQueue);
    expect(descriptor).toBeDefined();
    const navigation = {
      setParams: jest.fn(),
      canGoBack: () => true,
      isFocused: () => true,
      addListener: () => () => {},
    } as unknown as NativeStackHeaderProps['navigation'];
    const route = {
      key: 'gnosis-queue-cold-entry',
      name: RootNames.GnosisTransactionQueue,
      params: { headerTotal: 3 },
    } as unknown as NativeStackHeaderProps['route'];
    const options =
      typeof descriptor!.options === 'function'
        ? descriptor!.options({ route, navigation })
        : descriptor!.options;

    // The previous implementation returned a bare string renderer, which
    // native-stack inserts into the center view without a Text wrapper.
    expect(typeof options.header).toBe('function');
    const screen = render(
      <>{options.header!({ route, navigation, options })}</>,
    );
    expect(screen.getByText('page.safeQueue.title')).toBeTruthy();
  });
});

describe('Receive route initial header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  it('declares route-level ReceiveHeader wired to route params for eye toggle and account switch', () => {
    render(<TransactionNavigator />);
    const descriptor = mockScreens.get(RootNames.Receive);
    expect(descriptor).toBeDefined();
    const navigation = {
      setParams: jest.fn(),
      canGoBack: () => true,
      isFocused: () => true,
      addListener: () => () => {},
    } as unknown as NativeStackHeaderProps['navigation'];
    const initialAccount = {
      address: '0x1111111111111111111111111111111111111111',
      type: 'Simple Key Pair',
      brandName: 'Private Key',
    };
    const nextAccount = {
      address: '0x2222222222222222222222222222222222222222',
      type: 'HD Key Tree',
      brandName: 'Seed Phrase',
    };
    const route = {
      key: 'receive-cold-entry',
      name: RootNames.Receive,
      params: { account: initialAccount },
    } as unknown as NativeStackHeaderProps['route'];
    const options =
      typeof descriptor!.options === 'function'
        ? descriptor!.options({ route, navigation })
        : descriptor!.options;

    expect(typeof options.header).toBe('function');
    expect(options.headerBackVisible).toBe(false);
    expect(options.headerLeft?.({ canGoBack: true })).toBeNull();
    expect((options as any).unstable_headerLeftItems?.()).toEqual([]);

    const screen = render(
      <>{options.header!({ route, navigation, options })}</>,
    );
    const header = screen.getByTestId('receive-header');
    expect(header.props.account).toEqual(initialAccount);
    expect(header.props.showName).toBe(true);

    header.props.onToggleShowName();
    expect(navigation.setParams).toHaveBeenCalledWith({ showName: false });

    header.props.onSelectAccount(nextAccount);
    expect(navigation.setParams).toHaveBeenCalledWith({ account: nextAccount });
  });
});

describe('Approvals route initial header', () => {
  beforeEach(() => {
    mockScreens.clear();
  });

  it('declares route-level ApprovalsHeader wired to route params for account switch', () => {
    render(<TransactionNavigator />);
    const descriptor = mockScreens.get(RootNames.Approvals);
    expect(descriptor).toBeDefined();
    const navigation = {
      setParams: jest.fn(),
      canGoBack: () => true,
      isFocused: () => true,
      addListener: () => () => {},
    } as unknown as NativeStackHeaderProps['navigation'];
    const initialAccount = {
      address: '0x1111111111111111111111111111111111111111',
      type: 'Simple Key Pair',
      brandName: 'Private Key',
    };
    const nextAccount = {
      address: '0x2222222222222222222222222222222222222222',
      type: 'HD Key Tree',
      brandName: 'Seed Phrase',
    };
    const route = {
      key: 'approvals-cold-entry',
      name: RootNames.Approvals,
      params: { account: initialAccount },
    } as unknown as NativeStackHeaderProps['route'];
    const options =
      typeof descriptor!.options === 'function'
        ? descriptor!.options({ route, navigation })
        : descriptor!.options;

    expect(typeof options.header).toBe('function');
    expect(options.headerBackVisible).toBe(false);
    expect(options.headerLeft?.({ canGoBack: true })).toBeNull();
    expect((options as any).unstable_headerLeftItems?.()).toEqual([]);

    const screen = render(
      <>{options.header!({ route, navigation, options })}</>,
    );
    const header = screen.getByTestId('approvals-header');
    expect(header.props.account).toEqual(initialAccount);

    header.props.onSelectAccount(nextAccount);
    expect(navigation.setParams).toHaveBeenCalledWith({ account: nextAccount });
  });
});
