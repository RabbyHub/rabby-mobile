const mockGetList = jest.fn();
const mockGetNonceByChain = jest.fn();

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getList: (...args: unknown[]) => mockGetList(...args),
    getNonceByChain: (...args: unknown[]) => mockGetNonceByChain(...args),
  },
}));

jest.mock('./provider', () => ({
  requestETHRpc: jest.fn(),
}));

jest.mock('@/utils/chain', () => ({
  findChain: jest.fn(),
}));

jest.mock('@rabby-wallet/base-utils/dist/isomorphic/address', () => ({
  isSameAddress: jest.fn((a: string, b: string) => {
    return a.toLowerCase() === b.toLowerCase();
  }),
}));

import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';
import { PRE_EXEC_SCOPE } from '@/utils/preExecScope';
import { apisTransactionHistory } from './transactionHistory';

const DAPP_ORIGIN = 'https://app.uniswap.org';

// Shaped like a TransactionGroup: the fields getPendingTxs reads.
const pending = ({
  nonce,
  chainId = 1,
  origin = INTERNAL_REQUEST_ORIGIN,
  ga,
  gasPrice = `0x${nonce}`,
  isNonceUsed = false,
}: {
  nonce: number;
  chainId?: number;
  origin?: string;
  ga?: Record<string, unknown>;
  gasPrice?: string;
  isNonceUsed?: boolean;
}) => ({
  chainId,
  nonce,
  isNonceUsed,
  $ctx: ga ? { ga } : undefined,
  originTx: { site: { origin } },
  maxGasTx: {
    rawTx: {
      from: '0xfrom',
      to: `0xto${nonce}`,
      chainId,
      data: `0x${nonce}`,
      nonce: `0x${nonce}`,
      value: '0x0',
      gasPrice,
      gas: '0x5208',
    },
  },
});

const getPendingTxs = (
  scope: Parameters<typeof apisTransactionHistory.getPendingTxs>[0]['scope'],
  recommendNonce = '0x9',
) =>
  apisTransactionHistory.getPendingTxs({
    recommendNonce,
    address: '0xfrom',
    chainId: 1,
    scope,
  });

describe('apisTransactionHistory.getPendingTxs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('replays nothing without a scope, e.g. for dapp txs', async () => {
    mockGetList.mockReturnValue({ pendings: [pending({ nonce: 1 })] });

    await expect(getPendingTxs(null)).resolves.toEqual([]);
    expect(mockGetList).not.toHaveBeenCalled();
  });

  it('replays every same-chain pending tx below the nonce for speed up / cancel', async () => {
    mockGetList.mockReturnValue({
      pendings: [
        pending({ nonce: 3, ga: { source: 'sendToken' } }),
        pending({ nonce: 1, origin: DAPP_ORIGIN }),
        pending({ nonce: 2, chainId: 2 }),
        pending({ nonce: 2 }),
        pending({ nonce: 4 }),
      ],
    });

    const txs = await getPendingTxs('all', '0x4');

    expect(txs.map(tx => tx.nonce)).toEqual(['0x1', '0x2', '0x3']);
    expect(txs.every(tx => tx.chainId === 1)).toBe(true);
  });

  it('leaves out a tx whose nonce the network is past', async () => {
    mockGetList.mockReturnValue({
      pendings: [
        pending({ nonce: 1, isNonceUsed: true }),
        pending({ nonce: 2 }),
      ],
    });

    const txs = await getPendingTxs('all');

    expect(txs.map(tx => tx.nonce)).toEqual(['0x2']);
  });

  it('replays only internal pending txs of the same feature', async () => {
    mockGetList.mockReturnValue({
      pendings: [
        pending({
          nonce: 1,
          ga: { category: 'Swap', source: 'approvalAndSwap|tokenApproval' },
        }),
        pending({ nonce: 2, ga: { category: 'Send', source: 'sendToken' } }),
        pending({ nonce: 3, ga: { category: 'Swap', source: 'swap' } }),
        // A dapp cannot claim a feature through its own request `$ctx`.
        pending({ nonce: 4, origin: DAPP_ORIGIN, ga: { source: 'swap' } }),
        pending({ nonce: 5 }),
        pending({
          nonce: 6,
          ga: { preExecScope: PRE_EXEC_SCOPE.Lending },
        }),
      ],
    });

    await expect(
      getPendingTxs(PRE_EXEC_SCOPE.Swap).then(txs => txs.map(tx => tx.nonce)),
    ).resolves.toEqual(['0x1', '0x3']);
    await expect(
      getPendingTxs(PRE_EXEC_SCOPE.SendToken).then(txs =>
        txs.map(tx => tx.nonce),
      ),
    ).resolves.toEqual(['0x2']);
    await expect(
      getPendingTxs(PRE_EXEC_SCOPE.Lending).then(txs =>
        txs.map(tx => tx.nonce),
      ),
    ).resolves.toEqual(['0x6']);
  });

  it('keeps send token and send NFT apart', async () => {
    mockGetList.mockReturnValue({
      pendings: [
        pending({ nonce: 1, ga: { category: 'Send', source: 'sendToken' } }),
        pending({
          nonce: 2,
          ga: {
            category: 'Send',
            source: 'sendToken',
            preExecScope: PRE_EXEC_SCOPE.SendNFT,
          },
        }),
        pending({ nonce: 3, ga: { category: 'Send', source: 'sendNFT' } }),
      ],
    });

    await expect(
      getPendingTxs(PRE_EXEC_SCOPE.SendNFT).then(txs =>
        txs.map(tx => tx.nonce),
      ),
    ).resolves.toEqual(['0x2', '0x3']);
  });

  it('replays one tx per nonce, the one expected to land', async () => {
    const speedUp = pending({
      nonce: 1,
      ga: { source: 'swap' },
      gasPrice: '0x64',
    });
    const original = pending({ nonce: 1, gasPrice: '0x1' }).maxGasTx;
    mockGetList.mockReturnValue({
      pendings: [{ ...speedUp, txs: [original, speedUp.maxGasTx] }],
    });

    const txs = await getPendingTxs(PRE_EXEC_SCOPE.Swap);

    expect(txs).toEqual([
      expect.objectContaining({ nonce: '0x1', gasPrice: '0x64' }),
    ]);
  });
});
