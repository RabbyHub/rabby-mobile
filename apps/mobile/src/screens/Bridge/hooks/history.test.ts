import { act, renderHook } from '@testing-library/react-native';
import { jest as clock } from '@jest/globals';
import { openapi } from '@/core/request';
import { useBridgeHistory } from './history';

jest.mock('@/core/request', () => ({
  openapi: {
    getBridgeHistoryList: jest.fn(async () => ({
      history_list: [],
      total_cnt: 0,
    })),
  },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({ finalSceneCurrentAccount: { address: '0x1' } }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

it('only fetches visible Bridge history, once on open and once on resume', async () => {
  const page = renderHook((visible: boolean) => useBridgeHistory(visible), {
    initialProps: false,
  });
  await act(async () => clock.advanceTimersByTimeAsync(30_000));
  expect(openapi.getBridgeHistoryList).toHaveBeenCalledTimes(0);
  page.rerender(true);
  await act(async () => {});
  expect(openapi.getBridgeHistoryList).toHaveBeenCalledTimes(1);
  page.rerender(false);
  await act(async () => clock.advanceTimersByTimeAsync(30_000));
  expect(openapi.getBridgeHistoryList).toHaveBeenCalledTimes(1);
  page.rerender(true);
  await act(async () => {});
  expect(openapi.getBridgeHistoryList).toHaveBeenCalledTimes(2);
});

it('loads the first page once if history mounts already visible', async () => {
  renderHook(() => useBridgeHistory(true));
  await act(async () => {});
  expect(openapi.getBridgeHistoryList).toHaveBeenCalledTimes(1);
});
