import BigNumber from 'bignumber.js';

import {
  computeChainDistribution,
  computeNftChainAssets,
  computePortfolioChainAssets,
  computeTokenChainAssets,
  recomputeSingleAddressChainInfo,
} from './singleAddressChainDistribution';

describe('singleAddressChainDistribution', () => {
  it('combines valued chains with zero-value NFT-only chains', () => {
    const nft = computeNftChainAssets([
      { id: 'first', chain: 'matic' },
      { id: 'second', chain: 'matic' },
      { id: '', chain: 'eth' },
    ]);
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
      nft: computeNftChainAssets([{ id: 'nft-1', chain: 'matic' }]),
    });

    expect(result.chainLength).toBe(3);
    expect(result.top3Chains).toEqual(['eth', 'arb', 'matic']);
  });
});
