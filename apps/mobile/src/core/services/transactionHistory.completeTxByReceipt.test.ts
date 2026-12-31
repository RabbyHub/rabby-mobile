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
  findMaxGasTx: jest.requireActual('../utils/tx').findMaxGasTx,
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

import { findChain } from '@/utils/chain';
import { eventBus } from '@/utils/events';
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

describe('a nonce with several attempts', () => {
  const attempt = (hash: string, gasPrice: string, createdAt: number) => ({
    ...tx(5, hash),
    createdAt,
    rawTx: { gasPrice, nonce: '0x5' },
  });
  const origin = attempt('0xorigin', '0x1', 1);
  const cancel = attempt('0xcancel', '0x2', 2);
  const mine = (minedHash: string) =>
    (getRpcTxReceipt as jest.Mock).mockImplementation(
      async (_chain: string, hash: string) => ({
        hash,
        code: hash === minedHash ? 0 : -1,
        status: hash === minedHash ? 1 : 0,
        gas_used: 21000,
      }),
    );
  const reload = (service: TransactionHistoryService) =>
    service.reloadTx({ address: ADDRESS, chainId: CHAIN_ID, nonce: 5 }, false);

  it.each(['0xorigin', '0xcancel'])(
    'is done whichever one is mined: %s',
    async minedHash => {
      const service = createService([
        origin,
        cancel,
        tx(6, '0xnext'),
      ] as TransactionHistoryItem[]);
      mine(minedHash);

      await reload(service);

      const { pendings, completeds } = service.getList(ADDRESS);
      expect(pendings.map(group => group.nonce)).toEqual([6]);
      expect(completeds.map(group => group.maxGasTx.hash)).toEqual([minedHash]);
      expect(completeds[0].isFailed).toBe(false);
    },
  );

  it('stands for the attempt expected to land until then', async () => {
    const service = createService([origin, cancel] as TransactionHistoryItem[]);
    mine('0xother');

    await reload(service);

    const [group] = service.getList(ADDRESS).pendings;
    expect(group.maxGasTx.hash).toBe('0xcancel');
  });
});

describe('a nonce the network is past', () => {
  const update = (service: TransactionHistoryService, nextNonce: number) =>
    service.updateUsedNonces({
      address: ADDRESS.toUpperCase().replace('0X', '0x'),
      chainId: CHAIN_ID,
      nextNonce,
    });
  const used = (service: TransactionHistoryService) =>
    service
      .getList(ADDRESS)
      .pendings.map(group => [group.nonce, group.isNonceUsed]);

  beforeEach(() => {
    (eventBus.emit as jest.Mock).mockClear();
  });

  it('is marked, and its tx stays pending without a receipt', () => {
    const service = createService([tx(5, '0xa'), tx(6, '0xb')]);

    update(service, 6);

    expect(used(service)).toEqual([
      [6, false],
      [5, true],
    ]);
    expect(eventBus.emit).toHaveBeenCalledTimes(1);

    // nothing new: no list has to reload
    update(service, 6);
    expect(eventBus.emit).toHaveBeenCalledTimes(1);
  });

  it('completes as usual once a receipt shows up', async () => {
    const service = createService([tx(5, '0xa')]);
    update(service, 6);
    (getRpcTxReceipt as jest.Mock).mockResolvedValue({
      hash: '0xa',
      code: 0,
      status: 1,
      gas_used: 21000,
    });

    await service.reloadTx(
      { address: ADDRESS, chainId: CHAIN_ID, nonce: 5 },
      false,
    );

    const [group] = service.getList(ADDRESS).completeds;
    expect([group.isCompleted, group.isNonceUsed]).toEqual([true, false]);
  });

  it('is unmarked when the network turns out not to be past it', () => {
    const service = createService([tx(5, '0xa')]);
    update(service, 6);
    update(service, 5);

    expect(used(service)).toEqual([[5, false]]);
  });

  describe('without a receipt for a while', () => {
    const hide = (service: TransactionHistoryService, nonce = 5) =>
      service.markOutcomeUnknown({
        address: ADDRESS,
        chainId: CHAIN_ID,
        nonce,
      });
    const lists = (service: TransactionHistoryService) => {
      const { pendings, completeds, unknowns } = service.getList(ADDRESS);
      return [pendings, completeds, unknowns].map(groups =>
        groups.map(group => group.nonce),
      );
    };

    it('leaves the lists and counts, but keeps its record', () => {
      const service = createService([tx(5, '0xa'), tx(6, '0xb')]);
      update(service, 6);
      hide(service);

      expect(lists(service)).toEqual([[6], [], [5]]);
      expect(service.getPendingsAddresses([ADDRESS]).pendingsLength).toBe(1);
      expect(service.getPendingCount(ADDRESS)).toBe(1);
      expect(
        service.getPendingTxsByNonce(ADDRESS, CHAIN_ID, 5)[0].maxGasTx,
      ).toMatchObject({ hash: '0xa', isPending: true });
    });

    it('is not a pending tx for the history button of the browser', () => {
      const service = createService([tx(5, '0xa')]);
      update(service, 6);
      expect(service.hasPendingTx(ADDRESS)).toBe(true);

      hide(service);
      expect(service.hasPendingTx(ADDRESS)).toBe(false);
    });

    describe('takes its swap, send or bridge along', () => {
      const record = (hash: string, createdAt: number) => ({
        address: ADDRESS,
        chainId: CHAIN_ID,
        fromChainId: CHAIN_ID,
        hash,
        createdAt,
        status: 'pending',
      });
      const withRecords = (
        type: 'swap' | 'send' | 'bridge',
        ...hashes: string[]
      ) => {
        const service = createService([tx(5, '0xa'), tx(6, '0xb')]);
        hashes.forEach((hash, index) => {
          const item = record(hash, index) as never;
          type === 'swap'
            ? service.addSwapTxHistory(item)
            : type === 'send'
            ? service.addSendTxHistory(item)
            : service.addBridgeTxHistory(item);
        });
        update(service, 6);
        return service;
      };

      it.each(['swap', 'send'] as const)('%s', type => {
        const service = withRecords(type, '0xa');
        const recent = () => service.getRecentPendingTxHistory(ADDRESS, type);
        expect(recent()).toMatchObject({ hash: '0xa' });

        hide(service);
        expect(recent()).toBeNull();
        expect(
          service.getRecentTxHistory(ADDRESS, '0xa', CHAIN_ID, type),
        ).toMatchObject({ status: 'pending', isOutcomeUnknown: true });
      });

      it('which leaves an earlier one that is still pending', () => {
        const service = withRecords('swap', '0xb', '0xa');
        hide(service);

        expect(
          service.getRecentPendingTxHistory(ADDRESS, 'swap'),
        ).toMatchObject({ hash: '0xb', isOutcomeUnknown: false });
      });

      it('but a bridge only says so: its own history may know the tx', () => {
        const service = withRecords('bridge', '0xa');
        const recent = () =>
          service.getRecentPendingTxHistory(ADDRESS, 'bridge');
        expect(recent()).toMatchObject({ isOutcomeUnknown: false });

        hide(service);
        expect(recent()).toMatchObject({ hash: '0xa', isOutcomeUnknown: true });
      });
    });

    it('never leaves them while its nonce is open', () => {
      const service = createService([tx(5, '0xa')]);
      update(service, 5);
      hide(service);

      expect(lists(service)).toEqual([[5], [], []]);
    });

    it('comes back when the network turns out not to be past it', () => {
      const service = createService([tx(5, '0xa')]);
      update(service, 6);
      hide(service);
      update(service, 5);

      expect(lists(service)).toEqual([[5], [], []]);
    });

    it('completes as usual if a receipt shows up after all', async () => {
      const service = createService([tx(5, '0xa')]);
      update(service, 6);
      hide(service);
      (getRpcTxReceipt as jest.Mock).mockResolvedValue({
        hash: '0xa',
        code: 0,
        status: 1,
        gas_used: 21000,
      });
      await service.reloadTx(
        { address: ADDRESS, chainId: CHAIN_ID, nonce: 5 },
        false,
      );

      expect(lists(service)).toEqual([[], [5], []]);
    });
  });

  it('says nothing about other networks and addresses', () => {
    const service = createService([
      { ...tx(5, '0xa'), chainId: 56 },
      { ...tx(5, '0xb'), address: '0xdef' },
    ]);
    update(service, 6);

    expect(used(service)).toEqual([[5, false]]);
    expect(eventBus.emit).not.toHaveBeenCalled();
  });

  it('says nothing about a Tempo tx with a nonce key of its own', () => {
    (findChain as jest.Mock).mockReturnValueOnce({
      id: CHAIN_ID,
      serverId: 'tempo',
    });
    const keyed = tx(5, '0xa');
    const service = createService([
      { ...keyed, rawTx: { ...keyed.rawTx, nonceKey: '0x1' } },
    ] as TransactionHistoryItem[]);
    update(service, 6);

    expect(used(service)).toEqual([[5, false]]);
  });
});
