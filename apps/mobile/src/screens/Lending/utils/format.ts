import BigNumber from 'bignumber.js';

import { formatAssetNetworth } from '@/utils/math';
import { formatPercent, formatUsdValueKMB } from '@/screens/TokenDetail/util';

export const ellipsisSymbol = (symbol: string) => {
  if (symbol.length <= 16) {
    return symbol;
  }

  return `${symbol.slice(0, 6)}...${symbol.slice(-6)}`;
};

export const estDaily = (netWorth: string, netApy: number) => {
  if (!netWorth || !netApy) {
    return '--';
  }
  const dailyValue = BigNumber(netWorth)
    .multipliedBy(BigNumber(netApy))
    .dividedBy(365)
    .toNumber();
  const sign = dailyValue > 0 ? '+' : dailyValue < 0 ? '-' : '';
  return `${sign}${formatAssetNetworth(Math.abs(dailyValue))}`;
};
export const formatListNetWorth = (num?: number) => {
  if (!num && num !== 0) {
    return '';
  }
  if (num > 1000) {
    return formatUsdValueKMB(num);
  }
  return formatAssetNetworth(num);
};

export const formatApy = (apy: number) => {
  if (!apy) {
    return '0%';
  }
  if (apy < 0.0001) {
    return '<0.01%';
  }
  return formatPercent(apy);
};
