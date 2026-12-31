import { apisTransactionHistory } from './transactionHistory';

const mockRequestETHRpc = jest.fn();
const mockReloadTx = jest.fn();
let mockPendings: { chainId: number; nonce: number; isNonceUsed?: boolean }[];

jest.mock('./provider', () => ({
  requestETHRpc: (...args: unknown[]) => mockRequestETHRpc(...args),
}));
jest.mock('./scopedNonce', () => ({ isInternalTxGroupOfScope: jest.fn() }));
jest.mock('@/utils/chain', () => ({
  findChain: ({ id }: { id: number }) =>
    id === 1 ? { id, serverId: 'eth' } : undefined,
}));
jest.mock('@/core/serviceApi/transactionWatcher', () => ({
  transactionWatcherServiceApi: {},
}));
jest.mock('@/core/serviceApi/transactionBroadcastWatcher', () => ({
  transactionBroadcastWatcherServiceApi: {},
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryTransactions: jest.fn(),
  transactionHistoryServiceApi: {
    getList: async (address: string) => ({
      pendings: mockPendings.map(item => ({
        ...item,
        address,
        isPending: true,
        maxGasTx: { rawTx: {} },
      })),
      completeds: [],
    }),
    reloadTx: (...args: unknown[]) => mockReloadTx(...args),
    updateUsedNonces: async (params: {
      chainId: number;
      nextNonce: number;
    }) => {
      mockPendings = mockPendings.map(item => ({
        ...item,
        isNonceUsed:
          item.chainId === params.chainId && item.nonce < params.nextNonce,
      }));
    },
  },
}));

const refresh = (chainId = 1) =>
  apisTransactionHistory.refreshFirstPendingNonce({ address: '0xa', chainId });

describe('refreshFirstPendingNonce', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPendings = [
      { chainId: 1, nonce: 102 },
      { chainId: 1, nonce: 101 },
      { chainId: 1, nonce: 100 },
      { chainId: 56, nonce: 3 },
    ];
    mockReloadTx.mockImplementation(async ({ chainId, nonce }) => {
      mockPendings = mockPendings.filter(
        item => item.chainId !== chainId || item.nonce !== nonce,
      );
    });
  });

  it('returns the lowest pending nonce when nothing got confirmed', async () => {
    mockRequestETHRpc.mockResolvedValue('0x64');

    await expect(refresh()).resolves.toBe(100);
    expect(mockReloadTx).not.toHaveBeenCalled();
  });

  it('settles what got confirmed first', async () => {
    mockRequestETHRpc.mockResolvedValue('0x65');

    await expect(refresh()).resolves.toBe(101);
    expect(mockReloadTx.mock.calls).toEqual([
      [{ address: '0xa', chainId: 1, nonce: 100 }, false],
    ]);
  });

  it('applies receipts from the lowest nonce up, one after another', async () => {
    // completing a tx drops the pending ones below it, as the service does
    const completed: number[] = [];
    mockRequestETHRpc.mockResolvedValue('0x66');
    mockReloadTx.mockImplementation(async ({ nonce }) => {
      // the receipt of the later nonce is the faster one
      await new Promise(resolve => setTimeout(resolve, nonce === 100 ? 20 : 0));
      if (mockPendings.some(item => item.nonce === nonce)) {
        completed.push(nonce);
      }
      mockPendings = mockPendings.filter(
        item => item.chainId !== 1 || item.nonce > nonce,
      );
    });

    await expect(refresh()).resolves.toBe(102);
    expect(completed).toEqual([100, 101]);
  });

  it('returns nothing once the whole queue is confirmed', async () => {
    mockRequestETHRpc.mockResolvedValue('0x67');

    await expect(refresh()).resolves.toBeUndefined();
  });

  it('skips a used nonce without a receipt, and keeps its tx', async () => {
    mockRequestETHRpc.mockResolvedValue('0x65');
    mockReloadTx.mockResolvedValue(undefined);

    await expect(refresh()).resolves.toBe(101);
    // no receipt proves nothing: the outcome stays open
    expect(mockPendings[2]).toEqual({
      chainId: 1,
      nonce: 100,
      isNonceUsed: true,
    });
  });

  it.each([null, undefined, 'oops'])(
    'fails on a bad transaction count: %p',
    async count => {
      mockRequestETHRpc.mockResolvedValue(count);

      // Number(null) is 0: it must not pass for "nothing confirmed yet"
      await expect(refresh()).rejects.toThrow();
    },
  );

  it('fails when the network cannot be read or is unknown', async () => {
    mockRequestETHRpc.mockRejectedValue(new Error('offline'));

    await expect(refresh()).rejects.toThrow('offline');
    await expect(refresh(999)).rejects.toThrow('Unknown chain');
  });
});
