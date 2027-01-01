import { act, renderHook } from '@testing-library/react-native';

// Unit coverage: when the row of the last swap or send goes away by itself.
// Reads the record as the history service returns it, polled every second.
let mockRecord: Record<string, unknown> | null;

jest.mock('@/core/request', () => ({ openapi: {} }));
jest.mock('./atom', () => ({}));
jest.mock('@/core/serviceApi/swap', () => ({ swapServiceApi: {} }));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryRecentPendingSnapshot: () => mockRecord,
  getTransactionHistoryRecentTxSnapshot: () => mockRecord,
}));
jest.mock('@/core/serviceApi/transactionHistoryHooks', () => ({
  useTransactionHistoryServiceReady: () => true,
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: mockAccount,
  }),
}));
const mockAccount = { address: '0xa' };

import { usePollSwapPendingNumber } from './history';

const pending = {
  address: '0xa',
  chainId: 1,
  hash: '0x1',
  status: 'pending',
  isOutcomeUnknown: false,
};
const tick = () =>
  act(() => {
    jest.advanceTimersByTime(1000);
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockRecord = pending;
});
afterEach(() => {
  jest.useRealTimers();
});

it.each([
  ['stays while the swap is pending', pending, pending],
  [
    'shows the result of a finished swap',
    { ...pending, status: 'success' },
    { ...pending, status: 'success' },
  ],
  [
    'goes away once the lists leave the tx out',
    { ...pending, isOutcomeUnknown: true },
    null,
  ],
  ['goes away with a removed record', null, null],
])('%s', (_name, next, shown) => {
  const { result } = renderHook(() => usePollSwapPendingNumber());
  expect(result.current.localPendingTxData).toEqual(pending);

  mockRecord = next;
  tick();
  expect(result.current.localPendingTxData).toEqual(shown);
});
