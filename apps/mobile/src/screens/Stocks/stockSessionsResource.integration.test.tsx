import React from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { ActivityIndicator, InteractionManager } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
import { MarketSessionsSheet } from './MarketSessionsSheet';
import { localWeekRange } from './marketCalendar';
import type { Sessions } from './types';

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
    if (descriptor) Object.defineProperty(global, name, descriptor);
    else Reflect.deleteProperty(global, name);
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
