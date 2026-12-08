import {
  getSwapLowSlippageThreshold,
  SWAP_LOW_SLIPPAGE_THRESHOLD,
  SWAP_VOLATILE_PAIR_LOW_SLIPPAGE_THRESHOLD,
} from './lowSlippage';

describe('getSwapLowSlippageThreshold', () => {
  it('raises the threshold for manual slippage on a volatile pair', () => {
    expect(
      getSwapLowSlippageThreshold({
        isStableCoin: false,
        isManualSlippage: true,
      }),
    ).toBe(SWAP_VOLATILE_PAIR_LOW_SLIPPAGE_THRESHOLD);
  });

  it('keeps the default threshold for stable pairs', () => {
    expect(
      getSwapLowSlippageThreshold({
        isStableCoin: true,
        isManualSlippage: true,
      }),
    ).toBe(SWAP_LOW_SLIPPAGE_THRESHOLD);
  });

  it('keeps the default threshold when slippage is not set manually', () => {
    expect(
      getSwapLowSlippageThreshold({
        isStableCoin: false,
        isManualSlippage: false,
      }),
    ).toBe(SWAP_LOW_SLIPPAGE_THRESHOLD);
  });
});
