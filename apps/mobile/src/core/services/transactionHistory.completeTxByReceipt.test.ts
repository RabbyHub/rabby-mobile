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
  findMaxGasTx: (txs: unknown[]) => txs[0],
  getRpcTxReceipt: jest.fn(),
}));
jest.mock('@rabby-wallet/rabby-action', () => ({}));
jest.mock('@/utils/events', () => ({
  EVENTS: {
    RELOAD_TX: 'RELOAD_TX',
    INNER_HISTORY_ITEM_COMPLETE: 'INNER_HISTORY_ITEM_COMPLETE',
  },
  eventBus: { emit: jest.fn() },
}));
jest.mock('@/utils/chain', () => ({
  findChain: jest.fn(({ id }: { id: number }) => ({ id, serverId: 'eth' })),
}));

import { getRpcTxReceipt } from '../utils/tx';
import {
  TransactionHistoryService,
  type TransactionHistoryItem,
} from './transactionHistory';

const ADDRESS = '0xabc';
const CHAIN_ID = 1;

const tx = (nonce: number, hash: string): TransactionHistoryItem =>
  ({
    address: ADDRESS,
    chainId: CHAIN_ID,
    nonce,
    hash,
    createdAt: nonce,
    isPending: true,
    rawTx: { gasPrice: '0x1', nonce: `0x${nonce.toString(16)}` },
  } as unknown as TransactionHistoryItem);

const createService = (transactions: TransactionHistoryItem[]) => {
  const service = new TransactionHistoryService();
  (
    service as unknown as {
      mutateStore: (
        recipe: (draft: { transactions: TransactionHistoryItem[] }) => void,
      ) => void;
    }
  ).mutateStore(draft => {
    draft.transactions = transactions;
  });
  return service;
};

const pendingHashes = (service: TransactionHistoryService) =>
  service.getList(ADDRESS).pendings.map(group => group.txs[0].hash);

describe('TransactionHistoryService.completeTxByReceipt', () => {
  it('completes the mined tx so it is no longer a pending tx', () => {
    const service = createService([tx(1, '0xAAA')]);
    expect(pendingHashes(service)).toEqual(['0xAAA']);

    const gasUsed = service.completeTxByReceipt({
      address: ADDRESS,
      chainId: CHAIN_ID,
      receipt: { hash: '0xaaa', code: 0, status: 1, gas_used: 21000 },
    });

    expect(gasUsed).toBe(21000);
    expect(pendingHashes(service)).toEqual([]);
    const [group] = service.getTransactionGroups({
      address: ADDRESS,
      chainId: CHAIN_ID,
      nonce: 1,
    });
    expect(group.isCompleted).toBe(true);
    expect(group.txs[0]).toMatchObject({ isFailed: false, gasUsed: 21000 });
  });

  it('completes a reverted tx as failed', () => {
    const service = createService([tx(1, '0xaaa')]);

    service.completeTxByReceipt({
      address: ADDRESS,
      chainId: CHAIN_ID,
      receipt: { hash: '0xaaa', code: 0, status: 0, gas_used: 30000 },
    });

    expect(pendingHashes(service)).toEqual([]);
    expect(
      service.getTransactionGroups({ address: ADDRESS, chainId: CHAIN_ID })[0]
        .txs[0].isFailed,
    ).toBe(true);
  });

  it('leaves history alone for a receipt that is not mined or not local', () => {
    const service = createService([tx(1, '0xaaa')]);

    service.completeTxByReceipt({
      address: ADDRESS,
      chainId: CHAIN_ID,
      receipt: { hash: '0xaaa', code: -1, status: 0, gas_used: 0 },
    });
    service.completeTxByReceipt({
      address: ADDRESS,
      chainId: CHAIN_ID,
      receipt: { hash: '0xother', code: 0, status: 1, gas_used: 1 },
    });

    expect(pendingHashes(service)).toEqual(['0xaaa']);
  });

  it('lets the watcher reload still report the gas used once completed', async () => {
    const service = createService([tx(1, '0xaaa')]);
    service.completeTxByReceipt({
      address: ADDRESS,
      chainId: CHAIN_ID,
      receipt: { hash: '0xaaa', code: 0, status: 1, gas_used: 21000 },
    });

    await expect(
      service.reloadTx({ address: ADDRESS, chainId: CHAIN_ID, nonce: 1 }),
    ).resolves.toBe(21000);
    expect(getRpcTxReceipt).not.toHaveBeenCalled();
  });
});
