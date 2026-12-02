import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform, ToastAndroid } from 'react-native';
import { parseRegressionScenarioCommand } from '@/devtools/regressionScenarios/command';
import type { RegressionScenarioCommand } from '@/devtools/regressionScenarios/contracts';
import {
  appendPerpsProScrollFrame,
  isPerpsProScrollCaptureCommand,
  PERPS_SCROLL_MAX_FRAMES,
  PERPS_SCROLL_COLUMNS,
  type PerpsProScrollDiagnosticsInput,
} from './perpsProScrollDiagnostics';
import { usePerpsProScrollDiagnostics } from './usePerpsProScrollDiagnostics.nonprod';
import { usePerpsProScrollDiagnostics as productionHook } from './usePerpsProScrollDiagnostics.prod';

const mockControl: {
  enabled: boolean;
  command: RegressionScenarioCommand | null;
} = { enabled: false, command: null };
let mockNotify = () => {};
let mockSample: (info: {
  timestamp: number;
  timeSincePreviousFrame: number;
}) => void;
const mockFrame = { setActive: jest.fn() };
const mockLog = jest.fn();
const mockClaimed = new Set<string>();
const mockNavigation = { isFocused: () => true, addListener: () => () => {} };

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));
jest.mock('@/constant', () => ({ isNonPublicProductionEnv: true }));
jest.mock('@/hooks/appSettings', () => ({
  storeApiExpSettingData: { getScreenE2EEnabled: () => mockControl.enabled },
}));
jest.mock('@/constant/env', () => ({
  BUILD_CHANNEL: 'selfhost-reg',
  BUILD_GIT_INFO: { BUILD_GIT_HASH: 'test' },
}));
jest.mock('@/utils/logger', () => ({
  logger: {
    info: (...args: unknown[]) => mockLog(...args),
    flush: () => Promise.resolve(),
  },
}));
jest.mock('@/utils/logging/settings', () => ({
  getEffectiveFileLoggingEnabled: () => true,
}));
jest.mock('@/devtools/regressionScenarios/runtime', () => ({
  getRegressionScenarioRuntimeControlSnapshot: () => mockControl,
  subscribeRegressionScenarioRuntimeControl: (listener: () => void) => {
    mockNotify = listener;
    return () => {};
  },
}));
jest.mock('@/devtools/regressionScenarios/runtimeStore', () => ({
  claimRegressionScenarioAction: (run: string, key: string) => {
    const id = `${run}:${key}`;
    if (mockClaimed.has(id)) {
      return false;
    }
    mockClaimed.add(id);
    return true;
  },
}));
jest.mock('react-native-reanimated', () => ({
  runOnUI: (fn: () => void) => fn,
  runOnJS: (fn: () => void) => fn,
  useSharedValue: (value: unknown) =>
    require('react').useRef({
      value,
      modify(fn: (current: unknown) => unknown) {
        this.value = fn(this.value);
      },
    }).current,
  useFrameCallback: (fn: typeof mockSample) => {
    mockSample = fn;
    return mockFrame;
  },
}));

const base =
  'rabbygo-regression://go.rabby.io/mobile-regression/test?mode=lifecycle-e2e';
function command(region = 'positions') {
  const parsed = parseRegressionScenarioCommand(
    `${base}&action=observe&scenario=perps-entry&screen=Perps&runId=scroll-${region}&probe=perps-pro-scroll&region=${region}`,
  );
  if (!parsed.matched || !parsed.command) {
    throw new Error('Invalid capture link');
  }
  return parsed.command;
}

function input() {
  const shared = (value: number | boolean) => ({ value });
  return {
    controller: {
      activeIndex: shared(0),
      epoch: shared(1),
      touchSessionId: shared(2),
      touchIntent: shared(1),
      targets: [{ offset: shared(28), maxOffset: shared(100) }],
    },
    coordinator: {
      driverOffset: shared(30),
      visualOffset: shared(30),
      sessionActive: shared(true),
      sessionEpoch: shared(1),
      sessionTargetIndex: shared(0),
      touchIntentState: shared(1),
      touchStartAbsoluteX: shared(50),
      touchStartAbsoluteY: shared(100),
      lastAbsoluteY: shared(70),
    },
    geometry: {
      value: {
        headerTranslateY: -30,
        headerOpacity: 1,
        marketTranslateY: 26,
        regionAlertTranslateY: 26,
        tradeTranslateY: 66,
        infoTabsTranslateY: 200,
      },
    },
    layout: [300, 300, 500, 0, 96, 416],
  } as unknown as PerpsProScrollDiagnosticsInput;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockClaimed.clear();
  mockControl.enabled = false;
  mockControl.command = null;
  Platform.OS = 'android';
  AppState.currentState = 'active';
  jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
});

it('accepts only opted-in, targeted, unexpired commands and excludes production', () => {
  const cmd = command();
  expect(isPerpsProScrollCaptureCommand(true, cmd, Date.now())).toBe(true);
  expect(isPerpsProScrollCaptureCommand(false, cmd, Date.now())).toBe(false);
  expect(isPerpsProScrollCaptureCommand(true, null, Date.now())).toBe(false);
  for (const patch of [
    { screen: 'Home' },
    { action: 'finish' },
    { persistAcrossLaunches: true },
    { expiresAt: 0 },
    { params: { probe: 'perps-pro-scroll', region: 'unknown' } },
  ]) {
    expect(
      isPerpsProScrollCaptureCommand(
        true,
        { ...cmd, ...patch } as RegressionScenarioCommand,
        Date.now(),
      ),
    ).toBe(false);
  }
  expect(productionHook(input())).toBeUndefined();
});

it('keeps frames in memory until ending, preserves independent offsets and cannot replay', () => {
  const { result, unmount } = renderHook(() =>
    usePerpsProScrollDiagnostics(input()),
  );
  expect(mockFrame.setActive).not.toHaveBeenCalledWith(true);
  act(() => {
    result.current?.(0, 600, 500);
    mockControl.enabled = true;
    mockControl.command = command();
    mockNotify();
  });
  expect(mockFrame.setActive).toHaveBeenLastCalledWith(true);
  act(() => mockSample({ timestamp: 100, timeSincePreviousFrame: 16 }));
  expect(mockLog.mock.calls.map(call => call[1].phase)).toEqual(['start']);
  act(() => {
    mockControl.enabled = false;
    mockNotify();
  });
  const row = mockLog.mock.calls.find(call => call[1].phase === 'frames')![1]
    .rows[0];
  const values = Object.fromEntries(
    PERPS_SCROLL_COLUMNS.map((key, i) => [key, row[i]]),
  );
  expect(row).toHaveLength(PERPS_SCROLL_COLUMNS.length);
  expect(values).toMatchObject({
    driverOffset: 30,
    visualOffset: 30,
    nativeEventOffset: 28,
    contentHeight: 600,
    viewportHeight: 500,
  });
  expect(mockFrame.setActive).toHaveBeenLastCalledWith(false);
  act(() => {
    mockControl.enabled = true;
    mockNotify();
  });
  expect(
    mockLog.mock.calls.filter(call => call[1].phase === 'start'),
  ).toHaveLength(1);
  unmount();
  expect(
    mockLog.mock.calls.filter(call => call[1].phase === 'end'),
  ).toHaveLength(1);
});

it('automatically ends at 30 seconds and leaves no timer after unmount', () => {
  mockControl.enabled = true;
  mockControl.command = command('orderbook');
  const { unmount } = renderHook(() => usePerpsProScrollDiagnostics(input()));
  act(() => jest.advanceTimersByTime(30_000));
  expect(mockLog).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      phase: 'end',
      reason: 'timeout',
      region: 'orderbook',
    }),
  );
  unmount();
  expect(jest.getTimerCount()).toBe(0);
});

it.each(['background', 'clear-session'])(
  'flushes once on %s and does not resume the old capture',
  reason => {
    let onAppState = (_state: string) => {};
    const listener = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        onAppState = handler;
        return { remove: jest.fn() };
      });
    mockControl.enabled = true;
    mockControl.command = command();
    const { rerender, unmount } = renderHook(() =>
      usePerpsProScrollDiagnostics(input()),
    );
    rerender({});
    expect(
      mockLog.mock.calls.filter(call => call[1].phase === 'start'),
    ).toHaveLength(1);
    expect(
      mockLog.mock.calls.filter(call => call[1].phase === 'end'),
    ).toHaveLength(0);
    act(() => {
      mockSample({ timestamp: 100, timeSincePreviousFrame: 16 });
      if (reason === 'background') {
        AppState.currentState = 'background';
        onAppState('background');
        AppState.currentState = 'active';
        onAppState('active');
      } else {
        mockControl.command = null;
        mockNotify();
      }
    });
    unmount();
    expect(
      mockLog.mock.calls.filter(call => call[1].phase === 'end'),
    ).toHaveLength(1);
    expect(
      mockLog.mock.calls.filter(call => call[1].phase === 'start'),
    ).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
    listener.mockRestore();
  },
);

it('bounds UI collection even when JS cannot service the timeout', () => {
  const buffer = { id: 'capture', deadline: 30_000, rows: [] as number[][] };
  for (let i = 0; i < PERPS_SCROLL_MAX_FRAMES; i++) {
    appendPerpsProScrollFrame(buffer, [i], 100);
  }
  expect(appendPerpsProScrollFrame(buffer, [9999], 100)).toBe('capacity');
  expect(buffer.rows).toHaveLength(PERPS_SCROLL_MAX_FRAMES);
  expect(appendPerpsProScrollFrame(buffer, [9999], 30_000)).toBe('timeout');
  expect(buffer.rows).toHaveLength(PERPS_SCROLL_MAX_FRAMES);
});
