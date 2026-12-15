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
