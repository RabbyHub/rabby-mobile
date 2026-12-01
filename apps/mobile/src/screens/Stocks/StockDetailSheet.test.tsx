import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { touchedFeedback } from '@/utils/touch';
import { StockDetailSheet } from './StockDetailSheet';
import { createQuoteBook } from './useStockMarketData';
import type { StockSelection } from './useStockDetail';

let mockHasLine = false;
let mockLineError = false;

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {} }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/utils/touch', () => ({ touchedFeedback: jest.fn() }));
jest.mock('./visual', () => ({ StockText: require('react-native').Text }));
jest.mock('./StockChart', () => ({ StockChart: () => null }));
jest.mock('./StockPerpsCard', () => ({ StockPerpsCard: () => null }));
jest.mock('./useStockDetail', () => ({
  useStockDetail: () => ({
    detail: {},
    line: {
      pending: !mockHasLine,
      error: mockLineError,
      retry: jest.fn(),
      data: mockHasLine ? { range: '1d', prev_close: null } : undefined,
    },
    points: [],
    codes: [],
    name: 'NVIDIA',
    pair: null,
  }),
}));

beforeEach(() => {
  mockHasLine = false;
  mockLineError = false;
});

it('retains the chart layout slot across loading, data and retry states', () => {
  const props = {
    selection: { symbol: 'NVDA', range: '1d' } as StockSelection,
    select: jest.fn(),
    book: createQuoteBook(),
    active: true,
    session: 'regular' as const,
    onTrade: jest.fn(),
    settled: true,
  };
  const { rerender } = render(<StockDetailSheet {...props} />);
  const slots = () =>
    screen
      .UNSAFE_getAllByType(View)
      .filter(view => StyleSheet.flatten(view.props.style)?.height === 248);
  expect(slots()).toHaveLength(1);
  const slot = slots()[0];
  mockHasLine = true;
  rerender(<StockDetailSheet {...props} />);
  expect(slots()).toEqual([slot]);
  mockHasLine = false;
  mockLineError = true;
  rerender(<StockDetailSheet {...props} />);
  expect(screen.getByText('page.stocks.retry')).toBeTruthy();
  expect(slots()).toEqual([slot]);
});

it('haptics only when requesting a different range, including while loading', () => {
  const select = jest.fn();
  const selection = { symbol: 'NVDA', range: '1d' } as StockSelection;
  const props = {
    selection,
    select,
    book: createQuoteBook(),
    active: true,
    session: 'regular' as const,
    onTrade: jest.fn(),
    settled: true,
  };
  const { rerender } = render(<StockDetailSheet {...props} />);
  expect(touchedFeedback).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('1D'));
  expect(touchedFeedback).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('7D'));
  expect(touchedFeedback).toHaveBeenCalledTimes(1);
  expect(select).toHaveBeenLastCalledWith({ ...selection, range: '1w' });
  rerender(
    <StockDetailSheet {...props} selection={{ ...selection, range: '1w' }} />,
  );
  fireEvent.press(screen.getByText('7D'));
  expect(touchedFeedback).toHaveBeenCalledTimes(1);
});
