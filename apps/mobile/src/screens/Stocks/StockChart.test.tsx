import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
  PointerType,
  State,
} from 'react-native-gesture-handler';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Typography';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';

let mockLanguage = 'en-US';

jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  runOnJS: (fn: Function) => fn,
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: () => ({ colorsTurbo: new Proxy({}, { get: () => '#888' }) }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: mockLanguage },
  }),
}));
jest.mock('./visual', () => ({
  StockText: require('react-native').Text,
  changeColor: () => '#888',
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  ...Object.fromEntries(
    [
      'default',
      'Path',
      'Rect',
      'Defs',
      'LinearGradient',
      'Stop',
      'Circle',
      'Line',
      'ClipPath',
      'G',
    ].map(name => [name, require('react-native').View]),
  ),
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetScrollView: require('react-native').ScrollView,
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const R = require('react');
  return {
    AppBottomSheetModal: R.forwardRef(
      (props: object, ref: React.Ref<unknown>) => {
        R.useImperativeHandle(ref, () => ({
          present: jest.fn(),
          dismiss: jest.fn(),
        }));
        return R.createElement(require('react-native').View, {
          ...props,
          testID: 'sheet',
        });
      },
    ),
  };
});
jest.mock('@/components/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));
jest.mock('@/core/dimensions', () => ({
  useWindowDimensions: () => ({ width: 390, height: 800 }),
}));
jest.mock('@/constant/layout', () => ({
  getBottomButtonBottomOffset: () => 0,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { StockChart } from './StockChart';
import { useStockChartFrame } from './useStockChartFrame';
import { StockSheet } from './StockSheet';

const points = [
  { time: 1700000000, price: 100, displayPrice: '100.00', x: 0 },
  { time: 1700000600, price: 110, displayPrice: '110.00', x: 1 },
];
const modal = React.createRef<AppBottomSheetModal>();
function PreparedChart(props: React.ComponentProps<typeof StockChart>) {
  const range = props.range ?? '1d';
  const { frame, measurement, onLayout } = useStockChartFrame(
    { ...props, range },
    props.inspectionKey?.split(':')[0] ?? '',
    range,
    mockLanguage,
  );
  return (
    <View onLayout={onLayout}>
      {measurement}
      {frame && <StockChart {...frame} />}
    </View>
  );
}
const fixture = (
  key = 'A:1d',
  showChart = true,
  props: Partial<React.ComponentProps<typeof StockChart>> = {},
) => (
  <GestureHandlerRootView>
    <StockSheet modal={modal} onDismiss={jest.fn()}>
      {showChart && (
        <PreparedChart points={points} live inspectionKey={key} {...props} />
      )}
    </StockSheet>
  </GestureHandlerRootView>
);
const gesture = () =>
  screen.UNSAFE_getByType(GestureDetector).props.gesture as ReturnType<
    typeof Gesture.Pan
  >;
const scrollEnabled = () =>
  screen.UNSAFE_getByType(ScrollView).props.scrollEnabled;
const touch = (x = 10, y = 20) => ({
  handlerTag: gesture().handlerTag,
  state: State.ACTIVE,
  oldState: State.BEGAN,
  numberOfPointers: 1,
  pointerType: PointerType.TOUCH,
  x,
  y,
  absoluteX: x,
  absoluteY: y,
  translationX: 0,
  translationY: 0,
  velocityX: 0,
  velocityY: 0,
});
// Native recognition/competition needs device coverage. Drive its callbacks
// here to protect inspection, lifecycle cleanup and tooltip placement.
const hold = (x = 10) => act(() => gesture().handlers.onStart!(touch(x)));
const move = (x: number, y?: number) =>
  act(() => gesture().handlers.onUpdate!(touch(x, y)));
const release = () => act(() => gesture().handlers.onFinalize!(touch(), true));
// Node cannot lay out native glyphs. Supply the platform measurements while
// keeping the chart's width and alignment logic real.
const measurePrices = (tickWidth = 32, currentWidth = 36) => {
  const labels = screen
    .UNSAFE_getAllByType(Text)
    .filter(text => text.props.onLayout);
  act(() => {
    for (const label of labels) {
      const style = StyleSheet.flatten(label.props.style);
      const width = style.fontSize === 11 ? tickWidth : currentWidth;
      const maxWidth = style.maxWidth ?? width;
      fireEvent(label, 'layout', {
        nativeEvent: {
          layout: {
            width: Math.min(width, maxWidth),
            height: width > maxWidth ? 32 : 16,
          },
        },
      });
    }
  });
};
const drawing = () =>
  screen
    .UNSAFE_getAllByType(View)
    .find(view => view.props.height === 224 && view.props.width != null)!;
const setup = (
  props: Partial<React.ComponentProps<typeof StockChart>> = {},
) => {
  const rendered = render(fixture('A:1d', true, props));
  measurePrices();
  const frame = screen
    .UNSAFE_getAllByType(View)
    .find(view => view.props.onLayout)!;
  fireEvent(frame, 'layout', { nativeEvent: { layout: { width: 300 } } });
  measurePrices();
  return rendered;
};
beforeEach(() => {
  mockLanguage = 'en-US';
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

it.each([
  ['single', 540],
  ['multi', 580],
] as const)(
  'keeps the %s detail sheet at its initial snap point as content grows',
  (kind, height) => {
    const sheet = (copy: string) => (
      <StockSheet modal={modal} onDismiss={jest.fn()} detailKind={kind}>
        <Text>{copy}</Text>
      </StockSheet>
    );
    const { rerender } = render(sheet(''));
    const initial = screen.getByTestId('sheet').props;
    expect(initial.enableDynamicSizing).toBe(false);
    expect(initial.snapPoints).toEqual([height]);
    rerender(sheet('Company profile. '.repeat(20)));
    expect(screen.getByTestId('sheet').props.snapPoints).toBe(
      initial.snapPoints,
    );
  },
);

it('retains inspection during vertical and diagonal moves, then restores scrolling on release', () => {
  setup();
  expect(scrollEnabled()).toBe(true);
  expect(screen.getByTestId('sheet').props.enableContentPanningGesture).toBe(
    true,
  );
  expect(screen.getByTestId('sheet').props.waitFor.current.handlerTag).toBe(
    gesture().handlerTag,
  );
  expect(gesture().config.activateAfterLongPress).toBe(250);
  hold();
  expect(scrollEnabled()).toBe(false);
  move(10, 180);
  expect(screen.getByText(/\$100\.00/)).toBeTruthy();
  move(290, -20);
  expect(screen.getByText(/\$110\.00/)).toBeTruthy();
  release();
  expect(screen.queryByText(/\$/)).toBeNull();
  expect(scrollEnabled()).toBe(true);
});

it('keeps the measured tooltip centered or against the plot edge as its width changes', () => {
  setup({
    points: [points[0], { ...points[0], x: 0.5 }, points[1]],
  });
  hold();
  const tooltip = () => screen.getByTestId('stock-chart-tooltip');
  const measureTooltip = (width: number) =>
    fireEvent(tooltip(), 'layout', { nativeEvent: { layout: { width } } });
  measureTooltip(84);
  expect(tooltip()).toHaveStyle({ transform: [{ translateX: 0 }] });
  const width = drawing().props.width;
  move(width / 2);
  expect(tooltip()).toHaveStyle({
    transform: [{ translateX: width / 2 - 42 }],
  });
  move(width);
  expect(tooltip()).toHaveStyle({ transform: [{ translateX: width - 84 }] });
  measureTooltip(140);
  expect(tooltip()).toHaveStyle({ transform: [{ translateX: width - 140 }] });
  const frame = screen
    .UNSAFE_getAllByType(View)
    .find(view => view.props.onLayout)!;
  fireEvent(frame, 'layout', { nativeEvent: { layout: { width: 160 } } });
  const narrowWidth = drawing().props.width;
  measureTooltip(narrowWidth);
  expect(tooltip()).toHaveStyle({
    maxWidth: narrowWidth,
    transform: [{ translateX: 0 }],
  });
});

it('lets a drag reach each of the first three points in a dense year chart', () => {
  const firstPrices = ['315.12', '316.02', '320.62'];
  const year = Array.from({ length: 251 }, (_, i) => {
    const displayPrice = firstPrices[i] ?? '310.00';
    return {
      time: 1764599400 + i * 86400,
      price: Number(displayPrice),
      displayPrice,
      x: i / 250,
    };
  });
  setup({ points: year, range: '1y', live: false });
  hold(5);
  const tooltip = within(screen.getByTestId('stock-chart-tooltip'));
  expect(tooltip.getByText('$315.12')).toBeTruthy();
  move(6.5);
  expect(tooltip.getByText('$316.02')).toBeTruthy();
  move(7.25);
  expect(tooltip.getByText('$320.62')).toBeTruthy();
  move(-3);
  expect(tooltip.getByText('$315.12')).toBeTruthy();
});

it.each(['en-US', 'zh-CN'])(
  'uses 00–23 hours in inspection for %s',
  language => {
    mockLanguage = language;
    const localTimes = [
      new Date(2026, 10, 30, 0, 15),
      new Date(2026, 10, 30, 18, 45),
    ];
    setup({
      points: points.map((point, i) => ({
        ...point,
        time: localTimes[i].getTime() / 1000,
      })),
    });
    hold();
    expect(
      within(screen.getByTestId('stock-chart-tooltip')).getByText(/00:15/),
    ).toBeTruthy();
    move(290);
    expect(
      within(screen.getByTestId('stock-chart-tooltip')).getByText(/18:45/),
    ).toBeTruthy();
    expect(screen.queryByText(/AM|PM/)).toBeNull();
  },
);

it('shows the year for previous-year 1Y ticks and inspected points only', () => {
  jest.setSystemTime(new Date(2026, 0, 2));
  const dates = [new Date(2025, 11, 30, 10), new Date(2026, 0, 2, 10)];
  setup({
    range: '1y',
    points: points.map((p, i) => ({ ...p, time: dates[i].getTime() / 1000 })),
  });
  expect(screen.getAllByText('12/30/2025').length).toBeGreaterThan(0);
  expect(screen.getByText('01/02')).toBeTruthy();
  hold();
  const tooltip = within(screen.getByTestId('stock-chart-tooltip'));
  expect(tooltip.getByText(/12\/30\/2025.*10:00/)).toBeTruthy();
  move(290);
  expect(tooltip.getByText(/01\/02.*10:00/)).toBeTruthy();
  expect(tooltip.queryByText(/2026/)).toBeNull();
});

it('keeps a live price separate from inspection and resets the scale for another stock', () => {
  const { rerender } = setup();
  const ticks = () =>
    screen
      .getAllByTestId(/stock-chart-price-tick-/)
      .map(tick => Number(tick.props.children));
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('110.00');
  expect(Math.min(...ticks())).toBeLessThan(100);
  expect(Math.max(...ticks())).toBeGreaterThan(110);
  hold();
  expect(
    within(screen.getByTestId('stock-chart-tooltip')).getByText(/\$100\.00/),
  ).toBeTruthy();
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('110.00');
  const updated = [
    points[0],
    { ...points[1], price: 120, displayPrice: '120.00' },
  ];
  rerender(fixture('A:1d', true, { points: updated }));
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('110.00');
  measurePrices();
  const expanded = ticks();
  expect(Math.max(...expanded)).toBeGreaterThan(120);
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('120.00');
  const narrow = [
    points[0],
    { ...points[1], price: 100.01, displayPrice: '100.01' },
  ];
  rerender(fixture('A:1d', true, { points: narrow }));
  measurePrices();
  expect(ticks()).toEqual(expanded);
  rerender(fixture('B:1d', true, { points: narrow }));
  measurePrices();
  const newStock = ticks();
  expect(Math.max(...newStock)).toBeLessThan(101);
  expect(screen.queryByTestId('stock-chart-tooltip')).toBeNull();
  rerender(fixture('B:1d', true, { points: narrow, live: false }));
  measurePrices();
  expect(ticks()).toEqual([100, 100.01]);
  expect(screen.queryByTestId('stock-chart-current-price')).toBeNull();
  rerender(fixture('B:1d', true, { points: narrow }));
  measurePrices();
  expect(ticks()).toEqual(newStock);
});

it('overlays the ticks at the live price as it crosses a grid line and reaches the extremes', () => {
  const { rerender } = setup({
    points: [...points, { ...points[1], price: 105, displayPrice: '105.00' }],
  });
  measurePrices(33.2, 36.1);
  expect(screen.getByTestId('stock-chart-price-axis')).toHaveStyle({
    width: 45,
  });
  expect(drawing().props.width).toBe(251); // 300 - 45 - 4
  const ticks = screen.getAllByTestId(/stock-chart-price-tick-/);
  expect(
    screen.getByTestId('stock-chart-current-price-text').props
      .adjustsFontSizeToFit,
  ).toBeFalsy();
  const badge = screen.getByTestId('stock-chart-current-price');
  const center = StyleSheet.flatten(badge.props.style).top + 10;
  ticks.forEach((tick, i) => {
    expect(tick.props.adjustsFontSizeToFit).toBeFalsy();
    expect(tick).toHaveStyle({ fontSize: 11, textAlign: 'left' });
    const style = StyleSheet.flatten(tick.props.style);
    expect(style.top).toBeCloseTo(206 - (i * 204) / (ticks.length - 1));
    expect(style.opacity).not.toBe(0);
    if (tick.props.children === '105') {
      expect(center).toBeCloseTo(style.top + 8);
    }
  });
  expect(badge).toHaveStyle({
    right: 0,
    paddingHorizontal: 4,
  });
  for (const price of [104.99, 105.01, 111, 99]) {
    rerender(
      fixture('A:1d', true, {
        points: [
          ...points,
          { ...points[1], price, displayPrice: price.toFixed(2) },
        ],
      }),
    );
    measurePrices();
    const guide = screen
      .UNSAFE_getAllByType(View)
      .find(view => view.props.strokeDasharray === '3 3')!;
    const top = StyleSheet.flatten(
      screen.getByTestId('stock-chart-current-price').props.style,
    ).top;
    expect(top + 10).toBeCloseTo(guide.props.y1);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top + 20).toBeLessThanOrEqual(224);
  }
  measurePrices(30, 34);
  expect(drawing().props.width).toBe(251);
});

it('keeps the complete displayed period until the latest requested axes have measurements', () => {
  const { rerender } = setup();
  const oldWidth = drawing().props.width;
  const show = (range: '1m' | '1y', price: number) =>
    rerender(
      fixture('A:' + range, true, {
        range,
        points: [{ ...points[0], price, displayPrice: price.toFixed(2) }],
      }),
    );
  show('1m', 200);
  show('1y', 300);
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('110.00');
  expect(drawing().props.width).toBe(oldWidth);
  measurePrices(45, 50);
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('300.00');
  expect(screen.getByTestId('stock-chart-price-tick-0').props.children).toBe(
    '300',
  );
  expect(drawing().props.width).toBe(238);
  rerender(fixture());
  expect(
    screen.getByTestId('stock-chart-current-price-text').props.children,
  ).toBe('110.00');
  expect(drawing().props.width).toBe(oldWidth);
});

it('extends long quotes left over the axis and fits wrapped quotes inside the chart', () => {
  const { rerender } = setup({ range: '1w' });
  measurePrices(28, 200);
  expect(screen.getByTestId('stock-chart-price-axis')).toHaveStyle({
    width: 208,
  });
  const frame = screen
    .UNSAFE_getAllByType(View)
    .find(view => view.props.onLayout)!;
  for (const width of [220, 200]) {
    fireEvent(frame, 'layout', { nativeEvent: { layout: { width } } });
    measurePrices(28, 200);
    expect(screen.getByTestId('stock-chart-price-axis')).toHaveStyle({
      width: 29,
    });
    expect(drawing().props.width).toBe(width - 33);
    expect(screen.getByTestId('stock-chart-current-price')).toHaveStyle({
      right: 0,
      width: Math.min(width, 208),
      top: 0,
    });
  }
  rerender(
    fixture('A:1w', true, { range: '1w', points: [...points, points[0]] }),
  );
  measurePrices(28, 200);
  expect(screen.getByTestId('stock-chart-current-price')).toHaveStyle({
    top: 224 - 36,
  });
  expect(screen.getByTestId('stock-chart-current-price-text')).toHaveStyle({
    fontSize: 12,
  });
  rerender(fixture('B:1w', true, { live: false }));
  measurePrices(28);
  expect(screen.getByTestId('stock-chart-price-axis')).toHaveStyle({
    width: 29,
  });
  mockLanguage = 'zh-CN';
  rerender(fixture('B:1w', true, { live: false, points: [...points] }));
  measurePrices(24);
  expect(screen.getByTestId('stock-chart-price-axis')).toHaveStyle({
    width: 25,
  });
});

it('leaves a failed long press available to scrolling without showing a tooltip', () => {
  setup();
  act(() =>
    gesture().handlers.onFinalize!({ ...touch(), state: State.FAILED }, false),
  );
  act(() => jest.advanceTimersByTime(300));
  expect(screen.queryByText(/\$/)).toBeNull();
  expect(scrollEnabled()).toBe(true);
});

it.each(['cancel', 'selection', 'unmount', 'close'] as const)(
  'releases the sheet scroll lock on %s',
  end => {
    const { rerender } = setup();
    const previousGesture = gesture();
    const previousTouch = touch();
    hold();
    expect(scrollEnabled()).toBe(false);
    if (end === 'cancel') {
      release();
    }
    if (end === 'selection') {
      rerender(fixture('B:1w'));
      measurePrices();
    }
    if (end === 'unmount') {
      rerender(fixture('A:1d', false));
    }
    if (end === 'close') {
      fireEvent(screen.getByTestId('sheet'), 'animate', 0, -1);
    }
    expect(screen.queryByText(/\$/)).toBeNull();
    expect(scrollEnabled()).toBe(true);
    if (end !== 'cancel') {
      act(() => previousGesture.handlers.onStart!(previousTouch));
      expect(screen.queryByText(/\$/)).toBeNull();
      expect(scrollEnabled()).toBe(true);
    }
    if (end === 'close') {
      expect(gesture().config.enabled).toBe(false);
      fireEvent(screen.getByTestId('sheet'), 'change', 0);
      hold();
      expect(screen.getByText(/\$100\.00/)).toBeTruthy();
    }
  },
);
