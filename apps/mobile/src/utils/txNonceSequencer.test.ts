const mockGetRecommendNonce = jest.fn();
const mockGetTransactionGroups = jest.fn();

jest.mock('@/core/apis/recommendNonce', () => ({
  getRecommendNonce: (...args: unknown[]) => mockGetRecommendNonce(...args),
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getTransactionGroups: (...args: unknown[]) =>
      mockGetTransactionGroups(...args),
  },
}));
jest.mock('@rabby-wallet/keyring-utils', () => ({
  KEYRING_TYPE: { GnosisKeyring: 'Gnosis' },
}));

import {
  createSentTxNonceFloor,
  createTxNonceSequencer,
  readSentTxNonce,
  sendTxsWithPresetNonce,
} from './txNonceSequencer';

const account = { address: '0xabc', type: 'HD Key Tree' } as never;
const tx = (extra: Record<string, unknown> = {}) => ({
  from: '0xabc',
  chainId: 1,
  ...extra,
});
const sentGroup = (hash: string, nonce: number) => ({
  nonce,
  txs: [{ hash }],
});

describe('utils/txNonceSequencer', () => {
  beforeEach(() => {
    mockGetRecommendNonce.mockReset();
    mockGetTransactionGroups.mockReset();
    mockGetTransactionGroups.mockResolvedValue([]);
  });

  describe('createTxNonceSequencer', () => {
    it('reads the chain once and hands out consecutive nonces', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x5');
      const sequencer = createTxNonceSequencer({ account, chainId: 1 });

      const first = await sequencer.assign(tx());
      const second = await sequencer.assign(tx());
      const third = await sequencer.assign(tx());

      expect([first.nonce, second.nonce, third.nonce]).toEqual([
        '0x5',
        '0x6',
        '0x7',
      ]);
      expect(mockGetRecommendNonce).toHaveBeenCalledTimes(1);
    });

    it('keeps a nonce the caller set and continues after it', async () => {
      const sequencer = createTxNonceSequencer({ account, chainId: 1 });

      const first = await sequencer.assign(tx({ nonce: '0x9' }));
      const second = await sequencer.assign(tx());

      expect(first.nonce).toBe('0x9');
      expect(second.nonce).toBe('0xa');
      expect(mockGetRecommendNonce).not.toHaveBeenCalled();
    });

    it('follows the nonce a tx was really sent with', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x5');
      mockGetTransactionGroups.mockResolvedValue([sentGroup('0xHASH', 8)]);
      const sequencer = createTxNonceSequencer({ account, chainId: 1 });

      await sequencer.assign(tx());
      await sequencer.commit('0xhash');
      const next = await sequencer.assign(tx());

      expect(next.nonce).toBe('0x9');
    });

    it("starts from the feature's recommended nonce", async () => {
      mockGetRecommendNonce.mockResolvedValue('0x8');
      const sequencer = createTxNonceSequencer({
        account,
        chainId: 1,
        scope: 'swap',
      });

      expect((await sequencer.assign(tx())).nonce).toBe('0x8');
      expect(mockGetRecommendNonce).toHaveBeenCalledWith({
        from: '0xabc',
        chainId: 1,
        account,
        scope: 'swap',
      });
    });

    it('leaves Safe txs and Tempo keyed txs untouched', async () => {
      const safe = createTxNonceSequencer({
        account: { address: '0xabc', type: 'Gnosis' } as never,
        chainId: 1,
      });
      const plain = createTxNonceSequencer({ account, chainId: 1 });

      expect((await safe.assign(tx())).nonce).toBeUndefined();
      expect((await plain.assign(tx({ nonceKey: '0x1' }))).nonce).toBe(
        undefined,
      );
      expect(mockGetRecommendNonce).not.toHaveBeenCalled();
    });
  });

  describe('sendTxsWithPresetNonce', () => {
    it('sends each tx with the next nonce, in order', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x3');
      const send = jest.fn(async (sent: { nonce?: string }) => {
        return `hash-${sent.nonce}`;
      });

      const hashes = await sendTxsWithPresetNonce({
        txs: [tx(), tx()],
        account,
        send,
      });

      expect(send.mock.calls.map(([sent]) => sent.nonce)).toEqual([
        '0x3',
        '0x4',
      ]);
      expect(hashes).toEqual(['hash-0x3', 'hash-0x4']);
    });

    it('stops at the first failed tx', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x3');
      const send = jest
        .fn()
        .mockRejectedValueOnce(new Error('rejected'))
        .mockResolvedValue('hash');

      await expect(
        sendTxsWithPresetNonce({ txs: [tx(), tx()], account, send }),
      ).rejects.toThrow('rejected');
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('does not preset a single tx', async () => {
      const send = jest.fn().mockResolvedValue('hash');

      await sendTxsWithPresetNonce({ txs: [tx()], account, send });

      expect(send).toHaveBeenCalledWith(tx());
      expect(mockGetRecommendNonce).not.toHaveBeenCalled();
    });
  });

  describe('createSentTxNonceFloor', () => {
    it('uses the chain nonce while it is ahead of what the task sent', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x7');
      const floor = createSentTxNonceFloor({ account });

      expect((await floor.assign(tx())).nonce).toBe('0x7');
    });

    it('stays above the last sent nonce when the chain lags', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x5');
      mockGetTransactionGroups.mockResolvedValue([sentGroup('0xa', 5)]);
      const floor = createSentTxNonceFloor({ account });

      await floor.commit(1, '0xa');
      const group = await floor.assignGroup([tx(), tx()]);

      expect(group.map(item => item.nonce)).toEqual(['0x6', '0x7']);
    });

    it('keeps the floor per chain', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x1');
      mockGetTransactionGroups.mockResolvedValue([sentGroup('0xa', 5)]);
      const floor = createSentTxNonceFloor({ account });

      await floor.commit(1, '0xa');

      expect((await floor.assign(tx({ chainId: 10 }))).nonce).toBe('0x1');
    });

    it('is not moved by a hash missing from history', async () => {
      mockGetRecommendNonce.mockResolvedValue('0x2');
      const floor = createSentTxNonceFloor({ account });

      await floor.commit(1, '0xmissing');

      expect((await floor.assign(tx())).nonce).toBe('0x2');
    });
  });

  describe('readSentTxNonce', () => {
    it('resolves null without a hash or when history fails', async () => {
      await expect(
        readSentTxNonce({ account, chainId: 1, hash: '' }),
      ).resolves.toBeNull();

      mockGetTransactionGroups.mockRejectedValue(new Error('boom'));
      jest.spyOn(console, 'error').mockImplementation(() => {});
      await expect(
        readSentTxNonce({ account, chainId: 1, hash: '0xa' }),
      ).resolves.toBeNull();
    });
  });
});
