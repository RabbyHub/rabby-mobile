const mockCompleteTxByReceipt = jest.fn();
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    completeTxByReceipt: (...args: unknown[]) =>
      mockCompleteTxByReceipt(...args),
  },
}));
jest.mock('@/utils/chain', () => ({
  findChainByServerID: (serverId: string) =>
    serverId === 'eth' ? { id: 1 } : null,
}));

import { completeLocalTxOnReceipt } from './completeLocalTxOnReceipt';

const receipt = { hash: '0xaaa', code: 0, status: 1, gas_used: 21000 };

describe('completeLocalTxOnReceipt', () => {
  beforeEach(() => mockCompleteTxByReceipt.mockReset());

  it('completes the local tx of the account on the receipt chain', async () => {
    mockCompleteTxByReceipt.mockResolvedValue(21000);

    await completeLocalTxOnReceipt({
      address: '0xabc',
      chainServerId: 'eth',
    })(receipt);

    expect(mockCompleteTxByReceipt).toHaveBeenCalledWith({
      address: '0xabc',
      chainId: 1,
      receipt,
    });
  });

  it('waits for the history update before settling', async () => {
    let finish: () => void = () => {};
    mockCompleteTxByReceipt.mockReturnValue(
      new Promise<void>(resolve => {
        finish = resolve;
      }),
    );
    let settled = false;

    const done = completeLocalTxOnReceipt({
      address: '0xabc',
      chainServerId: 'eth',
    })(receipt).then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    finish();
    await done;
    expect(settled).toBe(true);
  });

  it('does nothing for an unknown chain', async () => {
    await completeLocalTxOnReceipt({
      address: '0xabc',
      chainServerId: 'unknown',
    })(receipt);

    expect(mockCompleteTxByReceipt).not.toHaveBeenCalled();
  });
});
