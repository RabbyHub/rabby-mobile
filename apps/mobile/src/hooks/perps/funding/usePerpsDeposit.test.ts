import { act, renderHook } from '@testing-library/react-native';
import type { Account } from '@/core/startupServices/preference';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';

import { usePerpsDeposit } from './usePerpsDeposit';

const mockSubmit = jest.fn();
const mockSendRequest = jest.fn();
const mockPersist = jest.fn();
const mockSetLocalLoadingHistory = jest.fn();
const account = { address: '0xabc', type: 'Simple Key Pair' } as Account;
const batch = [
  { chainId: 1, data: '0x01' },
  { chainId: 1, data: '0x02' },
] as Tx[];
let mockAccount: Account | null;
let mockSupported: boolean;

jest.mock('@/constant', () => ({ INTERNAL_REQUEST_SESSION: {} }));
jest.mock('@/core/apis/recommendNonce', () => ({
  getRecommendNonce: async () => 7,
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getTransactionGroups: async () => [
      { nonce: 9, txs: [{ hash: '0xapprove' }] },
    ],
  },
}));
jest.mock('@/core/request', () => ({ openapi: {} }));
jest.mock('@/core/apis/sendRequest', () => ({
  sendRequest: (...args: unknown[]) => mockSendRequest(...args),
}));
jest.mock('@/hooks/useDepositSigner', () => ({
  useDepositSigner: () => ({ supported: mockSupported, submit: mockSubmit }),
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  perpsStore: { getState: () => ({ currentPerpsAccount: mockAccount }) },
  usePerpsStore: () => ({ setLocalLoadingHistory: mockSetLocalLoadingHistory }),
}));
jest.mock('@/core/serviceApi/perps', () => ({
  perpsServiceApi: {
    upsertPerpsFundingJournalEntry: (...args: unknown[]) =>
      mockPersist(...args),
  },
}));

const setup = () =>
  renderHook(() =>
    usePerpsDeposit({ currentPerpsAccount: account, txs: batch, active: true }),
  );

beforeEach(() => {
  jest.resetAllMocks();
  mockAccount = account;
  mockSupported = true;
});

it('returns the broadcast deposit hash if saving history fails', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    mockSubmit.mockResolvedValue(['0xapprove', '0xdeposit']);
    mockSetLocalLoadingHistory.mockImplementation(() => {
      throw new Error('history unavailable');
    });
    const { result } = setup();
    await expect(result.current.handleDeposit('5')).resolves.toBe('0xdeposit');
    expect(mockPersist).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSendRequest).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

it('propagates a failed mini-sign without sending a provider request', async () => {
  mockSubmit.mockRejectedValue('Gas not enough');
  const { result } = setup();
  await expect(result.current.handleDeposit('5')).rejects.toBe(
    'Gas not enough',
  );
  expect(mockSendRequest).not.toHaveBeenCalled();
  expect(mockPersist).not.toHaveBeenCalled();
});

it('uses a provider approval per transaction for an unsupported account', async () => {
  mockSupported = false;
  mockSendRequest
    .mockResolvedValueOnce('0xapprove')
    .mockResolvedValueOnce('0xdeposit');
  const { result } = setup();
  await expect(result.current.handleDeposit('5')).resolves.toBe('0xdeposit');
  expect(mockSubmit).not.toHaveBeenCalled();
  expect(
    mockSendRequest.mock.calls.map(([request]) => request.data.params[0]),
  ).toEqual([
    { ...batch[0], nonce: '0x7' },
    { ...batch[1], nonce: '0xa' },
  ]);
  expect(mockPersist).toHaveBeenCalledTimes(1);
});

it('does not publish deposit history for an approval-only step', async () => {
  mockSubmit.mockResolvedValue(['0xapprove']);
  const { result } = setup();
  await expect(
    result.current.handleDeposit('5', undefined, { skipHistory: true }),
  ).resolves.toBe('0xapprove');
  expect(mockPersist).not.toHaveBeenCalled();
});

it('stops a provider batch if the active Perps account changes after approval', async () => {
  mockSupported = false;
  mockSendRequest.mockImplementationOnce(async () => {
    mockAccount = { ...account, address: '0xdef' };
    return '0xapprove';
  });
  const { result } = setup();
  await expect(result.current.handleDeposit('5')).resolves.toBeUndefined();
  expect(mockSendRequest).toHaveBeenCalledTimes(1);
  expect(mockPersist).not.toHaveBeenCalled();
});

it('only resubmits the remaining deposit when the next provider approval is cancelled', async () => {
  mockSupported = false;
  mockSendRequest
    .mockResolvedValueOnce('0xapprove')
    .mockRejectedValueOnce({ code: 4001 });
  const { result } = setup();
  await act(async () => {
    await expect(result.current.handleDeposit('5')).rejects.toMatchObject({
      code: 4001,
    });
  });
  expect(mockPersist).not.toHaveBeenCalled();
  mockSendRequest.mockResolvedValueOnce('0xdeposit');
  await expect(result.current.handleDeposit('5')).resolves.toBe('0xdeposit');
  expect(
    mockSendRequest.mock.calls.map(([request]) => request.data.params[0]),
  ).toEqual([
    { ...batch[0], nonce: '0x7' },
    { ...batch[1], nonce: '0xa' },
    { ...batch[1], nonce: '0xa' },
  ]);
  expect(mockPersist).toHaveBeenCalledTimes(1);
});
