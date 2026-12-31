import { renderHook } from '@testing-library/react-native';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { usePendingTxQueueStatus } from './usePendingTxQueueStatus';

let mockPendings: TransactionGroup[];
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryListSnapshot: () => ({ pendings: mockPendings }),
}));
jest.mock('@/utils/chain', () => ({
  findChain: () => ({ serverId: 'eth' }),
}));

const tx = (nonce: number, isPending = true) =>
  ({
    address: '0xa',
    chainId: 1,
    nonce,
    isPending,
    maxGasTx: { rawTx: {} },
  } as unknown as TransactionGroup);

it('keeps the guide when the tx becomes the first one, until it is confirmed', () => {
  mockPendings = [tx(101), tx(100)];
  const { result, rerender } = renderHook(
    ({ data }: { data: TransactionGroup }) => usePendingTxQueueStatus(data),
    { initialProps: { data: tx(101) } },
  );
  expect(result.current).toEqual({
    isFirst: false,
    isQueued: true,
    showQueueGuide: true,
  });

  mockPendings = [tx(101)];
  rerender({ data: tx(101) });
  expect(result.current).toEqual({
    isFirst: true,
    isQueued: false,
    showQueueGuide: true,
  });

  mockPendings = [];
  rerender({ data: tx(101, false) });
  expect(result.current).toEqual({
    isFirst: false,
    isQueued: false,
    showQueueGuide: false,
  });
});

it('drops the guide and the buttons once the nonce is used', () => {
  mockPendings = [tx(101), tx(100)];
  const { result, rerender } = renderHook(
    ({ data }: { data: TransactionGroup }) => usePendingTxQueueStatus(data),
    { initialProps: { data: tx(101) } },
  );
  const used = { ...tx(101), isNonceUsed: true } as TransactionGroup;
  mockPendings = [used];
  rerender({ data: used });

  expect(result.current).toEqual({
    isFirst: false,
    isQueued: false,
    showQueueGuide: false,
  });
});

it('shows no guide for a tx that never waited', () => {
  mockPendings = [tx(100)];
  const { result } = renderHook(() => usePendingTxQueueStatus(tx(100)));

  expect(result.current).toEqual({
    isFirst: true,
    isQueued: false,
    showQueueGuide: false,
  });
});
