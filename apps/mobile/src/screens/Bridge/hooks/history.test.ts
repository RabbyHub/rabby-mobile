import { act, renderHook } from '@testing-library/react-native';
import { openapi } from '@/core/request';
import {
  ensureServiceApiReady,
  isServiceApiReady,
} from '@/core/serviceApi/createDeferredServiceApi';
import { getTransactionHistoryRecentPendingSnapshot } from '@/core/serviceApi/transactionHistory';
import {
  startBridgePendingPolling,
  stopBridgePendingPolling,
  usePollBridgePendingNumber,
} from './history';

jest.mock('@/core/request', () => ({
  openapi: {
    getBridgeHistoryList: jest.fn(async () => ({ history_list: [] })),
  },
}));
jest.mock('@/core/serviceApi/createDeferredServiceApi', () => ({
  ensureServiceApiReady: jest.fn(),
  isServiceApiReady: jest.fn(() => false),
}));
jest.mock('@/core/serviceApi/bridge', () => ({
  bridgeServiceApi: { getOpenBridgeHistoryTs: jest.fn(async () => 1) },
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

describe('Bridge pending history readiness', () => {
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
    stopBridgePendingPolling();
    jest.clearAllMocks();
  });

  it('reads local pending history again after the service becomes ready', async () => {
    startBridgePendingPolling('0x1', 10000);
    expect(readLocalPending).toHaveBeenCalledTimes(1);

    markReady();
    await ready;

    expect(readLocalPending.mock.calls).toEqual([
      ['0x1', 'bridge'],
      ['0x1', 'bridge'],
    ]);
  });

  it('skips the readiness read after stopping the poller', async () => {
    startBridgePendingPolling('0x1', 10000);
    stopBridgePendingPolling();

    markReady();
    await ready;

    expect(readLocalPending.mock.calls).toEqual([['0x1', 'bridge']]);
  });

  it('reads only the current account after the service becomes ready', async () => {
    startBridgePendingPolling('0x1', 10000);
    startBridgePendingPolling('0x2', 10000);

    markReady();
    await ready;

    expect(readLocalPending.mock.calls).toEqual([
      ['0x1', 'bridge'],
      ['0x2', 'bridge'],
      ['0x2', 'bridge'],
    ]);
  });

  it('keeps polling when the previous Bridge page unmounts after focus returns', async () => {
    jest.useFakeTimers();
    const usePage = (focused: boolean) =>
      usePollBridgePendingNumber(10000, focused);
    const first = renderHook(usePage, { initialProps: true });
    try {
      await act(async () => {});
      first.rerender(false);
      const second = renderHook(usePage, { initialProps: true });
      await act(async () => {});
      first.rerender(true);
      await act(async () => {});
      second.unmount();

      const calls = jest.mocked(openapi.getBridgeHistoryList).mock.calls.length;
      await act(async () => jest.advanceTimersByTimeAsync(10000));
      expect(openapi.getBridgeHistoryList).toHaveBeenCalledTimes(calls + 1);
    } finally {
      first.unmount();
      jest.useRealTimers();
    }
  });
});
