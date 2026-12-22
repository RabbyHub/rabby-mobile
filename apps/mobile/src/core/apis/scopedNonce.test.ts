const mockGetTransactionGroups = jest.fn();

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getTransactionGroups: (...args: unknown[]) =>
      mockGetTransactionGroups(...args),
  },
}));

import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';
import type { PreExecScope } from '@/utils/preExecScope';
import { getNextLocalNonce, RECENT_PENDING_TX_MS } from './scopedNonce';

const NOW = 1_800_000_000_000;
const RECENT = NOW - 8_000;
const OLD = NOW - RECENT_PENDING_TX_MS;

const group = (
  nonce: number,
  {
    source,
    origin = source ? INTERNAL_REQUEST_ORIGIN : 'https://dapp.example',
    createdAt = RECENT,
    isCompleted = false,
    isSubmitFailed = false,
    isWithdrawed = false,
  }: {
    source?: string;
    origin?: string;
    createdAt?: number;
    isCompleted?: boolean;
    isSubmitFailed?: boolean;
    isWithdrawed?: boolean;
  } = {},
) => ({
  nonce,
  isSubmitFailed,
  isWithdrawed,
  originTx: { site: { origin } },
  $ctx: { ga: { source } },
  txs: [{ createdAt, isCompleted, isSubmitFailed, isWithdrawed }],
});

const next = (
  groups: ReturnType<typeof group>[],
  scope: PreExecScope | null = null,
) => {
  mockGetTransactionGroups.mockResolvedValue(groups);
  return getNextLocalNonce({
    address: '0xabc',
    chainId: 1,
    chainNonce: 5,
    scope,
  });
};

describe('core/apis/scopedNonce', () => {
  beforeEach(() => {
    mockGetTransactionGroups.mockReset();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps the chain nonce without newer local txs', async () => {
    expect(await next([])).toBe(5);
    expect(await next([group(3), group(4, { isCompleted: true })])).toBe(5);
    expect(mockGetTransactionGroups).toHaveBeenCalledWith({
      address: '0xabc',
      chainId: 1,
    });
  });

  it('queues behind recent pending txs, whatever sent them', async () => {
    expect(await next([group(6), group(5)])).toBe(7);
    expect(await next([group(5, { source: 'sendToken' })])).toBe(6);
    expect(await next([group(5)], 'swap')).toBe(6);
    expect(await next([group(5, { source: 'sendToken' })], 'swap')).toBe(6);
  });

  it('stops counting other pending txs after 10 minutes', async () => {
    const sentAgo = (ms: number) => [group(5, { createdAt: NOW - ms })];
    expect(await next(sentAgo(10 * 60 * 1000 - 1))).toBe(6);
    expect(await next(sentAgo(10 * 60 * 1000))).toBe(5);
  });

  it('takes over the nonce of an old tx even with recent ones after it', async () => {
    expect(await next([group(5, { createdAt: OLD }), group(6)])).toBe(5);
    expect(await next([group(5), group(6, { createdAt: OLD })])).toBe(6);
  });

  it('fills a missing nonce instead of queueing behind it', async () => {
    expect(await next([group(6)])).toBe(5);
    expect(await next([group(5, { isWithdrawed: true }), group(6)])).toBe(5);
  });

  it("always follows the feature's own txs", async () => {
    const groups = [
      group(5, { createdAt: OLD }),
      group(6, { source: 'approvalAndSwap|tokenApproval', createdAt: OLD }),
      group(7),
    ];
    expect(await next(groups, 'swap')).toBe(8);
    expect(await next(groups)).toBe(5);
  });

  it('does not let a dapp tx claim a feature', async () => {
    const claimed = group(5, {
      source: 'swap',
      origin: 'https://dapp.example',
      createdAt: OLD,
    });
    expect(await next([claimed], 'swap')).toBe(5);
  });

  it('counts completed txs of any age while the RPC lags behind', async () => {
    const completed = group(6, { isCompleted: true, createdAt: OLD });
    expect(await next([completed])).toBe(7);
  });

  it('counts a nonce whose lower-gas attempt landed', async () => {
    const landed = group(5, { createdAt: OLD, isSubmitFailed: true });
    landed.txs.push({
      createdAt: OLD,
      isCompleted: true,
      isSubmitFailed: false,
      isWithdrawed: false,
    });
    expect(await next([landed])).toBe(6);
  });

  it('makes an old tx recent again after a speed-up that went out', async () => {
    const spedUp = group(5, { createdAt: OLD });
    const retry = { ...spedUp.txs[0], createdAt: RECENT };
    spedUp.txs.push({ ...retry, isSubmitFailed: true });
    expect(await next([spedUp])).toBe(5);
    spedUp.txs.push(retry);
    expect(await next([spedUp])).toBe(6);
  });

  it('ignores txs that never went out', async () => {
    expect(
      await next(
        [
          group(5, { source: 'swap', isSubmitFailed: true }),
          group(6, { source: 'swap', isWithdrawed: true }),
        ],
        'swap',
      ),
    ).toBe(5);
  });
});
