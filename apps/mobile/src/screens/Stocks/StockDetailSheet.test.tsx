import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { touchedFeedback } from '@/utils/touch';
import { StockDetailSheet } from './StockDetailSheet';
import { createQuoteBook } from './useStockMarketData';
import type { StockSelection } from './useStockDetail';

let mockDescription: string | undefined;
let mockPerps: null | undefined;
let mockHasLine = false;
let mockLineError = false;

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: () => ({ colorsTurbo: {} }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
jest.mock('@/utils/touch', () => ({ touchedFeedback: jest.fn() }));
jest.mock('./visual', () => ({
  StockPlaceholder: require('react-native').View,
  StockText: require('react-native').Text,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock(
  '@/assets2024/icons/stocks/perps-unavailable.svg',
  () => require('react-native').View,
);
jest.mock('./StockChart', () => ({ StockChart: () => null }));
jest.mock('@/components/AssetAvatar', () => ({
  DefaultToken: require('react-native').View,
}));
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('react-native-fast-image', () => require('react-native').View);
jest.mock('./StockPerpsCard', () => ({ StockPerpsCard: () => null }));
jest.mock('./useStockDetail', () => ({
  useStockDetail: () => ({
    detail: { data: mockDescription === undefined ? undefined : {} },
    description: mockDescription,
    line: {
      pending: !mockHasLine,
      error: mockLineError,
      retry: jest.fn(),
      data: mockHasLine ? { range: '1d', prev_close: null } : undefined,
    },
    points: [],
    codes: [],
    name: 'NVIDIA',
    pair: mockPerps,
    companyLogoUrls: ['https://example.test/company.png'],
  }),
}));

beforeEach(() => {
  mockHasLine = false;
  mockLineError = false;
  mockDescription = undefined;
  mockPerps = undefined;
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

it('shows localized company copy and the static card only after contract availability is known', () => {
  const props = {
    selection: { symbol: 'GOOG', range: '1d' } as StockSelection,
    select: jest.fn(),
    book: createQuoteBook(),
    active: true,
    session: 'regular' as const,
    onTrade: jest.fn(),
    settled: true,
  };
  const { rerender } = render(<StockDetailSheet {...props} />);
  const cardSlot = () =>
    screen
      .UNSAFE_getAllByType(View)
      .find(view => StyleSheet.flatten(view.props.style)?.minHeight === 104);
  const pendingCard = cardSlot();
  expect(pendingCard).toBeDefined();
  expect(screen.queryByText('page.stocks.perpsUnavailable')).toBeNull();
  mockDescription =
    'Makes electric vehicles, batteries and energy storage; also building robotaxis and humanoid robots.';
  mockPerps = null;
  rerender(<StockDetailSheet {...props} />);
  expect(screen.getByText(mockDescription).props.numberOfLines).toBeUndefined();
  expect(screen.UNSAFE_queryAllByType(ScrollView)).toHaveLength(0);
  expect(screen.getByText('page.stocks.perpsUnavailable')).toBeTruthy();
  expect(
    screen.getByTestId('perps-pro-market-logo-image').props.source.uri,
  ).toBe('https://example.test/company.png');
  expect(cardSlot()).toBe(pendingCard);
  expect(screen.queryByRole('button')).toBeNull();
});
