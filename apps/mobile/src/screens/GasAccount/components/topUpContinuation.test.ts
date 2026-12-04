import BigNumber from 'bignumber.js';

const mockGetRecommendNonce = jest.fn();
const mockReadSentTxNonce = jest.fn();

jest.mock('@/core/apis/recommendNonce', () => ({
  getRecommendNonce: (...args: unknown[]) => mockGetRecommendNonce(...args),
}));
jest.mock('@/utils/txNonceSequencer', () => ({
  readSentTxNonce: (...args: unknown[]) => mockReadSentTxNonce(...args),
}));
jest.mock('@/utils/chain', () => ({
  findChainByServerID: (serverId: string) =>
    serverId === 'eth' ? { id: 1 } : undefined,
}));

import { buildTopUpResumedTxs } from './topUpContinuation';

const account = { address: '0xabc', type: 'HD Key Tree' } as never;
const txs = [
  { from: '0xabc', chainId: 1, nonce: '0x1' },
  { from: '0xabc', chainId: 1, nonce: '0x2' },
] as never[];
const tokenTopUp = (txHash?: string) => ({
  type: 'token' as const,
  ownerAddress: '0xABC',
  chainServerId: 'eth',
  txHash,
});

describe('GasAccount topUpContinuation', () => {
  beforeEach(() => {
    mockGetRecommendNonce.mockReset();
    mockReadSentTxNonce.mockReset();
  });

  it('puts the original txs right after the deposit tx when the chain lags', async () => {
    mockGetRecommendNonce.mockResolvedValue('0x3');
    mockReadSentTxNonce.mockResolvedValue(new BigNumber(3));

    const resumed = await buildTopUpResumedTxs({
      txs,
      originalAccount: account,
      originalChainServerId: 'eth',
      topUpResult: tokenTopUp('0xdeposit'),
    });

    expect(resumed.map(tx => tx.nonce)).toEqual(['0x4', '0x5']);
    expect(mockReadSentTxNonce).toHaveBeenCalledWith({
      account,
      chainId: 1,
      hash: '0xdeposit',
    });
  });

  it('keeps the chain nonce when it is already past the deposit', async () => {
    mockGetRecommendNonce.mockResolvedValue('0x9');
    mockReadSentTxNonce.mockResolvedValue(new BigNumber(3));

    const resumed = await buildTopUpResumedTxs({
      txs,
      originalAccount: account,
      originalChainServerId: 'eth',
      topUpResult: tokenTopUp('0xdeposit'),
    });

    expect(resumed.map(tx => tx.nonce)).toEqual(['0x9', '0xa']);
  });

  it('leaves the txs as they are after a pay top-up', async () => {
    const resumed = await buildTopUpResumedTxs({
      txs,
      originalAccount: account,
      originalChainServerId: 'eth',
      topUpResult: { type: 'pay' },
    });

    expect(resumed).toBe(txs);
    expect(mockGetRecommendNonce).not.toHaveBeenCalled();
  });
});
