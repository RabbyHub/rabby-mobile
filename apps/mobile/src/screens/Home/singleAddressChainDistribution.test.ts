import BigNumber from 'bignumber.js';

import {
  computeChainDistribution,
  computeNftMapChainAssets,
  computePortfolioChainAssets,
  computeTokenChainAssets,
  recomputeSingleAddressChainInfo,
} from './singleAddressChainDistribution';

const TEST_ADDRESS = '0x1111111111111111111111111111111111111111';

describe('singleAddressChainDistribution', () => {
  it('combines valued chains with zero-value NFT-only chains', () => {
    const nft = computeNftMapChainAssets(
      {
        [TEST_ADDRESS]: [
          { id: 'first', chain: 'matic' },
          { id: 'second', chain: 'matic' },
          { id: '', chain: 'eth' },
        ],
      },
      [TEST_ADDRESS],
    );
    const result = computeChainDistribution({
      eth: new BigNumber(75),
      arb: new BigNumber(25),
      ...nft,
    });

    expect(result.chainLength).toBe(3);
    expect(result.top3Chains).toEqual(['eth', 'arb', 'matic']);
    expect(result.chainAssets).toEqual([
      { chain: 'eth', total: 75, percentage: 75 },
      { chain: 'arb', total: 25, percentage: 25 },
      { chain: 'matic', total: 0, percentage: 0 },
    ]);
  });

  it('ignores non-core and zero-value token chains', () => {
    const result = computeTokenChainAssets([
      {
        chain: 'eth',
        is_core: false,
        usd_value: 12,
      } as Parameters<typeof computeTokenChainAssets>[0][number],
      {
        chain: 'arb',
        is_core: true,
        usd_value: 0,
      } as Parameters<typeof computeTokenChainAssets>[0][number],
    ]);

    expect(result).toEqual({});
  });

  it('recomputes combined chain distribution across token, portfolio, and nft domains', () => {
    const result = recomputeSingleAddressChainInfo({
      token: { eth: new BigNumber(10) },
      portfolio: computePortfolioChainAssets([
        {
          chain: 'arb',
          netWorth: 5,
        } as Parameters<typeof computePortfolioChainAssets>[0][number],
      ]),
      nft: computeNftMapChainAssets(
        {
          [TEST_ADDRESS]: [{ id: 'nft-1', chain: 'matic' }],
        },
        [TEST_ADDRESS],
      ),
    });

    expect(result.chainLength).toBe(3);
    expect(result.top3Chains).toEqual(['eth', 'arb', 'matic']);
  });

  it('computes NFT chains directly from nftsMap with case-insensitive lookup and invalid-id filtering', () => {
    const mixedAddress = '0xAbCd111111111111111111111111111111111111';
    const lowerAddress = '0x2222222222222222222222222222222222222222';
    const ignoredAddress = '0x3333333333333333333333333333333333333333';

    const result = computeNftMapChainAssets(
      {
        [mixedAddress]: [
          { id: 'nft-1', chain: 'matic' },
          { id: '', chain: 'bsc' },
          { id: 'nft-no-chain', chain: '' },
        ],
        [lowerAddress]: [{ id: 'nft-2', chain: 'op' }],
        [ignoredAddress]: [{ id: 'nft-3', chain: 'avax' }],
      },
      [mixedAddress, lowerAddress.toUpperCase()],
    );

    expect(Object.keys(result).sort()).toEqual(['matic', 'op']);
    expect(result.matic?.isEqualTo(0)).toBe(true);
    expect(result.op?.isEqualTo(0)).toBe(true);
  });
});
