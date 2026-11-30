import { act, renderHook } from '@testing-library/react-native';
import { openapi } from '@/core/request';
import {
  ensureServiceApiReady,
  isServiceApiReady,
} from '@/core/serviceApi/createDeferredServiceApi';
import { getTransactionHistoryRecentPendingSnapshot } from '@/core/serviceApi/transactionHistory';
import {
  startSwapPendingPolling,
  stopSwapPendingPolling,
  usePollSwapPendingNumber,
} from './history';

jest.mock('@/core/request', () => ({
  openapi: { getSwapTradeList: jest.fn(async () => ({ history_list: [] })) },
}));
jest.mock('@/core/serviceApi/createDeferredServiceApi', () => ({
  ensureServiceApiReady: jest.fn(),
  isServiceApiReady: jest.fn(() => false),
}));
jest.mock('@/core/serviceApi/swap', () => ({
  swapServiceApi: { getOpenSwapHistoryTs: jest.fn(async () => 1) },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryRecentPendingSnapshot: jest.fn(() => null),
}));
jest.mock('@/hooks/accountsSwitcher', () => {
  const account = { address: '0x1' };
  return { useSceneAccountInfo: () => ({ finalSceneCurrentAccount: account }) };
});

const readLocalPending = jest.mocked(
  getTransactionHistoryRecentPendingSnapshot,
);

describe('Swap pending history readiness', () => {
  let ready: Promise<void>;
  let markReady: () => void;

  beforeEach(() => {
    ready = new Promise(resolve => {
      markReady = resolve;
    });
    jest.mocked(isServiceApiReady).mockReturnValue(false);
    jest.mocked(ensureServiceApiReady).mockReturnValue(ready);
  });

  afterEach(() => {
    stopSwapPendingPolling();
    jest.clearAllMocks();
  });

  it('reads local pending history again after the service becomes ready', async () => {
    startSwapPendingPolling('0x1', 5000);
    expect(readLocalPending).toHaveBeenCalledTimes(1);
    expect(openapi.getSwapTradeList).toHaveBeenCalledTimes(1);

    markReady();
    await ready;

    expect(readLocalPending.mock.calls).toEqual([
      ['0x1', 'swap'],
      ['0x1', 'swap'],
    ]);
    expect(openapi.getSwapTradeList).toHaveBeenCalledTimes(1);
  });

  it('skips the readiness read after stopping the poller', async () => {
    startSwapPendingPolling('0x1', 5000);
    stopSwapPendingPolling();

    markReady();
    await ready;

    expect(readLocalPending.mock.calls).toEqual([['0x1', 'swap']]);
  });

  it('reads only the current account after the service becomes ready', async () => {
    startSwapPendingPolling('0x1', 5000);
    startSwapPendingPolling('0x2', 5000);

    markReady();
    await ready;

    expect(readLocalPending.mock.calls).toEqual([
      ['0x1', 'swap'],
      ['0x2', 'swap'],
      ['0x2', 'swap'],
    ]);
  });

  it('keeps polling when the previous Swap page unmounts after focus returns', async () => {
    jest.useFakeTimers();
    const usePage = (focused: boolean) =>
      usePollSwapPendingNumber(5000, focused);
    const first = renderHook(usePage, { initialProps: true });
    try {
      await act(async () => {});
      first.rerender(false);
      const second = renderHook(usePage, { initialProps: true });
      await act(async () => {});
      first.rerender(true);
      await act(async () => {});
      second.unmount();

      const calls = jest.mocked(openapi.getSwapTradeList).mock.calls.length;
      await act(async () => jest.advanceTimersByTimeAsync(5000));
      expect(openapi.getSwapTradeList).toHaveBeenCalledTimes(calls + 1);
    } finally {
      first.unmount();
      jest.useRealTimers();
    }
  });
});
