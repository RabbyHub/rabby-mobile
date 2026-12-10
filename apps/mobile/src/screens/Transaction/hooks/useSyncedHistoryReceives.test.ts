jest.mock('@/core/storage/mmkv', () => ({
  MMKVStorageStrategy: { compatJson: 'compatJson' },
  zustandByMMKV: jest.fn((_key: string, initialState: object) => {
    const { create } = jest.requireActual(
      'zustand',
    ) as typeof import('zustand');
    return create(() => initialState);
  }),
}));
jest.mock('@/databases/entities/historyItem', () => ({
  HistoryItemEntity: { findOwnerTx: jest.fn() },
}));
jest.mock('@/databases/hooks/history', () => ({
  syncSingleAddress: jest.fn(),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { TransactionGroup } from '@/core/services/transactionHistory';
import { HistoryItemEntity } from '@/databases/entities/historyItem';
import { syncSingleAddress } from '@/databases/hooks/history';
import {
  historyTimeStore,
  updateHistoryTimeSingleAddress,
} from '@/hooks/historyTokenDict';

import { useSyncedHistoryReceives } from './useSyncedHistoryReceives';

const OWNER = '0x131635d4DC1CAA4854bDDfd759aC0b5459555eb3';
const HASH =
  '0x2643236b542c4153503189d55bd4770103edbdbc881cf50e70def1035779a8d3';
const RECEIVES = [
  {
    token_id: '0x55d398326f99059ff775485246999027b3197955',
    amount: 748.8112943684098,
  },
];

const mockedFindOwnerTx = jest.mocked(HistoryItemEntity.findOwnerTx);
const mockedSyncSingleAddress = jest.mocked(syncSingleAddress);

const makeGroup = (isPending = false) =>
  ({
    address: OWNER,
    isPending,
    maxGasTx: { hash: HASH },
  } as unknown as TransactionGroup);

const row = { receives: RECEIVES } as unknown as Awaited<
  ReturnType<typeof HistoryItemEntity.findOwnerTx>
>;

describe('useSyncedHistoryReceives', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    historyTimeStore.setState({}, true);
    mockedSyncSingleAddress.mockResolvedValue(undefined);
  });

  it('shows a row that a history sync writes after the first lookup', async () => {
    mockedFindOwnerTx.mockResolvedValueOnce(null).mockResolvedValue(row);

    const { result } = renderHook(() =>
      useSyncedHistoryReceives(makeGroup(), 'bsc'),
    );

    await waitFor(() =>
      expect(mockedSyncSingleAddress).toHaveBeenCalledWith(OWNER.toLowerCase()),
    );
    expect(result.current).toBeUndefined();

    act(() => updateHistoryTimeSingleAddress(OWNER, Date.now()));

    await waitFor(() => expect(result.current).toEqual(RECEIVES));
    expect(mockedFindOwnerTx).toHaveBeenLastCalledWith(
      OWNER.toLowerCase(),
      'bsc',
      HASH,
    );
    expect(mockedSyncSingleAddress).toHaveBeenCalledTimes(1);
  });

  it('asks for one sync while the server does not list the tx yet', async () => {
    mockedFindOwnerTx.mockResolvedValue(null);

    renderHook(() => useSyncedHistoryReceives(makeGroup(), 'bsc'));

    await waitFor(() =>
      expect(mockedSyncSingleAddress).toHaveBeenCalledTimes(1),
    );
    act(() => updateHistoryTimeSingleAddress(OWNER, Date.now()));
    await waitFor(() => expect(mockedFindOwnerTx).toHaveBeenCalledTimes(2));
    // let the second lookup settle
    await act(async () => {});

    expect(mockedSyncSingleAddress).toHaveBeenCalledTimes(1);
  });

  it('does not ask for a sync when the row is already there', async () => {
    mockedFindOwnerTx.mockResolvedValue(row);

    const { result } = renderHook(() =>
      useSyncedHistoryReceives(makeGroup(), 'bsc'),
    );

    await waitFor(() => expect(result.current).toEqual(RECEIVES));
    expect(mockedSyncSingleAddress).not.toHaveBeenCalled();
  });

  it('waits for a pending group to complete', () => {
    const { result } = renderHook(() =>
      useSyncedHistoryReceives(makeGroup(true), 'bsc'),
    );

    expect(result.current).toBeUndefined();
    expect(mockedFindOwnerTx).not.toHaveBeenCalled();
    expect(mockedSyncSingleAddress).not.toHaveBeenCalled();
  });
});
