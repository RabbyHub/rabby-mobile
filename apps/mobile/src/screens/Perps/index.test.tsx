import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PerpsOriginScreen } from './index';

jest.mock('@/devtools/perpsAnnouncementScenarios/ui', () => ({
  PerpsAnnouncementScenarioPicker: () => null,
}));

const mockWithTiming = jest.fn((value: number) => value);
const mockMakeMutable = jest.fn((value: number) => ({ value }));

jest.mock('react-native-reanimated', () => ({
  Easing: { cubic: 'cubic', out: (easing: unknown) => easing },
  ReduceMotion: { System: 'system' },
  cancelAnimation: jest.fn(),
  makeMutable: (value: number) => mockMakeMutable(value),
  useReducedMotion: () => false,
  withTiming: (value: number) => mockWithTiming(value),
}));

// The mode is saved once the pressed switch has travelled.
const finishTravel = () => act(async () => jest.runOnlyPendingTimers());

const mockSetViewMode = jest.fn(async () => true);
const mockUseEnsurePerpsRuntime = jest.fn();
const mockPrefetchBaseline = jest.fn();
const mockCancelEntryIntent = jest.fn();
const mockPrewarmEntryIntent = jest.fn(() => mockCancelEntryIntent);
const mockHidePortfolioBreakdown = jest.fn();
const mockRemoveBeforeRemoveListener = jest.fn();
const mockAddListener = jest.fn(
  (
    event: string,
    listener: (event: { preventDefault: () => void }) => void,
  ) => {
    mockNavigationListeners.set(event, listener);
    return mockRemoveBeforeRemoveListener;
  },
);
let mockRouteParams: { initialViewMode?: 'pro' } | undefined;
let mockRuntimeMounts = 0;
let mockRuntimeUnmounts = 0;
let mockMarketDataStatus: 'idle' | 'success' = 'idle';
const mockNavigationListeners = new Map<
  string,
  (event: { preventDefault: () => void }) => void
>();
let mockPortfolioBreakdownVisible = false;
let mockViewModeState = {
  hydrated: false,
  hasVisitedPro: false,
  viewMode: 'simple' as 'simple' | 'pro',
  savingMode: null as 'simple' | 'pro' | null,
  error: null as unknown,
  setViewMode: mockSetViewMode,
};

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: mockRouteParams }),
}));

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({
    addListener: mockAddListener,
  }),
}));

jest.mock('@/hooks/useTipsPopup', () => ({
  useHideTipsPopup: () => mockHidePortfolioBreakdown,
  useIsTipsPopupVisible: () => mockPortfolioBreakdownVisible,
}));

jest.mock('@/hooks/perps/usePerpsPermissionRefresh', () => ({
  usePerpsPermissionRefresh: jest.fn(),
}));

jest.mock('@/hooks/perps/usePerpsStore', () => {
  const state = { currentPerpsAccount: null, marketData: [{}] };
  const perpsStore = (selector: (value: object) => unknown) =>
    selector({ ...state, marketDataStatus: mockMarketDataStatus });
  perpsStore.getState = () => state;
  return { perpsStore };
});

jest.mock('../PerpsPro/model/market', () => ({
  buildPerpsProMarkets: () => [{ canonicalCoin: 'SUI' }],
}));

jest.mock('../PerpsPro/model/resolveInitialMarket', () => ({
  resolveInitialPerpsProMarket: () => ({ canonicalCoin: 'SUI' }),
}));

jest.mock('../PerpsPro/session/perpsProMarketSession', () => ({
  getPerpsProMarketSession: () => ({ marketKey: 'hyperliquid::SUI' }),
}));

jest.mock('../PerpsPro/scene/perpsProZeroAddressLeverageBaseline', () => ({
  prefetchPerpsProZeroAddressLeverageBaseline: (...args: unknown[]) =>
    mockPrefetchBaseline(...args),
}));

jest.mock('../PerpsPro/scene/perpsProEntryIntent', () => ({
  prewarmPerpsProEntryIntent: (...args: unknown[]) =>
    mockPrewarmEntryIntent(...args),
}));

jest.mock('@/hooks/perps/runtime/useEnsurePerpsRuntime', () => ({
  useEnsurePerpsRuntime: (() => {
    const ReactModule = require('react');
    return () => {
      mockUseEnsurePerpsRuntime();
      ReactModule.useEffect(() => {
        mockRuntimeMounts += 1;
        return () => {
          mockRuntimeUnmounts += 1;
        };
      }, []);
    };
  })(),
}));

jest.mock('./hooks/usePerpsViewMode', () => ({
  usePerpsViewMode: () => mockViewModeState,
}));

jest.mock('./PerpsSimpleScreen', () => {
  const ReactModule = require('react');
  const { Pressable, Text, View } = require('react-native');
  return {
    PerpsSimpleScreen: ({
      isModeSwitching,
      onPressInPro,
      onPressOutPro,
      onRegionAlertLayout,
      onSwitchToPro,
      showProNewBadge,
    }: {
      isModeSwitching: boolean;
      onPressInPro?: () => void;
      onPressOutPro?: () => void;
      onRegionAlertLayout?: (event: object) => void;
      onSwitchToPro: () => void;
      showProNewBadge?: boolean;
    }) =>
      ReactModule.createElement(
        View,
        {
          accessibilityLabel: `new:${String(showProNewBadge)}`,
          testID: 'simple-scene',
        },
        ReactModule.createElement(Text, null, 'Simple scene'),
        ReactModule.createElement(View, {
          onLayout: onRegionAlertLayout,
          testID: 'simple-region-alert',
        }),
        ReactModule.createElement(Pressable, {
          accessibilityState: { disabled: isModeSwitching },
          disabled: isModeSwitching,
          onPress: onSwitchToPro,
          onPressIn: onPressInPro,
          onPressOut: onPressOutPro,
          testID: 'switch-to-pro',
        }),
      ),
  };
});

jest.mock('../PerpsPro', () => {
  const ReactModule = require('react');
  const { Pressable, Text, View } = require('react-native');
  const {
    usePerpsModeProgress,
  } = require('../PerpsShared/perpsModeTransition');
  return {
    PerpsProScreen: ({
      initialRegionAlertLayout,
      isModeSwitching,
      onSwitchToSimple,
    }: {
      initialRegionAlertLayout?: { height: number; width: number } | null;
      isModeSwitching: boolean;
      onSwitchToSimple: () => void;
    }) =>
      ReactModule.createElement(
        View,
        {
          accessibilityLabel: initialRegionAlertLayout
            ? `${initialRegionAlertLayout.width}:${initialRegionAlertLayout.height}`
            : 'no-alert-layout',
          // Position its header's switch is mounted at.
          accessibilityValue: { now: usePerpsModeProgress().value },
          testID: 'pro-scene',
        },
        ReactModule.createElement(Text, null, 'Pro scene'),
        ReactModule.createElement(Pressable, {
          accessibilityState: { disabled: isModeSwitching },
          disabled: isModeSwitching,
          onPress: onSwitchToSimple,
          testID: 'switch-to-simple',
        }),
      ),
  };
});

describe('PerpsOriginScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteParams = undefined;
    mockRuntimeMounts = 0;
    mockRuntimeUnmounts = 0;
    mockMarketDataStatus = 'idle';
    mockNavigationListeners.clear();
    mockPortfolioBreakdownVisible = false;
    mockViewModeState = {
      hydrated: false,
      hasVisitedPro: false,
      viewMode: 'simple',
      savingMode: null,
      error: null,
      setViewMode: mockSetViewMode,
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps both scenes unmounted while the native route background owns hydration', () => {
    const screen = render(<PerpsOriginScreen />);

    expect(screen.queryByTestId('simple-scene')).toBeNull();
    expect(screen.queryByTestId('pro-scene')).toBeNull();
    expect(screen.toJSON()).toBeNull();
    expect(mockRuntimeMounts).toBe(1);
  });

  it('prewarms the saved Pro market while the Simple scene is visible', () => {
    mockMarketDataStatus = 'success';
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
      viewMode: 'simple',
    };

    render(<PerpsOriginScreen />);

    expect(mockPrefetchBaseline).toHaveBeenCalledWith('SUI');
  });

  it('shows the New badge only before the persisted Pro visit', () => {
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
      hasVisitedPro: false,
    };
    const screen = render(<PerpsOriginScreen />);
    expect(screen.getByTestId('simple-scene').props.accessibilityLabel).toBe(
      'new:true',
    );

    mockViewModeState = {
      ...mockViewModeState,
      hasVisitedPro: true,
    };
    screen.rerender(<PerpsOriginScreen />);
    expect(screen.getByTestId('simple-scene').props.accessibilityLabel).toBe(
      'new:false',
    );
  });

  it('switches mutually exclusive scenes without remounting the route Runtime', async () => {
    jest.useFakeTimers();
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
    };
    const screen = render(<PerpsOriginScreen />);

    expect(screen.getByTestId('simple-scene')).toBeOnTheScreen();
    expect(screen.queryByTestId('pro-scene')).toBeNull();
    expect(mockRuntimeMounts).toBe(1);

    fireEvent(screen.getByTestId('simple-region-alert'), 'layout', {
      nativeEvent: { layout: { height: 52, width: 361, x: 16, y: 56 } },
    });

    fireEvent.press(screen.getByTestId('switch-to-pro'));
    await finishTravel();
    expect(mockSetViewMode).toHaveBeenCalledWith('pro');
    expect(mockHidePortfolioBreakdown).toHaveBeenCalledTimes(1);

    mockViewModeState = {
      ...mockViewModeState,
      viewMode: 'pro',
    };
    screen.rerender(<PerpsOriginScreen />);

    expect(screen.queryByTestId('simple-scene')).toBeNull();
    expect(screen.getByTestId('pro-scene')).toBeOnTheScreen();
    expect(screen.getByTestId('pro-scene').props.accessibilityLabel).toBe(
      '361:52',
    );
    expect(mockRuntimeMounts).toBe(1);
    expect(mockRuntimeUnmounts).toBe(0);

    fireEvent.press(screen.getByTestId('switch-to-simple'));
    await finishTravel();
    expect(mockSetViewMode).toHaveBeenCalledWith('simple');
    expect(mockHidePortfolioBreakdown).toHaveBeenCalledTimes(2);
  });

  it('enters at the saved mode without animating the switch', () => {
    const screen = render(<PerpsOriginScreen />);
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
      viewMode: 'pro',
    };
    screen.rerender(<PerpsOriginScreen />);

    expect(mockMakeMutable.mock.calls).toEqual([[1]]);
    expect(mockWithTiming).not.toHaveBeenCalled();
  });

  it('moves the switch on press, saves once it has travelled and returns it when the save fails', async () => {
    jest.useFakeTimers();
    mockSetViewMode.mockResolvedValueOnce(false);
    mockViewModeState = { ...mockViewModeState, hydrated: true };
    const screen = render(<PerpsOriginScreen />);

    fireEvent.press(screen.getByTestId('switch-to-pro'));
    // A press during the travel is ignored.
    fireEvent.press(screen.getByTestId('switch-to-pro'));
    expect(mockWithTiming.mock.calls).toEqual([[1]]);
    expect(mockSetViewMode).not.toHaveBeenCalled();

    await finishTravel();
    expect(mockSetViewMode).toHaveBeenCalledTimes(1);
    expect(mockWithTiming.mock.calls).toEqual([[1], [0]]);
  });

  it('mounts the switch of the other scene at rest while the pressed one travels', () => {
    // The pressed switch is part of the way to Pro when the Pro scene arrives.
    mockWithTiming.mockReturnValueOnce(0.4);
    mockViewModeState = { ...mockViewModeState, hydrated: true };
    const screen = render(<PerpsOriginScreen />);

    fireEvent.press(screen.getByTestId('switch-to-pro'));
    mockViewModeState = { ...mockViewModeState, viewMode: 'pro' };
    screen.rerender(<PerpsOriginScreen />);

    expect(mockMakeMutable.mock.results[0].value.value).toBe(0.4);
    expect(screen.getByTestId('pro-scene').props.accessibilityValue).toEqual({
      now: 1,
    });
  });

  it('starts the exact Pro intent on press-in and cancels an abandoned press', () => {
    jest.useFakeTimers();
    mockMarketDataStatus = 'success';
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
    };
    const screen = render(<PerpsOriginScreen />);

    fireEvent(screen.getByTestId('switch-to-pro'), 'pressIn');
    expect(mockPrewarmEntryIntent).toHaveBeenCalledWith({
      accountAddress: undefined,
      market: { canonicalCoin: 'SUI' },
    });

    fireEvent(screen.getByTestId('switch-to-pro'), 'pressOut');
    act(() => jest.runOnlyPendingTimers());
    expect(mockCancelEntryIntent).toHaveBeenCalledTimes(1);
    expect(mockSetViewMode).not.toHaveBeenCalled();
  });

  it('keeps the intent alive when press-out is followed by the committed switch', () => {
    jest.useFakeTimers();
    mockMarketDataStatus = 'success';
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
    };
    const screen = render(<PerpsOriginScreen />);
    const target = screen.getByTestId('switch-to-pro');

    fireEvent(target, 'pressIn');
    fireEvent(target, 'pressOut');
    fireEvent.press(target);
    act(() => jest.runOnlyPendingTimers());

    expect(mockSetViewMode).toHaveBeenCalledWith('pro');
    expect(mockCancelEntryIntent).not.toHaveBeenCalled();
  });

  it('disables the active scene switch while persistence is pending', () => {
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
      savingMode: 'pro',
    };
    const screen = render(<PerpsOriginScreen />);

    expect(
      screen.getByTestId('switch-to-pro').props.accessibilityState,
    ).toEqual({
      disabled: true,
    });
    fireEvent.press(screen.getByTestId('switch-to-pro'));
    expect(mockSetViewMode).not.toHaveBeenCalled();
  });

  it('dismisses the owned Portfolio breakdown before removing the route', () => {
    mockPortfolioBreakdownVisible = true;
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
    };
    render(<PerpsOriginScreen />);

    const preventDefault = jest.fn();
    act(() => {
      mockNavigationListeners.get('beforeRemove')?.({ preventDefault });
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(mockHidePortfolioBreakdown).toHaveBeenCalledTimes(1);
  });

  it('cleans up the owned Portfolio breakdown on route blur and unmount', () => {
    mockViewModeState = {
      ...mockViewModeState,
      hydrated: true,
    };
    const view = render(<PerpsOriginScreen />);

    act(() => {
      mockNavigationListeners.get('blur')?.({ preventDefault: jest.fn() });
    });
    expect(mockHidePortfolioBreakdown).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(mockHidePortfolioBreakdown).toHaveBeenCalledTimes(2);
  });
});

it.each([false, true])(
  'honors a stock Pro entry before/after preference hydration (%s)',
  async hydrated => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockRouteParams = { initialViewMode: 'pro' };
    mockViewModeState = { ...mockViewModeState, hydrated, viewMode: 'simple' };
    const screen = render(<PerpsOriginScreen />);
    expect(screen.getByTestId('pro-scene')).toBeTruthy();
    expect(screen.queryByTestId('simple-scene')).toBeNull();
    expect(mockSetViewMode).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('switch-to-simple'));
    await finishTravel();
    expect(mockSetViewMode).toHaveBeenCalledWith('simple');
    screen.unmount();
    jest.useRealTimers();
  },
);
