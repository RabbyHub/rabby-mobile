import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StockRow } from './StockRow';
import { directoryFromList } from './stockDirectory';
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
  setup('pre', item);
  expect(screen.getByText('GOOGL')).toBeTruthy();
  expect(screen.getByText('--%')).toBeTruthy();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('pre');
});

it.each(['list', 'quotes'] as const)(
  'rejects an otherwise valid %s extended quote from a different market session',
  source => {
    const preTrade = { ...stock, ext: { ...ext, session: 'pre' as const } };
    const { book } =
      source === 'list'
        ? setup('overnight', stock, 'pre')
        : setup('pre', preTrade);
    if (source === 'quotes') {
      expect(screen.getByText('+0.75%')).toBeTruthy();
      act(() =>
        publishQuotes(book, {
          server_time: asOf,
          session: 'overnight',
          quotes: { MELI: stock },
        }),
      );
    }
    expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('pre');
    expect(screen.getByText('--%')).toBeTruthy();
    expect(screen.queryByText('+0.75%')).toBeNull();
    for (const value of [
      'MercadoLibre',
      'MELI',
      '1532.92',
      '+4.47%',
      '$77.66B',
    ]) {
      expect(screen.getByText(value)).toBeTruthy();
    }
  },
);

it('drops the previous session at close and resumes only with a matching extended trade', () => {
  const postTrade = { ...stock, ext: { ...ext, session: 'post' as const } };
  const { book, props, rerender } = setup('post', postTrade);
  const feed = (time: number, session: Session, item: Stock) =>
    act(() =>
      publishQuotes(book, {
        server_time: time,
        session,
        quotes: { MELI: item },
      }),
    );
  feed(asOf, 'post', postTrade);
  expect(screen.getByText('+0.75%')).toBeTruthy();
  rerender(<StockRow {...props} session="closed" />);
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('closed');
  expect(screen.getByText('--%')).toBeTruthy();
  expect(screen.queryByText('+0.75%')).toBeNull();
  feed(asOf + 1, 'regular', postTrade);
  expect(screen.getByText('--%')).toBeTruthy();
  rerender(<StockRow {...props} session="overnight" />);
  feed(asOf + 2, 'overnight', postTrade);
  expect(screen.getByText('--%')).toBeTruthy();
  feed(asOf + 3, 'overnight', stock);
  expect(screen.getByText('+0.75%')).toBeTruthy();
  rerender(<StockRow {...props} session="overnight" asOf={asOf + 4} />);
  expect(screen.getByText('--%')).toBeTruthy();
});

it.each([
  ['pre', 'pre', null, '--%'],
  ['pre', 'pre', NaN, '--%'],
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
    expect(screen.getByText(text)).toBeTruthy();
  },
);

it('hides extended data during regular trading even with an overnight quote', () => {
  setup('overnight', stock, 'regular');
  expect(screen.UNSAFE_queryByType(SessionIcon)).toBeNull();
  expect(screen.queryByText('+0.75%')).toBeNull();
  expect(screen.queryByText('--%')).toBeNull();
  expect(screen.getByText('+4.47%')).toBeTruthy();
});

it('shows a skeleton only while waiting for the first quote in a cached row', () => {
  const { book, props, rerender } = setup('pre');
  const [item] = directoryFromList({
    items: [stock],
    tags: [],
    server_time: asOf,
    session: 'pre',
  }).items;
  rerender(<StockRow {...props} item={item} initialQuotesPending />);
  expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
  rerender(
    <StockRow {...props} item={item} initialQuotesPending session="closed" />,
  );
  expect(screen.getByText('--%')).toBeTruthy();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('closed');
  act(() =>
    publishQuotes(book, { server_time: asOf, session: 'pre', quotes: {} }),
  );
  rerender(<StockRow {...props} item={item} />);
  expect(screen.getByText('--%')).toBeTruthy();
  rerender(<StockRow {...props} listFresh={false} asOf={asOf + 1} />);
  expect(screen.getByText('--%')).toBeTruthy();
});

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

it('shows a restored regular close but waits for a live extended quote', () => {
  const { props, rerender } = setup('overnight');
  expect(screen.getByText('+0.75%')).toBeTruthy();
  rerender(<StockRow {...props} restored initialQuotesPending />);
  expect(screen.getByText('1532.92')).toBeTruthy();
  expect(screen.queryByText('+0.75%')).toBeNull();
  expect(screen.getByTestId('stock-extended-placeholder')).toBeTruthy();
});
