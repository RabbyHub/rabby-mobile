import { jest as clock } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import { eventBus, EVENTS } from '@/utils/events';
import { useTransactionHistoryList } from './useTransactionHistoryList';

type Row = { id: string; pending: boolean };
type Page = { list: Row[]; totalCount: number };
const key = (row: Row) => row.id;
const pending = (row: Row) => row.pending;
const row = (id: string, waiting = false): Row => ({ id, pending: waiting });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('retains loaded pages, coalesces broadcasts during pagination and uses server offsets', async () => {
  const next = deferred<Page>();
  const getPage = jest
    .fn<Promise<Page>, [string, number, number]>()
    .mockResolvedValueOnce({ list: [row('old', true)], totalCount: 45 })
    .mockReturnValueOnce(next.promise)
    .mockResolvedValueOnce({ list: [row('new'), row('old')], totalCount: 45 })
    .mockResolvedValueOnce({ list: [], totalCount: 45 });
  const page = renderHook(() =>
    useTransactionHistoryList('0xAAA', true, getPage, key, pending),
  );
  await act(async () => {});
  act(() => {
    page.result.current.loadMore();
    page.result.current.loadMore();
  });
  act(() => {
    eventBus.emit(EVENTS.RELOAD_TX, { addressList: ['0xAAA'] });
    eventBus.emit(EVENTS.RELOAD_TX, { addressList: ['0xAAA'] });
  });
  expect(getPage.mock.calls.map(call => call[1])).toEqual([0, 20]);
  await act(async () =>
    next.resolve({ list: [row('old', true), row('later')], totalCount: 45 }),
  );
  expect(getPage.mock.calls.map(call => call[1])).toEqual([0, 20, 0]);
  expect(page.result.current.txList?.list).toEqual([
    row('new'),
    row('old'),
    row('later'),
  ]);
  await act(async () => page.result.current.loadMore());
  expect(getPage.mock.calls.map(call => call[1])).toEqual([0, 20, 0, 40]);
  expect(page.result.current.noMore).toBe(true);
});

it('keeps loaded pages on resume and skips transaction events for other accounts', async () => {
  const getPage = jest
    .fn<Promise<Page>, [string, number, number]>()
    .mockResolvedValueOnce({ list: [row('a')], totalCount: 50 })
    .mockResolvedValueOnce({ list: [row('b')], totalCount: 50 })
    .mockResolvedValue({ list: [row('new'), row('a')], totalCount: 51 });
  const page = renderHook(
    (enabled: boolean) =>
      useTransactionHistoryList('0xAa', enabled, getPage, key, pending),
    { initialProps: true },
  );
  await act(async () => {});
  await act(async () => page.result.current.loadMore());
  page.rerender(false);
  page.rerender(true);
  await act(async () => {});
  expect(page.result.current.txList?.list).toEqual([
    row('new'),
    row('a'),
    row('b'),
  ]);
  expect(page.result.current.txList?.nextStart).toBe(40);
  await act(async () => {
    eventBus.emit(EVENTS.RELOAD_TX, { addressList: ['0xBB'] });
  });
  expect(getPage).toHaveBeenCalledTimes(3);
  await act(async () => {
    eventBus.emit(EVENTS.RELOAD_TX, { addressList: ['0xaa'] });
  });
  expect(getPage).toHaveBeenCalledTimes(4);
});

it('ignores a late response from the previous account and paused requests', async () => {
  const old = deferred<Page>();
  const current = deferred<Page>();
  const getPage = jest
    .fn<Promise<Page>, [string, number, number]>()
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(current.promise)
    .mockResolvedValue({ list: [row('resumed')], totalCount: 1 });
  const page = renderHook(
    ({ address, enabled }: { address: string; enabled: boolean }) =>
      useTransactionHistoryList(address, enabled, getPage, key, pending),
    { initialProps: { address: '0xA', enabled: true } },
  );
  page.rerender({ address: '0xB', enabled: true });
  expect(page.result.current.txList).toBeUndefined();
  await act(async () => old.resolve({ list: [row('A')], totalCount: 1 }));
  expect(page.result.current.txList).toBeUndefined();
  page.rerender({ address: '0xB', enabled: false });
  await act(async () =>
    current.resolve({ list: [row('paused')], totalCount: 1 }),
  );
  expect(page.result.current.txList).toBeUndefined();
  page.rerender({ address: '0xB', enabled: true });
  await act(async () => {});
  expect(page.result.current.txList?.list).toEqual([row('resumed')]);
});

it('retries a failed pending refresh and stops polling the completed list', async () => {
  const getPage = jest
    .fn<Promise<Page>, [string, number, number]>()
    .mockResolvedValueOnce({ list: [row('tx', true)], totalCount: 1 })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ list: [row('tx')], totalCount: 1 });
  const page = renderHook(() =>
    useTransactionHistoryList('0x1', true, getPage, key, pending),
  );
  await act(async () => {});
  await act(async () => clock.advanceTimersByTimeAsync(2000));
  expect(page.result.current.txList?.list).toEqual([row('tx', true)]);
  await act(async () => clock.advanceTimersByTimeAsync(2000));
  expect(page.result.current.txList?.list).toEqual([row('tx')]);
  await act(async () => clock.advanceTimersByTimeAsync(30_000));
  expect(getPage).toHaveBeenCalledTimes(3);
});
