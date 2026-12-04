const mockGetTransactionGroups = jest.fn();

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getTransactionGroups: (...args: unknown[]) =>
      mockGetTransactionGroups(...args),
  },
}));

import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';
import { getScopedLocalNextNonce } from './scopedNonce';

const group = ({
  nonce,
  source,
  origin = INTERNAL_REQUEST_ORIGIN,
  isSubmitFailed = false,
  isWithdrawed = false,
}: {
  nonce: number;
  source: string;
  origin?: string;
  isSubmitFailed?: boolean;
  isWithdrawed?: boolean;
}) => ({
  nonce,
  isSubmitFailed,
  isWithdrawed,
  originTx: { site: { origin } },
  $ctx: { ga: { source } },
});

describe('core/apis/scopedNonce', () => {
  beforeEach(() => {
    mockGetTransactionGroups.mockReset();
  });

  it('reads nothing without a feature', async () => {
    await expect(
      getScopedLocalNextNonce({ address: '0xabc', chainId: 1, scope: null }),
    ).resolves.toBeNull();
    expect(mockGetTransactionGroups).not.toHaveBeenCalled();
  });

  it("follows only the feature's own internal txs", async () => {
    mockGetTransactionGroups.mockResolvedValue([
      group({ nonce: 5, source: 'approvalAndSwap|tokenApproval' }),
      group({ nonce: 6, source: 'swap' }),
      group({ nonce: 7, source: 'sendToken' }),
      group({ nonce: 8, source: 'swap', origin: 'https://dapp.example' }),
    ]);

    await expect(
      getScopedLocalNextNonce({ address: '0xabc', chainId: 1, scope: 'swap' }),
    ).resolves.toBe(7);
    expect(mockGetTransactionGroups).toHaveBeenCalledWith({
      address: '0xabc',
      chainId: 1,
    });
  });

  it('skips txs that never went out', async () => {
    mockGetTransactionGroups.mockResolvedValue([
      group({ nonce: 3, source: 'swap' }),
      group({ nonce: 4, source: 'swap', isSubmitFailed: true }),
      group({ nonce: 5, source: 'swap', isWithdrawed: true }),
    ]);

    await expect(
      getScopedLocalNextNonce({ address: '0xabc', chainId: 1, scope: 'swap' }),
    ).resolves.toBe(4);
  });

  it('resolves null when the feature has no local tx', async () => {
    mockGetTransactionGroups.mockResolvedValue([
      group({ nonce: 9, source: 'sendToken' }),
    ]);

    await expect(
      getScopedLocalNextNonce({ address: '0xabc', chainId: 1, scope: 'swap' }),
    ).resolves.toBeNull();
  });
});
