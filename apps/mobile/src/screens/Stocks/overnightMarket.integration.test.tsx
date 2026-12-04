import React from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, State } from 'react-native-gesture-handler';
import { fireGestureHandler } from 'react-native-gesture-handler/jest-utils';
import { Path } from 'react-native-svg';
import { openapi } from '@/core/request';
import { StockRow } from './StockRow';
import { SessionIcon, StockPlaceholder } from './visual';
import { MarketSessionsSheet } from './MarketSessionsSheet';
import { buildLocalWeek } from './marketCalendar';
import { createQuoteBook, publishQuotes } from './useStockMarketData';
import type { Quote, Sessions, Stock } from './types';

const wrapper = ({ children }: React.PropsWithChildren) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 393, height: 852 },
      insets: { top: 0, bottom: 0, left: 0, right: 0 },
    }}>
    {children}
  </SafeAreaProvider>
);
const seconds = (iso: string) => Date.parse(iso) / 1000;
const close = seconds('2026-11-27T18:00:00Z');
const item: Stock = {
  symbol: 'NVDA',
  name: 'NVIDIA',
  class_name: null,
  siblings: [],
  tags: [],
  perps: null,
  price: '150.60',
  change: '1.00',
  change_pct: 0.01,
  market_cap: 1000000,
  updated_at: close,
  ext: {
    session: 'post',
    price: '152.60',
    change: '2.00',
    change_pct: 0.02,
    updated_at: close + 60,
  },
  sparkline: {
    trade_date: '2026-11-27',
    interval: 120,
    is_live: false,
    session_open_at: close - 12600,
    session_close_at: close,
    prev_close: '149.60',
    points: ['149.00', '150.60'],
  },
};

it('restores the chart with the overnight list and preserves the close when extended quotes disappear', () => {
  const book = createQuoteBook();
  let time = close + 120;
  const publish = (ext: Quote['ext']) =>
    publishQuotes(book, {
      session: 'overnight',
      server_time: ++time,
      quotes: { NVDA: { ...item, ext } },
    });
  const row = (listSession: 'post' | 'overnight', data: Stock) => (
    <StockRow
      item={data}
      session="overnight"
      listSession={listSession}
      book={book}
      asOf={time}
      active
      visible
      onOpen={jest.fn()}
    />
  );
  const page = render(row('post', item), { wrapper });
  const paths = () =>
    screen.UNSAFE_queryAllByType(Path).map(path => path.props.d);
  expect(paths()).toHaveLength(0);
  expect(screen.UNSAFE_getByType(StockPlaceholder)).toBeTruthy();
  expect(screen.getByText('150.60')).toBeTruthy();
  expect(screen.queryByText('+2.00%')).toBeNull();
  expect(screen.getByText('--%')).toBeTruthy();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('overnight');

  const overnightTrade: NonNullable<Quote['ext']> = {
    ...item.ext!,
    session: 'overnight',
    price: '153.60',
    change_pct: 0.03,
    updated_at: close + 120,
  };
  act(() => publish(overnightTrade));
  expect(screen.getByText('+3.00%')).toBeTruthy();
  expect(screen.queryByText('+2.00%')).toBeNull();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('overnight');
  expect(screen.getByText('150.60')).toBeTruthy();
  expect(paths()).toHaveLength(0);
  expect(screen.UNSAFE_getByType(StockPlaceholder)).toBeTruthy();

  page.rerender(row('overnight', { ...item, ext: overnightTrade }));
  const historicalPaths = paths();
  expect(historicalPaths.length).toBeGreaterThan(0);

  act(() => publish(null));
  expect(screen.queryByText('+3.00%')).toBeNull();
  expect(screen.getByText('--%')).toBeTruthy();
  expect(screen.UNSAFE_getByType(SessionIcon).props.session).toBe('overnight');
  expect(screen.getByText('150.60')).toBeTruthy();
  expect(paths()).toEqual(historicalPaths);
  page.unmount();
});

it('inspects the transition from a holiday to overnight trading without repeating the holiday title', async () => {
  jest.useFakeTimers();
  const now = seconds('2026-11-26T12:00:00Z');
  const end = seconds('2026-11-27T01:00:00Z');
  jest.setSystemTime(now * 1000);
  const data: Sessions = {
    server_time: now,
    current: {
      session: 'closed',
      session_start_at: end - 86400,
      session_end_at: end,
      next_regular_open_at: seconds('2026-11-27T14:30:00Z'),
      closed_reason: { type: 'holiday', name: 'Thanksgiving' },
    },
    range_start_at: seconds('2026-11-19T05:00:00Z'),
    range_end_at: seconds('2026-12-04T05:00:00Z'),
    notices: [],
    special_days: [
      {
        type: 'holiday',
        name: 'Thanksgiving',
        date: '2026-11-26',
        start_at: end - 86400,
        end_at: end,
        reopen_at: seconds('2026-11-27T14:30:00Z'),
      },
    ],
    segments: [
      {
        session: 'overnight',
        start_at: end,
        end_at: seconds('2026-11-27T09:00:00Z'),
      },
    ],
  };
  jest.mocked(openapi.request.get).mockResolvedValue({ data });
  const page = render(<MarketSessionsSheet active />, { wrapper });
  try {
    await act(async () => {});
    const bar = screen
      .UNSAFE_getAllByType(View)
      .find(view => view.props.onLayout && view.props.style?.height === 4)!;
    fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 240 } } });
    const gesture = screen.UNSAFE_getByType(GestureDetector).props
      .gesture as ReturnType<typeof Gesture.Pan>;
    const days = buildLocalWeek(now, data);
    const inspect = (time: number) => {
      const index = days.findIndex(day => day.start <= time && time < day.end);
      const day = days[index];
      const touch = {
        id: 0,
        x: 49 + ((time - day.start) / (day.end - day.start)) * 240,
        y: (index + 0.5) * 34,
        absoluteX: 0,
        absoluteY: 0,
      };
      act(() =>
        gesture.handlers.onTouchesDown!(
          {
            handlerTag: gesture.handlerTag,
            numberOfTouches: 1,
            state: State.BEGAN,
            eventType: 1,
            changedTouches: [touch],
            allTouches: [touch],
          },
          {
            begin: jest.fn(),
            activate: jest.fn(),
            end: jest.fn(),
            fail: jest.fn(),
          },
        ),
      );
    };
    const segments = days.flatMap(day => day.segments);
    expect(segments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ session: 'closed', end }),
        expect.objectContaining({ session: 'overnight', start: end }),
      ]),
    );
    const openingTimeLabels = screen.queryAllByText('01:00').length;
    expect(screen.getAllByText('Thanksgiving')).toHaveLength(1);
    inspect(end - 1);
    expect(screen.getByText('00:59')).toBeTruthy();
    expect(screen.getAllByText('Thanksgiving')).toHaveLength(1);
    inspect(end);
    expect(screen.queryByText('00:59')).toBeNull();
    expect(screen.getAllByText('01:00')).toHaveLength(openingTimeLabels + 1);
    expect(screen.getAllByText('Thanksgiving')).toHaveLength(1);
    act(() => fireGestureHandler(gesture));
  } finally {
    page.unmount();
    jest.useRealTimers();
  }
});
