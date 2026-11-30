import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { touchedFeedback } from '@/utils/touch';
import { StockDetailSheet } from './StockDetailSheet';
import { createQuoteBook } from './useStockMarketData';
import type { StockSelection } from './useStockDetail';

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
    line: { pending: true },
    points: [],
    codes: [],
    name: 'NVIDIA',
    pair: null,
  }),
}));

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
