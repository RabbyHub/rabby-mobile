import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Animated, AppState, StyleSheet, View } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { SystemColumnInsetContext } from '@/components/SafeWindowFrame/backdrop';
import type { StockDirectory, StockListData } from './types';

const mockBack = jest.fn();
let mockFocused = true;
const mockList: {
  data?: StockListData;
  directory?: StockDirectory;
  received?: number;
  error: boolean;
  retry: jest.Mock;
} = { error: false, retry: jest.fn() };

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({ goBack: mockBack }),
}));
jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({ goBack: mockBack }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 54, bottom: 34 }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (factory: unknown) => factory,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => {
    const colors2024 = {
      'neutral-bg-0': '#f6f7f7',
      'neutral-bg-1': '#fff',
      'neutral-info': '#c5c5cf',
    };
    return { colors2024, styles: getStyle({ colors2024, isLight: true }) };
  },
}));
jest.mock(
  '@/assets2024/icons/perps/PerpsHeaderBack.svg',
  () => require('react-native').View,
);
jest.mock('./visual', () => ({
  StockPlaceholder: require('react-native').View,
  StockText: require('react-native').Text,
  SessionIcon: require('react-native').View,
}));
jest.mock('./useStockListResource', () => ({
  useStockListResource: () => mockList,
}));
jest.mock('./useStockSessionsResource', () => ({
  useStockSessionsPrefetch: jest.fn(),
}));
jest.mock('@/core/apis/stocks', () => ({
  stockApi: {
    market: jest.fn(() => new Promise(() => {})),
    quotes: jest.fn(() => new Promise(() => {})),
  },
}));
jest.mock('./StockList', () => ({ StockList: require('react-native').View }));
jest.mock('./MarketSessionsSheet', () => ({
  MarketSessionsSheet: require('react-native').View,
}));
jest.mock('./StockDetailSheet', () => ({
  StockDetailSheet: require('react-native').View,
}));
jest.mock('./StockSheet', () => ({ StockSheet: require('react-native').View }));
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({}));
jest.mock('@/perfs/preloads', () => ({}));
jest.mock('@/perfs/apis', () => ({ registerAppScreen: jest.fn() }));

import { registerAppScreen } from '@/perfs/apis';
import { RootNames } from '@/constant/layout';
import '@/perfs/loadables/homeNonTabNavigatorScreens.lazy';
import { stockApi } from '@/core/apis/stocks';
import { StockListSkeleton } from './StockLoading';
import StocksScreen from './index';

const fallback = jest
  .mocked(registerAppScreen)
  .mock.calls.find(([config]) => config.name === RootNames.Stocks)![0]
  .placeholder as React.ReactElement;
const appStateDescriptor = Object.getOwnPropertyDescriptor(
  AppState,
  'currentState',
)!;

beforeEach(() => {
  mockFocused = true;
  mockList.data = undefined;
  mockList.directory = undefined;
  mockList.received = undefined;
  mockList.error = false;
  jest.clearAllMocks();
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() });
});
afterEach(() => {
  jest.restoreAllMocks();
  Object.defineProperty(AppState, 'currentState', appStateDescriptor);
});

it('keeps the lazy fallback navigable and stops pulses when hidden or backgrounded', () => {
  const stops: jest.Mock[] = [];
  jest.spyOn(Animated, 'loop').mockImplementation(() => {
    const stop = jest.fn();
    stops.push(stop);
    return { start: jest.fn(), stop, reset: jest.fn() };
  });
  const events = jest.spyOn(AppState, 'addEventListener');
  const page = render(fallback);
  expect(screen.getByRole('progressbar')).toBeTruthy();
  expect(stops).toHaveLength(1);
  expect(stockApi.market).not.toHaveBeenCalled();
  expect(stockApi.quotes).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('global.backButton'));
  expect(mockBack).toHaveBeenCalledTimes(1);
  const changed = events.mock.calls.find(([name]) => name === 'change')![1];
  act(() => changed('background'));
  expect(stops[0]).toHaveBeenCalledTimes(1);
  act(() => changed('active'));
  expect(stops).toHaveLength(2);
  mockFocused = false;
  page.rerender(React.cloneElement(fallback));
  expect(stops[1]).toHaveBeenCalledTimes(1);
  mockFocused = true;
  page.rerender(React.cloneElement(fallback));
  expect(stops).toHaveLength(3);
  page.unmount();
  expect(stops[2]).toHaveBeenCalledTimes(1);
});

it('limits placeholders to the measured viewport and adapts after resizing', () => {
  render(<StockListSkeleton active={false} />);
  const loading = screen.getByTestId('stock-list-skeleton');
  const rows = () =>
    screen
      .UNSAFE_getAllByType(View)
      .filter(view => StyleSheet.flatten(view.props.style)?.height === 76);
  fireEvent(loading, 'layout', { nativeEvent: { layout: { height: 430 } } });
  expect(rows()).toHaveLength(5);
  fireEvent(loading, 'layout', { nativeEvent: { layout: { height: 240 } } });
  expect(rows()).toHaveLength(3);
});

it('keeps the lazy fallback and loaded screen clear of changing system columns', () => {
  mockList.data = {
    server_time: Date.now() / 1000,
    session: 'closed',
    items: [],
    tags: [],
  };
  for (const content of [fallback, <StocksScreen key="loaded" />]) {
    const withInset = (left: number, right: number) => (
      <SystemColumnInsetContext.Provider value={{ left, right }}>
        {content}
      </SystemColumnInsetContext.Provider>
    );
    const page = render(withInset(0, 0));
    const skeleton = page.queryByTestId('stock-list-skeleton');
    expect(skeleton !== null).toBe(content === fallback);
    for (const [left, right] of [
      [0, 0],
      [0, 84],
      [84, 0],
      [0, 0],
    ]) {
      page.rerender(withInset(left, right));
      const style = StyleSheet.flatten(
        page.UNSAFE_getAllByType(View)[0].props.style,
      );
      expect(style).toMatchObject({
        paddingTop: 54,
        paddingBottom: 34,
        paddingLeft: left,
        paddingRight: right,
      });
    }
    page.unmount();
  }
});

it('retains the skeleton on failure and lets an empty server list replace it', () => {
  const page = render(<StocksScreen />);
  expect(screen.getByTestId('stock-list-skeleton')).toBeTruthy();
  mockList.error = true;
  page.rerender(<StocksScreen />);
  expect(screen.getByTestId('stock-list-skeleton')).toBeTruthy();
  expect(screen.queryByText('page.stocks.retry')).toBeNull();
  expect(screen.queryByText('page.stocks.connectionIssue')).toBeNull();
  mockList.error = false;
  mockList.data = {
    server_time: Date.now() / 1000,
    session: 'closed',
    items: [],
    tags: [],
  };
  page.rerender(<StocksScreen />);
  expect(screen.queryByTestId('stock-list-skeleton')).toBeNull();
  expect(screen.queryByText('page.stocks.retry')).toBeNull();
  expect(
    screen.UNSAFE_getAllByType(View).some(v => v.props.data === mockList.data),
  ).toBe(true);
});

it('ends initial quote loading for a cached directory when the first quote request fails', async () => {
  mockList.directory = { server_time: Date.now() / 1000, items: [], tags: [] };
  jest.mocked(stockApi.quotes).mockRejectedValueOnce(new Error('unavailable'));
  render(<StocksScreen />);
  const cachedList = () =>
    screen
      .UNSAFE_getAllByType(View)
      .find(v => v.props.data === mockList.directory)!;
  expect(cachedList().props.initialQuotesPending).toBe(true);
  await act(async () => {});
  expect(cachedList().props.initialQuotesPending).toBe(false);
});

it('keeps the list when connectivity drops and requires fresh prices after reconnection', () => {
  let notify!: (state: NetInfoState) => void;
  jest.spyOn(NetInfo, 'addEventListener').mockImplementation(listener => {
    notify = listener;
    return () => {};
  });
  mockList.data = {
    server_time: Date.now() / 1000,
    session: 'regular',
    tags: [],
    items: [],
  };
  mockList.received = performance.now() - 100;
  render(<StocksScreen />);
  const list = () =>
    screen.UNSAFE_getAllByType(View).find(v => v.props.data === mockList.data)!;
  expect(list().props.listFresh).toBe(true);
  act(() => notify({ isConnected: false } as NetInfoState));
  expect(list().props.online).toBe(false);
  expect(list().props.listFresh).toBe(false);
  expect(screen.queryByText('page.stocks.cachedAt')).toBeNull();
  act(() => notify({ isConnected: true } as NetInfoState));
  expect(list().props.online).toBe(true);
  expect(list().props.listFresh).toBe(false);
  expect(mockList.retry).toHaveBeenCalledTimes(1);
});
