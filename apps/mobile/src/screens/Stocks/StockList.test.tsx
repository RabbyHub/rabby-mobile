import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FlatList, Platform } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import type { Quote, Stock, StockListData } from './types';

const mockSetPage = jest.fn();
const mockJump = jest.fn();
const mockRowRender = jest.fn();
const mockRowUnmount = jest.fn();
let mockDeferJS = false;
let mockJSQueue: (() => void)[] = [];
let mockPosition: SharedValue<number>;
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    isLight: true,
    colors2024: { 'neutral-bg-1': '#fff' },
  }),
}));
jest.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native-pager-view', () => {
  const R = require('react');
  const { View } = require('react-native');
  return R.forwardRef(
    (
      { children, ...props }: { children: React.ReactNode },
      ref: React.Ref<unknown>,
    ) => {
      R.useImperativeHandle(ref, () => ({
        setPage: mockSetPage,
        setPageWithoutAnimation: mockJump,
      }));
      return R.createElement(View, props, children);
    },
  );
});
jest.mock('react-native-reanimated', () => {
  const R = require('react');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (component: unknown) => component,
      FlatList: require('react-native').FlatList,
      View: require('react-native').View,
    },
    cancelAnimation: jest.fn(),
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedScrollHandler:
      (handlers: { onScroll: (event: object) => void }) =>
      (event: { nativeEvent: object }) =>
        handlers.onScroll(event.nativeEvent),
    withDelay: (_delay: number, value: number) => value,
    withTiming: (value: number) => value,
    runOnJS:
      (fn: (...args: unknown[]) => void) =>
      (...args: unknown[]) => {
        if (mockDeferJS) mockJSQueue.push(() => fn(...args));
        else fn(...args);
      },
    runOnUI: (fn: unknown) => fn,
    useSharedValue: (value: number) => R.useRef({ value }).current,
    useEvent:
      (handler: (event: object) => void) => (event: { nativeEvent: object }) =>
        handler(event.nativeEvent),
  };
});
jest.mock('./StockTabs', () => {
  const R = require('react');
  const { View, Pressable } = require('react-native');
  return {
    StockTabs: ({
      tabs,
      position,
      onSelect,
    }: {
      tabs: { key: string }[];
      position: SharedValue<number>;
      onSelect: (index: number) => void;
    }) => {
      mockPosition = position;
      return R.createElement(
        View,
        null,
        tabs.map((tab, index) =>
          R.createElement(Pressable, {
            key: tab.key,
            testID: 'tab-' + tab.key,
            onPress: () => onSelect(index),
          }),
        ),
      );
    },
  };
});
jest.mock('./StockSortBar', () => {
  const R = require('react');
  const { View, Pressable } = require('react-native');
  return {
    StockSortBar: ({ onSort }: { onSort: (field: string) => void }) =>
      R.createElement(
        View,
        null,
        ['marketCap', 'change'].map(field =>
          R.createElement(Pressable, {
            key: field,
            testID: 'sort-' + field,
            onPress: () => onSort(field),
          }),
        ),
      ),
  };
});
jest.mock('./StockRow', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    StockRow: (props: { item: Stock }) => {
      mockRowRender(props.item.symbol);
      R.useEffect(() => () => mockRowUnmount(props.item.symbol), []);
      return R.createElement(View, { testID: 'row-' + props.item.symbol });
    },
  };
});

import { StockList } from './StockList';
import { StockRow } from './StockRow';
import { DEFAULT_STOCK_SORT, useStockSort } from './stockSort';
import { createQuoteBook, publishQuotes } from './useStockMarketData';
const tags = ['a', 'b', 'c', 'd', 'e'].map(key => ({
  key,
  name: key,
  count: 1,
}));
const data: StockListData = {
  server_time: 100,
  session: 'closed',
  tags,
  // Rows are a mocked leaf; only stable identity and classification are used.
  items: tags.map(tag => ({ symbol: tag.key, tags: [tag.key] } as Stock)),
};
const open = jest.fn();
const setup = () =>
  render(
    <StockList
      data={data}
      session="closed"
      active
      sheetOpen={false}
      book={createQuoteBook()}
      onOpen={open}
    />,
  );
beforeEach(() => {
  jest.clearAllMocks();
  mockDeferJS = false;
  mockJSQueue = [];
  useStockSort.setState(DEFAULT_STOCK_SORT);
});
afterEach(() => jest.restoreAllMocks());

it('orders rows by the presented values and holds that order between quote ticks', () => {
  const book = createQuoteBook();
  const quote = (change_pct: number | null) => ({ change_pct } as Quote);
  const publish = (server_time: number, quotes: Record<string, Quote>) =>
    publishQuotes(book, { server_time, session: 'closed', quotes });
  publish(100, {
    a: quote(0.01),
    b: quote(0.05),
    c: quote(null),
    d: quote(-0.02),
    e: quote(0.03),
  });
  render(
    <StockList
      data={data}
      session="closed"
      active
      sheetOpen={false}
      book={book}
      onOpen={open}
    />,
  );
  const order = () =>
    screen
      .UNSAFE_getAllByType(FlatList)[0]
      .props.data.map((item: Stock) => item.symbol)
      .join('');
  expect(order()).toBe('abcde');
  fireEvent.press(screen.getByTestId('sort-change'));
  expect(order()).toBe('beadc');
  fireEvent.press(screen.getByTestId('sort-change'));
  expect(order()).toBe('daebc');
  act(() => publish(101, { a: quote(0.09) }));
  expect(order()).toBe('daebc');
  fireEvent.press(screen.getByTestId('sort-marketCap'));
  expect(order()).toBe('abcde');
});

it('keeps empty categories visible without adding a market data message', () => {
  render(
    <StockList
      data={{ ...data, items: [] }}
      active
      sheetOpen={false}
      book={createQuoteBook()}
      onOpen={open}
    />,
  );
  expect(screen.getByTestId('tab-all')).toBeTruthy();
  expect(screen.getByTestId('tab-a')).toBeTruthy();
  expect(screen.queryByText('page.stocks.noData')).toBeNull();
});

it('keeps only visible rows on the current tab subscribed behind an open sheet', () => {
  const props = {
    data,
    session: data.session,
    book: createQuoteBook(),
    onOpen: open,
    sheetOpen: true,
  };
  const { rerender } = render(<StockList {...props} active />);
  const lists = screen.UNSAFE_getAllByType(FlatList);
  act(() => {
    for (const list of lists.slice(0, 2)) {
      list.props.onViewableItemsChanged({
        viewableItems: [{ item: data.items[0] }],
      });
    }
  });
  const subscribedSymbols = () =>
    screen
      .UNSAFE_getAllByType(StockRow)
      .filter(row => row.props.active)
      .map(row => row.props.item.symbol);
  expect(subscribedSymbols()).toEqual(['a']);
  expect(screen.getByTestId('stock-pager').props.scrollEnabled).toBe(false);
  expect(lists[0].props.scrollEnabled).toBe(false);
  rerender(<StockList {...props} active={false} />);
  expect(subscribedSymbols()).toEqual([]);
});

const settle = (position: number) => {
  const pager = screen.getByTestId('stock-pager');
  fireEvent(pager, 'pageScrollStateChanged', {
    nativeEvent: { pageScrollState: 'settling' },
  });
  fireEvent(pager, 'pageSelected', { nativeEvent: { position } });
  fireEvent(pager, 'pageScrollStateChanged', {
    nativeEvent: { pageScrollState: 'idle' },
  });
};

it.each(['ios', 'android'] as const)(
  'keeps every destination ready throughout a distant transition on %s',
  platform => {
    jest.replaceProperty(Platform, 'OS', platform);
    setup();
    expect(screen.getAllByTestId('row-c')).toHaveLength(2);
    fireEvent.press(screen.getByTestId('tab-e'));
    expect(mockSetPage).toHaveBeenCalledWith(5);
    expect(mockJump).not.toHaveBeenCalled();
    expect(mockPosition.value).toBe(0);
    expect(screen.getAllByTestId('row-e')).toHaveLength(2);
    expect(screen.getAllByTestId('row-c')).toHaveLength(2);
    const calls = mockRowRender.mock.calls.length;
    for (const position of [0.2, 1.5, 3.8, 4.9]) {
      fireEvent(screen.getByTestId('stock-pager'), 'pageScroll', {
        nativeEvent: { position: Math.floor(position), offset: position % 1 },
      });
      expect(mockPosition.value).toBe(position);
    }
    expect(mockRowRender).toHaveBeenCalledTimes(calls);
    settle(5);
    expect(mockPosition.value).toBe(5);
    expect(screen.getAllByTestId('row-c')).toHaveLength(2);
    expect(mockRowUnmount).not.toHaveBeenCalled();
  },
);

it('retains list instances when queued commands return to the original tab', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  setup();
  fireEvent.press(screen.getByTestId('tab-e'));
  fireEvent.press(screen.getByTestId('tab-b'));
  fireEvent.press(screen.getByTestId('tab-all'));
  settle(5);
  expect(mockSetPage.mock.calls).toEqual([[5], [0]]);
  expect(screen.getAllByTestId('row-c')).toHaveLength(2);
  settle(0);
  expect(mockPosition.value).toBe(0);
  expect(screen.getAllByTestId('row-c')).toHaveLength(2);
  expect(mockRowUnmount).not.toHaveBeenCalled();
  expect(mockJump).not.toHaveBeenCalled();
});

it('keeps swipe destinations populated while native transitions outrun JS commits', () => {
  setup();
  mockDeferJS = true;
  const pager = screen.getByTestId('stock-pager');
  for (const position of [1, 2, 3, 4, 5, 4, 3, 2, 1, 0]) {
    fireEvent(pager, 'pageScrollStateChanged', {
      nativeEvent: { pageScrollState: 'dragging' },
    });
    fireEvent(pager, 'pageScroll', { nativeEvent: { position, offset: 0 } });
    // No JS terminal callback has run yet. A visible page must already have rows.
    expect(screen.getAllByTestId('row-e')).toHaveLength(2);
    settle(position);
  }
  act(() => {
    mockDeferJS = false;
    mockJSQueue.splice(0).forEach(callback => callback());
  });
  expect(mockPosition.value).toBe(0);
  expect(mockRowUnmount).not.toHaveBeenCalled();
  expect(mockSetPage).not.toHaveBeenCalled();
});

it('keeps the list tree stable during fractional progress and publishes only after native settle', () => {
  setup();
  const calls = mockRowRender.mock.calls.length;
  const pager = screen.getByTestId('stock-pager');
  fireEvent(pager, 'pageScrollStateChanged', {
    nativeEvent: { pageScrollState: 'dragging' },
  });
  for (const offset of [0.2, 0.55, 0.8]) {
    fireEvent(pager, 'pageScroll', { nativeEvent: { position: 0, offset } });
  }
  expect(mockPosition.value).toBe(0.8);
  expect(mockRowRender).toHaveBeenCalledTimes(calls);
  fireEvent(pager, 'pageSelected', { nativeEvent: { position: 1 } });
  fireEvent(pager, 'pageScrollStateChanged', {
    nativeEvent: { pageScrollState: 'idle' },
  });
  expect(mockPosition.value).toBe(1);
  expect(mockSetPage).not.toHaveBeenCalled();
  expect(mockJump).not.toHaveBeenCalled();
});
