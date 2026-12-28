import BigNumber from 'bignumber.js';

import { isAppChain } from '@/screens/Home/utils/appchain';
import type { IProtocolItem } from '@/store/protocols';
import type { ITokenItem } from '@/store/tokens';
import type { ChainListItem } from '@/components2024/SelectChainWithDistribute';

import type { DisplayNftItem } from './types';

export type ChainAssetsUnit = Record<string, BigNumber>;

export type SingleAddressChainInfo = {
  token: ChainAssetsUnit;
  portfolio: ChainAssetsUnit;
  nft: ChainAssetsUnit;
  computedResult: {
    chainAssets: ChainListItem[];
    chainLength: number;
    top3Chains: string[];
  };
};

export type SingleAddressChainDomain = 'token' | 'portfolio' | 'nft';

export const makeSingleAddressChainInfo = (): SingleAddressChainInfo => ({
  token: {},
  portfolio: {},
  nft: {},
  computedResult: {
    chainAssets: [],
    chainLength: 0,
    top3Chains: [],
  },
});

export const computeTokenChainAssets = (tokens: ITokenItem[]) => {
  const chainUnit: ChainAssetsUnit = {};
  tokens.forEach(token => {
    // A chain only counts when it actually holds value. Creating an entry for
    // every token made an empty address look like it had chains (QA 1197), so
    // the chain filter stayed on screen with nothing to filter.
    if (!token.chain || !token.is_core) {
      return;
    }
    const value = new BigNumber(token.usd_value || 0);
    if (value.lte(0)) {
      return;
    }
    chainUnit[token.chain] = (chainUnit[token.chain] || new BigNumber(0)).plus(
      value,
    );
  });
  return chainUnit;
};

export const computePortfolioChainAssets = (portfolios: IProtocolItem[]) => {
  const chainUnit: ChainAssetsUnit = {};
  portfolios.forEach(portfolio => {
    if (!portfolio.chain || isAppChain(portfolio.chain)) {
      return;
    }
    chainUnit[portfolio.chain] = (
      chainUnit[portfolio.chain] || new BigNumber(0)
    ).plus(portfolio.netWorth || 0);
  });
  return chainUnit;
};

export const computeNftMapChainAssets = (
  nftsMap: Record<
    string,
    Array<Pick<DisplayNftItem, 'chain' | 'id'>> | undefined
  >,
  caredAddresses: readonly string[],
) => {
  const chainUnit: ChainAssetsUnit = {};
  caredAddresses.forEach(address => {
    const lowerAddr = address.toLowerCase();
    const nftList = nftsMap[lowerAddr] || nftsMap[address];
    if (!nftList?.length) {
      return;
    }
    nftList.forEach(nft => {
      if (nft.id && nft.chain && !chainUnit[nft.chain]) {
        chainUnit[nft.chain] = new BigNumber(0);
      }
    });
  });
  return chainUnit;
};

export const computeChainDistribution = (chainUnit: ChainAssetsUnit) => {
  const totalValue = Object.values(chainUnit).reduce(
    (sum, total) => sum.plus(total),
    new BigNumber(0),
  );
  const canDivide = totalValue.gt(0);
  const chainAssets = Object.entries(chainUnit)
    .map(([chain, total]) => ({
      chain,
      total: total.toNumber(),
      percentage: canDivide
        ? total.div(totalValue).multipliedBy(100).toNumber()
        : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    chainAssets,
    chainLength: chainAssets.length,
    top3Chains: chainAssets.slice(0, 3).map(item => item.chain),
  };
};

export const recomputeSingleAddressChainInfo = (
  info: Pick<SingleAddressChainInfo, SingleAddressChainDomain>,
) => {
  const chainUnit: ChainAssetsUnit = {};
  (['token', 'portfolio', 'nft'] as const).forEach(domain => {
    Object.entries(info[domain]).forEach(([chainId, total]) => {
      chainUnit[chainId] = (chainUnit[chainId] || new BigNumber(0)).plus(total);
    });
  });
  return computeChainDistribution(chainUnit);
};
