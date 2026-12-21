import BigNumber from 'bignumber.js';
import { formatAssetUsdValue, formatUsdValue } from '@/utils/number';

const WHOLE_DOLLARS_ABOVE_USD = 50;

/**
 * For the wallet entry and the balance card: above $50 the cents are cut, not
 * rounded; exact zero shows $0, while non-zero balances under $0.01 show $0.00.
 */
export const formatMemeBalanceUsd = (usd: number) => {
  if (usd > WHOLE_DOLLARS_ABOVE_USD) {
    return `$${new BigNumber(usd)
      .integerValue(BigNumber.ROUND_DOWN)
      .toFormat(0)}`;
  }
  if (usd === 0) {
    return '$0';
  }
  return formatAssetUsdValue(usd);
};

/** +$200.32 / -$3.10; zero counts as a gain */
export const formatMemePnlUsd = (usd: number) =>
  `${usd < 0 ? '-' : '+'}${formatAssetUsdValue(Math.abs(usd))}`;

/** holding rows and the balance card show a gray $0.00 for this, whichever way it went */
export const isFlatMemePnl = (usd: number) => Math.abs(usd) < 0.01;

/** drops zero cents only, as in Figma: $100 needed, Another $65.21 needed */
export const formatUsdNoZeroCents = (usd: number) =>
  formatUsdValue(usd).replace(/\.00$/, '');
