import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PixelRatio } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

type ScrollEvent = { contentOffset: { x: number } };
let mockScroll: {
  onBeginDrag: () => void;
  onScroll: (event: ScrollEvent) => void;
};
const mockScrollTo = jest.fn();

// Native shared-value storage is the boundary fake; dependency discovery and
// listener scheduling below use Reanimated's real mapper registry.
function mockMutable<T>(initial: T) {
  let value = initial;
  const listeners = new Map<number, () => void>();
  return {
    _isReanimatedSharedValue: true,
    get value() {
      return value;
    },
    set value(next: T) {
      if (Object.is(value, next)) return;
      value = next;
      listeners.forEach(listener => listener());
    },
    addListener: (id: number, listener: () => void) =>
      listeners.set(id, listener),
    removeListener: (id: number) => listeners.delete(id),
  };
}


jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: new Proxy(
      {},
      {
        get: (_target, key) =>
          key === 'market-tab-selected' ? '#fff' : String(key),
      },
    ),
    isLight: true,
  }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
  AnimatedText: require('react-native').Text,
}));
// Reanimated 4 schedules its mapper registry through worklets' scheduleOnUI.
// In Jest the non-native worklets build must run it synchronously so the real
// mapper registry (used below) observes listener changes without a device.
jest.mock('react-native-worklets', () => ({
  scheduleOnUI: (fn: () => void) => fn(),
}));

jest.mock('react-native-reanimated', () => {
  const R = require('react');
  const RN = require('react-native');
  const {
    startMapper,
    stopMapper,
  } = require('react-native-reanimated/src/mappers');
  const useAnimatedUpdater = (
    updater: (() => object) & { __closure?: Record<string, unknown> },
  ) => {
    const output = R.useRef(updater()).current;
    R.useEffect(() => {
      const id = startMapper(
        () => Object.assign(output, updater()),
        Object.values(updater.__closure ?? {}),
      );
      return () => stopMapper(id);
    }, [updater, output]);
    return output;
  };
  return {
    __esModule: true,
    default: {
      ScrollView: RN.ScrollView,
      View: RN.View,
      createAnimatedComponent: (Component: React.ComponentType) => Component,
    },
    runOnUI: (fn: unknown) => fn,
    scrollTo: (...args: unknown[]) => mockScrollTo(...args),
    useAnimatedRef: () => R.useRef(null),
    useSharedValue: (value: unknown) => R.useRef(mockMutable(value)).current,
    useDerivedValue: (
      updater: (() => unknown) & { __closure?: Record<string, unknown> },
    ) => {
      const derived = R.useRef(mockMutable(updater())).current;
      R.useEffect(() => {
        const id = startMapper(
          () => {
            derived.value = updater();
          },
          Object.values(updater.__closure ?? {}),
          [derived],
        );
        return () => stopMapper(id);
      }, [updater, derived]);
      return derived;
    },
    useAnimatedStyle: useAnimatedUpdater,
    useAnimatedProps: useAnimatedUpdater,
    useAnimatedScrollHandler: (handlers: typeof mockScroll) => {
      mockScroll = handlers;
      return (event: { nativeEvent: ScrollEvent }) =>
        handlers.onScroll(event.nativeEvent);
    },
    // Exercise the component's worklets with measured geometry. Native
    // scheduling and frame timing still require device verification.
    useAnimatedReaction: (
      prepare: () => unknown,
      react: (value: unknown, previous: unknown) => void,
    ) => {
      const previous = R.useRef(null);
      R.useEffect(() => {
        const next = prepare();
        react(next, previous.current);
        previous.current = next;
      });
    },
  };
});

import { StockTabs } from './StockTabs';

const widths = [80, 160, 80, 180, 80, 200, 80, 200, 80];
const tabs = widths.map((_, i) => ({
  key: String(i),
  name: `Tab ${i}`,
  count: 1,
}));
const frames = widths.map((width, i) => ({
  x: 16 + widths.slice(0, i).reduce((sum, value) => sum + value, 0),
  width,
}));
const content = widths.reduce((sum, value) => sum + value, 32);

function setup(initial = 0, viewport = 390) {
  const position = mockMutable(initial) as unknown as SharedValue<number>;
  const onSelect = jest.fn();
  const element = () => (
    <StockTabs
      tabs={tabs}
      selected={initial}
      position={position}
      onSelect={onSelect}
    />
  );
  const rendered = render(element());
  const update = () => rendered.rerender(element());
  const strip = screen.getByTestId('stock-tabs');
  act(() => {
    screen.getAllByRole('tab').forEach((tab, i) => {
      fireEvent(tab, 'layout', { nativeEvent: { layout: frames[i] } });
    });
    fireEvent(strip, 'layout', {
      nativeEvent: { layout: { width: viewport } },
    });
    fireEvent(strip, 'contentSizeChange', content, 42);
  });
  return { position, update, onSelect, strip };
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it.each([2, 3.3125, 3.5])(
  'keeps one rounded outline following progress without a React rerender at %s pixel density',
  density => {
    jest.spyOn(PixelRatio, 'get').mockReturnValue(density);
    const { position } = setup();
    expect(screen.UNSAFE_getAllByType(Rect)).toHaveLength(1);
    const rect = screen.UNSAFE_getByType(Rect);
    expect(rect.props).toMatchObject({ y: 6, height: 30, rx: 8, ry: 8 });
    expect(screen.UNSAFE_getByType(Svg).props).toMatchObject({
      width: content,
      height: 42,
    });
    // Bounds through narrow -> wide -> narrow, a distant tab, and back.
    for (const [progress, left, right] of [
      [0, 16, 96],
      [0.375, 46, 156],
      [1, 96, 256],
      [1.5, 176, 296],
      [2, 256, 336],
      [7, 876, 1076],
      [0, 16, 96],
    ]) {
      act(() => {
        position.value = progress;
      });
      const { x, width, opacity, transform } = rect.props.animatedProps;
      expect(x * density).toBeCloseTo(Math.round(left * density));
      expect((x + width) * density).toBeCloseTo(Math.round(right * density));
      expect(opacity).toBe(1);
      // SVG draws one outline at its final width; no rounded native view is
      // scaled, so a one-pixel layout rounding error cannot be magnified.
      expect(transform).toBeUndefined();
      expect(rect.props).toMatchObject({ height: 30, rx: 8, ry: 8 });
    }
  },
);

it.each([320, 382, 390])(
  'keeps every selected tab visible at a %s point content width',
  viewport => {
    const { position, update } = setup(0, viewport);
    frames.forEach((frame, i) => {
      mockScrollTo.mockClear();
      position.value = i;
      update();
      const x = mockScrollTo.mock.calls.at(-1)?.[1] ?? 0;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(content - viewport);
      expect(frame.x).toBeGreaterThanOrEqual(x);
      expect(frame.x + frame.width).toBeLessThanOrEqual(x + viewport);
    });
  },
);

it('uses fractional native progress instead of the lagging committed selection', () => {
  const { position, update } = setup();
  position.value = 5.5;
  update();
  // The interpolated pill spans [696, 836], so its centre is 766.
  expect(mockScrollTo).toHaveBeenLastCalledWith(
    expect.anything(),
    571,
    0,
    false,
  );
  expect(screen.getByText('Tab 6')).toHaveStyle({ color: 'neutral-contrast' });
  expect(screen.getByText('Tab 0')).toHaveStyle({ color: 'neutral-secondary' });
  position.value = 0;
  act(() => mockScroll.onScroll({ contentOffset: { x: 571 } }));
  update();
  expect(mockScrollTo).toHaveBeenLastCalledWith(expect.anything(), 0, 0, false);
});

it('preserves manual browsing across commits and resumes on the next page movement', () => {
  const { position, update, onSelect } = setup(6);
  act(() => {
    mockScroll.onBeginDrag();
    mockScroll.onScroll({ contentOffset: { x: 0 } });
  });
  mockScrollTo.mockClear();
  update();
  fireEvent.press(screen.getAllByRole('tab')[8]);
  update();
  expect(onSelect).toHaveBeenCalledWith(8);
  expect(mockScrollTo).not.toHaveBeenCalled();
  position.value = 6.5;
  update();
  expect(mockScrollTo).toHaveBeenLastCalledWith(
    expect.anything(),
    711,
    0,
    false,
  );
  position.value = 8;
  update();
  expect(mockScrollTo).toHaveBeenLastCalledWith(
    expect.anything(),
    content - 390,
    0,
    false,
  );
});

it('restores visibility on reselect and on a measured viewport resize', () => {
  const { update, strip } = setup(8);
  act(() => {
    mockScroll.onBeginDrag();
    mockScroll.onScroll({ contentOffset: { x: 0 } });
  });
  update();
  mockScrollTo.mockClear();
  fireEvent.press(screen.getAllByRole('tab')[8]);
  update();
  expect(mockScrollTo).toHaveBeenLastCalledWith(
    expect.anything(),
    content - 390,
    0,
    false,
  );
  act(() => mockScroll.onBeginDrag());
  update();
  fireEvent(strip, 'layout', { nativeEvent: { layout: { width: 382 } } });
  expect(mockScrollTo).toHaveBeenLastCalledWith(
    expect.anything(),
    content - 382,
    0,
    false,
  );
});
