import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import type { ITokenItem } from '@/store/tokens';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils/src/types';
import { toast } from '@/components2024/Toast';
import { TokenDetailHistoryList } from './HistoryList';

// Component coverage: keep the real ahooks request/pagination lifecycle, but
// isolate DB rows, account selection and presentation outside this contract.
const mockGetTokenHistory = jest.fn();
const mockListTxHistory = jest.fn();
const mockHistoryList = jest.fn();
const mockSyncSingleAddress = jest.fn();
const mockGetHistoryItemType = jest.fn();
let mockLocalTransactions: { hash: string; isGasDeposit?: boolean }[] = [];
let mockIsFocused = true;
let mockOnHistorySynced: (ctx: {
  owner_addr: string;
  success: boolean;
}) => void;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));
jest.mock('@/databases/sync/_event', () => ({
  onAppOrmSyncEvents: (options: {
    onRemoteDataUpserted: typeof mockOnHistorySynced;
  }) => {
    mockOnHistorySynced = options.onRemoteDataUpserted;
    return {
      remove: () => {
        mockOnHistorySynced = () => {};
      },
    };
  },
}));
jest.mock('@/databases/hooks/history', () => ({
  syncSingleAddress: (address: string) => mockSyncSingleAddress(address),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/store/account', () => ({
  accountStore: {
    getState: () => ({
      accounts: [
        { address: '0xb', type: 'Simple Key Pair' },
        { address: '0xc', type: 'Watch Address' },
      ],
    }),
  },
}));
jest.mock('@/utils/account', () => ({
  isSupportDBAccount: (account?: { type: string }) =>
    account?.type !== 'Watch Address',
}));
jest.mock('@/core/serviceApi/whitelist', () => ({
  whitelistServiceApi: { getWhitelist: async () => ['0xtrusted'] },
}));
jest.mock('@/databases/entities/historyItem', () => ({
  HistoryItemEntity: {
    getHistoryItemsPaginated: async (
      owners: string[],
      options: { pageSize: number },
    ) => {
      const items: Row[] = await mockGetTokenHistory(owners, options);
      const last = items.at(-1);
      return {
        items,
        hasMore: items.length === options.pageSize,
        nextCursor: last && { id: last.id, timeAt: last.time_at },
      };
    },
  },
}));
jest.mock('@/utils/history', () => ({
  fetchHistoryTokenItem: (tokenId: string) => ({ id: tokenId }),
  getHistoryItemType: (...args: unknown[]) => mockGetHistoryItemType(...args),
}));
jest.mock('@/utils/historyDisplay', () => ({
  ensureHistoryListItemFromDb: (row: unknown) => row,
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistorySucceedListSnapshot: () => [],
  getTransactionHistoryTransactions: async () => mockLocalTransactions,
  transactionHistoryServiceApi: {
    clearSuccessAndFailList: jest.fn(async () => undefined),
  },
}));
jest.mock('@/core/serviceApi/transactionHistoryHooks', () => ({
  useTransactionHistoryServiceReady: () => false,
  withTransactionHistoryService: (component: unknown) => component,
}));
jest.mock('@/core/request', () => ({
  openapi: {
    listTxHistory: (...args: unknown[]) => mockListTxHistory(...args),
  },
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { error: jest.fn() },
}));
jest.mock('@/screens/Transaction/components/Empty', () => ({
  Empty: () => null,
}));
jest.mock('@/screens/Transaction/components/HistoryGroupList', () => ({
  HistoryList: (props: {
    list: { id: string }[];
    loadMore: () => void;
    onRefresh: () => void;
  }) => {
    mockHistoryList(props);
    const { View, Text, Pressable } = require('react-native');
    const ReactModule = require('react');
    return ReactModule.createElement(
      View,
      null,
      ...props.list.map(row =>
        ReactModule.createElement(Text, { key: row.id }, row.id),
      ),
      ReactModule.createElement(Pressable, {
        testID: 'load-more',
        onPress: props.loadMore,
      }),
      ReactModule.createElement(Pressable, {
        testID: 'refresh',
        onPress: props.onRefresh,
      }),
    );
  },
}));

type Row = { id: string; time_at: number; is_scam: boolean };
const rows = (prefix: string, count = 1): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    time_at: 100 - i,
    is_scam: false,
  }));
const deferredRows = () => {
  let resolve!: (value: Row[]) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Row[]>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });
  return { promise, resolve, reject };
};
type RemoteRow = {
  id: string;
  chain: string;
  time_at: number;
  is_scam: boolean;
  project_id: string | null;
  receives: { token_id: string; amount: number; from_addr: string }[];
  sends: never[];
  token_approve: null;
};
const remotePage = (prefix: string, count = 1, newest = 100) => ({
  project_dict: {},
  token_dict: {},
  cate_dict: {},
  history_list: Array.from(
    { length: count },
    (_, i): RemoteRow => ({
      id: `${prefix}-${i}`,
      chain: 'eth',
      time_at: newest - i,
      is_scam: false,
      project_id: null,
      receives: [{ token_id: 'token-a', amount: 1, from_addr: '0xf' }],
      sends: [],
      token_approve: null,
    }),
  ),
});
const deferredSync = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(nextResolve => {
    resolve = nextResolve;
  });
  return { promise, resolve };
};
const account = {
  address: '0xa',
  type: 'Simple Key Pair',
} as KeyringAccountWithAlias;
const token = { id: 'token-a', chain: 'eth' } as ITokenItem;

// background sync writes are read back once they have paused for a second
const waitForRevalidation = () =>
  act(async () => {
    jest.advanceTimersByTime(1000);
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockGetTokenHistory.mockReset();
  mockListTxHistory.mockReset();
  mockGetHistoryItemType.mockReset().mockReturnValue('remote-type');
  mockLocalTransactions = [];
  // by default a refresh sync writes one batch of newer txs
  mockSyncSingleAddress.mockReset().mockImplementation(async address => {
    mockOnHistorySynced({ owner_addr: address, success: true });
  });
  mockIsFocused = true;
});

afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

it('does not request another first page when the native list reaches its end during initial loading', async () => {
  const initial = deferredRows();
  mockGetTokenHistory.mockReturnValue(initial.promise);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  await act(async () => initial.resolve(rows('initial')));
  expect(screen.getByText('initial-0')).toBeVisible();
});

it('does not pull the list down for its initial history request', async () => {
  const initial = deferredRows();
  mockGetTokenHistory.mockReturnValue(initial.promise);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  await act(async () => initial.resolve(rows('initial')));
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it('keeps sync revalidation silent while preserving the displayed rows', async () => {
  const synced = deferredRows();
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial'))
    .mockReturnValueOnce(synced.promise);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  act(() => mockOnHistorySynced({ owner_addr: '0xa', success: true }));
  await waitForRevalidation();
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(screen.getByText('initial-0')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  await act(async () => synced.resolve(rows('synced')));
  expect(screen.getByText('synced-0')).toBeVisible();
});

it('reads a background sync back once after its writes pause', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial'))
    .mockResolvedValueOnce(rows('synced'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  // batches keep arriving for longer than the one second pause
  for (let batch = 0; batch < 5; batch++) {
    await act(async () => {
      mockOnHistorySynced({ owner_addr: '0xa', success: true });
      jest.advanceTimersByTime(400);
    });
  }
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  await waitForRevalidation();
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(screen.getByText('synced-0')).toBeVisible();
});

it('keeps the pull indicator until the sync settles when another read ends first', async () => {
  const sync = deferredSync();
  mockGetTokenHistory.mockResolvedValue(rows('initial'));
  mockSyncSingleAddress.mockReturnValueOnce(sync.promise);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  // a background write schedules a read that lands during the pulled sync
  act(() => mockOnHistorySynced({ owner_addr: '0xa', success: true }));
  fireEvent.press(screen.getByTestId('refresh'));
  await waitForRevalidation();
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBe(true);
  await act(async () => sync.resolve());
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it.each(['succeeds', 'fails'] as const)(
  'shows the pull indicator only for a manual history refresh until it %s',
  async outcome => {
    const refreshed = deferredRows();
    mockGetTokenHistory
      .mockResolvedValueOnce(rows('initial'))
      .mockReturnValueOnce(refreshed.promise);
    const onRefresh = jest.fn();
    render(
      <TokenDetailHistoryList
        finalAccount={account}
        token={token}
        onRefresh={onRefresh}
      />,
    );
    await act(async () => undefined);
    fireEvent.press(screen.getByTestId('refresh'));
    expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBe(true);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      if (outcome === 'succeeds') {
        refreshed.resolve(rows('refreshed'));
      } else {
        refreshed.reject(new Error('Refresh failed'));
      }
    });
    expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  },
);

it('keeps the manual token balance refresh visible after history settles', async () => {
  mockGetTokenHistory.mockResolvedValue(rows('initial'));
  const view = render(
    <TokenDetailHistoryList
      finalAccount={account}
      token={token}
      baseTokenRefreshing
    />,
  );
  await act(async () => undefined);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBe(true);
  view.rerender(
    <TokenDetailHistoryList
      finalAccount={account}
      token={token}
      baseTokenRefreshing={false}
    />,
  );
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it('syncs only newer txs on refresh and reads written batches back once the sync settles', async () => {
  const sync = deferredSync();
  const reread = deferredRows();
  mockSyncSingleAddress.mockReturnValueOnce(sync.promise);
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial'))
    .mockReturnValueOnce(reread.promise);
  const onRefresh = jest.fn();
  render(
    <TokenDetailHistoryList
      finalAccount={account}
      token={token}
      onRefresh={onRefresh}
    />,
  );
  await act(async () => undefined);

  fireEvent.press(screen.getByTestId('refresh'));
  expect(mockSyncSingleAddress).toHaveBeenCalledTimes(1);
  expect(mockSyncSingleAddress).toHaveBeenCalledWith('0xa');
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBe(true);

  // each written batch of the sync emits an upsert; none is read back alone
  await act(async () => {
    mockOnHistorySynced({ owner_addr: '0xa', success: true });
    mockOnHistorySynced({ owner_addr: '0xa', success: true });
  });
  act(() => jest.advanceTimersByTime(1000));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);

  await act(async () => sync.resolve());
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(mockGetTokenHistory).toHaveBeenLastCalledWith(['0xa'], {
    cursor: null,
    token: { id: 'token-a', chain: 'eth' },
    pageSize: 20,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBe(true);
  expect(screen.getByText('initial-0')).toBeVisible();

  await act(async () => reread.resolve(rows('synced')));
  expect(screen.getByText('synced-0')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it('does not read local history again when the refresh sync finds no newer txs', async () => {
  mockSyncSingleAddress.mockResolvedValueOnce(undefined);
  mockGetTokenHistory.mockResolvedValueOnce(rows('initial'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockSyncSingleAddress).toHaveBeenCalledTimes(1);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  expect(screen.getByText('initial-0')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it('retries a failed first read on refresh even when the sync finds no newer txs', async () => {
  mockSyncSingleAddress.mockResolvedValue(undefined);
  mockGetTokenHistory
    .mockRejectedValueOnce(new Error('DB temporarily unavailable'))
    .mockRejectedValueOnce(new Error('DB still unavailable'))
    .mockResolvedValueOnce(rows('retried'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(screen.getByText('retried-0')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();

  // the window is current again, so a pull with no newer txs reads nothing
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(3);
});

it('retries a failed read-back on the next refresh even after a page was appended', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockRejectedValueOnce(new Error('DB temporarily unavailable'))
    .mockResolvedValueOnce(rows('next'))
    .mockResolvedValueOnce(rows('synced'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  // the sync writes newer txs, but reading them back fails
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(screen.getByText('initial-0')).toBeVisible();
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(screen.getByText('next-0')).toBeVisible();

  mockSyncSingleAddress.mockResolvedValueOnce(undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(4);
  expect(screen.getByText('synced-0')).toBeVisible();
});

it('stops the pull indicator without a read when the refresh sync rejects', async () => {
  const consoleError = jest
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  mockSyncSingleAddress.mockRejectedValueOnce(new Error('offline'));
  mockGetTokenHistory.mockResolvedValueOnce(rows('initial'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  expect(screen.getByText('initial-0')).toBeVisible();
  expect(toast.error).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

it('starts one refresh sync while a pulled sync is still running', async () => {
  const sync = deferredSync();
  mockSyncSingleAddress.mockReturnValueOnce(sync.promise);
  mockGetTokenHistory.mockResolvedValue(rows('initial'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  fireEvent.press(screen.getByTestId('refresh'));
  expect(mockSyncSingleAddress).toHaveBeenCalledTimes(1);
  await act(async () => sync.resolve());
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it('leaves a refresh sync that outlives focus to the focus catch-up', async () => {
  const sync = deferredSync();
  mockSyncSingleAddress.mockReturnValueOnce(sync.promise);
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial'))
    .mockResolvedValueOnce(rows('caught-up'));
  const view = render(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  mockIsFocused = false;
  view.rerender(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () => {
    mockOnHistorySynced({ owner_addr: '0xa', success: true });
    sync.resolve();
  });
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  mockIsFocused = true;
  view.rerender(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(screen.getByText('caught-up-0')).toBeVisible();
});

it('does not leave a manual history spinner running when history is disabled', async () => {
  const onRefresh = jest.fn();
  render(
    <TokenDetailHistoryList
      finalAccount={account}
      token={token}
      disableHistoryRequest
      onRefresh={onRefresh}
    />,
  );
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(mockGetTokenHistory).not.toHaveBeenCalled();
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
});

it('starts a different token from its first page even when the previous token exhausted history', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('a'))
    .mockResolvedValueOnce(rows('b'));
  const view = render(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () => undefined);
  expect(screen.getByText('a-0')).toBeVisible();
  view.rerender(
    <TokenDetailHistoryList
      finalAccount={account}
      token={{ ...token, id: 'token-b' }}
    />,
  );
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(mockGetTokenHistory).toHaveBeenLastCalledWith(['0xa'], {
    cursor: null,
    token: { id: 'token-b', chain: 'eth' },
    pageSize: 20,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
  expect(screen.queryByText('a-0')).toBeNull();
  expect(screen.getByText('b-0')).toBeVisible();
});

it('keeps a late previous-account result out of the current token history', async () => {
  const first = deferredRows();
  const second = deferredRows();
  mockGetTokenHistory
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const view = render(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  view.rerender(
    <TokenDetailHistoryList
      finalAccount={{ ...account, address: '0xb' }}
      token={token}
    />,
  );
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  await act(async () => second.resolve(rows('current')));
  expect(screen.getByText('current-0')).toBeVisible();
  await act(async () => first.resolve(rows('stale')));
  expect(screen.getByText('current-0')).toBeVisible();
  expect(screen.queryByText('stale-0')).toBeNull();
});

it('coalesces repeated end-reached callbacks before React publishes loadingMore', async () => {
  const nextPage = deferredRows();
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockReturnValue(nextPage.promise);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  const onEndReached = mockHistoryList.mock.calls.at(-1)![0].loadMore;
  act(() => {
    onEndReached();
    onEndReached();
  });
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  await act(async () => nextPage.resolve(rows('next')));
  expect(screen.getByText('initial-0')).toBeVisible();
  expect(screen.getByText('next-0')).toBeVisible();
});

it('does not let a late load-more page replace a completed manual refresh', async () => {
  const olderPage = deferredRows();
  const refreshed = deferredRows();
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockReturnValueOnce(olderPage.promise)
    .mockReturnValueOnce(refreshed.promise);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('load-more'));
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(3);
  await act(async () => refreshed.resolve(rows('refreshed')));
  expect(screen.getByText('refreshed-0')).toBeVisible();
  await act(async () => olderPage.resolve(rows('stale-page')));
  expect(screen.getByText('refreshed-0')).toBeVisible();
  expect(screen.queryByText('stale-page-0')).toBeNull();
});

it('retains loaded rows and the committed DB cursor when a refresh fails', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockResolvedValueOnce(
      rows('older', 20).map(row => ({ ...row, time_at: row.time_at - 20 })),
    )
    .mockRejectedValueOnce(new Error('DB temporarily unavailable'))
    .mockResolvedValueOnce(rows('next'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(screen.getByText('initial-0')).toBeVisible();
  expect(screen.getByText('older-19')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(mockGetTokenHistory).toHaveBeenLastCalledWith(['0xa'], {
    cursor: null,
    token: { id: 'token-a', chain: 'eth' },
    pageSize: 40,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenLastCalledWith(['0xa'], {
    cursor: { id: 'older-19', timeAt: 61 },
    token: { id: 'token-a', chain: 'eth' },
    pageSize: 20,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
  expect(screen.getByText('next-0')).toBeVisible();
});

it('retries a failed append from the same cursor without marking history exhausted', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockRejectedValueOnce(new Error('DB temporarily unavailable'))
    .mockResolvedValueOnce(rows('next'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(screen.getByText('initial-19')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].loadingMore).toBe(false);
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(3);
  expect(mockGetTokenHistory.mock.calls[2]).toEqual(
    mockGetTokenHistory.mock.calls[1],
  );
  expect(screen.getByText('next-0')).toBeVisible();
});

it('accepts a successful empty refresh and permits a later refresh from the beginning', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(rows('new'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(screen.queryByText('initial-0')).toBeNull();
  expect(toast.error).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenLastCalledWith(['0xa'], {
    cursor: null,
    token: { id: 'token-a', chain: 'eth' },
    pageSize: 20,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
  expect(screen.getByText('new-0')).toBeVisible();
});

it.each([KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS])(
  'keeps %s on local history for opening, paging and refreshing while it has rows',
  async type => {
    mockGetTokenHistory
      .mockResolvedValueOnce(rows('local', 20))
      .mockResolvedValueOnce(rows('next'))
      .mockResolvedValueOnce(rows('refreshed'));
    render(
      <TokenDetailHistoryList
        finalAccount={{ ...account, type }}
        token={token}
      />,
    );
    await act(async () => undefined);
    expect(screen.getByText('local-0')).toBeVisible();
    fireEvent.press(screen.getByTestId('load-more'));
    await act(async () => undefined);
    expect(screen.getByText('next-0')).toBeVisible();
    fireEvent.press(screen.getByTestId('refresh'));
    await act(async () => undefined);
    expect(mockGetTokenHistory).toHaveBeenCalledTimes(3);
    expect(screen.getByText('refreshed-0')).toBeVisible();
    expect(mockListTxHistory).not.toHaveBeenCalled();
    // Safe history is synced into the DB; watch-only history never is
    expect(mockSyncSingleAddress.mock.calls).toEqual(
      type === KEYRING_CLASS.WATCH ? [] : [['0xa']],
    );
    expect(mockHistoryList.mock.calls.at(-1)![0].isNeedFetchFromApi).toBe(
      false,
    );
  },
);

it('does not show a stale request error after a newer refresh succeeds', async () => {
  const olderPage = deferredRows();
  mockGetTokenHistory
    .mockResolvedValueOnce(rows('initial', 20))
    .mockReturnValueOnce(olderPage.promise)
    .mockResolvedValueOnce(rows('refreshed'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('load-more'));
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  await act(async () => olderPage.reject(new Error('Obsolete failure')));
  expect(screen.getByText('refreshed-0')).toBeVisible();
  expect(toast.error).not.toHaveBeenCalled();
});

it('can retry the first page after an initial request failure', async () => {
  mockGetTokenHistory
    .mockRejectedValueOnce(new Error('DB temporarily unavailable'))
    .mockResolvedValueOnce(rows('retried'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockGetTokenHistory.mock.calls[1]).toEqual(
    mockGetTokenHistory.mock.calls[0],
  );
  expect(screen.getByText('retried-0')).toBeVisible();
});

it.each(['succeeds', 'fails'] as const)(
  'keeps the committed window when a refresh fails and its superseded append %s',
  async appendOutcome => {
    const olderPage = deferredRows();
    mockGetTokenHistory
      .mockResolvedValueOnce(rows('initial', 20))
      .mockReturnValueOnce(olderPage.promise)
      .mockRejectedValueOnce(new Error('Current refresh failed'))
      .mockResolvedValueOnce(rows('next'));
    render(<TokenDetailHistoryList finalAccount={account} token={token} />);
    await act(async () => undefined);
    fireEvent.press(screen.getByTestId('load-more'));
    fireEvent.press(screen.getByTestId('refresh'));
    await act(async () => undefined);
    await act(async () => {
      if (appendOutcome === 'succeeds') {
        olderPage.resolve(rows('stale-page'));
      } else {
        olderPage.reject(new Error('Obsolete failure'));
      }
    });
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(screen.getByText('initial-19')).toBeVisible();
    expect(screen.queryByText('stale-page-0')).toBeNull();
    fireEvent.press(screen.getByTestId('load-more'));
    await act(async () => undefined);
    expect(mockGetTokenHistory.mock.calls[3]).toEqual(
      mockGetTokenHistory.mock.calls[1],
    );
    expect(screen.getByText('next-0')).toBeVisible();
  },
);

it('does not show an old account error in the newly selected account', async () => {
  const oldAccountPage = deferredRows();
  mockGetTokenHistory
    .mockReturnValueOnce(oldAccountPage.promise)
    .mockResolvedValueOnce(rows('current'));
  const view = render(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  view.rerender(
    <TokenDetailHistoryList
      finalAccount={{ ...account, address: '0xb' }}
      token={token}
    />,
  );
  await act(async () => undefined);
  await act(async () =>
    oldAccountPage.reject(new Error('Old account failure')),
  );
  expect(screen.getByText('current-0')).toBeVisible();
  expect(toast.error).not.toHaveBeenCalled();
});

it('refreshes an initially empty token history after its account sync commits', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(rows('synced'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  expect(screen.queryByText('synced-0')).toBeNull();
  await act(async () =>
    mockOnHistorySynced({ owner_addr: '0xA', success: true }),
  );
  await waitForRevalidation();
  expect(screen.getByText('synced-0')).toBeVisible();
});

it('ignores failed syncs and syncs belonging to other accounts', async () => {
  mockGetTokenHistory.mockResolvedValue(rows('initial'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  await act(async () => {
    mockOnHistorySynced({ owner_addr: '0xb', success: true });
    mockOnHistorySynced({ owner_addr: '0xa', success: false });
  });
  await waitForRevalidation();
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
});

it('catches up once on focus without revalidating inactive token history', async () => {
  const resumed = deferredRows();
  mockGetTokenHistory
    .mockResolvedValueOnce([])
    .mockReturnValueOnce(resumed.promise);
  const view = render(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () => undefined);
  mockIsFocused = false;
  view.rerender(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () =>
    mockOnHistorySynced({ owner_addr: '0xa', success: true }),
  );
  await waitForRevalidation();
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
  mockIsFocused = true;
  view.rerender(
    <TokenDetailHistoryList finalAccount={account} token={token} />,
  );
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  await act(async () => resumed.resolve(rows('resumed')));
  expect(screen.getByText('resumed-0')).toBeVisible();
});

it('preserves the loaded history window and keyset cursor during sync revalidation', async () => {
  const first = rows('initial', 20);
  const second = rows('next', 20).map(row => ({
    ...row,
    time_at: row.time_at - 20,
  }));
  mockGetTokenHistory
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(second)
    .mockResolvedValueOnce([...first, ...second])
    .mockResolvedValueOnce(rows('last'));
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  await act(async () =>
    mockOnHistorySynced({ owner_addr: '0xa', success: true }),
  );
  await waitForRevalidation();
  expect(mockGetTokenHistory).toHaveBeenNthCalledWith(3, ['0xa'], {
    cursor: null,
    token: { id: 'token-a', chain: 'eth' },
    pageSize: 40,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
  expect(screen.getByText('next-19')).toBeVisible();
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenLastCalledWith(['0xa'], {
    cursor: { id: 'next-19', timeAt: 61 },
    token: { id: 'token-a', chain: 'eth' },
    pageSize: 20,
    filterScamAndSmallTx: true,
    trustedSigners: ['0xtrusted', '0xb'],
  });
});

it.each([KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS])(
  'reads %s token history from the API while local history is empty',
  async type => {
    mockGetTokenHistory.mockResolvedValue([]);
    mockListTxHistory
      .mockResolvedValueOnce(remotePage('remote', 20))
      .mockResolvedValueOnce(remotePage('older', 1, 80))
      .mockResolvedValueOnce(remotePage('refreshed'));
    render(
      <TokenDetailHistoryList
        finalAccount={{ ...account, type }}
        token={token}
      />,
    );
    await act(async () => undefined);
    expect(mockListTxHistory).toHaveBeenLastCalledWith({
      id: '0xa',
      chain_id: 'eth',
      token_id: 'token-a',
      start_time: 0,
      page_count: 20,
    });
    expect(screen.getByText('remote-0')).toBeVisible();
    const props = mockHistoryList.mock.calls.at(-1)![0];
    expect(props.isNeedFetchFromApi).toBe(true);
    expect(props.list[0]).toMatchObject({
      key: '0xa_eth_remote-0',
      address: '0xa',
      historyType: 'remote-type',
      receives: [{ token: { id: 'token-a' } }],
    });

    // remote pages continue from the oldest loaded tx, not the local DB
    fireEvent.press(screen.getByTestId('load-more'));
    await act(async () => undefined);
    expect(mockGetTokenHistory).toHaveBeenCalledTimes(1);
    expect(mockListTxHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ start_time: 81, page_count: 20 }),
    );
    expect(screen.getByText('older-0')).toBeVisible();
    expect(mockHistoryList.mock.calls.at(-1)![0].noMore).toBeUndefined();

    // a pull checks the local DB again, then reloads the first remote page
    fireEvent.press(screen.getByTestId('refresh'));
    await act(async () => undefined);
    expect(mockSyncSingleAddress).not.toHaveBeenCalled();
    expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
    expect(mockListTxHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ start_time: 0 }),
    );
    expect(screen.getByText('refreshed-0')).toBeVisible();
    expect(screen.queryByText('remote-0')).toBeNull();
    expect(mockHistoryList.mock.calls.at(-1)![0].refreshLoading).toBeFalsy();
  },
);

it('types a remote page against its gas deposits instead of every local tx', async () => {
  const deposit = { hash: '0x1', isGasDeposit: true };
  mockLocalTransactions = [deposit, { hash: '0x2' }, { hash: '0x3' }];
  mockGetTokenHistory.mockResolvedValue([]);
  mockListTxHistory.mockResolvedValueOnce(remotePage('remote', 2));
  render(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.WATCH }}
      token={token}
    />,
  );
  await act(async () => undefined);
  expect(mockGetHistoryItemType.mock.calls.map(([, txs]) => txs)).toEqual([
    [deposit],
    [deposit],
  ]);
});

it('hides scam txs from a remote page while paging by its full length', async () => {
  const page = remotePage('remote', 20);
  page.history_list[0].is_scam = true;
  mockGetTokenHistory.mockResolvedValue([]);
  mockListTxHistory.mockResolvedValueOnce(page);
  render(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.WATCH }}
      token={token}
    />,
  );
  await act(async () => undefined);
  expect(screen.queryByText('remote-0')).toBeNull();
  expect(screen.getByText('remote-1')).toBeVisible();
  fireEvent.press(screen.getByTestId('load-more'));
  await act(async () => undefined);
  expect(mockListTxHistory).toHaveBeenCalledTimes(2);
});

it('keeps the remote window on focus while local history stays empty', async () => {
  mockGetTokenHistory.mockResolvedValue([]);
  mockListTxHistory.mockResolvedValueOnce(remotePage('remote'));
  const view = render(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.WATCH }}
      token={token}
    />,
  );
  await act(async () => undefined);
  mockIsFocused = false;
  view.rerender(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.WATCH }}
      token={token}
    />,
  );
  mockIsFocused = true;
  view.rerender(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.WATCH }}
      token={token}
    />,
  );
  await act(async () => undefined);
  expect(mockGetTokenHistory).toHaveBeenCalledTimes(2);
  expect(mockListTxHistory).toHaveBeenCalledTimes(1);
  expect(screen.getByText('remote-0')).toBeVisible();
});

it('moves a Safe from remote to local history once its sync writes rows', async () => {
  mockGetTokenHistory
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(rows('local'));
  mockListTxHistory.mockResolvedValueOnce(remotePage('remote'));
  render(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.GNOSIS }}
      token={token}
    />,
  );
  await act(async () => undefined);
  expect(screen.getByText('remote-0')).toBeVisible();
  await act(async () =>
    mockOnHistorySynced({ owner_addr: '0xa', success: true }),
  );
  await waitForRevalidation();
  expect(screen.getByText('local-0')).toBeVisible();
  expect(mockHistoryList.mock.calls.at(-1)![0].isNeedFetchFromApi).toBe(false);
  expect(mockListTxHistory).toHaveBeenCalledTimes(1);
});

it('shows the remote empty state when the API has no txs for the token', async () => {
  mockGetTokenHistory.mockResolvedValue([]);
  mockListTxHistory.mockResolvedValueOnce(remotePage('remote', 0));
  render(
    <TokenDetailHistoryList
      finalAccount={{ ...account, type: KEYRING_CLASS.WATCH }}
      token={token}
    />,
  );
  await act(async () => undefined);
  const { emptyComponent } = mockHistoryList.mock.calls.at(-1)![0];
  expect(emptyComponent.props.title).toBe(
    'page.activities.signedTx.empty.title',
  );
});

it('never reads the API for an account whose history is synced locally', async () => {
  mockGetTokenHistory.mockResolvedValue([]);
  render(<TokenDetailHistoryList finalAccount={account} token={token} />);
  await act(async () => undefined);
  fireEvent.press(screen.getByTestId('refresh'));
  await act(async () => undefined);
  expect(mockListTxHistory).not.toHaveBeenCalled();
  const { emptyComponent } = mockHistoryList.mock.calls.at(-1)![0];
  expect(emptyComponent.props.title).toBe(
    'page.activities.signedTx.empty.titleLastThreeMonths',
  );
});
