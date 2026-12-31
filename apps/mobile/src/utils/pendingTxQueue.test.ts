import type { TransactionGroup } from '@/core/services/transactionHistory';
import { getFirstPendingNonces, getPendingTxPosition } from './pendingTxQueue';

const TEMPO_ID = 4217;
jest.mock('@/utils/chain', () => ({
  findChain: ({ id }: { id: number }) => ({
    id,
    serverId: id === 4217 ? 'tempo' : 'eth',
  }),
}));

const tx = (
  nonce: number,
  {
    address = '0xAb',
    chainId = 1,
    isPending = true,
    isNonceUsed = false,
    rawTx = {},
  } = {},
) =>
  ({
    address,
    chainId,
    nonce,
    isPending,
    isNonceUsed,
    maxGasTx: { rawTx },
  } as unknown as TransactionGroup);

const positions = (txs: TransactionGroup[]) => {
  const nonces = getFirstPendingNonces(txs);
  return txs.map(item => getPendingTxPosition(nonces, item));
};

describe('pending tx queue', () => {
  it('has the lowest pending nonce first and queues the later ones', () => {
    expect(positions([tx(12), tx(10), tx(11)])).toEqual([
      'queued',
      'first',
      'queued',
    ]);
  });

  it('supports nonce 0', () => {
    expect(positions([tx(1), tx(0)])).toEqual(['queued', 'first']);
  });

  it('judges each address and network on its own', () => {
    expect(
      positions([tx(5), tx(9, { chainId: 56 }), tx(7, { address: '0xcd' })]),
    ).toEqual(['first', 'first', 'first']);
  });

  it('treats an address as the same one whatever its case', () => {
    expect(positions([tx(6, { address: '0xAB' }), tx(5)])).toEqual([
      'queued',
      'first',
    ]);
  });

  it('leaves completed txs out', () => {
    expect(positions([tx(4, { isPending: false }), tx(5)])).toEqual([
      undefined,
      'first',
    ]);
  });

  it('leaves a tx out whose nonce is used, whatever became of it', () => {
    expect(positions([tx(4, { isNonceUsed: true }), tx(5), tx(6)])).toEqual([
      undefined,
      'first',
      'queued',
    ]);
  });

  it('leaves txs with a Tempo nonce key out of the account queue', () => {
    const rawTx = { nonceKey: '0x7' };
    expect(
      positions([
        tx(0, { chainId: TEMPO_ID, rawTx }),
        tx(5, { chainId: TEMPO_ID }),
      ]),
    ).toEqual([undefined, 'first']);
    // the field means nothing on other networks
    expect(positions([tx(0, { rawTx }), tx(5)])).toEqual(['first', 'queued']);
  });
});
