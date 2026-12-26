import React from 'react';
import {
  InteractionManager,
  Keyboard,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import { RootNames, ScreenLayouts } from '@/constant/layout';

const mockSetNavigationOptions = jest.fn();
const mockRegressionActions = new Map<string, () => Promise<void>>();
const mockSceneMounts = { swap: 0, bridge: 0 };
const mockAccountModalRender = jest.fn();
const mockAccountPillRender = jest.fn();
const mockTokenPopupRender = jest.fn();
const mockCommittedScenes = new Map<string, boolean>();
let mockServiceReady = true;
let mockProbeAllPagerKeys = false;

// Route-scoped navigation boundary for component contracts. Native-stack's
// provider placement and the actual iOS transition still need device coverage.
jest.mock('@react-navigation/native', () => {
  const ReactModule = require('react');
  const Context = ReactModule.createContext(undefined);
  return {
    NavigationContext: Context,
    useRoute: () => ReactModule.useContext(Context).route,
    useNavigation: () => ReactModule.useContext(Context).navigation,
    useIsFocused: () => ReactModule.useContext(Context).focused,
    // The header now decides whether it is the top-most route from navigator
    // state instead of the focus event (QA 1483). In this harness the focused
    // route is the top-most one, which keeps both existing expectations:
    // only the focused route hosts the shared account/history cluster.
    useNavigationState: (selector: Function) => {
      const context = ReactModule.useContext(Context);
      return selector(
        context.focused
          ? {
              index: 1,
              routes: [{ key: 'background-route' }, { key: context.route.key }],
            }
          : { index: 0, routes: [{ key: 'background-route' }] },
      );
    },
  };
});
let mockSafeAreaInsets = { top: 47, bottom: 34, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockSafeAreaInsets,
}));
// Component-contract stub: keep every page that has ever been requested mounted
// (the real track retains them), but only the requested key is at rest. Drag
// mechanics, back-gesture handoff and native hit testing stay device-only.
jest.mock('@rabby-wallet/rn-collapsible-scene-view', () => {
  const ReactModule = require('react');
  const RNView = require('react-native').View;
  const RootScenePager = ({
    keys,
    requestedKey,
    renderPage,
    testID,
  }: {
    keys: readonly string[];
    requestedKey: string;
    renderPage: (
      key: string,
      context: { selected: boolean; interactive: boolean; visible: boolean },
    ) => React.ReactElement | null;
    testID?: string;
  }) => {
    const seen = ReactModule.useRef<Set<string>>(new Set());
    seen.current.add(requestedKey);
    const renderedKeys = mockProbeAllPagerKeys
      ? keys
      : keys.filter(key => seen.current.has(key));
    return ReactModule.createElement(
      RNView,
      { testID },
      renderedKeys.map(key =>
        ReactModule.createElement(
          RNView,
          {
            key,
            style: key === requestedKey ? null : { display: 'none' },
          },
          renderPage(key, {
            selected: key === requestedKey,
            interactive: true,
            visible: seen.current.has(key),
          }),
        ),
      ),
    );
  };
  return {
    __esModule: true,
    RootScenePager,
    RootScenePagerGestureBlock: ({ children }: { children: unknown }) =>
      children,
  };
});
jest.mock('@/hooks/useRootPagerEnabled', () => ({
  useRootPagerEnabled: () => true,
}));
jest.mock('@/hooks/useRootScenePagerBackGesture', () => ({
  useRootScenePagerBackGesture: () => undefined,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: Function }) =>
    require('react').useMemo(
      () => ({
        styles: getStyle({
          colors2024: require('@/constant/theme').ThemeColors2024.light,
        }),
      }),
      [getStyle],
    ),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: Function) => getStyle,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/AppStatusBar', () => ({
  useSafeSetNavigationOptions: () => ({
    setNavigationOptions: mockSetNavigationOptions,
  }),
}));
jest.mock('@/hooks/navigation', () => ({
  HeaderBackPressable: () => null,
}));
jest.mock('@/components/AccountSwitcher/Modal', () => ({
  AccountSwitcherModal: ({ title }: { title: string }) => {
    mockAccountModalRender(title);
    return require('react').createElement(require('react-native').View, {
      testID: 'account-modal-host',
    });
  },
}));
jest.mock('@/components/AccountSwitcher/HeaderAccountSwitcher', () => ({
  HeaderAccountSwitcher: () => {
    mockAccountPillRender();
    return null;
  },
}));
jest.mock('../Swap/components/Header', () => ({
  SwapHeader: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'swap-header-actions',
    }),
}));
jest.mock('../Bridge/components/BridgeHeader', () => ({
  BridgeHeader: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'bridge-header-actions',
    }),
}));
jest.mock('../Swap/components/TokenInfoPopup', () => ({
  TokenInfoPopup: () => {
    mockTokenPopupRender();
    return null;
  },
}));
jest.mock('@/core/utils/diagnosticEnv', () => ({
  isNonProductionDiagnosticsEnabled: false,
}));
jest.mock('@/hooks/useFeatureActivationDiagnostics', () => ({
  useFeatureActivationDiagnostics: jest.fn(),
}));
jest.mock('@/core/utils/featureActivationDiagnostics', () => ({
  ensureFeatureActivation: jest.fn(),
  markFeatureActivation: jest.fn(),
}));
jest.mock('@/devtools/regressionScenarios/react', () => ({
  useRegressionScenario: () => ({ active: false }),
  useRegressionScenarioComponentAction: (
    name: string,
    callback: () => Promise<void>,
  ) => {
    mockRegressionActions.set(name, callback);
  },
}));
jest.mock('../Swap/swapServiceDependencies', () => ({
  withSwapService: (Component: React.ComponentType, options: any) =>
    function MockServiceBoundary(props: any) {
      return mockServiceReady ? <Component {...props} /> : options.fallback;
    },
}));

function MockScene({
  kind,
  sceneActive,
  tabSelected,
}: {
  kind: 'swap' | 'bridge';
  sceneActive: boolean;
  tabSelected: boolean;
}) {
  const [value, setValue] = React.useState('');
  React.useEffect(() => {
    mockSceneMounts[kind] += 1;
  }, [kind]);
  React.useLayoutEffect(() => {
    mockCommittedScenes.set(kind, sceneActive);
    return () => {
      mockCommittedScenes.delete(kind);
    };
  }, [kind, sceneActive]);
  return (
    <View
      testID={`${kind}-scene`}
      accessibilityValue={{ text: tabSelected ? 'selected-tab' : 'other-tab' }}
      accessibilityState={{ selected: sceneActive }}>
      <TextInput
        testID={`${kind}-amount`}
        value={value}
        onChangeText={setValue}
      />
    </View>
  );
}

jest.mock('./Swap', () => {
  const Scene = (props: any) => <MockScene kind="swap" {...props} />;
  return {
    __esModule: true,
    default: Object.assign(Scene, { ForMultipleAddress: Scene }),
  };
});
jest.mock('./Bridge', () => {
  const Scene = (props: any) => <MockScene kind="bridge" {...props} />;
  return { Bridge: Object.assign(Scene, { ForMultipleAddress: Scene }) };
});

const { NavigationContext } = require('@react-navigation/native');
const SwapBridgeScreen = require('./index')
  .default as typeof import('./index').default;
const { SwapBridgeHeader } =
  require('./SwapBridgeHeader') as typeof import('./SwapBridgeHeader');

function routeProps(activeTab: 'swap' | 'bridge' = 'swap') {
  return {
    route: { key: 'swap-a', name: RootNames.SwapBridge, params: { activeTab } },
    navigation: { setParams: jest.fn() },
    options: {},
    focused: true,
  };
}

function RouteBoundary({
  context,
  children,
  onCommit,
}: React.PropsWithChildren<{
  context: ReturnType<typeof routeProps>;
  onCommit?: () => void;
}>) {
  React.useLayoutEffect(() => {
    onCommit?.();
  });
  return (
    <NavigationContext.Provider value={context}>
      {children}
    </NavigationContext.Provider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSafeAreaInsets = { top: 47, bottom: 34, left: 0, right: 0 };
  mockSceneMounts.swap = 0;
  mockSceneMounts.bridge = 0;
  mockCommittedScenes.clear();
  mockRegressionActions.clear();
  mockServiceReady = true;
  mockProbeAllPagerKeys = false;
});

describe('SwapBridge route-owned scenes', () => {
  it.each(['swap', 'bridge'] as const)(
    'mounts only the initial %s scene',
    activeTab => {
      const context = routeProps(activeTab);
      const view = render(
        <RouteBoundary context={context}>
          <SwapBridgeScreen />
        </RouteBoundary>,
      );
      expect(view.getByTestId(`${activeTab}-scene`)).toBeTruthy();
      expect(mockSceneMounts).toEqual({
        swap: activeTab === 'swap' ? 1 : 0,
        bridge: activeTab === 'bridge' ? 1 : 0,
      });
    },
  );

  it('uses new route params on their first commit and retains visited scene state', () => {
    const context = routeProps();
    const commits: Map<string, boolean>[] = [];
    const onCommit = () => commits.push(new Map(mockCommittedScenes));
    const view = render(
      <RouteBoundary context={context} onCommit={onCommit}>
        <SwapBridgeScreen />
      </RouteBoundary>,
    );
    fireEvent.changeText(view.getByTestId('swap-amount'), '123');
    commits.length = 0;
    const bridgeContext = {
      ...context,
      route: { ...context.route, params: { activeTab: 'bridge' as const } },
    };
    view.rerender(
      <RouteBoundary context={bridgeContext} onCommit={onCommit}>
        <SwapBridgeScreen />
      </RouteBoundary>,
    );
    expect(commits[0]).toEqual(
      new Map([
        ['swap', false],
        ['bridge', true],
      ]),
    );
    expect(view.getByTestId('bridge-scene').props.accessibilityValue.text).toBe(
      'selected-tab',
    );
    expect(
      view.getByTestId('swap-scene', { includeHiddenElements: true }).props
        .accessibilityValue.text,
    ).toBe('other-tab');
    fireEvent.changeText(view.getByTestId('bridge-amount'), '456');
    view.rerender(
      <RouteBoundary context={context}>
        <SwapBridgeScreen />
      </RouteBoundary>,
    );
    expect(view.getByTestId('swap-amount').props.value).toBe('123');
    expect(view.getByTestId('swap-scene').props.accessibilityValue.text).toBe(
      'selected-tab',
    );
    expect(
      view.getByTestId('bridge-scene', { includeHiddenElements: true }).props
        .accessibilityValue.text,
    ).toBe('other-tab');
    expect(
      view.getByTestId('bridge-amount', { includeHiddenElements: true }).props
        .value,
    ).toBe('456');
    expect(mockSceneMounts).toEqual({ swap: 1, bridge: 1 });
    expect(mockSetNavigationOptions).not.toHaveBeenCalled();
  });

  it('routes regression tab actions through the same navigation params', async () => {
    const context = routeProps();
    render(
      <RouteBoundary context={context}>
        <SwapBridgeScreen />
      </RouteBoundary>,
    );
    const frame = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback(0);
        return 1;
      });
    try {
      await act(async () => {
        await mockRegressionActions.get('swap-bridge.activate-bridge')?.();
      });
      expect(context.navigation.setParams).toHaveBeenCalledWith({
        activeTab: 'bridge',
      });
      await act(async () => {
        await mockRegressionActions.get('swap-bridge.activate-swap')?.();
      });
      expect(context.navigation.setParams).toHaveBeenLastCalledWith({
        activeTab: 'swap',
      });
    } finally {
      frame.mockRestore();
    }
  });
});

function RouteWithHeader({
  context,
}: {
  context: ReturnType<typeof routeProps>;
}) {
  return (
    <View testID={context.route.key}>
      <RouteBoundary context={context}>
        <SwapBridgeHeader {...(context as unknown as NativeStackHeaderProps)} />
        <SwapBridgeScreen />
      </RouteBoundary>
    </View>
  );
}

describe('SwapBridge configured header', () => {
  it('keeps shared account and token hosts stable across tab changes while updating the switcher title', () => {
    const context = routeProps('swap');
    const view = render(<RouteWithHeader context={context} />);
    const bridge = {
      ...context,
      route: { ...context.route, params: { activeTab: 'bridge' as const } },
    };
    view.rerender(<RouteWithHeader context={bridge} />);
    expect(view.getByTestId('bridge-header-actions')).toBeTruthy();
    view.rerender(<RouteWithHeader context={context} />);
    expect(view.getByTestId('swap-header-actions')).toBeTruthy();
    expect(mockAccountModalRender.mock.calls).toEqual([
      ['component.AccountSelector.selectWalletToSwap'],
      ['component.AccountSelector.selectWalletToBridge'],
      ['component.AccountSelector.selectWalletToSwap'],
    ]);
    expect(mockAccountPillRender).toHaveBeenCalledTimes(1);
    expect(mockTokenPopupRender).toHaveBeenCalledTimes(1);
  });
  it('renders before the service is ready and uses the latest tab once content mounts', () => {
    mockServiceReady = false;
    const context = routeProps();
    const view = render(<RouteWithHeader context={context} />);
    expect(view.getByText('Swap')).toBeTruthy();
    expect(view.getByTestId('swap-header-actions')).toBeTruthy();
    expect(view.queryByTestId('swap-scene')).toBeNull();
    expect(view.queryByTestId('bridge-scene')).toBeNull();
    fireEvent.press(view.getByText('Bridge'));
    expect(context.navigation.setParams).toHaveBeenCalledWith({
      activeTab: 'bridge',
    });
    mockServiceReady = true;
    view.rerender(
      <RouteWithHeader
        context={{
          ...context,
          route: { ...context.route, params: { activeTab: 'bridge' } },
        }}
      />,
    );
    expect(view.getByTestId('bridge-scene')).toBeTruthy();
    expect(view.getByTestId('bridge-header-actions')).toBeTruthy();
    expect(mockSceneMounts).toEqual({ swap: 0, bridge: 1 });
    expect(mockSetNavigationOptions).not.toHaveBeenCalled();
  });

  it('keeps tab params route-local and hosts actions only on the focused route', () => {
    const first = { ...routeProps(), focused: false };
    const secondBase = routeProps('bridge');
    const second = {
      ...secondBase,
      route: { ...secondBase.route, key: 'swap-b' },
    };
    const view = render(
      <>
        <RouteWithHeader context={first} />
        <RouteWithHeader context={second} />
      </>,
    );
    const firstView = within(view.getByTestId('swap-a'));
    const secondView = within(view.getByTestId('swap-b'));
    expect(firstView.queryByTestId('swap-header-actions')).toBeNull();
    expect(
      firstView.getByTestId('swap-scene').props.accessibilityState.selected,
    ).toBe(false);
    expect(
      firstView.getByTestId('swap-scene').props.accessibilityValue.text,
    ).toBe('selected-tab');
    expect(secondView.getByTestId('bridge-header-actions')).toBeTruthy();
    expect(
      secondView.getByTestId('bridge-scene').props.accessibilityState.selected,
    ).toBe(true);
    expect(view.getAllByTestId('account-modal-host')).toHaveLength(1);

    fireEvent.press(secondView.getByText('Swap'));
    expect(second.navigation.setParams).toHaveBeenCalledWith({
      activeTab: 'swap',
    });
    expect(first.navigation.setParams).not.toHaveBeenCalled();
    // Navigation owns the update; a press does not create a second local tab state.
    expect(secondView.getByTestId('bridge-header-actions')).toBeTruthy();
    view.rerender(
      <>
        <RouteWithHeader context={{ ...first, focused: true }} />
        <RouteWithHeader
          context={{
            ...second,
            focused: false,
            route: { ...second.route, params: { activeTab: 'swap' } },
          }}
        />
      </>,
    );
    expect(firstView.getByTestId('swap-header-actions')).toBeTruthy();
    expect(
      firstView.getByTestId('swap-scene').props.accessibilityState.selected,
    ).toBe(true);
    expect(secondView.queryByTestId('swap-header-actions')).toBeNull();
    expect(
      secondView.getByTestId('swap-scene').props.accessibilityState.selected,
    ).toBe(false);
    expect(view.getAllByTestId('account-modal-host')).toHaveLength(1);
    fireEvent.press(firstView.getByText('Swap'));
    expect(first.navigation.setParams).not.toHaveBeenCalled();
  });

  it('dismisses the keyboard on Android only when pressing an inactive tab', () => {
    const initialPlatform = Platform.OS;
    const dismissSpy = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(() => undefined);

    try {
      Platform.OS = 'android';
      const context = routeProps('swap');
      const view = render(<RouteWithHeader context={context} />);

      fireEvent.press(view.getByText('Swap'));
      expect(dismissSpy).not.toHaveBeenCalled();
      expect(context.navigation.setParams).not.toHaveBeenCalled();

      fireEvent.press(view.getByText('Bridge'));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(context.navigation.setParams).toHaveBeenCalledWith({
        activeTab: 'bridge',
      });

      dismissSpy.mockClear();
      (context.navigation.setParams as jest.Mock).mockClear();

      view.rerender(
        <RouteWithHeader
          context={{
            ...context,
            route: { ...context.route, params: { activeTab: 'bridge' } },
          }}
        />,
      );

      fireEvent.press(view.getByText('Swap'));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(context.navigation.setParams).toHaveBeenCalledWith({
        activeTab: 'swap',
      });
    } finally {
      Platform.OS = initialPlatform;
      dismissSpy.mockRestore();
    }
  });

  it('does not dismiss the keyboard on iOS when switching tabs', () => {
    const initialPlatform = Platform.OS;
    const dismissSpy = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(() => undefined);

    try {
      Platform.OS = 'ios';
      const context = routeProps('swap');
      const view = render(<RouteWithHeader context={context} />);

      fireEvent.press(view.getByText('Bridge'));
      expect(dismissSpy).not.toHaveBeenCalled();
      expect(context.navigation.setParams).toHaveBeenCalledWith({
        activeTab: 'bridge',
      });
    } finally {
      Platform.OS = initialPlatform;
      dismissSpy.mockRestore();
    }
  });

  it('defers neighbor prewarm until after interactions and 800ms delay even without requestIdleCallback', () => {
    jest.useFakeTimers();
    const originalRequestIdleCallback = (globalThis as any).requestIdleCallback;
    const interactionCallbacks: Array<() => void> = [];
    const cancelInteraction = jest.fn();
    const runAfterSpy = jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation((task?: (() => any) | { gen: () => any }) => {
        if (typeof task === 'function') {
          interactionCallbacks.push(task);
        }
        return {
          then: jest.fn(),
          done: jest.fn(),
          cancel: cancelInteraction,
        } as any;
      });

    try {
      delete (globalThis as any).requestIdleCallback;
      mockProbeAllPagerKeys = true;
      const context = routeProps('swap');
      const view = render(
        <RouteBoundary context={context}>
          <SwapBridgeScreen />
        </RouteBoundary>,
      );

      expect(view.getByTestId('swap-scene')).toBeTruthy();
      expect(
        view.queryByTestId('bridge-scene', { includeHiddenElements: true }),
      ).toBeNull();
      expect(mockSceneMounts).toEqual({ swap: 1, bridge: 0 });
      expect(interactionCallbacks).toHaveLength(1);

      act(() => {
        interactionCallbacks.forEach(cb => cb());
        jest.advanceTimersByTime(799);
      });
      expect(
        view.queryByTestId('bridge-scene', { includeHiddenElements: true }),
      ).toBeNull();
      expect(mockSceneMounts).toEqual({ swap: 1, bridge: 0 });

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(
        view.getByTestId('bridge-scene', { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(mockSceneMounts).toEqual({ swap: 1, bridge: 1 });
      expect(mockAccountModalRender).toHaveBeenCalledTimes(1);
      expect(mockTokenPopupRender).toHaveBeenCalledTimes(1);
    } finally {
      if (originalRequestIdleCallback !== undefined) {
        (globalThis as any).requestIdleCallback = originalRequestIdleCallback;
      }
      runAfterSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('cancels pending neighbor prewarm when unmounted before delay fires', () => {
    jest.useFakeTimers();
    const originalRequestIdleCallback = (globalThis as any).requestIdleCallback;
    const interactionCallbacks: Array<() => void> = [];
    const cancelInteraction = jest.fn();
    const runAfterSpy = jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation((task?: (() => any) | { gen: () => any }) => {
        if (typeof task === 'function') {
          interactionCallbacks.push(task);
        }
        return {
          then: jest.fn(),
          done: jest.fn(),
          cancel: cancelInteraction,
        } as any;
      });

    try {
      delete (globalThis as any).requestIdleCallback;
      mockProbeAllPagerKeys = true;
      const context = routeProps('swap');
      const view = render(
        <RouteBoundary context={context}>
          <SwapBridgeScreen />
        </RouteBoundary>,
      );

      act(() => {
        interactionCallbacks.forEach(cb => cb());
        jest.advanceTimersByTime(300);
      });
      view.unmount();

      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(cancelInteraction).toHaveBeenCalledTimes(1);
      expect(mockSceneMounts).toEqual({ swap: 1, bridge: 0 });
    } finally {
      if (originalRequestIdleCallback !== undefined) {
        (globalThis as any).requestIdleCallback = originalRequestIdleCallback;
      }
      runAfterSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('matches ScreenLayouts.headerAreaHeight so the transparent header does not overlap content', () => {
    const context = routeProps('swap');
    const view = render(<RouteWithHeader context={context} />);

    const headerStyle = StyleSheet.flatten(
      view.getByTestId('swap-bridge-header').props.style,
    );
    const rowStyle = StyleSheet.flatten(
      view.getByTestId('swap-bridge-header-row').props.style,
    );

    expect(headerStyle.paddingTop).toBe(47);
    expect(headerStyle.marginTop).toBeUndefined();
    expect(rowStyle.height).toBe(ScreenLayouts.headerAreaHeight);
  });

  it('does not add a foldable top offset on non-foldable devices with a right inset', () => {
    const initialPlatform = Platform.OS;
    try {
      Platform.OS = 'android';
      mockSafeAreaInsets = { top: 0, bottom: 0, left: 0, right: 44 };
      const context = routeProps('bridge');
      const view = render(<RouteWithHeader context={context} />);

      const headerStyle = StyleSheet.flatten(
        view.getByTestId('swap-bridge-header').props.style,
      );
      const rowStyle = StyleSheet.flatten(
        view.getByTestId('swap-bridge-header-row').props.style,
      );

      expect(headerStyle.paddingTop).toBe(0);
      expect(rowStyle.height).toBe(ScreenLayouts.headerAreaHeight);
    } finally {
      Platform.OS = initialPlatform;
    }
  });
});
