import {
  ARB_USDC_TOKEN_ID,
  ARB_USDC_TOKEN_SERVER_CHAIN,
  HYPE_USDC_TOKEN_ID,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import {
  computeSettledOpenPositionSize,
  estimateWalletAvailableBalance,
  getPerpsWalletTokenUsdValue,
  isPerpsDirectDepositToken,
  resolveEstimatedDepositReceiveUsd,
  resolveWalletDepositUsd,
  resolveWalletOrderMarginUsd,
} from './walletFundingMath';

describe('walletFunding/walletFundingMath', () => {
  const arbUsdc = {
    chain: ARB_USDC_TOKEN_SERVER_CHAIN,
    id: ARB_USDC_TOKEN_ID,
    amount: 50.123,
    price: 0.999,
  };

  const hypeUsdc = {
    chain: HYPE_USDC_TOKEN_SERVER_CHAIN,
    id: HYPE_USDC_TOKEN_ID,
    amount: 25,
    price: 1,
  };

  const bscUsdt = {
    chain: 'bsc',
    id: '0x55d398326f99059ff775485246999027b3197955',
    amount: 86.2,
    price: 1,
  };

  it('treats Arb USDC and HyperEVM USDC as 1:1 direct deposit tokens', () => {
    expect(isPerpsDirectDepositToken(arbUsdc)).toBe(true);
    expect(isPerpsDirectDepositToken(hypeUsdc)).toBe(true);
    expect(isPerpsDirectDepositToken(bscUsdt)).toBe(false);
    expect(getPerpsWalletTokenUsdValue(arbUsdc)).toBe(50.123);
    expect(
      estimateWalletAvailableBalance({ token: arbUsdc, isNewAccount: true }),
    ).toBe(50.12);
  });

  it('estimates slippage and $1 activation fee for unactivated cross-chain accounts before quote arrives', () => {
    expect(
      estimateWalletAvailableBalance({ token: bscUsdt, isNewAccount: true }),
    ).toBe(84.33);
    expect(
      estimateWalletAvailableBalance({ token: bscUsdt, isNewAccount: false }),
    ).toBe(85.33);
  });

  it('does not double-subtract $1 when Relay bridgeQuote is already present', () => {
    const receive = resolveEstimatedDepositReceiveUsd({
      token: bscUsdt,
      depositUsdValue: 6.66,
      isNewAccount: true,
      bridgeQuote: {
        to_token_amount: 5.43,
      } as any,
    });
    expect(receive).toBe(5.43);
  });

  it('clamps settled open position size safely to settledAvailable after fee buffer', () => {
    const size = computeSettledOpenPositionSize({
      targetMargin: 10,
      settledAvailable: 8.9,
      leverage: 10,
      bothFee: 0.0008,
      effectivePx: 2000,
      szDecimals: 4,
    });
    // maxSafeMargin = floor(8.9 / (1 + 0.008 + 0.001), 2) = 8.82
    // size = floor(8.82 * 10 / 2000, 4) = 0.0441
    expect(size).toBe('0.0441');
  });

  it('deposits $5 minimum and opens with $3 margin when margin is below $5', () => {
    const depositUsd = resolveWalletDepositUsd(3);
    expect(depositUsd).toBe(5);

    const directReceive = resolveEstimatedDepositReceiveUsd({
      token: arbUsdc,
      depositUsdValue: depositUsd,
      isNewAccount: true,
    });
    expect(directReceive).toBe(5);
    expect(
      resolveWalletOrderMarginUsd({
        marginUsd: 3,
        estimatedReceiveUsd: directReceive,
      }),
    ).toBe(3);

    const crossChainNewAccountReceive = resolveEstimatedDepositReceiveUsd({
      token: bscUsdt,
      depositUsdValue: depositUsd,
      isNewAccount: true,
    });
    expect(crossChainNewAccountReceive).toBe(3.95);
    expect(
      resolveWalletOrderMarginUsd({
        marginUsd: 3,
        estimatedReceiveUsd: crossChainNewAccountReceive,
      }),
    ).toBe(3);
    expect(
      resolveWalletOrderMarginUsd({
        marginUsd: 4.5,
        estimatedReceiveUsd: crossChainNewAccountReceive,
      }),
    ).toBe(3.95);

    expect(resolveWalletDepositUsd(10)).toBe(10);
    expect(resolveWalletDepositUsd(0)).toBe(0);
  });

  it('reveals when a $10 1x direct deposit rounds below the $10 minimum notional after fee buffer', () => {
    const size = computeSettledOpenPositionSize({
      targetMargin: 10,
      settledAvailable: 10,
      leverage: 1,
      bothFee: 0.0008,
      effectivePx: 2000,
      szDecimals: 4,
    });
    expect(size).toBe('0.0049');
    expect(Number(size) * 2000).toBeLessThan(10);
  });
});
