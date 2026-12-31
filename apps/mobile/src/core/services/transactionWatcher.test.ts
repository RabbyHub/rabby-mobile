const mockEthRPC = jest.fn();
const mockEmit = jest.fn();

jest.mock('../request', () => ({ openapi: {} }));
jest.mock('@/utils/i18n', () => ({ t: (key: string) => key }));
jest.mock('@/utils/events', () => ({
  EVENTS: { TX_COMPLETED: 'TX_COMPLETED' },
  eventBus: { emit: (...args: unknown[]) => mockEmit(...args) },
}));
jest.mock('@/constant/chains', () => ({ CHAINS_ENUM: { ETH: 'ETH' } }));
jest.mock('@/utils/chain', () => {
  const chain = { id: 1, enum: 'ETH', serverId: 'eth', scanLink: '_s_' };
  return {
    findChain: () => chain,
    findChainByEnum: () => chain,
    findChainByID: () => chain,
  };
});
jest.mock('./serviceRegistry', () => ({
  callCoreService: async (_name: string, run: (service: unknown) => unknown) =>
    run({ defaultEthRPC: mockEthRPC }),
}));

import { CHAINS_ENUM } from '@/constant/chains';
import { TransactionWatcherService } from './transactionWatcher';

const ADDRESS = '0xabc';
const idOf = (nonce: number) => `${ADDRESS}_${nonce}_ETH`;
const mockReloadTx = jest.fn(async () => 21000);

/** What the local history knows: the next nonce it was told, what it hides. */
let nextNonce: number;
let leftOutNonces: number[];
const mockHistory = {
  reloadTx: mockReloadTx,
  updateUsedNonces: jest.fn((params: { nextNonce: number }) => {
    nextNonce = params.nextNonce;
  }),
  getPendingTxsByNonce: (_address: string, _chainId: number, nonce: number) => [
    {
      isNonceUsed: nonce < nextNonce,
      isOutcomeUnknown: nonce < nextNonce && leftOutNonces.includes(nonce),
    },
  ],
  markOutcomeUnknown: jest.fn(({ nonce }: { nonce: number }) => {
    leftOutNonces.push(nonce);
  }),
};

const createWatcher = () =>
  new TransactionWatcherService({
    transactionHistoryService: mockHistory,
  } as unknown as ConstructorParameters<typeof TransactionWatcherService>[0]);
const add = (watcher: TransactionWatcherService, hash: string, nonce = 5) =>
  watcher.addTx(idOf(nonce), {
    hash,
    nonce: String(nonce),
    chain: CHAINS_ENUM.ETH,
  });
const mine = (minedHash: string) =>
  mockEthRPC.mockImplementation(async ({ params: [hash] }) =>
    hash === minedHash ? { transactionHash: hash, status: '0x1' } : null,
  );

beforeEach(() => {
  jest.clearAllMocks();
  nextNonce = 0;
  leftOutNonces = [];
});

it.each(['0xorigin', '0xspeedup', '0xcancel'])(
  'completes the nonce when any of its attempts is mined: %s',
  async minedHash => {
    const watcher = createWatcher();
    add(watcher, '0xorigin');
    add(watcher, '0xspeedup');
    add(watcher, '0xcancel');
    mine(minedHash);

    await watcher._queryList([idOf(5)]);
    await Promise.resolve();

    expect(mockReloadTx).toHaveBeenCalledWith({
      address: ADDRESS,
      nonce: 5,
      chainId: 1,
      hash: minedHash,
    });
    expect(mockEmit).toHaveBeenCalledWith('TX_COMPLETED', {
      address: ADDRESS,
      hash: minedHash,
      gasUsed: 21000,
    });
    expect(watcher.hasTx(idOf(5))).toBe(false);
  },
);

it('reports the tx as it was sent, however the node spells its hash', async () => {
  const watcher = createWatcher();
  add(watcher, '0xAbC');
  mockEthRPC.mockResolvedValue({ transactionHash: '0xabc', status: '0x1' });

  await watcher._queryList([idOf(5)]);
  await Promise.resolve();

  expect(mockEmit).toHaveBeenCalledWith(
    'TX_COMPLETED',
    expect.objectContaining({ hash: '0xAbC' }),
  );
});

it('ignores the receipt of another tx', async () => {
  const watcher = createWatcher();
  add(watcher, '0xa');
  mockEthRPC.mockResolvedValue({ transactionHash: '0xb', status: '0x1' });

  // neither mined nor missing: nothing was said about this tx
  await expect(watcher.checkStatus(idOf(5))).resolves.toBeUndefined();
  await watcher._queryList([idOf(5)]);

  expect(mockEmit).not.toHaveBeenCalled();
  expect(watcher.hasTx(idOf(5))).toBe(true);
});

it('keeps a tx of a Tempo nonce key when the account completes that nonce', async () => {
  const watcher = createWatcher();
  const keyedId = `${idOf(5)}_key1`;
  add(watcher, '0xaccount');
  watcher.addTx(keyedId, {
    hash: '0xkeyed',
    nonce: '5',
    chain: CHAINS_ENUM.ETH,
    nonceKey: '1',
  });
  mine('0xaccount');

  await watcher._queryList([idOf(5), keyedId]);

  expect(watcher.hasTx(idOf(5))).toBe(false);
  expect(watcher.hasTx(keyedId)).toBe(true);
});

it('keeps watching while no attempt is mined', async () => {
  const watcher = createWatcher();
  add(watcher, '0xorigin');
  add(watcher, '0xorigin');
  add(watcher, '0xcancel');
  mine('0xother');

  await watcher._queryList([idOf(5)]);

  expect(mockEthRPC.mock.calls.map(([{ params }]) => params[0])).toEqual([
    '0xcancel',
    '0xorigin',
  ]);
  expect(mockEmit).not.toHaveBeenCalled();
  expect(watcher.hasTx(idOf(5))).toBe(true);
});

describe('the nonce of a tx without a receipt', () => {
  type Answer = null | 'fails' | { transactionHash: string; status: string };
  /** The network: its next nonce, and what it says about any receipt. */
  const network = (count: string | 'fails', receipt: Answer = null) =>
    mockEthRPC.mockImplementation(async ({ method }) => {
      const answer = method === 'eth_getTransactionCount' ? count : receipt;
      if (answer === 'fails') {
        throw new Error('network');
      }
      return answer;
    });
  const nonceCalls = () =>
    mockEthRPC.mock.calls.filter(
      ([{ method }]) => method === 'eth_getTransactionCount',
    );
  /** Polls `rounds` times, 5 s apart as the watcher does. */
  const poll = async (
    watcher: TransactionWatcherService,
    ids: string[],
    rounds: number,
  ) => {
    for (let i = 0; i < rounds; i++) {
      await watcher._queryList(ids.filter(id => watcher.hasTx(id)));
      jest.advanceTimersByTime(5000);
    }
  };

  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is not asked for when the tx is mined within 10 s', async () => {
    const watcher = createWatcher();
    add(watcher, '0xa');
    network('0x5');
    await poll(watcher, [idOf(5)], 2);
    network('0x6', { transactionHash: '0xa', status: '0x1' });
    await poll(watcher, [idOf(5)], 1);

    expect(nonceCalls()).toHaveLength(0);
    expect(watcher.hasTx(idOf(5))).toBe(false);
  });

  it('is asked for every 10 s, once for all txs of the address', async () => {
    const watcher = createWatcher();
    const ids = [5, 6, 7].map(idOf);
    [5, 6, 7].forEach(nonce => add(watcher, `0x${nonce}`, nonce));
    network('0x6');

    await poll(watcher, ids, 3);
    expect(nonceCalls()).toHaveLength(1);
    expect(mockHistory.updateUsedNonces).toHaveBeenCalledWith({
      address: ADDRESS,
      chainId: 1,
      nextNonce: 6,
    });
    // out of the queue at once, not out of the lists
    expect(mockHistory.markOutcomeUnknown).not.toHaveBeenCalled();

    await poll(watcher, ids, 1);
    expect(nonceCalls()).toHaveLength(1);
    await poll(watcher, ids, 1);
    expect(nonceCalls()).toHaveLength(2);
  });

  it('takes the tx out of the lists when the next look finds no receipt either', async () => {
    const watcher = createWatcher();
    add(watcher, '0x5', 5);
    add(watcher, '0x6', 6);
    network('0x6');

    // looked at after 10 s, and again 10 s later
    await poll(watcher, [idOf(5), idOf(6)], 4);
    expect(mockHistory.markOutcomeUnknown).not.toHaveBeenCalled();

    await poll(watcher, [idOf(5), idOf(6)], 1);
    expect(mockHistory.markOutcomeUnknown).toHaveBeenCalledTimes(1);
    expect(mockHistory.markOutcomeUnknown).toHaveBeenCalledWith({
      address: ADDRESS,
      chainId: 1,
      nonce: 5,
    });
  });

  // batch revoke waits for this event before it sends the next tx
  it('still reports a receipt that shows up after that, asking less often', async () => {
    const watcher = createWatcher();
    add(watcher, '0x5');
    network('0x6');
    await poll(watcher, [idOf(5)], 5);
    expect(mockHistory.markOutcomeUnknown).toHaveBeenCalledTimes(1);

    mockEthRPC.mockClear();
    await poll(watcher, [idOf(5)], 12);
    // a minute: two receipts, and the nonce is settled
    expect(mockEthRPC).toHaveBeenCalledTimes(2);
    expect(nonceCalls()).toHaveLength(0);

    network('0x6', { transactionHash: '0x5', status: '0x1' });
    await poll(watcher, [idOf(5)], 6);
    expect(mockEmit).toHaveBeenCalledWith('TX_COMPLETED', {
      address: ADDRESS,
      hash: '0x5',
      gasUsed: 21000,
    });
    expect(watcher.hasTx(idOf(5))).toBe(false);
  });

  it('is watched as usual again when the network turns out not to be past it', async () => {
    const watcher = createWatcher();
    add(watcher, '0x5');
    network('0x6');
    await poll(watcher, [idOf(5)], 5);

    nextNonce = 5;
    mockEthRPC.mockClear();
    await poll(watcher, [idOf(5)], 2);
    expect(mockEthRPC.mock.calls.length - nonceCalls().length).toBe(2);
  });

  it('is not asked for on behalf of a Tempo nonce key', async () => {
    const watcher = createWatcher();
    const id = `${idOf(5)}_key1`;
    watcher.addTx(id, {
      hash: '0x5',
      nonce: '5',
      chain: CHAINS_ENUM.ETH,
      nonceKey: '1',
    });
    network('0x6');
    await poll(watcher, [id], 6);

    expect(nonceCalls()).toHaveLength(0);
    expect(watcher.hasTx(id)).toBe(true);
  });

  it('goes on when txs are cleared while another queue is asked about', async () => {
    const watcher = createWatcher();
    const otherId = '0xdef_5_ETH';
    add(watcher, '0xa');
    watcher.addTx(otherId, {
      hash: '0xb',
      nonce: '5',
      chain: CHAINS_ENUM.ETH,
    });
    jest.advanceTimersByTime(10 * 1000);
    mockEthRPC.mockImplementation(async ({ method }) => {
      if (method === 'eth_getTransactionCount') {
        watcher.clearPendingTx('0xdef');
        return '0x5';
      }
      return null;
    });

    await expect(
      watcher._queryList([idOf(5), otherId]),
    ).resolves.toBeUndefined();
    expect(nonceCalls()).toHaveLength(1);
  });

  it('keeps polling after a round that failed', async () => {
    const watcher = createWatcher();
    const query = jest
      .spyOn(watcher, '_queryList')
      .mockRejectedValueOnce(new Error('round failed'))
      .mockResolvedValue(undefined);
    watcher.start();

    await jest.advanceTimersByTimeAsync(5000);
    await jest.advanceTimersByTimeAsync(5000);
    expect(query).toHaveBeenCalledTimes(2);
    jest.clearAllTimers();
  });

  it('looks twice even when the app was suspended for long', async () => {
    const watcher = createWatcher();
    add(watcher, '0x5');
    network('0x6');
    jest.advanceTimersByTime(10 * 60 * 1000);

    await poll(watcher, [idOf(5)], 2);
    expect(nonceCalls()).toHaveLength(1);
    expect(mockHistory.markOutcomeUnknown).not.toHaveBeenCalled();
    await poll(watcher, [idOf(5)], 1);
    expect(mockHistory.markOutcomeUnknown).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the receipt cannot be read', '0x6', 'fails'],
    ['the nonce cannot be read', 'fails', null],
    ['the nonce is still open', '0x5', null],
  ] as const)('keeps the tx while %s', async (_name, count, receipt) => {
    const watcher = createWatcher();
    add(watcher, '0x5');
    network(count, receipt);
    await poll(watcher, [idOf(5)], 30);

    expect(mockHistory.markOutcomeUnknown).not.toHaveBeenCalled();
    expect(watcher.hasTx(idOf(5))).toBe(true);
  });

  it('completes the tx when the receipt shows up in time', async () => {
    const watcher = createWatcher();
    add(watcher, '0x5');
    network('0x6');
    await poll(watcher, [idOf(5)], 4);
    network('0x6', { transactionHash: '0x5', status: '0x1' });
    await poll(watcher, [idOf(5)], 20);

    expect(mockReloadTx).toHaveBeenCalledTimes(1);
    expect(mockHistory.markOutcomeUnknown).not.toHaveBeenCalled();
  });
});
