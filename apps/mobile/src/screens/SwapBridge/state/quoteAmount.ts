import BigNumber from 'bignumber.js';

export function areQuoteAmountsEqual(left: string, right: string) {
  return left === right || new BigNumber(left).eq(right);
}
