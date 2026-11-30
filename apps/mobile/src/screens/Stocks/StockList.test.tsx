import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { SharedValue } from 'react-native-reanimated';
import type { Stock, StockListData } from './types';

const mockSetPage = jest.fn();
const mockJump = jest.fn();
const mockRowRender = jest.fn();
let mockPosition: SharedValue<number>;
jest.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('./visual', () => ({ StockText: require('react-native').Text }));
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
    default: { createAnimatedComponent: (component: unknown) => component },
    cancelAnimation: jest.fn(),
    runOnJS: (fn: unknown) => fn,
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
jest.mock('./StockRow', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    StockRow: (props: { item: Stock }) => {
      mockRowRender(props.item.symbol);
      return R.createElement(View, { testID: 'row-' + props.item.symbol });
    },
  };
});

import { StockList } from './StockList';
import { createQuoteBook } from './useStockMarketData';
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
      book={createQuoteBook()}
      onOpen={open}
    />,
  );
beforeEach(() => jest.clearAllMocks());

it('prepares only the distant destination and jumps without animating through intermediate lists', () => {
  setup();
  expect(screen.getAllByTestId('row-c')).toHaveLength(1);
  fireEvent.press(screen.getByTestId('tab-e'));
  expect(mockJump).toHaveBeenCalledWith(5);
  expect(mockSetPage).not.toHaveBeenCalled();
  expect(mockPosition.value).toBe(5);
  expect(screen.getAllByTestId('row-e')).toHaveLength(2);
  expect(screen.getAllByTestId('row-c')).toHaveLength(1);
  fireEvent(screen.getByTestId('stock-pager'), 'pageSelected', {
    nativeEvent: { position: 5 },
  });
  expect(screen.queryByTestId('row-c')).toBeNull();
  expect(mockJump).toHaveBeenCalledTimes(1);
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
