import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, View } from 'react-native';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: new Proxy({}, { get: () => '#888' }) }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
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
const fixture = (key = 'A:1d', showChart = true) => (
  <StockSheet modal={modal} onDismiss={jest.fn()}>
    {showChart && <StockChart points={points} live inspectionKey={key} />}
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
const setup = () => {
  const rendered = render(fixture());
  const frame = screen
    .UNSAFE_getAllByType(View)
    .find(view => view.props.onLayout)!;
  fireEvent(frame, 'layout', { nativeEvent: { layout: { width: 300 } } });
  return rendered;
};
beforeEach(() => jest.useFakeTimers());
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
