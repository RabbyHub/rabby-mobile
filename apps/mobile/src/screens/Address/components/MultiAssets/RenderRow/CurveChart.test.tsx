import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { createStore } from 'zustand/vanilla';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';
import { ScreenStoreActivityProvider } from '@/hooks/storeActivity/ScreenStoreActivityProvider';

import { E2E_ID } from '@/constant/e2e';
import type { HomeProjectionAvailability } from '@/store/homePortfolio/model';
import { refreshDayCurve } from '@/store/curve24h';
import {
  getIsFoldMultiChart,
  MultiChart,
  setIsFoldMultiChart,
} from './CurveChart';

let mockStartupReady = true;
const mockNavigationListeners: Partial<Record<'focus' | 'blur', () => void>> =
  {};
const mockNavigation = {
  focused: true,
  isFocused: () => mockNavigation.focused,
  addListener: (event: 'focus' | 'blur', listener: () => void) => {
    mockNavigationListeners[event] = listener;
    return () => {
      delete mockNavigationListeners[event];
    };
  },
};
const mockBalanceStore = createStore(() => ({
  availability: 'ready' as HomeProjectionAvailability,
  value: { totalBalance: 1234 },
}));
const mockChangeStore = createStore(() => ({
  availability: 'ready' as HomeProjectionAvailability,
  selectionGeneration: 1,
  value: { rawChange: 0, changePercent: '', isLoss: false },
}));
const mockCurrencyStore = createStore(() => ({
  currency: 'USD' as 'USD' | 'EUR',
}));
const mockCurveStore = createStore(() => ({
  availability: 'ready',
  selectionSignature: '',
  activity: { isFetchingRemote: false },
}));
const mockEmptyCurveList: never[] = [];
const mockCurveProviderRender = jest.fn();
const mockHomeCurveExpandedStore = createStore(() => ({ expanded: false }));
type MockEffectiveHomeState = {
  mode: 'all' | 'single';
  singleAccount: { address: string; type: string; brandName: string } | null;
  canUseAllMode: boolean;
  isUsingAllMode: boolean;
};
const mockEffectiveHomeStore = createStore<MockEffectiveHomeState>(() => ({
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
}));
let mockCurveList: Array<{
  timestamp: number;
  value: number;
  rawChange: number;
  changePercent: string;
  isLoss: boolean;
  clockTimeString: string;
}> = [];
const mockTickerMount = jest.fn();
const mockTickerUnmount = jest.fn();
const mockWithTiming = jest.fn((value: unknown, _config?: unknown) => value);
const includingHidden = { includeHiddenElements: true };
const mockLightTheme = {
  isLight: true,
  colors2024: {
    'neutral-title-1': '#192945',
    'neutral-bg-5': '#E0E5EC',
  },
  colors: {},
};
const mockDarkTheme = {
  isLight: false,
  colors2024: {
    'neutral-title-1': '#F7FAFC',
    'neutral-bg-5': '#2A2C34',
  },
  colors: {},
};
const mockThemeContext = React.createContext(mockLightTheme);

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: require('react-native').View,
    createAnimatedComponent: (component: unknown) => component,
  },
  cancelAnimation: jest.fn(),
  Easing: {
    inOut: (fn: unknown) => fn,
    out: (fn: unknown) => fn,
    bezier: () => jest.fn(),
    ease: jest.fn(),
    cubic: jest.fn(),
  },
  Extrapolation: { CLAMP: 'clamp' },
  interpolate: (value: number, input: number[], output: number[]) => {
    if (value <= input[0]!) {
      return output[0]!;
    }
    if (value >= input[input.length - 1]!) {
      return output[output.length - 1]!;
    }
    for (let i = 0; i < input.length - 1; i += 1) {
      if (value >= input[i]! && value <= input[i + 1]!) {
        const ratio = (value - input[i]!) / (input[i + 1]! - input[i]!);
        return output[i]! + ratio * (output[i + 1]! - output[i]!);
      }
    }
    return output[0]!;
  },
  makeMutable: (value: unknown) => ({ value }),
  useSharedValue: (value: unknown) =>
    require('react').useRef({ value }).current,
  useDerivedValue: (derive: () => unknown) => {
    // Preserve the native hook's per-mount SharedValue identity. Derivation is
    // synchronous here; this does not model UI-thread mapper scheduling.
    const value = derive();
    const derived = require('react').useRef({ value });
    derived.current.value = value;
    return derived.current;
  },
  useAnimatedStyle: (derive: () => unknown) => derive(),
  useAnimatedProps: (derive: () => unknown) => derive(),
  withTiming: (value: unknown, config?: unknown) =>
    mockWithTiming(value, config),
}));
jest.mock('react-native-wagmi-charts', () => {
  const { View } = require('react-native');
  const LineChart = Object.assign(
    ({ children, ...rest }: { children?: React.ReactNode; width?: number }) =>
      require('react').createElement(
        View,
        { testID: 'mock-line-chart', ...rest },
        children,
      ),
    {
      Provider: ({ children }: { children: React.ReactNode }) => {
        mockCurveProviderRender();
        return children;
      },
      useChart: () => ({ currentIndex: { value: -1 } }),
      Path: View,
      Gradient: View,
      CursorLine: View,
      CursorCrosshair: (props: Record<string, unknown>) =>
        require('react').createElement(View, {
          testID: 'mock-cursor-crosshair',
          ...props,
        }),
    },
  );
  return { LineChart };
});
jest.mock('d3-shape', () => ({ curveMonotoneX: jest.fn() }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: require('react-native').View,
  Defs: require('react-native').View,
  G: require('react-native').View,
  LinearGradient: require('react-native').View,
  Mask: require('react-native').View,
  Path: require('react-native').View,
  Rect: require('react-native').View,
  Stop: require('react-native').View,
}));
jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () =>
    require('@/hooks/storeActivity/useActivityStore').useActivityStore(
      mockEffectiveHomeStore,
      (state: MockEffectiveHomeState) => state,
    ),
  getHomeEffectiveAddressSnapshot: () => mockEffectiveHomeStore.getState(),
}));
jest.mock(
  '@/assets2024/images/home/mini-curve-up.png',
  () => 'mini-curve-up.png',
);
jest.mock(
  '@/assets2024/images/home/mini-curve-loss.png',
  () => 'mini-curve-loss.png',
);
jest.mock('@rneui/base/dist/Skeleton', () => ({
  Skeleton: require('react-native').View,
}));
jest.mock('@/assets2024/icons/address', () => ({
  ArrowCircleCC: (props: Record<string, unknown>) => {
    const { View } = require('react-native');
    return <View testID="arrow-circle-icon" {...props} />;
  },
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (theme: object) => object }) => {
    const ReactModule = require('react');
    const theme = ReactModule.useContext(mockThemeContext);
    const styles = ReactModule.useMemo(
      () => getStyle(theme),
      [getStyle, theme],
    );
    return { ...theme, styles };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => require('zustand').useStore(mockCurrencyStore),
}));
const mockFormatSmallCurrencyValueParts = jest.fn(
  (
    value: number,
    { currency }: { currency: string; decimalOverMillion?: number },
  ) => ({
    text: `${currency === 'EUR' ? '€' : '$'}${value}`,
  }),
);
jest.mock('@/utils/currency', () => ({
  formatSmallCurrencyValueParts: (
    value: number,
    options: { currency: string; decimalOverMillion?: number },
  ) => mockFormatSmallCurrencyValueParts(value, options),
  formatCurrencyValueParts: (
    value: number,
    { currency }: { currency: string },
  ) => ({
    text: `${currency === 'EUR' ? '€' : '$'}${value}`,
  }),
}));
jest.mock('@/hooks/common/delayLikeValue', () => ({
  useDebouncedValue: (value: unknown) => value,
}));
jest.mock('@/core/utils/homeStartupReady', () => ({
  useHomeStartupReady: () => mockStartupReady,
}));
jest.mock('@/components/Perf/PerfDetector', () => ({
  useRendererDetect: jest.fn(),
}));
jest.mock('@/store/curve24h', () => ({
  refreshDayCurve: jest.fn(),
  sceneCurve24hStore: {
    getHomeCurveExpanded: () =>
      mockHomeCurveExpandedStore?.getState().expanded ?? false,
    setHomeCurveExpanded: (expanded: boolean) => {
      mockHomeCurveExpandedStore?.setState({ expanded });
    },
    useHomeCurveExpanded: () =>
      require('zustand').useStore(
        mockHomeCurveExpandedStore,
        (state: { expanded: boolean }) => state.expanded,
      ),
  },
}));
jest.mock(
  '@/screens/TokenDetail/components/TokenPriceChart/CurveLoader',
  () => ({ CurveLoader: require('react-native').View }),
);
jest.mock(
  '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear',
  () => ({ LoadingLinear: () => null }),
);
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
  AnimateableText: require('react-native').Text,
}));
jest.mock('@/utils/makeTestIDProps', () => ({
  makeTestIDProps: (testID: string) => ({ testID }),
}));
jest.mock('@/components/Animated/TabFocusedTickerText', () => {
  const ReactModule = require('react');
  return {
    __esModule: true,
    default: function MockTicker(props: object) {
      ReactModule.useEffect(() => {
        mockTickerMount();
        return () => mockTickerUnmount();
      }, []);
      return ReactModule.createElement(require('react-native').View, {
        ...props,
        testID: 'balance-ticker',
      });
    },
  };
});
jest.mock('@/store/homePortfolio', () => ({
  EMPTY_HOME_CURVE_LIST: [],
  getHomeCurveProjectionList: () =>
    mockCurveList.length ? mockCurveList : mockEmptyCurveList,
  isHomeProjectionWaitingForValue: jest.requireActual(
    '@/store/homePortfolio/model',
  ).isHomeProjectionWaitingForValue,
  useHomeCurveProjection: (select: (state: object) => unknown) =>
    require('@/hooks/storeActivity/useActivityStore').useActivityStore(
      mockCurveStore,
      select,
    ),
  useHomeBalanceProjection: (select: (state: object) => unknown) =>
    require('@/hooks/storeActivity/useActivityStore').useActivityStore(
      mockBalanceStore,
      select,
    ),
  useHome24hProjection: (select: (state: object) => unknown) =>
    require('@/hooks/storeActivity/useActivityStore').useActivityStore(
      mockChangeStore,
      select,
    ),
}));

// Component contracts only: projection hooks supply inputs and native/chart
// components are boundaries. Native animation cleanup and CPU cost need device
// evidence; these tests prove which subtree remains mounted.
describe('MultiChart balance presentation', () => {
  beforeEach(() => {
    mockStartupReady = true;
    mockNavigation.focused = true;
    act(() =>
      mockEffectiveHomeStore.setState({
        mode: 'all',
        singleAccount: null,
        canUseAllMode: true,
        isUsingAllMode: true,
      }),
    );
    mockCurveList = [];
    act(() => mockBalanceStore.setState({ availability: 'ready' }));
    act(() => mockBalanceStore.setState({ value: { totalBalance: 1234 } }));
    act(() => mockCurrencyStore.setState({ currency: 'USD' }));
    act(() =>
      mockCurveStore.setState({
        availability: 'ready',
        selectionSignature: '',
        activity: { isFetchingRemote: false },
      }),
    );
    setIsFoldMultiChart(true);
    jest.mocked(refreshDayCurve).mockClear();
    mockChangeStore.setState({
      availability: 'ready',
      value: { rawChange: 0, changePercent: '', isLoss: false },
    });
    mockCurveProviderRender.mockClear();
    mockTickerMount.mockClear();
    mockTickerUnmount.mockClear();
    mockWithTiming.mockClear();
  });

  const tree = (
    props: Partial<React.ComponentProps<typeof MultiChart>> = {},
    theme = mockLightTheme,
  ) => (
    <mockThemeContext.Provider value={theme}>
      <MultiChart tabName="overview" hideType="SHOW" style={{}} {...props} />
    </mockThemeContext.Provider>
  );

  it('requests the curve only on expansion and synchronizes programmatic folding', () => {
    const view = render(tree());
    const toggle = view.getByTestId(E2E_ID.home.portfolioCurveToggle);
    expect(getIsFoldMultiChart()).toBe(true);
    expect(refreshDayCurve).not.toHaveBeenCalled();

    fireEvent.press(toggle, { stopPropagation: jest.fn() });
    expect(getIsFoldMultiChart()).toBe(false);
    expect(refreshDayCurve).toHaveBeenCalledTimes(1);
    expect(refreshDayCurve).toHaveBeenCalledWith({
      force: false,
      reason: 'manual_refresh',
    });

    fireEvent.press(toggle, { stopPropagation: jest.fn() });
    expect(getIsFoldMultiChart()).toBe(true);
    expect(refreshDayCurve).toHaveBeenCalledTimes(1);

    fireEvent.press(toggle, { stopPropagation: jest.fn() });
    act(() => {
      setIsFoldMultiChart(true);
    });
    expect(getIsFoldMultiChart()).toBe(true);
    expect(refreshDayCurve).toHaveBeenCalledTimes(2);
  });

  it('tells the parent whether a tap opened or closed the 24h chart', () => {
    const onToggleCurve = jest.fn();
    const view = render(tree({ onToggleCurve }));
    const toggle = view.getByTestId(E2E_ID.home.portfolioCurveToggle);

    fireEvent.press(toggle, { stopPropagation: jest.fn() });
    fireEvent.press(toggle, { stopPropagation: jest.fn() });
    // Folding it from code is not a tap.
    act(() => {
      setIsFoldMultiChart(false);
      setIsFoldMultiChart(true);
    });

    expect(onToggleCurve.mock.calls).toEqual([[true], [false]]);
  });

  it.each([true, false])(
    'keeps the summary live with Overview inactive and Home focused=%s',
    homeFocused => {
      mockBalanceStore.setState({ availability: 'loading' });
      mockChangeStore.setState({ availability: 'loading' });
      const renderTree = (active: boolean) => (
        <ScreenStoreActivityProvider label="curve-test-home">
          <RenderActivityBoundary active={active} label="curve-test-overview">
            {tree()}
          </RenderActivityBoundary>
        </ScreenStoreActivityProvider>
      );
      const view = render(renderTree(true));
      act(() => {
        setIsFoldMultiChart(false);
      });
      expect(
        view.getByTestId(E2E_ID.home.portfolioBalanceLoading),
      ).toBeTruthy();
      expect(view.getByTestId(E2E_ID.home.portfolioChangeLoading)).toBeTruthy();
      if (!homeFocused) {
        act(() => {
          mockNavigation.focused = false;
          mockNavigationListeners.blur?.();
        });
      }
      view.rerender(renderTree(false));
      const curveRenderCount = mockCurveProviderRender.mock.calls.length;

      act(() => {
        mockBalanceStore.setState({
          availability: 'ready',
          value: { totalBalance: 5678 },
        });
        mockChangeStore.setState({
          availability: 'ready',
          value: { rawChange: 100, changePercent: '10%', isLoss: true },
        });
        mockCurveStore.setState({ activity: { isFetchingRemote: true } });
      });

      expect(
        view.getByTestId('balance-ticker', includingHidden).props.value.value,
      ).toBe('$5678');
      expect(
        view.queryByTestId(
          E2E_ID.home.portfolioBalanceLoading,
          includingHidden,
        ),
      ).toBeNull();
      expect(
        view.queryByTestId(E2E_ID.home.portfolioChangeLoading, includingHidden),
      ).toBeNull();
      const change = view.getByTestId(E2E_ID.home.portfolioCurveToggle);
      expect(
        change.findAll(node => node.props.animatedProps?.text === '-10%(-$100)')
          .length,
      ).toBeGreaterThan(0);
      expect(
        view.queryByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
      ).toBeNull();
      expect(mockCurveProviderRender).toHaveBeenCalledTimes(curveRenderCount);

      if (!homeFocused) {
        act(() => {
          mockNavigation.focused = true;
          mockNavigationListeners.focus?.();
        });
      }
      view.rerender(renderTree(true));
      expect(
        view.getByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
      ).toBeTruthy();
    },
  );

  it('shows curve loading on first demand without blocking balance and change', () => {
    const view = render(tree());
    expect(
      view.queryByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
    ).toBeNull();

    act(() => {
      setIsFoldMultiChart(false);
      mockCurveStore.setState({ activity: { isFetchingRemote: true } });
    });
    view.rerender(tree());
    expect(
      view.getByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
    ).toBeTruthy();
    expect(
      view.queryByTestId(E2E_ID.home.portfolioBalanceLoading, includingHidden),
    ).toBeNull();
    expect(view.getByTestId(E2E_ID.home.portfolioCurveToggle)).toBeTruthy();

    act(() =>
      mockCurveStore.setState({ activity: { isFetchingRemote: false } }),
    );
    view.rerender(tree());
    expect(
      view.queryByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
    ).toBeNull();
  });

  it('keeps ticker inputs stable when an unrelated parent callback changes', () => {
    const firstOnPress = jest.fn();
    const nextOnPress = jest.fn();
    const view = render(tree({ onPressNetWorth: firstOnPress }));
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    const initialProps = ticker.props;

    view.rerender(tree({ onPressNetWorth: nextOnPress }));

    // Prove ChartHeader accepted the new prop rather than bailing out above
    // the ticker, then compare the real inputs supplied to the native boundary.
    fireEvent.press(view.getByTestId(E2E_ID.home.portfolioBalanceValue));
    expect(nextOnPress).toHaveBeenCalledTimes(1);
    expect(firstOnPress).not.toHaveBeenCalled();
    expect(view.getByTestId('balance-ticker', includingHidden)).toBe(ticker);
    expect(Object.keys(ticker.props)).toEqual(Object.keys(initialProps));
    for (const [key, value] of Object.entries(initialProps)) {
      expect(ticker.props[key]).toBe(value);
    }
    expect(ticker.props.fontSizeByLength).toEqual({
      maxFontSize: 38,
      minFontSize: 24,
      threshold: 9,
    });
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('updates privacy presentation without replacing the ticker value or sizing options', () => {
    const view = render(tree());
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    const initialValue = ticker.props.value;
    const fontSizeByLength = ticker.props.fontSizeByLength;
    const visibleStyle = ticker.props.style;

    // HALF_HIDE was removed from the product contract. A stale persisted
    // value must not reintroduce the old dimmed presentation.
    view.rerender(tree({ hideType: 'HALF_HIDE' as never }));
    expect(ticker.props.style).toBe(visibleStyle);
    expect(StyleSheet.flatten(ticker.props.style).opacity).toBeUndefined();
    expect(ticker.props.value.value).toBe('$1234');
    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);

    view.rerender(tree({ hideType: 'HIDE' }));
    expect(StyleSheet.flatten(ticker.props.style).opacity).toBeUndefined();
    expect(ticker.props.value.value).toBe('******');
    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);

    view.rerender(tree({ hideType: 'SHOW' }));
    expect(StyleSheet.flatten(ticker.props.style).opacity).toBeUndefined();
    expect(ticker.props.value.value).toBe('$1234');
    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('updates the ticker color on theme changes and then reuses the new style', () => {
    const view = render(tree());
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    const lightStyle = ticker.props.style;
    const initialValue = ticker.props.value;
    const fontSizeByLength = ticker.props.fontSizeByLength;
    expect(StyleSheet.flatten(lightStyle).color).toBe('#192945');

    view.rerender(tree({}, mockDarkTheme));
    const darkStyle = ticker.props.style;
    expect(darkStyle).not.toBe(lightStyle);
    expect(StyleSheet.flatten(darkStyle).color).toBe('#F7FAFC');

    view.rerender(tree({ onPressNetWorth: jest.fn() }, mockDarkTheme));
    expect(ticker.props.style).toBe(darkStyle);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);
    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.value.value).toBe('$1234');
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('updates the balance through the existing value while preserving style and sizing inputs', () => {
    const view = render(tree());
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    const initialValue = ticker.props.value;
    const initialStyle = ticker.props.style;
    const fontSizeByLength = ticker.props.fontSizeByLength;

    act(() => mockBalanceStore.setState({ value: { totalBalance: 9876 } }));
    view.rerender(tree());

    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.value.value).toBe('$9876');
    expect(ticker.props.style).toBe(initialStyle);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('updates currency through the existing value without changing ticker style or sizing inputs', () => {
    const view = render(tree());
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    const initialValue = ticker.props.value;
    const initialStyle = ticker.props.style;
    const fontSizeByLength = ticker.props.fontSizeByLength;
    expect(initialValue.value).toBe('$1234');

    act(() => mockCurrencyStore.setState({ currency: 'EUR' }));
    view.rerender(tree());

    expect(view.getByTestId('balance-ticker', includingHidden)).toBe(ticker);
    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.value.value).toBe('€1234');
    expect(ticker.props.style).toBe(initialStyle);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);

    act(() => mockCurrencyStore.setState({ currency: 'USD' }));
    view.rerender(tree());

    expect(ticker.props.value).toBe(initialValue);
    expect(ticker.props.value.value).toBe('$1234');
    expect(ticker.props.style).toBe(initialStyle);
    expect(ticker.props.fontSizeByLength).toBe(fontSizeByLength);
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it.each<HomeProjectionAvailability>(['ready', 'partial', 'empty', 'error'])(
    'does not retain a hidden balance Skeleton for %s data',
    availability => {
      act(() => mockBalanceStore.setState({ availability: availability }));
      const view = render(tree());

      expect(
        view.queryByTestId(
          E2E_ID.home.portfolioBalanceLoading,
          includingHidden,
        ),
      ).toBeNull();
      expect(
        StyleSheet.flatten(
          view.getByTestId(E2E_ID.home.portfolioBalanceValue, includingHidden)
            .props.style,
        ).display,
      ).toBeUndefined();
      expect(
        view.getByTestId('balance-ticker', includingHidden).props.value.value,
      ).toBe(availability === 'error' ? '--' : '$1234');
    },
  );

  it.each<HomeProjectionAvailability>(['unresolved', 'loading'])(
    'mounts the same loading geometry while balance is %s',
    availability => {
      act(() => mockBalanceStore.setState({ availability: availability }));
      const view = render(tree());
      const placeholder = view.getByTestId(E2E_ID.home.portfolioBalanceLoading);

      expect(placeholder.props).toMatchObject({ width: 181, height: 42 });
      expect(StyleSheet.flatten(placeholder.props.style)).toMatchObject({
        borderRadius: 8,
      });
      expect(
        StyleSheet.flatten(
          view.getByTestId(E2E_ID.home.portfolioBalanceValue, includingHidden)
            .props.style,
        ).display,
      ).toBe('none');
      expect(mockTickerMount).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps the balance ticker instance and layout through loading and resolution', () => {
    const view = render(tree());
    const balance = view.getByTestId(
      E2E_ID.home.portfolioBalanceValue,
      includingHidden,
    );
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    const balanceStyle = StyleSheet.flatten(balance.props.style);
    const tickerStyle = StyleSheet.flatten(ticker.props.style);

    act(() => mockBalanceStore.setState({ availability: 'loading' }));
    view.rerender(tree());
    expect(view.getByTestId(E2E_ID.home.portfolioBalanceLoading)).toBeTruthy();
    expect(
      view.getByTestId(E2E_ID.home.portfolioBalanceValue, includingHidden),
    ).toBe(balance);
    expect(view.getByTestId('balance-ticker', includingHidden)).toBe(ticker);

    act(() => mockBalanceStore.setState({ availability: 'ready' }));
    act(() => mockBalanceStore.setState({ value: { totalBalance: 9876 } }));
    view.rerender(tree());
    expect(
      view.queryByTestId(E2E_ID.home.portfolioBalanceLoading, includingHidden),
    ).toBeNull();
    expect(
      view.getByTestId(E2E_ID.home.portfolioBalanceValue, includingHidden),
    ).toBe(balance);
    expect(view.getByTestId('balance-ticker', includingHidden)).toBe(ticker);
    expect(StyleSheet.flatten(balance.props.style)).toEqual(balanceStyle);
    expect(StyleSheet.flatten(ticker.props.style)).toEqual(tickerStyle);
    expect(ticker.props.value.value).toBe('$9876');
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('pauses the balance ticker while net worth loading skeleton is shown', () => {
    act(() => mockBalanceStore.setState({ availability: 'loading' }));
    const view = render(tree());
    const ticker = view.getByTestId('balance-ticker', includingHidden);

    expect(ticker.props.active).toBe(false);
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();

    act(() => mockBalanceStore.setState({ availability: 'ready' }));
    view.rerender(tree());

    expect(
      view.getByTestId('balance-ticker', includingHidden).props.active,
    ).toBe(true);
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('unmounts the startup placeholder without remounting the balance ticker', () => {
    mockStartupReady = false;
    const view = render(tree());
    const ticker = view.getByTestId('balance-ticker', includingHidden);
    expect(view.getByTestId(E2E_ID.home.portfolioBalanceLoading)).toBeTruthy();

    mockStartupReady = true;
    view.rerender(tree());
    expect(
      view.queryByTestId(E2E_ID.home.portfolioBalanceLoading, includingHidden),
    ).toBeNull();
    expect(view.getByTestId('balance-ticker', includingHidden)).toBe(ticker);
    expect(mockTickerMount).toHaveBeenCalledTimes(1);
    expect(mockTickerUnmount).not.toHaveBeenCalled();
  });

  it('navigates to Home asset tab when pressing the right arrow button', () => {
    const onPressNetWorth = jest.fn();
    const view = render(tree({ onPressNetWorth }));
    const arrowBtn = view.getByTestId('home-balance-card-arrow');
    expect(view.getByTestId('arrow-circle-icon').props.backgroundColor).toBe(
      mockLightTheme.colors2024['neutral-bg-5'],
    );
    fireEvent.press(arrowBtn);
    expect(onPressNetWorth).toHaveBeenCalledTimes(1);
  });

  it('shows static PNG in All Wallets collapsed mode, hides it on expand, and fetches Top-10 curve only on expand', () => {
    const view = render(tree());

    // All Wallets 收起态展示静态 PNG，不提前请求 Top 10 曲线
    expect(view.getByTestId('home-mini-curve-placeholder').props.source).toBe(
      'mini-curve-up.png',
    );
    expect(view.queryByTestId('home-mini-curve-sparkline')).toBeNull();
    expect(refreshDayCurve).not.toHaveBeenCalled();

    // 涨跌切色仅体现在 PNG 与文字，不再渲染左侧彩色趋势箭头
    act(() => {
      mockChangeStore.setState({
        availability: 'ready',
        value: { rawChange: 50, changePercent: '5%', isLoss: false },
      });
    });
    expect(view.queryByTestId('home-balance-trend-up')).toBeNull();
    expect(view.queryByTestId('home-balance-trend-down')).toBeNull();
    expect(view.getByTestId('home-mini-curve-placeholder').props.source).toBe(
      'mini-curve-up.png',
    );

    act(() => {
      mockChangeStore.setState({
        availability: 'ready',
        value: { rawChange: -50, changePercent: '5%', isLoss: true },
      });
    });
    expect(view.queryByTestId('home-balance-trend-down')).toBeNull();
    expect(view.queryByTestId('home-balance-trend-up')).toBeNull();
    expect(view.getByTestId('home-mini-curve-placeholder').props.source).toBe(
      'mini-curve-loss.png',
    );

    // 点击展开后，上方 PNG 消失，但保留等宽占位避免余额字号跳动，且开始请求 Top 10 曲线
    const collapsedWidth = StyleSheet.flatten(
      view.getByTestId('home-mini-curve-placeholder-trigger').props.style,
    ).width;
    fireEvent.press(view.getByTestId(E2E_ID.home.portfolioCurveToggle), {
      stopPropagation: jest.fn(),
    });
    expect(view.queryByTestId('home-mini-curve-placeholder')).toBeNull();
    expect(
      StyleSheet.flatten(view.getByTestId('home-mini-curve-spacer').props.style)
        .width,
    ).toBe(collapsedWidth);
    expect(refreshDayCurve).toHaveBeenCalledTimes(1);

    // 程序化折叠后 PNG 直接恢复完整展示，不重播 700ms 绘线动画
    mockWithTiming.mockClear();
    act(() => {
      setIsFoldMultiChart(true);
    });
    expect(view.getByTestId('home-mini-curve-placeholder')).toBeTruthy();
    expect(view.queryByTestId('home-mini-curve-spacer')).toBeNull();
    expect(
      mockWithTiming.mock.calls.some(
        ([, cfg]) =>
          typeof cfg === 'object' &&
          cfg !== null &&
          (cfg as { duration?: number }).duration === 700,
      ),
    ).toBe(false);
  });

  it('requests and renders real 24h mini curve in Single Address mode and hides it when expanded', () => {
    const singleAddr = '0xAbCd000000000000000000000000000000001234';
    act(() => {
      mockEffectiveHomeStore.setState({
        mode: 'single',
        singleAccount: {
          address: singleAddr,
          type: 'Simple Key Pair',
          brandName: 'Private Key',
        },
        canUseAllMode: true,
        isUsingAllMode: false,
      });
    });
    mockCurveList = [
      {
        timestamp: 1,
        value: 100,
        rawChange: 0,
        changePercent: '0%',
        isLoss: false,
        clockTimeString: '00:00',
      },
      {
        timestamp: 2,
        value: 120,
        rawChange: 20,
        changePercent: '20%',
        isLoss: false,
        clockTimeString: '12:00',
      },
    ];
    act(() => {
      mockCurveStore.setState({
        availability: 'ready',
        selectionSignature: singleAddr.toLowerCase(),
        activity: { isFetchingRemote: false },
      });
    });

    const view = render(tree());

    expect(refreshDayCurve).toHaveBeenCalledWith({
      addresses: [singleAddr.toLowerCase()],
      force: false,
      reason: 'manual_refresh',
    });
    expect(view.getByTestId('home-mini-curve-sparkline')).toBeTruthy();
    expect(view.queryByTestId('home-mini-curve-placeholder')).toBeNull();

    // 单地址迷你曲线在流内占位（复用 charHeader 的 gap: 8 保持 8px 间距），视觉上贴顶贴底铺满卡片高度
    const triggerStyle = StyleSheet.flatten(
      view.getByTestId('home-mini-curve-trigger').props.style,
    );
    const sparklineCanvasStyle = StyleSheet.flatten(
      view.getByTestId('home-mini-curve-sparkline').props.style,
    );
    expect(triggerStyle.marginLeft).toBeUndefined();
    expect(sparklineCanvasStyle).toMatchObject({
      position: 'absolute',
      left: 0,
      top: -16,
      height: 100,
    });
    expect(sparklineCanvasStyle.width).toBeGreaterThan(triggerStyle.width);

    // 点击 24h change 展开完整曲线时，上方小曲线消失但保留等宽占位防止左侧余额跳动
    fireEvent.press(view.getByTestId(E2E_ID.home.portfolioCurveToggle), {
      stopPropagation: jest.fn(),
    });
    expect(getIsFoldMultiChart()).toBe(false);
    expect(view.queryByTestId('home-mini-curve-sparkline')).toBeNull();
    expect(
      StyleSheet.flatten(view.getByTestId('home-mini-curve-spacer').props.style)
        .width,
    ).toBe(triggerStyle.width);

    // 收起后上方小曲线直接完整展示，不重播 900ms 从左到右绘线动画
    mockWithTiming.mockClear();
    act(() => {
      setIsFoldMultiChart(true);
    });
    expect(view.getByTestId('home-mini-curve-sparkline')).toBeTruthy();
    expect(
      mockWithTiming.mock.calls.some(
        ([, cfg]) =>
          typeof cfg === 'object' &&
          cfg !== null &&
          (cfg as { duration?: number }).duration === 900,
      ),
    ).toBe(false);
  });

  it('navigates to assets tab on right-side preview, card header, or expanded spacer press and reserves only 24h change row for toggling curve', () => {
    const onPressNetWorth = jest.fn();
    const onToggleCurve = jest.fn();
    const view = render(tree({ onPressNetWorth, onToggleCurve }));

    // All Wallets 收起态：点击右侧预览图或卡片空白区应进入资产页，不展开大曲线
    expect(getIsFoldMultiChart()).toBe(true);
    fireEvent.press(view.getByTestId('home-mini-curve-placeholder-trigger'), {
      stopPropagation: jest.fn(),
    });
    expect(getIsFoldMultiChart()).toBe(true);
    expect(onPressNetWorth).toHaveBeenCalledTimes(1);
    expect(onToggleCurve).not.toHaveBeenCalled();

    fireEvent.press(view.getByTestId('home-balance-card-header'), {
      stopPropagation: jest.fn(),
    });
    expect(getIsFoldMultiChart()).toBe(true);
    expect(onPressNetWorth).toHaveBeenCalledTimes(2);
    expect(onToggleCurve).not.toHaveBeenCalled();

    // 仅 24h change 行用于展开/收起大曲线，不触发进入资产页
    fireEvent.press(view.getByTestId(E2E_ID.home.portfolioCurveToggle), {
      stopPropagation: jest.fn(),
    });
    expect(getIsFoldMultiChart()).toBe(false);
    expect(onToggleCurve).toHaveBeenCalledWith(true);
    expect(onPressNetWorth).toHaveBeenCalledTimes(2);
    expect(view.queryByTestId('home-mini-curve-placeholder')).toBeNull();

    // 展开态点击右侧占位框同样收起曲线并进入资产页
    fireEvent.press(view.getByTestId('home-mini-curve-spacer'), {
      stopPropagation: jest.fn(),
    });
    expect(getIsFoldMultiChart()).toBe(true);
    expect(onPressNetWorth).toHaveBeenCalledTimes(3);

    // 单地址收起态：点击右侧迷你曲线进入资产页，不展开大曲线
    const singleAddr = '0xAbCd000000000000000000000000000000001234';
    mockCurveList = [
      {
        timestamp: 1,
        value: 100,
        rawChange: 0,
        changePercent: '0%',
        isLoss: false,
        clockTimeString: '00:00',
      },
      {
        timestamp: 2,
        value: 120,
        rawChange: 20,
        changePercent: '20%',
        isLoss: false,
        clockTimeString: '12:00',
      },
    ];
    act(() => {
      setIsFoldMultiChart(true);
      mockEffectiveHomeStore.setState({
        mode: 'single',
        singleAccount: {
          address: singleAddr,
          type: 'Simple Key Pair',
          brandName: 'Private Key',
        },
        canUseAllMode: true,
        isUsingAllMode: false,
      });
      mockCurveStore.setState({
        availability: 'ready',
        selectionSignature: singleAddr.toLowerCase(),
        activity: { isFetchingRemote: false },
      });
    });

    // 单地址收起态：点击右侧迷你曲线槽位直接进入资产页，不展开大曲线
    fireEvent.press(view.getByTestId('home-mini-curve-trigger'), {
      stopPropagation: jest.fn(),
    });
    expect(getIsFoldMultiChart()).toBe(true);
    expect(view.getByTestId('home-mini-curve-sparkline')).toBeTruthy();
    expect(onPressNetWorth).toHaveBeenCalledTimes(4);
    expect(onToggleCurve).toHaveBeenCalledTimes(1);
  });

  it('shows loading skeleton instead of drawing previous address curve when switching Single Address A -> B', () => {
    const addrA = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const addrB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    act(() => {
      mockEffectiveHomeStore.setState({
        mode: 'single',
        singleAccount: {
          address: addrA,
          type: 'Simple Key Pair',
          brandName: 'Private Key',
        },
        canUseAllMode: true,
        isUsingAllMode: false,
      });
    });
    mockCurveList = [
      {
        timestamp: 1,
        value: 100,
        rawChange: 0,
        changePercent: '0%',
        isLoss: false,
        clockTimeString: '00:00',
      },
      {
        timestamp: 2,
        value: 150,
        rawChange: 50,
        changePercent: '50%',
        isLoss: false,
        clockTimeString: '12:00',
      },
    ];
    act(() => {
      mockCurveStore.setState({
        availability: 'ready',
        selectionSignature: addrA,
        activity: { isFetchingRemote: false },
      });
    });

    const view = render(tree());
    expect(view.getByTestId('home-mini-curve-sparkline')).toBeTruthy();

    // 切到单地址 B，但曲线投影仍归属 A：不得把 A 的曲线画给 B，且铺底背景静默隐藏不铺大灰块
    act(() => {
      mockEffectiveHomeStore.setState({
        mode: 'single',
        singleAccount: {
          address: addrB,
          type: 'Simple Key Pair',
          brandName: 'Private Key',
        },
        canUseAllMode: true,
        isUsingAllMode: false,
      });
    });
    expect(view.queryByTestId('home-mini-curve-sparkline')).toBeNull();
    expect(view.queryByTestId('home-mini-curve-loading')).toBeNull();

    // 曲线投影同步归属 B 后才绘制 B 的真实曲线
    act(() => {
      mockCurveStore.setState({
        availability: 'ready',
        selectionSignature: addrB,
        activity: { isFetchingRemote: false },
      });
    });
    expect(view.getByTestId('home-mini-curve-sparkline')).toBeTruthy();
  });

  it('pauses Single Address mini curve updates while Overview RenderActivityBoundary is inactive', () => {
    const singleAddr = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    act(() => {
      mockEffectiveHomeStore.setState({
        mode: 'single',
        singleAccount: {
          address: singleAddr,
          type: 'Simple Key Pair',
          brandName: 'Private Key',
        },
        canUseAllMode: true,
        isUsingAllMode: false,
      });
    });
    mockCurveList = [];
    act(() => {
      mockCurveStore.setState({
        availability: 'loading',
        selectionSignature: singleAddr,
        activity: { isFetchingRemote: true },
      });
    });

    const renderTree = (active: boolean) => (
      <ScreenStoreActivityProvider label="curve-test-home">
        <RenderActivityBoundary active={active} label="curve-test-overview">
          {tree()}
        </RenderActivityBoundary>
      </ScreenStoreActivityProvider>
    );

    const view = render(renderTree(true));
    expect(view.queryByTestId('home-mini-curve-sparkline')).toBeNull();

    // 切走 Overview Tab 后，后台曲线返回不得唤醒离屏迷你曲线重绘
    view.rerender(renderTree(false));
    const renderCountBeforeUpdate = mockCurveProviderRender.mock.calls.length;
    mockCurveList = [
      {
        timestamp: 1,
        value: 100,
        rawChange: 0,
        changePercent: '0%',
        isLoss: false,
        clockTimeString: '00:00',
      },
      {
        timestamp: 2,
        value: 120,
        rawChange: 20,
        changePercent: '20%',
        isLoss: false,
        clockTimeString: '12:00',
      },
    ];
    act(() => {
      mockCurveStore.setState({
        availability: 'ready',
        selectionSignature: singleAddr,
        activity: { isFetchingRemote: false },
      });
    });

    expect(mockCurveProviderRender).toHaveBeenCalledTimes(
      renderCountBeforeUpdate,
    );
    expect(
      view.queryByTestId('home-mini-curve-sparkline', includingHidden),
    ).toBeNull();

    // 回到 Overview Tab 后立即渲染已就绪的迷你曲线
    view.rerender(renderTree(true));
    expect(view.getByTestId('home-mini-curve-sparkline')).toBeTruthy();
  });

  it('shows CurveLoader during All-Wallets loading with empty curve and hides All-Wallets PNG while accounts are unresolved', () => {
    act(() => {
      mockCurveStore.setState({
        availability: 'unresolved',
        selectionSignature: '',
        activity: { isFetchingRemote: false },
      });
    });
    const view = render(tree());
    // 冷启动账户未解析时展示骨架屏，避免单钱包用户闪现 All Wallets PNG
    expect(view.getByTestId('home-mini-curve-loading')).toBeTruthy();
    expect(view.queryByTestId('home-mini-curve-placeholder')).toBeNull();

    // 收起态即使曲线处于 loading 也不得挂载隐藏的 CurveLoader，避免骨架屏动画永久空转
    act(() => {
      mockCurveStore.setState({
        availability: 'loading',
        selectionSignature: '',
        activity: { isFetchingRemote: false },
      });
    });
    expect(
      view.queryByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
    ).toBeNull();
    expect(view.getByTestId('home-mini-curve-placeholder')).toBeTruthy();

    // All Wallets 展开且曲线数据为空、处于 loading（含 200ms debounce）时展示 CurveLoader 而非 114px 空白
    act(() => {
      setIsFoldMultiChart(false);
    });
    expect(
      view.getByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
    ).toBeTruthy();
  });

  it('keeps expanded LineChart unmounted while collapsed in Single Address mode, mounts on expand, unmounts after collapse, and renders mini-curve directly without reveal transform', () => {
    jest.useFakeTimers();
    try {
      const singleAddr = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
      act(() => {
        mockEffectiveHomeStore.setState({
          mode: 'single',
          singleAccount: {
            address: singleAddr,
            type: 'Simple Key Pair',
            brandName: 'Private Key',
          },
          canUseAllMode: true,
          isUsingAllMode: false,
        });
      });
      mockCurveList = [
        {
          timestamp: 1,
          value: 100,
          rawChange: 0,
          changePercent: '0%',
          isLoss: false,
          clockTimeString: '00:00',
        },
        {
          timestamp: 2,
          value: 120,
          rawChange: 20,
          changePercent: '20%',
          isLoss: false,
          clockTimeString: '12:00',
        },
      ];
      act(() => {
        mockCurveStore.setState({
          availability: 'ready',
          selectionSignature: singleAddr,
          activity: { isFetchingRemote: false },
        });
      });

      const view = render(tree());

      // 默认折叠态即使单地址已有曲线数据，也不挂载重型大 <LineChart>
      expect(
        view.queryByTestId('home-expanded-line-chart', includingHidden),
      ).toBeNull();
      // 迷你曲线直接完整展示，不使用自左到右遮罩动画
      const sparklineStyle = StyleSheet.flatten(
        view.getByTestId('home-mini-curve-sparkline').props.style,
      );
      expect(sparklineStyle.transform).toBeUndefined();

      // 点击 24h change 展开后立刻挂载大 <LineChart>
      const mockedRefreshDayCurve = jest.mocked(refreshDayCurve);
      mockedRefreshDayCurve.mockClear();
      fireEvent.press(view.getByTestId(E2E_ID.home.portfolioCurveToggle), {
        stopPropagation: jest.fn(),
      });
      expect(
        view.getByTestId('home-expanded-line-chart', includingHidden),
      ).toBeTruthy();
      expect(mockedRefreshDayCurve).toHaveBeenCalledTimes(1);

      // 收起期间短暂保留用于 300ms 合拢动画，动画结束后自动卸载；收起重新展示迷你曲线不得重复触发 refreshDayCurve
      act(() => {
        setIsFoldMultiChart(true);
      });
      expect(
        view.getByTestId('home-expanded-line-chart', includingHidden),
      ).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(320);
      });
      expect(
        view.queryByTestId('home-expanded-line-chart', includingHidden),
      ).toBeNull();
      expect(mockedRefreshDayCurve).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps Skeleton instead of flashing All-Wallets PNG when accounts are not resolved yet even if curveAvailability is loading', () => {
    act(() => {
      mockEffectiveHomeStore.setState({
        mode: 'all',
        singleAccount: null,
        canUseAllMode: true,
        isUsingAllMode: true,
        hasResolvedAccounts: false,
      } as any);
      mockCurveStore.setState({
        availability: 'loading',
        selectionSignature: '',
        activity: { isFetchingRemote: false },
      });
    });

    const view = render(tree());
    expect(view.getByTestId('home-mini-curve-loading')).toBeTruthy();
    expect(view.queryByTestId('home-mini-curve-placeholder')).toBeNull();

    // 账户解析完成后才展示 All Wallets 静态 PNG
    act(() => {
      mockEffectiveHomeStore.setState({
        mode: 'all',
        singleAccount: null,
        canUseAllMode: true,
        isUsingAllMode: true,
        hasResolvedAccounts: true,
      } as any);
    });
    expect(view.getByTestId('home-mini-curve-placeholder')).toBeTruthy();
  });

  it('keeps expanded LineChart mounted during background refresh, renders flat line when empty, and folds on balance arrow press', () => {
    const onPressNetWorth = jest.fn();
    mockCurveList = [
      {
        timestamp: 1,
        value: 100,
        rawChange: 0,
        changePercent: '0%',
        isLoss: false,
        clockTimeString: '00:00',
      },
      {
        timestamp: 2,
        value: 120,
        rawChange: 20,
        changePercent: '20%',
        isLoss: false,
        clockTimeString: '12:00',
      },
    ];
    const view = render(tree({ onPressNetWorth }));
    act(() => {
      setIsFoldMultiChart(false);
      mockCurveStore.setState({ activity: { isFetchingRemote: true } });
    });

    // 已有曲线数据时后台刷新不得卸载 LineChart 闪骨架屏
    expect(
      view.getByTestId('home-expanded-line-chart', includingHidden),
    ).toBeTruthy();
    expect(
      view.queryByTestId(E2E_ID.home.portfolioCurveLoading, includingHidden),
    ).toBeNull();

    // 空数据且非 loading 展开态展示平直线兜底而非空白
    mockCurveList = [];
    act(() => {
      mockCurveStore.setState({
        availability: 'empty',
        activity: { isFetchingRemote: false },
      });
    });
    view.rerender(tree({ onPressNetWorth }));
    expect(
      view.getByTestId('home-expanded-flat-chart', includingHidden),
    ).toBeTruthy();

    // 点余额卡右侧箭头跳转资产页时同步收起曲线
    fireEvent.press(view.getByTestId('home-balance-card-arrow'));
    expect(onPressNetWorth).toHaveBeenCalledTimes(1);
    expect(getIsFoldMultiChart()).toBe(true);
  });

  it('updates 24h change text immediately on selection switch while preserving 300ms debounce within the same selection', () => {
    jest.useFakeTimers();
    try {
      act(() => {
        mockChangeStore.setState({
          availability: 'ready',
          selectionGeneration: 1,
          value: { rawChange: 10, changePercent: '1.00%', isLoss: false },
        });
      });

      const view = render(tree());
      const getPercentText = () =>
        view
          .getByTestId(E2E_ID.home.portfolioCurveToggle)
          .findAll(node => typeof node.props.animatedProps?.text === 'string')
          .map(node => node.props.animatedProps.text as string)[0];

      expect(getPercentText()).toContain('+1.00%');

      // 同地址远端刷新：仍受 300ms 防抖保护
      act(() => {
        mockChangeStore.setState({
          availability: 'ready',
          selectionGeneration: 1,
          value: { rawChange: 25, changePercent: '2.50%', isLoss: false },
        });
      });
      expect(getPercentText()).toContain('+1.00%');

      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(getPercentText()).toContain('+2.50%');

      // 切换地址（selectionGeneration 变更）：不等待 300ms，立即对齐新地址数值
      act(() => {
        mockChangeStore.setState({
          availability: 'ready',
          selectionGeneration: 2,
          value: { rawChange: -80, changePercent: '8.00%', isLoss: true },
        });
      });
      expect(getPercentText()).toContain('-8.00%');
    } finally {
      jest.useRealTimers();
    }
  });

  it('uses monotone curve and insets expanded LineChart plot width so edge and peak dots are not clipped', () => {
    mockCurveList = [
      {
        timestamp: 1,
        value: 100,
        rawChange: 0,
        change: '$0.00',
        changePercent: '0.00%',
        isLoss: false,
        clockTimeString: '00:00',
        dateTimeString: '01/01 00:00',
      },
      {
        timestamp: 2,
        value: 120,
        rawChange: 20,
        change: '$20.00',
        changePercent: '20.00%',
        isLoss: false,
        clockTimeString: '01:00',
        dateTimeString: '01/01 01:00',
      },
    ];
    act(() => {
      mockCurveStore.setState({
        availability: 'ready',
        activity: { isFetchingRemote: false },
      });
    });

    const view = render(tree());
    act(() => {
      setIsFoldMultiChart(false);
    });

    const clipContainer = view.getByTestId(
      'home-expanded-line-chart',
      includingHidden,
    );
    const lineChart = view.getByTestId('mock-line-chart', includingHidden);
    const crosshair = view.getByTestId(
      'mock-cursor-crosshair',
      includingHidden,
    );

    const clipWidth = StyleSheet.flatten(clipContainer.props.style).width;
    const outerSize = crosshair.props.outerSize as number;
    const expectedInset = 8;

    const plotContainer = view.getByTestId(
      'home-expanded-line-chart-plot',
      includingHidden,
    );

    expect(outerSize).toBe(12);
    expect(lineChart.props.shape).toBe(require('d3-shape').curveMonotoneX);
    expect(lineChart.props.width).toBe(clipWidth - expectedInset * 2);
    expect(StyleSheet.flatten(plotContainer.props.style)).toMatchObject({
      width: clipWidth,
      paddingHorizontal: expectedInset,
    });
  });

  it('hides decimals for balances over 1 million in both summary and expanded curve points', () => {
    mockFormatSmallCurrencyValueParts.mockClear();
    mockCurveList = [
      {
        timestamp: 1,
        value: 1_234_567.89,
        rawChange: 100,
        changePercent: '1%',
        isLoss: false,
        clockTimeString: '00:00',
      },
    ];
    mockBalanceStore.setState({
      availability: 'ready',
      value: { totalBalance: 1_234_567.89 },
    });

    render(tree());
    act(() => {
      setIsFoldMultiChart(false);
    });

    expect(mockFormatSmallCurrencyValueParts).toHaveBeenCalledWith(
      1_234_567.89,
      expect.objectContaining({
        formatMillion: false,
        decimalOverMillion: 0,
      }),
    );
    expect(
      mockFormatSmallCurrencyValueParts.mock.calls.every(
        ([, options]) => options.decimalOverMillion === 0,
      ),
    ).toBe(true);
  });

  it('shrinks 24h change typography, arrow, and mini curve slot on narrow (<= 375dp) screens while protecting 24h suffix from clipping', () => {
    const dimensionsMod = require('@/core/dimensions');
    const spy = jest
      .spyOn(dimensionsMod, 'useWindowDimensions')
      .mockReturnValue({
        width: 360,
        height: 804,
        scale: 3,
        fontScale: 1,
      });

    try {
      mockEffectiveHomeStore.setState({
        mode: 'single',
        singleAccount: {
          address: '0x1111111111111111111111111111111111111111',
          type: 'Simple Key Pair',
          brandName: 'Private Key',
        },
        canUseAllMode: true,
        isUsingAllMode: false,
      });
      mockChangeStore.setState({
        availability: 'ready',
        selectionGeneration: 1,
        value: {
          rawChange: 12.34,
          changePercent: '0.27%',
          isLoss: false,
        },
      });

      const view = render(tree());
      const toggle = view.getByTestId(E2E_ID.home.portfolioCurveToggle);
      const rowContent = toggle.find(
        node => node.props.pointerEvents === 'none',
      );
      const percentNode = toggle.findAll(
        node =>
          typeof node.props.animatedProps?.text === 'string' &&
          node.props.animatedProps.text.includes('0.27%'),
      )[0];
      const timeNode = toggle.findAll(
        node => node.props.animatedProps?.text === '24h',
      )[0];
      const arrowNode = toggle.find(node => node.props.viewBox === '0 0 24 24');

      expect(StyleSheet.flatten(rowContent.props.style)).toMatchObject({
        flexShrink: 1,
        minWidth: 0,
      });
      expect(percentNode?.props.numberOfLines).toBe(1);
      expect(percentNode?.props.ellipsizeMode).toBe('tail');
      expect(
        StyleSheet.flatten(percentNode?.props.style as never),
      ).toMatchObject({
        fontSize: 12,
        lineHeight: 18,
        flexShrink: 1,
        minWidth: 0,
      });
      expect(timeNode?.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(timeNode?.props.style as never)).toMatchObject({
        fontSize: 12,
        lineHeight: 18,
        flexShrink: 0,
      });
      expect(arrowNode.props.width).toBe(14);
      expect(arrowNode.props.height).toBe(14);
      expect(StyleSheet.flatten(arrowNode.props.style)).toMatchObject({
        flexShrink: 0,
      });

      const triggerStyle = StyleSheet.flatten(
        view.getByTestId('home-mini-curve-trigger').props.style,
      );
      expect(triggerStyle.width).toBe(76);

      // Narrow screen + long 24h text (> 20 chars, e.g. BTC/ETH) drops one more tier to 11px
      view.unmount();
      mockChangeStore.setState({
        availability: 'ready',
        selectionGeneration: 2,
        value: {
          rawChange: 123456789,
          changePercent: '0.27%',
          isLoss: false,
        },
      });
      const narrowLongView = render(tree());
      const narrowLongToggle = narrowLongView.getByTestId(
        E2E_ID.home.portfolioCurveToggle,
      );
      const narrowLongPercentNode = narrowLongToggle.findAll(
        node =>
          typeof node.props.animatedProps?.text === 'string' &&
          node.props.animatedProps.text.includes('0.27%'),
      )[0];
      const narrowLongTimeNode = narrowLongToggle.findAll(
        node => node.props.animatedProps?.text === '24h',
      )[0];
      expect(
        StyleSheet.flatten(narrowLongPercentNode?.props.style as never)
          .fontSize,
      ).toBe(11);
      expect(
        StyleSheet.flatten(narrowLongTimeNode?.props.style as never).fontSize,
      ).toBe(11);

      // Wider screen (> 375dp) with 21-22 chars drops to 13px/16px arrow
      narrowLongView.unmount();
      spy.mockReturnValue({
        width: 390,
        height: 844,
        scale: 3,
        fontScale: 1,
      });
      mockChangeStore.setState({
        availability: 'ready',
        selectionGeneration: 3,
        value: {
          rawChange: 12345678,
          changePercent: '0.27%',
          isLoss: false,
        },
      });
      const wideLongView = render(tree());
      const wideLongToggle = wideLongView.getByTestId(
        E2E_ID.home.portfolioCurveToggle,
      );
      const wideLongPercentNode = wideLongToggle.findAll(
        node =>
          typeof node.props.animatedProps?.text === 'string' &&
          node.props.animatedProps.text.includes('0.27%'),
      )[0];
      const wideLongTimeNode = wideLongToggle.findAll(
        node => node.props.animatedProps?.text === '24h',
      )[0];
      const wideLongArrowNode = wideLongToggle.find(
        node => node.props.viewBox === '0 0 24 24',
      );
      expect(
        StyleSheet.flatten(wideLongPercentNode?.props.style as never).fontSize,
      ).toBe(13);
      expect(
        StyleSheet.flatten(wideLongTimeNode?.props.style as never).fontSize,
      ).toBe(13);
      expect(wideLongArrowNode.props.width).toBe(16);

      // Wider screen (> 375dp) with > 22 chars drops to 12px/14px arrow
      wideLongView.unmount();
      mockChangeStore.setState({
        availability: 'ready',
        selectionGeneration: 4,
        value: {
          rawChange: 1234567890,
          changePercent: '0.27%',
          isLoss: false,
        },
      });
      const wideExtraLongView = render(tree());
      const wideExtraLongToggle = wideExtraLongView.getByTestId(
        E2E_ID.home.portfolioCurveToggle,
      );
      const wideExtraLongPercentNode = wideExtraLongToggle.findAll(
        node =>
          typeof node.props.animatedProps?.text === 'string' &&
          node.props.animatedProps.text.includes('0.27%'),
      )[0];
      const wideExtraLongTimeNode = wideExtraLongToggle.findAll(
        node => node.props.animatedProps?.text === '24h',
      )[0];
      const wideExtraLongArrowNode = wideExtraLongToggle.find(
        node => node.props.viewBox === '0 0 24 24',
      );
      expect(
        StyleSheet.flatten(wideExtraLongPercentNode?.props.style as never)
          .fontSize,
      ).toBe(12);
      expect(
        StyleSheet.flatten(wideExtraLongTimeNode?.props.style as never)
          .fontSize,
      ).toBe(12);
      expect(wideExtraLongArrowNode.props.width).toBe(14);

      // Wider screen (> 375dp) with normal text keeps default 14px font, 16px arrow, and 100dp slot
      wideExtraLongView.unmount();
      mockChangeStore.setState({
        availability: 'ready',
        selectionGeneration: 5,
        value: {
          rawChange: 12.34,
          changePercent: '0.27%',
          isLoss: false,
        },
      });
      const wideView = render(tree());
      const wideToggle = wideView.getByTestId(E2E_ID.home.portfolioCurveToggle);
      const widePercentNode = wideToggle.findAll(
        node =>
          typeof node.props.animatedProps?.text === 'string' &&
          node.props.animatedProps.text.includes('0.27%'),
      )[0];
      const wideTimeNode = wideToggle.findAll(
        node => node.props.animatedProps?.text === '24h',
      )[0];
      const wideArrowNode = wideToggle.find(
        node => node.props.viewBox === '0 0 24 24',
      );
      expect(
        StyleSheet.flatten(widePercentNode?.props.style as never).fontSize,
      ).toBe(14);
      expect(
        StyleSheet.flatten(wideTimeNode?.props.style as never).fontSize,
      ).toBe(14);
      expect(wideArrowNode.props.width).toBe(16);
      expect(
        StyleSheet.flatten(
          wideView.getByTestId('home-mini-curve-trigger').props.style,
        ).width,
      ).toBe(100);
    } finally {
      spy.mockRestore();
    }
  });
});
