import {
  TransactionHistoryService,
  type TransactionHistoryItem,
} from '@/core/services/transactionHistory';
import { bindHasPendingTxListener } from './transactionHistory';

// The history service and its change events are real; the registry only hands
// it out, and everything the service talks to outside is a double.
let mockHistoryService: TransactionHistoryService;

jest.mock('nanoid', () => ({ nanoid: () => 'id' }));
jest.mock('@/core/request', () => ({ openapi: {}, testOpenapi: {} }));
jest.mock('@/databases/sync/utils', () => ({ updateExpiredTime: jest.fn() }));
jest.mock('@/databases/sync/history', () => ({
  loadTxSaveFromLocalStore: jest.fn(),
  txDonePatchTokenAmountInDb: jest.fn(),
}));
jest.mock('@/utils/token', () => ({
  customTestnetTokenToTokenItem: jest.fn(),
  getTokenSymbol: jest.fn(),
}));
jest.mock('@/core/utils/tx', () => ({
  findMaxGasTx: (txs: unknown[]) => txs[0],
  getRpcTxReceipt: jest.fn(),
}));
jest.mock('@rabby-wallet/rabby-action', () => ({}));
jest.mock('@/utils/events', () => ({
  EVENTS: { RELOAD_TX: 'RELOAD_TX' },
  eventBus: { emit: jest.fn() },
}));
jest.mock('@/utils/chain', () => ({
  findChain: ({ id }: { id: number }) =>
    id === 999 ? null : { id, serverId: 'eth' },
}));
jest.mock('@/core/services/serviceRegistry', () => ({
  waitForCoreService: async () => mockHistoryService,
}));
jest.mock('./createDeferredServiceApi', () => ({
  createDeferredServiceApi: () => ({}),
}));

const WALLET_A = '0xAaAaaAaAaaaAaAaAaAaaaAAaAaaaaAaAAaaAAAaA';
const WALLET_B = '0xbBBBbBBBbbbbBbbbbBBBBbbBbbBBbBbbBbbBbBBbb';

const submitTx = (address: string, hash: string, chainId = 1) =>
  mockHistoryService.addTx({
    // Submitted txs carry whatever case the dapp sent.
    address: address.toLowerCase(),
    chainId,
    nonce: 1,
    hash,
    createdAt: 1,
    isPending: true,
    rawTx: { gasPrice: '0x1', nonce: '0x1' },
  } as unknown as TransactionHistoryItem);

const mineTx = (address: string, hash: string) =>
  mockHistoryService.completeTxByReceipt({
    address,
    chainId: 1,
    receipt: { hash, code: 0, status: 1, gas_used: 21000 },
  });

describe('bindHasPendingTxListener', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockHistoryService = new TransactionHistoryService();
    mockHistoryService.removeList(WALLET_A);
    mockHistoryService.removeList(WALLET_B);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('is true from the moment a tx is submitted until it is mined', async () => {
    const listener = jest.fn();
    await bindHasPendingTxListener(WALLET_A, listener);
    expect(listener.mock.calls).toEqual([[false]]);

    submitTx(WALLET_A, '0xa1');
    expect(listener).toHaveBeenLastCalledWith(true);

    mineTx(WALLET_A, '0xa1');
    expect(listener).toHaveBeenLastCalledWith(false);
  });

  it('is false once the history leaves the tx out, as the count on Home', async () => {
    submitTx(WALLET_A, '0xa1');
    const listener = jest.fn();
    await bindHasPendingTxListener(WALLET_A, listener);

    const nonce = { address: WALLET_A, chainId: 1 };
    mockHistoryService.updateUsedNonces({ ...nonce, nextNonce: 2 });
    expect(listener).toHaveBeenLastCalledWith(true);
    mockHistoryService.markOutcomeUnknown({ ...nonce, nonce: 1 });

    expect(listener).toHaveBeenLastCalledWith(false);
    expect(
      mockHistoryService.getPendingsAddresses([WALLET_A]).pendingsLength,
    ).toBe(0);
  });

  it('tells at once about a tx that is already pending', async () => {
    submitTx(WALLET_A, '0xa1');
    const listener = jest.fn();
    await bindHasPendingTxListener(WALLET_A, listener);

    expect(listener.mock.calls).toEqual([[true]]);
  });

  it('ignores txs of other wallets and of unknown chains', async () => {
    const listener = jest.fn();
    await bindHasPendingTxListener(WALLET_A, listener);
    submitTx(WALLET_B, '0xb1');
    submitTx(WALLET_A, '0xa1', 999);

    expect(listener).not.toHaveBeenCalledWith(true);
  });

  it('is silent after it is unsubscribed', async () => {
    const listener = jest.fn();
    const unsubscribe = await bindHasPendingTxListener(WALLET_A, listener);
    unsubscribe();
    submitTx(WALLET_A, '0xa1');

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
