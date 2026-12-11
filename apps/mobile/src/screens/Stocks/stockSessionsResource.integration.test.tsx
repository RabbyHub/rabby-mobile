import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
} from '@testing-library/react-native';
import {
  ActivityIndicator,
  InteractionManager,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  Gesture,
  GestureDetector,
  PointerType,
  State,
} from 'react-native-gesture-handler';
import { fireGestureHandler } from 'react-native-gesture-handler/jest-utils';
import { openapi } from '@/core/request';
import { openApiStore } from '@/core/storage/openapiStore';
import {
  createStockSessionsResource,
  getStockSessionsResource,
} from './stockSessionsResource';
import {
  useStockSessionsPrefetch,
  useStockSessionsResource,
} from './useStockSessionsResource';
import { StockHoursSetting } from '@/devtools/stockHoursScenarios/setting.regression';
import { withStockHours } from '@/devtools/stockHoursScenarios/boundary.regression';
import { stockHoursPreference } from '@/devtools/stockHoursScenarios/preference.regression';
import type { StockHoursProps } from '@/devtools/stockHoursScenarios/contracts';
import { StockScreenLayout } from './StockLoading';
import { MarketSessionsSheet } from './MarketSessionsSheet';
import { localWeekRange } from './marketCalendar';
import type { Sessions } from './types';
import { StockChartInteractionContext } from './stockChartInteraction';

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({}),
}));

const calendar = (): Sessions => {
  const server_time = Date.now() / 1000;
  const { start, end } = localWeekRange(server_time);
  return {
    server_time,
    range_start_at: start,
    range_end_at: end,
    segments: [],
    special_days: [],
    notices: [],
    current: {
      session: 'closed',
      session_start_at: start,
      session_end_at: end,
      next_regular_open_at: null,
      closed_reason: null,
    },
  };
};
const originalHost = openApiStore.host;
const idleDescriptor = Object.getOwnPropertyDescriptor(
  global,
  'requestIdleCallback',
);
const cancelIdleDescriptor = Object.getOwnPropertyDescriptor(
  global,
  'cancelIdleCallback',
);
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 393, height: 852 },
      insets: { top: 54, right: 0, bottom: 34, left: 0 },
    }}>
    {children}
  </SafeAreaProvider>
);
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-25T12:00:00Z'));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  openApiStore.host = originalHost;
  for (const [name, descriptor] of [
    ['requestIdleCallback', idleDescriptor],
    ['cancelIdleCallback', cancelIdleDescriptor],
  ] as const) {
    if (descriptor) {
      Object.defineProperty(global, name, descriptor);
    } else {
      Reflect.deleteProperty(global, name);
    }
  }
});

it('waits for readiness and idle, cancels deferred work, and shares the pending warmup across sheet mounts', async () => {
  let interactions = () => {};
  let idle = () => {};
  jest
    .spyOn(InteractionManager, 'runAfterInteractions')
    .mockImplementation(task => {
      interactions = task as () => void;
      return { cancel: jest.fn(), then: jest.fn(), done: jest.fn() };
    });
  Object.defineProperty(global, 'requestIdleCallback', {
    configurable: true,
    value: (callback: () => void) => {
      idle = callback;
      return 1;
    },
  });
  Object.defineProperty(global, 'cancelIdleCallback', {
    configurable: true,
    value: jest.fn(),
  });
  let finish!: (value: Sessions) => void;
  const read = jest.fn(
    () =>
      new Promise<Sessions>(resolve => {
        finish = resolve;
      }),
  );
  const resource = createStockSessionsResource(read);
  const warmup = renderHook(
    ({ ready }) => useStockSessionsPrefetch(ready, 100, resource),
    { initialProps: { ready: false } },
  );
  act(() => {
    interactions();
    idle();
  });
  expect(read).not.toHaveBeenCalled();
  warmup.rerender({ ready: true });
  act(() => interactions());
  expect(read).not.toHaveBeenCalled();
  warmup.rerender({ ready: false });
  await act(async () => idle());
  expect(read).not.toHaveBeenCalled();
  warmup.rerender({ ready: true });
  await act(async () => {
    interactions();
    idle();
  });
  const sheet = renderHook(() => useStockSessionsResource(true, 100, resource));
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(1);
  sheet.unmount();
  warmup.unmount();
  const data = calendar();
  await act(async () => finish(data));
  const reopened = renderHook(() =>
    useStockSessionsResource(true, 100, resource),
  );
  expect(reopened.result.current.data).toBe(data);
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(1);
  reopened.unmount();
});

it('retains the calendar during refresh failures, respects Retry-After, and stops polling while inactive', async () => {
  const first = calendar();
  const read = jest
    .fn()
    .mockResolvedValueOnce(first)
    .mockRejectedValueOnce({ response: { headers: { 'retry-after': '30' } } })
    .mockImplementation(async () => calendar());
  const resource = createStockSessionsResource(read);
  const sheet = renderHook(
    ({ active }) => useStockSessionsResource(active, 100, resource),
    { initialProps: { active: true } },
  );
  await act(async () => {});
  await act(async () => jest.advanceTimersByTime(60000));
  expect(sheet.result.current.data).toBe(first);
  expect(sheet.result.current.error).toBe(true);
  await act(async () => sheet.result.current.retry());
  expect(read).toHaveBeenCalledTimes(2);
  sheet.rerender({ active: false });
  await act(async () => jest.advanceTimersByTime(120000));
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => sheet.rerender({ active: true }));
  expect(read).toHaveBeenCalledTimes(3);
  expect(sheet.result.current.error).toBe(false);
  expect(sheet.result.current.data!.server_time).toBeGreaterThan(
    first.server_time,
  );
  sheet.unmount();
});

it('revalidates a changed session after joining an older flight without hiding or rolling back the calendar', async () => {
  const first = calendar();
  let finish!: (value: Sessions) => void;
  const read = jest.fn(
    () =>
      new Promise<Sessions>(resolve => {
        finish = resolve;
      }),
  );
  const resource = createStockSessionsResource(read);
  const sheet = renderHook(
    ({ start }) => useStockSessionsResource(true, start, resource),
    { initialProps: { start: 100 } },
  );
  await act(async () => {});
  sheet.rerender({ start: 200 });
  await act(async () => finish(first));
  expect(sheet.result.current.data).toBe(first);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () =>
    finish({ ...first, server_time: first.server_time - 1 }),
  );
  expect(sheet.result.current.data).toBe(first);
  const received = sheet.result.current.received;
  await act(async () => jest.advanceTimersByTime(1000));
  expect(read).toHaveBeenCalledTimes(2);
  expect(sheet.result.current.received).toBe(received);
  sheet.unmount();
});

it('renders the cached sheet immediately but keeps the missing-week guard and isolates API hosts', async () => {
  openApiStore.host = 'https://sessions-cache.test.invalid';
  const data = calendar();
  jest.mocked(openapi.request.get).mockResolvedValue({ data });
  const resource = getStockSessionsResource();
  await resource.load('warmup');
  const sheet = render(<MarketSessionsSheet active={false} />, { wrapper });
  expect(sheet.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  expect(sheet.getByText('page.stocks.closedText')).toBeTruthy();
  expect(sheet.queryByText('page.stocks.pendingHours')).toBeNull();
  sheet.unmount();
  jest.advanceTimersByTime(7 * 86400000);
  const nextWeek = render(<MarketSessionsSheet active={false} />, { wrapper });
  expect(nextWeek.getByText('page.stocks.pendingHours')).toBeTruthy();
  nextWeek.unmount();
  openApiStore.host = 'https://sessions-new-host.test.invalid';
  expect(getStockSessionsResource().getSnapshot().data).toBeUndefined();
  expect(resource.getSnapshot().data).toBe(data);
});

function mockEnglishNoticeStrings() {
  const strings = require('@/assets/locales/en/messages.json').page.stocks;
  jest
    .spyOn(jest.requireMock('react-i18next'), 'useTranslation')
    .mockReturnValue({
      i18n: { language: 'en-US' },
      t: (key: string, params?: { time: string }) =>
        strings[key.replace('page.stocks.', '')]?.replace(
          '{{time}}',
          params?.time ?? '',
        ) ?? key,
    });
}

it('renders all notices in server order until a newer response removes them', async () => {
  mockEnglishNoticeStrings();
  jest
    .spyOn(jest.requireMock('react-native-localize'), 'getTimeZone')
    .mockReturnValue('Asia/Shanghai');
  jest.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-480);
  openApiStore.host = 'https://sessions-notices.test.invalid';
  jest.setSystemTime(new Date('2026-11-26T12:00:00Z'));
  const data = calendar();
  const now = data.server_time;
  const reopen = Date.parse('2026-11-27T14:30:00Z') / 1000;
  const holiday = {
    type: 'holiday' as const,
    name: 'Thanksgiving',
    event_date: '2026-11-26',
    event_at: null,
    reopen_at: reopen,
    dst_shift: null,
  };
  const today = {
    ...holiday,
    event_at: now,
    name: null,
  };
  const yesterday = {
    ...today,
    event_date: '2026-11-25',
    event_at: Date.parse('2026-11-25T12:00:00Z') / 1000,
  };
  data.current = {
    ...data.current,
    closed_reason: { type: 'holiday', name: holiday.name },
    next_regular_open_at: reopen,
  };
  data.special_days = [
    {
      type: 'holiday',
      name: holiday.name,
      date: holiday.event_date,
      start_at: data.current.session_start_at,
      end_at: data.current.session_end_at,
      reopen_at: reopen,
    },
  ];
  data.notices = [
    { ...yesterday, type: 'circuit_breaker' },
    { ...yesterday, type: 'early_close' },
    holiday,
    { ...today, type: 'dst', dst_shift: 'later', reopen_at: null },
    { ...today, type: 'other', name: 'Market event' },
  ];
  jest.mocked(openapi.request.get).mockResolvedValue({ data });
  await getStockSessionsResource().load('warmup');
  const sheet = render(<MarketSessionsSheet active={false} />, { wrapper });
  expect(sheet.getByText('Thanksgiving')).toBeTruthy();
  expect(sheet.getByText('Market closed').props.numberOfLines).toBe(1);
  expect(sheet.getByText('Market opens Fri 22:30 · UTC+8')).toBeTruthy();
  expect(
    sheet.getAllByText(/reopens|DST ends/).map(row => row.props.children),
  ).toEqual([
    'Wed 25 Nov · Circuit breaker triggered, reopens Fri 22:30',
    'Wed 25 Nov · Early close 20:00, reopens Fri 22:30',
    'Thu 26 Nov · Thanksgiving, reopens Fri 22:30',
    'Today · U.S. DST ends · opens 1h later',
    'Today · Market event, reopens Fri 22:30',
  ]);

  const latestMarket = { ...data.current, server_time: now + 1, notices: [] };
  sheet.rerender(<MarketSessionsSheet active={false} market={latestMarket} />);
  expect(sheet.getByText('Thanksgiving')).toBeTruthy();
  expect(sheet.queryByText(/reopens|DST ends/)).toBeNull();

  const otherNotices = data.notices.filter(n => n.type === 'other');
  sheet.rerender(
    <MarketSessionsSheet
      active={false}
      market={{ ...latestMarket, notices: otherNotices }}
    />,
  );
  expect(
    sheet.getByText('Today · Market event, reopens Fri 22:30'),
  ).toBeTruthy();
  expect(sheet.queryByText(/Thanksgiving, reopens/)).toBeNull();
});

it('shows the local early-close date and switches to Today at local midnight', async () => {
  mockEnglishNoticeStrings();
  jest
    .spyOn(jest.requireMock('react-native-localize'), 'getTimeZone')
    .mockReturnValue('Asia/Shanghai');
  jest.setSystemTime(new Date('2026-11-27T15:00:00Z'));
  openApiStore.host = 'https://sessions-local-date.test.invalid';
  const data = calendar();
  data.notices = [
    {
      type: 'early_close',
      name: null,
      event_date: '2026-11-27',
      event_at: Date.parse('2026-11-27T18:00:00Z') / 1000,
      reopen_at: Date.parse('2026-11-30T14:30:00Z') / 1000,
      dst_shift: null,
    },
  ];
  jest.mocked(openapi.request.get).mockResolvedValue({ data });
  await getStockSessionsResource().load('warmup');
  const sheet = render(<MarketSessionsSheet active={false} />, { wrapper });
  const notice = ' · Early close 02:00, reopens Mon 22:30';
  expect(sheet.getByText('Sat 28 Nov' + notice)).toBeTruthy();
  jest.advanceTimersByTime(3600000);
  sheet.rerender(<MarketSessionsSheet active={false} />);
  expect(sheet.getByText('Today' + notice)).toBeTruthy();
});

it.each([true, false])(
  'keeps the weekly axis fixed during inspection and releases scrolling (overnight: %s)',
  async includeOvernight => {
    jest.setSystemTime(new Date(2026, 10, 30, 21, 39));
    openApiStore.host = `https://sessions-gesture-${includeOvernight}.test.invalid`;
    const data = calendar();
    data.special_days = [
      {
        date: '2026-11-30',
        type: 'early_close',
        name: 'Early close',
        start_at: data.range_start_at + 12 * 3600,
        end_at: null,
        reopen_at: null,
      },
    ];
    for (let day = 0; day < 5; day++) {
      const start = data.range_start_at + day * 86400;
      // Wednesday has a different close, so equal coverage must keep Tuesday.
      const postStart = day === 1 ? 30 : 29;
      for (const [session, from, to] of [
        ['overnight', 9, 17],
        ['pre', 17, 22.5],
        ['regular', 22.5, postStart],
        ['post', postStart, 33],
      ] as const) {
        if (!includeOvernight && session === 'overnight') {
          continue;
        }
        data.segments.push({
          session,
          start_at: start + from * 3600,
          end_at: start + to * 3600,
        });
      }
    }
    jest.mocked(openapi.request.get).mockResolvedValue({ data });
    await getStockSessionsResource().load('warmup');
    const setInspecting = jest.fn();
    const content = (enabled: boolean) => (
      <StockChartInteractionContext.Provider value={{ enabled, setInspecting }}>
        <MarketSessionsSheet active />
      </StockChartInteractionContext.Provider>
    );
    const sheet = render(content(true), { wrapper });
    await act(async () => {});
    const bar = sheet
      .UNSAFE_getAllByType(View)
      .find(node => node.props.onLayout && node.props.style?.height === 4)!;
    fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 300 } } });
    const gesture = sheet.UNSAFE_getByType(GestureDetector).props
      .gesture as ReturnType<typeof Gesture.Pan>;
    const touch = { id: 0, x: 199, y: 17, absoluteX: 215, absoluteY: 100 };
    const start = () =>
      gesture.handlers.onTouchesDown!(
        {
          handlerTag: gesture.handlerTag,
          numberOfTouches: 1,
          state: State.BEGAN,
          eventType: 1, // Native TOUCHES_DOWN event.
          changedTouches: [touch],
          allTouches: [touch],
        },
        {
          begin: jest.fn(),
          activate: jest.fn(),
          end: jest.fn(),
          fail: jest.fn(),
        },
      );
    const time = new Intl.DateTimeFormat('en', {
      timeZone: 'Etc/UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const tickLabels = [5, 9, 17, 22.5].map(hour =>
      time.format((data.range_start_at + 86400 + hour * 3600) * 1000),
    );
    const readAxis = () =>
      tickLabels.map(label => ({
        label: sheet.getByText(label).props.children,
        left: StyleSheet.flatten(sheet.getByText(label).props.style).left,
      }));
    const initialAxis = readAxis();
    const inspectedTime = time.format((data.range_start_at + 12 * 3600) * 1000);
    act(start);
    expect(sheet.getByText(inspectedTime)).toBeTruthy();
    expect(sheet.queryByText('Early close')).toBeNull();
    expect(setInspecting).toHaveBeenLastCalledWith(true);
    for (const day of [0, 1, 2, 5, 6]) {
      for (const ratio of [0.25, 0.75]) {
        const x = 49 + ratio * 300,
          y = day * 34 + 17;
        act(() =>
          gesture.handlers.onUpdate!({
            handlerTag: gesture.handlerTag,
            state: State.ACTIVE,
            numberOfPointers: 1,
            pointerType: PointerType.TOUCH,
            x,
            y,
            absoluteX: x,
            absoluteY: y,
            translationX: x - touch.x,
            translationY: y - touch.y,
            velocityX: 0,
            velocityY: 0,
          }),
        );
        expect(readAxis()).toEqual(initialAxis);
        expect(
          sheet.getByText(
            time.format((data.range_start_at + (day + ratio) * 86400) * 1000),
          ),
        ).toBeTruthy();
      }
    }
    act(() =>
      fireGestureHandler(gesture, [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
    expect(sheet.queryByText(inspectedTime)).toBeNull();
    expect(setInspecting).toHaveBeenLastCalledWith(false);
    expect(readAxis()).toEqual(initialAxis);
    act(start);
    sheet.rerender(content(false));
    expect(sheet.queryByText(inspectedTime)).toBeNull();
    expect(setInspecting).toHaveBeenLastCalledWith(false);
    sheet.unmount();
  },
);

it('opts into page-local hours, ignores a late live response, and restores the live calendar', async () => {
  mockEnglishNoticeStrings();
  openApiStore.host = 'https://stock-hours-replay.test.invalid';
  const live = calendar();
  let finish!: (result: { data: Sessions }) => void;
  jest
    .mocked(openapi.request.get)
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    )
    .mockResolvedValue({ data: live });
  const Screen = withStockHours(function HoursHarness({
    observation,
    controls,
    sheetControls,
  }: StockHoursProps) {
    const [replaying, setReplaying] = React.useState(false);
    return (
      <StockScreenLayout session={observation?.market.session ?? 'closed'}>
        {controls?.(() => setReplaying(true))}
        {replaying && sheetControls?.(() => setReplaying(false))}
        <MarketSessionsSheet active observation={observation} />
      </StockScreenLayout>
    );
  });
  const app = render(
    <>
      <StockHoursSetting />
      <Screen />
    </>,
    { wrapper },
  );
  const press = (label: string) =>
    fireEvent.press(app.getByRole('button', { name: label }));
  const toggle = () =>
    fireEvent.press(app.getByRole('switch', { name: '股票交易时间场景' }));
  const early = / · Early close .*, reopens /;
  const holiday = / · Thanksgiving, reopens /;
  try {
    await act(async () => {});
    expect(app.queryByText('交易时段回放')).toBeNull();
    toggle();
    press('交易时段回放');
    press('感恩节通知何时消失');
    expect(app.getByText(early)).toBeTruthy();
    expect(app.getByText(holiday)).toBeTruthy();
    await act(async () => finish({ data: live }));
    expect(getStockSessionsResource().getSnapshot().data).toEqual(live);
    press('下一步');
    expect(app.queryByText(holiday)).toBeNull();
    expect(app.getByText(early)).toBeTruthy();
    press('上一步');
    expect(app.getByText(holiday)).toBeTruthy();
    press('换场景');
    press('通知先到期时市场是否仍暂停');
    expect(app.getByText(/ · Exchange maintenance/)).toBeTruthy();
    press('下一步');
    expect(app.queryByText(/ · Exchange maintenance/)).toBeNull();
    expect(app.getByText('Market closed')).toBeTruthy();
    press('时区与数据');
    press('10:15 恢复交易');
    expect(app.queryByText('Market closed')).toBeNull();
    press('换场景');
    press('熔断恢复时通知是否消失');
    expect(app.getByText(/ · Circuit breaker triggered/)).toBeTruthy();
    press('下一步');
    expect(app.queryByText(/ · Circuit breaker triggered/)).toBeNull();
    expect(app.queryByText('Market closed')).toBeNull();
    press('换场景');
    press('换时区后怎么显示');
    press('提前收盘日期何时变为 Today');
    expect(
      app.getByText('Sat 28 Nov · Early close 02:00, reopens Mon 22:30'),
    ).toBeTruthy();
    press('下一步');
    expect(
      app.getByText('Today · Early close 02:00, reopens Mon 22:30'),
    ).toBeTruthy();
    press('时区与数据');
    press('纽约');
    expect(
      app.getByText('Today · Early close 13:00, reopens Mon 09:30'),
    ).toBeTruthy();
    press('恢复线上');
    await act(async () => {});
    expect(app.getByText('Market closed')).toBeTruthy();
    press('交易时段回放');
    press('周五假期连周末何时撤下通知');
    press('时区与数据');
    press('Good Friday 休市');
    expect(app.getByText('Market opens Mon 23:30 · UTC+10')).toBeTruthy();

    for (const name of [
      '新 market 能否清空旧周历通知',
      '旧 market 迟到会不会带回通知',
      '同秒响应以哪份通知为准',
    ]) {
      press('换场景');
      press('接口异常后怎么恢复');
      press(name);
      expect(app.getByText(early)).toBeTruthy();
      press('下一步');
      expect(app.queryByText(early)).toBeNull();
    }
    for (const name of [
      '历史短周历如何恢复',
      '区段乱序如何恢复',
      '区段重叠如何恢复',
      '首次请求失败如何重试',
    ]) {
      press('换场景');
      press('接口异常后怎么恢复');
      press(name);
      if (name !== '首次请求失败如何重试') {
        expect(app.getByText('Trading hours pending')).toBeTruthy();
      }
      fireEvent.press(app.getByText('Tap to retry'));
      expect(app.queryByText('Tap to retry')).toBeNull();
      expect(app.getByText(early)).toBeTruthy();
    }
    toggle();
    await act(async () => {});
    expect(app.queryByText('交易时段回放')).toBeNull();
    expect(app.getByText('Market closed')).toBeTruthy();
    toggle();
    expect(app.queryByText('仅回放交易时段，报价使用线上数据')).toBeNull();
  } finally {
    app.unmount();
    stockHoursPreference.setState({ enabled: false });
  }
});
