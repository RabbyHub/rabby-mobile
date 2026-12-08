export const SWAP_LOW_SLIPPAGE_THRESHOLD = 0.1;
export const SWAP_VOLATILE_PAIR_LOW_SLIPPAGE_THRESHOLD = 0.5;

/** Swap 低滑点提示阈值(%)：非稳定币对上手动设置的滑点使用更高的阈值。 */
export const getSwapLowSlippageThreshold = ({
  isStableCoin,
  isManualSlippage,
}: {
  isStableCoin: boolean;
  isManualSlippage: boolean;
}) =>
  isManualSlippage && !isStableCoin
    ? SWAP_VOLATILE_PAIR_LOW_SLIPPAGE_THRESHOLD
    : SWAP_LOW_SLIPPAGE_THRESHOLD;
