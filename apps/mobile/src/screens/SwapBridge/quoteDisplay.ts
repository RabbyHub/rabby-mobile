import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { formatUsdValue } from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';
import BigNumber from 'bignumber.js';

export type QuoteRisk = 'price' | 'gas' | 'low' | 'high';
export type QuoteStatus = 'loading' | 'insufficient' | 'noQuote' | 'ready';

// The screens still own quote eligibility and all signing checks.
export function getQuoteStatus({
  hasAmount,
  loading,
  insufficient,
  noQuote,
  ready,
}: {
  hasAmount: boolean;
  loading: boolean;
  insufficient: boolean;
  noQuote: boolean;
  ready: boolean;
}): QuoteStatus | undefined {
  if (!hasAmount) {
    return;
  }
  if (insufficient) {
    return 'insufficient';
  }
  if (loading) {
    return 'loading';
  }
  if (noQuote) {
    return 'noQuote';
  }
  if (ready) {
    return 'ready';
  }
}

// Existing quote warnings have the same severity. Break ties in detail row order.
export function getQuoteRisk({
  showLoss,
  gasFeeTooHigh,
  isSlippageLow,
  isSlippageHigh,
}: {
  showLoss: boolean;
  gasFeeTooHigh: boolean;
  isSlippageLow: boolean;
  isSlippageHigh: boolean;
}): QuoteRisk | undefined {
  if (showLoss) {
    return 'price';
  }
  if (gasFeeTooHigh) {
    return 'gas';
  }
  if (isSlippageLow) {
    return 'low';
  }
  if (isSlippageHigh) {
    return 'high';
  }
}

export const tokenPriceImpact = (
  fromToken?: Pick<TokenItem, 'price'>,
  toToken?: Pick<TokenItem, 'price'>,
  fromAmount?: string | number,
  toAmount?: string | number,
) => {
  if (
    !fromToken ||
    !toToken ||
    fromAmount == null ||
    fromAmount === '' ||
    toAmount == null ||
    toAmount === ''
  ) {
    return;
  }

  const fromUsdBn = new BigNumber(fromAmount).times(fromToken.price || 0);
  // A quoted token without a USD price is valued at zero by the loss check.
  // Use that same value for the percentage shown on the page and in the sheet.
  const toUsdBn = new BigNumber(toAmount).times(toToken.price || 0);
  if (!fromUsdBn.isFinite() || !fromUsdBn.gt(0) || !toUsdBn.isFinite()) {
    return;
  }

  const difference = toUsdBn.minus(fromUsdBn);
  const cut = difference.div(fromUsdBn).times(100);

  return {
    showLoss: cut.lte(-5),
    lossUsd: formatUsdValue(difference.abs().toString()),
    displayDiff: cut.toFixed(2) + '%',
  };
};
