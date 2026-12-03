import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StockRow } from './StockRow';
import { SessionIcon } from './visual';
import { createQuoteBook, publishQuotes } from './useStockMarketData';
import type { Session, Stock } from './types';

const ext: NonNullable<Stock['ext']> = {
  session: 'overnight',
  price: '1544.35',
  change: '11.43',
  change_pct: 0.007456,
  updated_at: 1796028829,
};
const stock: Stock = {
  symbol: 'MELI',
  name: 'MercadoLibre',
  class_name: null,
  siblings: [],
  tags: [],
  perps: null,
  price: '1532.92',
  change: '65.62',
  change_pct: 0.044722,
  market_cap: 77657406810,
  updated_at: 1795802400,
  ext,
  sparkline: {
    interval: 120,
    trade_date: null,
    session_open_at: null,
    session_close_at: null,
    prev_close: null,
    is_live: false,
    points: [],
  },
};
const asOf = 1796031748;
const onOpen = () => {};
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 393, height: 852 },
      insets: { top: 54, right: 0, bottom: 34, left: 0 },
    }}>
    {children}
  </SafeAreaProvider>
);
const setup = (listSession: Session, item = stock, session = listSession) => {
  const book = createQuoteBook();
  const props = {
    item,
    book,
    asOf,
    session,
    listSession,
    active: true,
    visible: true,
    onOpen,
  };
  return { book, props, ...render(<StockRow {...props} />, { wrapper }) };
};

it('keeps the primary ticker intact and the session icon visible for an empty extended quote', () => {
  const item: Stock = {
    ...stock,
    symbol: 'GOOGL',
    siblings: [{ symbol: 'GOOG', class_name: 'Class C' }],
    ext: null,
  };
  const { book } = setup('pre', item);
  expect(screen.getByText('GOOGL')).toBeTruthy();
  expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('pre');
  act(() =>
    publishQuotes(book, {
      server_time: asOf + 1,
      session: 'post',
      quotes: { GOOGL: item },
    }),
  );
  expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('post');
});

it.each(['list', 'quotes'] as const)(
  'uses the %s outer session and hides stale extended values without losing main data',
  source => {
    const { book } = setup(
      source === 'list' ? 'pre' : 'post',
      stock,
      'overnight',
    );
    if (source === 'quotes')
      act(() =>
        publishQuotes(book, {
          server_time: asOf,
          session: 'pre',
          quotes: { MELI: stock },
        }),
      );
    expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('pre');
    expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
    expect(screen.queryByText('+0.75%')).toBeNull();
    for (const value of [
      'MercadoLibre',
      'MELI',
      '1532.92',
      '+4.47%',
      '$77.66B',
    ])
      expect(screen.getByText(value)).toBeTruthy();
  },
);

it('updates on an outer-session-only transition, recovers on a matching trade and falls back to a newer list', () => {
  const { book, props, rerender } = setup('overnight');
  const feed = (time: number, session: Session, item = stock) =>
    act(() =>
      publishQuotes(book, {
        server_time: time,
        session,
        quotes: { MELI: item },
      }),
    );
  feed(asOf, 'overnight');
  expect(screen.getByText('+0.75%')).toBeTruthy();
  feed(asOf + 1, 'pre');
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('pre');
  expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
  feed(asOf + 2, 'pre', { ...stock, ext: { ...ext, session: 'pre' } });
  expect(screen.getByText('+0.75%')).toBeTruthy();
  expect(screen.queryByText('--%')).toBeNull();
  rerender(<StockRow {...props} asOf={asOf + 3} listSession="post" />);
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('post');
  expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
});

it.each([
  ['pre', 'pre', null, '--%'],
  ['pre', 'pre', 0, '0.00%'],
  ['post', 'post', -0.01, '-1.00%'],
  ['overnight', 'overnight', 0.007456, '+0.75%'],
  ['closed', 'post', 0.007456, '--%'],
] as const)(
  'renders %s with a %s trade correctly',
  (session, trade, pct, text) => {
    setup(session, {
      ...stock,
      ext: { ...ext, session: trade, change_pct: pct },
    });
    expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe(session);
    if (text === '--%')
      expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
    else expect(screen.getByText(text)).toBeTruthy();
  },
);

it.each([
  ['regular', 'pre', ext],
  ['pre', 'regular', ext],
] as const)(
  'hides extended data for page=%s and quote=%s',
  (session, listSession, extended) => {
    setup(listSession, { ...stock, ext: extended }, session);
    expect(screen.UNSAFE_queryByType(SessionIcon)).toBeNull();
    expect(screen.queryByText('+0.75%')).toBeNull();
    expect(screen.queryByText('--%')).toBeNull();
    expect(screen.getByText('+4.47%')).toBeTruthy();
  },
);

it('retains the directory and cap offline and never restores an omitted price from the list', () => {
  const { book, props, rerender } = setup('regular');
  const cachedCap = stock.market_cap!;
  rerender(<StockRow {...props} cachedCap={cachedCap} online={false} />);
  expect(screen.getByText('MercadoLibre')).toBeTruthy();
  expect(screen.getByText('$77.66B')).toBeTruthy();
  expect(screen.getByTestId('stock-price-placeholder')).toBeTruthy();
  act(() =>
    publishQuotes(book, {
      session: 'regular',
      server_time: asOf + 1,
      quotes: {},
    }),
  );
  rerender(<StockRow {...props} cachedCap={cachedCap} online />);
  expect(screen.queryByText('1532.92')).toBeNull();
  act(() =>
    publishQuotes(book, {
      session: 'regular',
      server_time: asOf + 2,
      quotes: { MELI: stock },
    }),
  );
  expect(screen.getByText('1532.92')).toBeTruthy();
});
