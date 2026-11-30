import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { ScrollView, View } from 'react-native';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';

let mockLanguage = 'en-US';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: new Proxy({}, { get: () => '#888' }) }),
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
jest.mock('@/components2024/GlobalBottomSheetModal/utils-help', () => ({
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
import { StockSheet } from './StockSheet';

const points = [
  { time: 1700000000, price: 100, displayPrice: '100.00', x: 0 },
  { time: 1700000600, price: 110, displayPrice: '110.00', x: 1 },
];
const modal = React.createRef<AppBottomSheetModal>();
const fixture = (
  key = 'A:1d',
  showChart = true,
  props: Partial<React.ComponentProps<typeof StockChart>> = {},
) => (
  <StockSheet modal={modal} onDismiss={jest.fn()}>
    {showChart && (
      <StockChart points={points} live inspectionKey={key} {...props} />
    )}
  </StockSheet>
);
const plot = () =>
  screen.UNSAFE_getAllByType(View).find(view => view.props.onResponderGrant)!;
const scrollEnabled = () =>
  screen.UNSAFE_getByType(ScrollView).props.scrollEnabled;
const touch = (x = 10, y = 20) => ({
  nativeEvent: { locationX: x, locationY: y },
});
const hold = () => {
  fireEvent(plot(), 'responderGrant', touch());
  act(() => jest.advanceTimersByTime(250));
};
const setup = (
  props: Partial<React.ComponentProps<typeof StockChart>> = {},
) => {
  const rendered = render(fixture('A:1d', true, props));
  const frame = screen
    .UNSAFE_getAllByType(View)
    .find(view => view.props.onLayout)!;
  fireEvent(frame, 'layout', { nativeEvent: { layout: { width: 300 } } });
  return rendered;
};
beforeEach(() => {
  mockLanguage = 'en-US';
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

it('retains inspection during vertical and diagonal moves, then restores scrolling on release', () => {
  setup();
  expect(scrollEnabled()).toBe(true);
  expect(plot().props.onResponderTerminationRequest()).toBe(true);
  hold();
  expect(scrollEnabled()).toBe(false);
  expect(plot().props.onResponderTerminationRequest()).toBe(false);
  fireEvent(plot(), 'responderMove', touch(10, 180));
  expect(screen.getByText(/\$100\.00/)).toBeTruthy();
  fireEvent(plot(), 'responderMove', touch(290, -20));
  expect(screen.getByText(/\$110\.00/)).toBeTruthy();
  fireEvent(plot(), 'responderRelease');
  expect(screen.queryByText(/\$/)).toBeNull();
  expect(scrollEnabled()).toBe(true);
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
    fireEvent(plot(), 'responderMove', touch(290));
    expect(
      within(screen.getByTestId('stock-chart-tooltip')).getByText(/18:45/),
    ).toBeTruthy();
    expect(screen.queryByText(/AM|PM/)).toBeNull();
  },
);

it('keeps a live price separate from inspection and resets the scale for another stock', () => {
  const { rerender } = setup();
  expect(
    within(screen.getByTestId('stock-chart-current-price')).getByText('110.00'),
  ).toBeTruthy();
  expect(screen.getByText('95.00')).toBeTruthy();
  expect(screen.getByText('115.00')).toBeTruthy();
  hold();
  expect(
    within(screen.getByTestId('stock-chart-tooltip')).getByText(/\$100\.00/),
  ).toBeTruthy();
  expect(
    within(screen.getByTestId('stock-chart-current-price')).getByText('110.00'),
  ).toBeTruthy();
  const updated = [
    points[0],
    { ...points[1], price: 111, displayPrice: '111.00' },
  ];
  rerender(fixture('A:1d', true, { points: updated }));
  expect(screen.getByText('95.00')).toBeTruthy();
  expect(screen.getByText('115.00')).toBeTruthy();
  expect(
    within(screen.getByTestId('stock-chart-current-price')).getByText('111.00'),
  ).toBeTruthy();
  rerender(
    fixture('B:1d', true, {
      points: points.map(p => ({
        ...p,
        price: p.price / 10,
        displayPrice: (p.price / 10).toFixed(2),
      })),
      live: false,
    }),
  );
  expect(screen.queryByTestId('stock-chart-tooltip')).toBeNull();
  expect(screen.queryByTestId('stock-chart-current-price')).toBeNull();
  expect(screen.getByText('9.50')).toBeTruthy();
  expect(screen.queryByText('115.00')).toBeNull();
});

it('allows a normal scroll to cancel a pending long press without a late tooltip', () => {
  setup();
  fireEvent(plot(), 'responderGrant', touch());
  act(() => jest.advanceTimersByTime(100));
  expect(plot().props.onResponderTerminationRequest()).toBe(true);
  fireEvent(plot(), 'responderTerminate');
  act(() => jest.advanceTimersByTime(300));
  expect(screen.queryByText(/\$/)).toBeNull();
  expect(scrollEnabled()).toBe(true);
});

it.each(['cancel', 'selection', 'unmount', 'close'] as const)(
  'releases the sheet scroll lock on %s',
  end => {
    const { rerender } = setup();
    hold();
    expect(scrollEnabled()).toBe(false);
    if (end === 'cancel') fireEvent(plot(), 'responderTerminate');
    if (end === 'selection') rerender(fixture('B:1w'));
    if (end === 'unmount') rerender(fixture('A:1d', false));
    if (end === 'close')
      fireEvent(screen.getByTestId('sheet'), 'animate', 0, -1);
    expect(screen.queryByText(/\$/)).toBeNull();
    expect(scrollEnabled()).toBe(true);
    if (end === 'close') {
      expect(plot().props.onStartShouldSetResponder()).toBe(false);
      fireEvent(screen.getByTestId('sheet'), 'change', 0);
      hold();
      expect(screen.getByText(/\$100\.00/)).toBeTruthy();
    }
  },
);
