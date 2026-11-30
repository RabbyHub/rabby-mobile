import { jest as clock } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import type { SwapTxHistoryItem } from '@/core/services/transactionHistory';
import { openapi } from '@/core/request';
import {
  ensureServiceApiReady,
  isServiceApiReady,
} from '@/core/serviceApi/createDeferredServiceApi';
import {
  getTransactionHistoryRecentPendingSnapshot,
  getTransactionHistoryRecentTxSnapshot,
} from '@/core/serviceApi/transactionHistory';
import { swapServiceApi } from '@/core/serviceApi/swap';
import {
  useLocalPendingSwap,
  useMarkSwapHistoryOpened,
  useSwapHistory,
} from './history';

let mockAddress = '0x1';
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: { address: mockAddress },
  }),
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getSwapTradeList: jest.fn(async () => ({ history_list: [], total_cnt: 0 })),
  },
}));
jest.mock('@/core/serviceApi/createDeferredServiceApi', () => ({
  ensureServiceApiReady: jest.fn(),
  isServiceApiReady: jest.fn(),
}));
jest.mock('@/core/serviceApi/swap', () => ({
  swapServiceApi: {
    getOpenSwapHistoryTs: jest.fn(async () => 1),
    setOpenSwapHistoryTs: jest.fn(async () => {}),
  },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryRecentPendingSnapshot: jest.fn(() => null),
  getTransactionHistoryRecentTxSnapshot: jest.fn(),
}));

const readPending = jest.mocked(getTransactionHistoryRecentPendingSnapshot);
let ready!: () => void;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockAddress = '0x1';
  jest.mocked(isServiceApiReady).mockReturnValue(false);
  jest.mocked(ensureServiceApiReady).mockReturnValue(
    new Promise(resolve => {
      ready = resolve;
    }),
  );
  readPending.mockReturnValue(null);
});
afterEach(() => jest.useRealTimers());

it('reads again when local history becomes ready and ignores the account that left', async () => {
  const page = renderHook(() => useLocalPendingSwap(true));
  mockAddress = '0x2';
  page.rerender(undefined);
  await act(async () => ready());
  expect(readPending.mock.calls).toEqual([
    ['0x1', 'swap'],
    ['0x2', 'swap'],
    ['0x2', 'swap'],
  ]);
});

it('does not read again after leaving before local history is ready', async () => {
  const page = renderHook(() => useLocalPendingSwap(true));
  page.unmount();
  await act(async () => ready());
  expect(readPending.mock.calls).toEqual([['0x1', 'swap']]);
});

it('tracks a broadcast through completion locally without polling the remote list', async () => {
  const page = renderHook(() => {
    useSwapHistory(false);
    return useLocalPendingSwap(true);
  });
  const tx = {
    address: mockAddress,
    status: 'pending',
    chainId: 1,
    hash: '0x123',
  } as SwapTxHistoryItem;
  readPending.mockReturnValue(tx);
  act(() => page.result.current.refreshLocal());
  expect(page.result.current.localPendingTxData).toBe(tx);
  jest
    .mocked(getTransactionHistoryRecentTxSnapshot)
    .mockReturnValue({ ...tx, status: 'success' });
  await act(async () => clock.advanceTimersByTimeAsync(1000));
  expect(page.result.current.localPendingTxData?.status).toBe('success');
  await act(async () => clock.advanceTimersByTimeAsync(29_000));
  expect(getTransactionHistoryRecentTxSnapshot).toHaveBeenCalledTimes(1);
  expect(openapi.getSwapTradeList).not.toHaveBeenCalled();
  act(() => page.result.current.clearLocal());
  expect(page.result.current.localPendingTxData).toBeNull();
});

it('keeps the first-visit timestamp used for unread rows when opening history', async () => {
  const read = jest.mocked(swapServiceApi.getOpenSwapHistoryTs);
  read.mockResolvedValueOnce(0).mockResolvedValueOnce(123);
  const page = renderHook(() => {
    useLocalPendingSwap(true);
    return useMarkSwapHistoryOpened();
  });
  await act(async () => {});
  expect(swapServiceApi.setOpenSwapHistoryTs).toHaveBeenCalledWith('0x1');
  await expect(page.result.current()).resolves.toBe(123);
  expect(swapServiceApi.setOpenSwapHistoryTs).toHaveBeenCalledTimes(2);
});
