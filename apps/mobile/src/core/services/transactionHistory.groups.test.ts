jest.mock('nanoid', () => ({ nanoid: () => 'id' }));
jest.mock('../request', () => ({ openapi: {}, testOpenapi: {} }));
jest.mock('@/databases/sync/utils', () => ({ updateExpiredTime: jest.fn() }));
jest.mock('@/utils/token', () => ({
  customTestnetTokenToTokenItem: jest.fn(),
  getTokenSymbol: jest.fn(),
}));
jest.mock('./serviceRegistry', () => ({ callCoreService: jest.fn() }));
jest.mock('@/databases/sync/history', () => ({
  loadTxSaveFromLocalStore: jest.fn(),
  txDonePatchTokenAmountInDb: jest.fn(),
}));
jest.mock('../utils/tx', () => ({
  findMaxGasTx: jest.fn(),
  getRpcTxReceipt: jest.fn(),
}));
jest.mock('@rabby-wallet/rabby-action', () => ({}));
jest.mock('@/utils/events', () => ({
  EVENTS: {},
  eventBus: { emit: jest.fn() },
}));

jest.mock('@/utils/chain', () => ({
  findChain: jest.fn(({ id }: { id: number }) =>
    id === 999 ? null : { id, serverId: id === 4217 ? 'tempo' : 'eth' },
  ),
}));

import { findMaxGasTx, getRpcTxReceipt } from '../utils/tx';
import {
  TransactionHistoryService,
  type TransactionGroup,
  type TransactionHistoryItem,
} from './transactionHistory';

const tx = (
  address: string,
  chainId: number,
  nonce: number,
  hash: string,
): TransactionHistoryItem =>
  ({
    address,
    chainId,
    nonce,
    hash,
    createdAt: nonce,
    rawTx: { gasPrice: '0x1', nonce: `0x${nonce.toString(16)}` },
  } as unknown as TransactionHistoryItem);

const setTransactions = (
  service: TransactionHistoryService,
  transactions: TransactionHistoryItem[],
) => {
  (
    service as unknown as {
      mutateStore: (
        recipe: (draft: { transactions: TransactionHistoryItem[] }) => void,
      ) => void;
    }
  ).mutateStore(draft => {
    draft.transactions = transactions;
  });
};

describe('TransactionHistoryService.getTransactionGroups', () => {
  it('groups matched txs by address, chain and nonce in first-seen order', () => {
    const service = new TransactionHistoryService();
    setTransactions(service, [
      tx('0xAbC', 1, 1, 'a1'),
      tx('0xother', 1, 1, 'o1'),
      tx('0xabc', 56, 1, 'b1'),
      tx('0xABC', 1, 1, 'a2'),
      tx('0xabc', 999, 2, 'unknown-chain'),
      tx('0xabc', 1, 2, 'c1'),
    ]);

    const groups = service.getTransactionGroups({ address: '0xabc' });

    expect(groups.map(g => g.txs.map(item => item.hash))).toEqual([
      ['a1', 'a2'],
      ['b1'],
      ['c1'],
    ]);
  });

  it('keeps strict matching for malformed chainId and nonce values', () => {
    const service = new TransactionHistoryService();
    setTransactions(service, [
      tx('0xabc', 1, 1, 'number-chain'),
      tx('0xabc', '1' as unknown as number, 1, 'string-chain-1'),
      tx('0xabc', '1' as unknown as number, 1, 'string-chain-2'),
      tx('0xabc', 1, NaN, 'nan-1'),
      tx('0xabc', 1, NaN, 'nan-2'),
    ]);

    const groups = service.getTransactionGroups({ address: '0xabc' });

    expect(groups.map(g => g.txs.map(item => item.hash))).toEqual([
      ['number-chain'],
      ['string-chain-1', 'string-chain-2'],
      ['nan-1'],
      ['nan-2'],
    ]);
  });

  it('returns copies that do not leak mutations into the store', () => {
    const service = new TransactionHistoryService();
    setTransactions(service, [tx('0xabc', 1, 1, 'a1')]);

    const [group] = service.getTransactionGroups({ address: '0xabc' });
    group.txs[0].hash = 'mutated';
    group.txs.push(tx('0xabc', 1, 1, 'pushed'));

    expect(
      service
        .getTransactionGroups({ address: '0xabc' })[0]
        .txs.map(item => item.hash),
    ).toEqual(['a1']);
  });
});

describe('a Tempo nonce key next to the account sequence', () => {
  const TEMPO = 4217;
  const accountTx = (nonce: number, hash: string) => ({
    ...tx('0xabc', TEMPO, nonce, hash),
    isPending: true,
  });
  const keyedTx = (nonce: number, hash: string, nonceKey = '0x1') => {
    const item = accountTx(nonce, hash);
    return { ...item, rawTx: { ...item.rawTx, nonceKey } };
  };
  const completed = (item: TransactionHistoryItem) => ({
    ...item,
    isPending: false,
    isCompleted: true,
  });
  const create = (transactions: TransactionHistoryItem[]) => {
    const service = new TransactionHistoryService();
    setTransactions(service, transactions);
    return service;
  };
  const hashes = (groups: TransactionGroup[]) =>
    groups.map(group => group.txs[0].hash);

  beforeEach(() => {
    jest
      .mocked(findMaxGasTx)
      .mockImplementation(txs => txs[0] as TransactionHistoryItem);
  });

  it('keeps their txs with the same nonce apart', () => {
    const service = create([
      keyedTx(0, 'key-1'),
      accountTx(0, 'account'),
      keyedTx(0, 'key-2', '0x2'),
      keyedTx(0, 'key-1-speedup'),
    ]);

    expect(
      service
        .getTransactionGroups({ address: '0xabc' })
        .map(group => [group.nonceKey, group.txs.map(item => item.hash)]),
    ).toEqual([
      ['1', ['key-1', 'key-1-speedup']],
      [undefined, ['account']],
      ['2', ['key-2']],
    ]);
  });

  it('still lists and counts the tx of one when the other is further', () => {
    const service = create([
      completed(keyedTx(0, 'keyed-0')),
      completed(keyedTx(3, 'keyed-3')),
      accountTx(0, 'account-0'),
    ]);

    expect(hashes(service.getList('0xabc').pendings)).toEqual(['account-0']);
    expect(service.getPendingsAddresses(['0xabc']).pendingsLength).toBe(1);
    expect(service.getPendingCount('0xabc')).toBe(1);
  });

  it('completes the tx the receipt belongs to, and only clears its sequence', () => {
    const service = create([
      keyedTx(0, 'keyed-0'),
      keyedTx(2, 'keyed-2'),
      accountTx(1, 'account-1'),
      accountTx(2, 'account-2'),
    ]);

    service.completeTxByReceipt({
      address: '0xabc',
      chainId: TEMPO,
      receipt: { hash: 'account-2', code: 0, status: 1, gas_used: 1 },
    });

    const { pendings, completeds } = service.getList('0xabc');
    expect(hashes(completeds)).toEqual(['account-2']);
    expect(hashes(pendings).sort()).toEqual(['keyed-0', 'keyed-2']);
  });

  it('reloads the tx that is asked for', async () => {
    const service = create([
      completed(keyedTx(0, 'keyed')),
      accountTx(0, 'account'),
    ]);
    jest.mocked(getRpcTxReceipt).mockResolvedValue({
      hash: 'account',
      code: 0,
      status: 1,
      gas_used: 7,
    });

    await expect(
      service.reloadTx({ address: '0xabc', chainId: TEMPO, nonce: 0 }, false),
    ).resolves.toBe(7);
    expect(getRpcTxReceipt).toHaveBeenCalledTimes(1);
    expect(getRpcTxReceipt).toHaveBeenCalledWith('tempo', 'account');
  });
});

describe('TransactionHistoryService.getNonceGroups', () => {
  const TEMPO = 4217;
  const keyed = (
    chainId: number,
    nonce: number,
    hash: string,
    nonceKey: unknown,
  ) => {
    const item = tx('0xabc', chainId, nonce, hash);
    return { ...item, rawTx: { ...item.rawTx, nonceKey } } as never;
  };
  const read = (transactions: TransactionHistoryItem[], chainId = TEMPO) => {
    const service = new TransactionHistoryService();
    setTransactions(service, transactions);
    return service
      .getNonceGroups({ address: '0xABC', chainId })
      .map(group => [group.nonce, group.txs.length]);
  };

  it('only returns the txs of the address on the chain', () => {
    const transactions = [
      tx('0xabc', 1, 1, 'a1'),
      tx('0xabc', 1, 1, 'a1-speedup'),
      tx('0xdef', 1, 2, 'other-address'),
      tx('0xabc', 10, 3, 'other-chain'),
      tx('0xabc', 999, 4, 'unknown-chain'),
    ];
    expect(read(transactions, 1)).toEqual([[1, 2]]);
    expect(read(transactions, 999)).toEqual([]);
  });

  it('leaves out Tempo txs with a nonce key', () => {
    expect(
      read([
        keyed(TEMPO, 0, 'k1', '0x1'),
        keyed(TEMPO, 1, 'k2', 2),
        keyed(TEMPO, 2, 'k3', 3n),
      ]),
    ).toEqual([]);
  });

  it('keeps the ordinary tx of a nonce shared with a keyed one', () => {
    expect(
      read([keyed(TEMPO, 5, 'k1', '0x1'), tx('0xabc', TEMPO, 5, 'plain')]),
    ).toEqual([[5, 1]]);
  });

  it('keeps txs whose nonce key is the account sequence', () => {
    expect(
      read(
        [undefined, null, 0, '0x0', '0x', ''].map((key, i) =>
          keyed(TEMPO, i, `t${i}`, key),
        ),
      ),
    ).toHaveLength(6);
  });

  it('ignores the nonce key off Tempo', () => {
    expect(read([keyed(1, 5, 'a', '0x1')], 1)).toEqual([[5, 1]]);
  });

  it('keeps what the nonce depends on and drops the parsed payloads', () => {
    const service = new TransactionHistoryService();
    const $ctx = { ga: { source: 'swap' } };
    setTransactions(service, [
      {
        ...tx('0xabc', 1, 1, 'a1'),
        $ctx,
        site: { origin: 'rabby' },
        isCompleted: true,
        explain: { big: true },
        action: { big: true },
      } as never,
    ]);

    const [group] = service.getNonceGroups({ address: '0xabc', chainId: 1 });
    expect(group.txs[0]).toMatchObject({
      nonce: 1,
      createdAt: 1,
      $ctx,
      site: { origin: 'rabby' },
      isCompleted: true,
    });
    expect(group.txs[0]).not.toHaveProperty('explain');
    expect(group.txs[0]).not.toHaveProperty('action');
  });
});
