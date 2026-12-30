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
  validateWalletFundingMargin,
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

  it('grosses up cross-chain deposits for activation fee and slippage so max available margin matches actual openable margin', () => {
    const bscUsdt6 = { ...bscUsdt, amount: 6 };
    const available6New = estimateWalletAvailableBalance({
      token: bscUsdt6,
      isNewAccount: true,
    });
    expect(available6New).toBe(4.94);

    // Entering full available margin ($4.94) deposits the full $6.00 so after
    // $1 activation fee + 1% slippage the user receives $4.94 margin.
    const depositMax = resolveWalletDepositUsd(available6New, {
      token: bscUsdt6,
      isNewAccount: true,
    });
    expect(depositMax).toBe(6);
    const receiveMax = resolveEstimatedDepositReceiveUsd({
      token: bscUsdt6,
      depositUsdValue: depositMax,
      isNewAccount: true,
    });
    expect(receiveMax).toBe(4.94);
    expect(
      resolveWalletOrderMarginUsd({
        marginUsd: available6New,
        estimatedReceiveUsd: receiveMax,
      }),
    ).toBe(4.94);

    // Entering $3.00 still respects the $5.00 minimum deposit floor and opens with $3.00.
    const depositSmall = resolveWalletDepositUsd(3, {
      token: bscUsdt6,
      isNewAccount: true,
    });
    expect(depositSmall).toBe(5);

    // $10 cross-chain new account: max available is $8.90, deposits $10.00, opens with $8.90.
    const bscUsdt10 = { ...bscUsdt, amount: 10 };
    const available10New = estimateWalletAvailableBalance({
      token: bscUsdt10,
      isNewAccount: true,
    });
    expect(available10New).toBe(8.9);
    expect(
      resolveWalletDepositUsd(available10New, {
        token: bscUsdt10,
        isNewAccount: true,
      }),
    ).toBe(10);

    // Direct deposit tokens remain 1:1 (no activation fee or slippage gross-up).
    expect(
      resolveWalletDepositUsd(10, {
        token: arbUsdc,
        isNewAccount: true,
      }),
    ).toBe(10);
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

  it('validates wallet funding margin against available balance instead of raw asset balance', () => {
    const crossChainToken10 = {
      chain: 'bsc',
      id: '0x55d398326f99059ff775485246999027b3197955',
      amount: 10,
      price: 1,
    };
    const raw10 = getPerpsWalletTokenUsdValue(crossChainToken10);
    const available10New = estimateWalletAvailableBalance({
      token: crossChainToken10,
      isNewAccount: true,
    });
    expect(available10New).toBe(8.9);

    // Exceeding available balance ($8.90) must fail even though it is within raw balance ($10)
    expect(
      validateWalletFundingMargin({
        marginUsd: 9.5,
        rawWalletUsd: raw10,
        availableWalletUsd: available10New,
      }),
    ).toBe('insufficient_balance');
    expect(
      validateWalletFundingMargin({
        marginUsd: 10,
        rawWalletUsd: raw10,
        availableWalletUsd: available10New,
      }),
    ).toBe('insufficient_balance');
    // Within available balance (including <$5 margin that deposits $5) succeeds
    expect(
      validateWalletFundingMargin({
        marginUsd: 8.9,
        rawWalletUsd: raw10,
        availableWalletUsd: available10New,
      }),
    ).toBeNull();
    expect(
      validateWalletFundingMargin({
        marginUsd: 3,
        rawWalletUsd: raw10,
        availableWalletUsd: available10New,
      }),
    ).toBeNull();

    // $5 cross-chain token on a new account has $3.95 available
    const crossChainToken5 = { ...crossChainToken10, amount: 5 };
    const available5New = estimateWalletAvailableBalance({
      token: crossChainToken5,
      isNewAccount: true,
    });
    expect(available5New).toBe(3.95);
    expect(
      validateWalletFundingMargin({
        marginUsd: 4,
        rawWalletUsd: 5,
        availableWalletUsd: available5New,
      }),
    ).toBe('insufficient_balance');
    expect(
      validateWalletFundingMargin({
        marginUsd: 3.95,
        rawWalletUsd: 5,
        availableWalletUsd: available5New,
      }),
    ).toBeNull();

    // Direct deposit token rounds down to 2dp for available balance
    const arbAvailable = estimateWalletAvailableBalance({
      token: arbUsdc,
      isNewAccount: true,
    });
    expect(
      validateWalletFundingMargin({
        marginUsd: 50.13,
        rawWalletUsd: getPerpsWalletTokenUsdValue(arbUsdc),
        availableWalletUsd: arbAvailable,
      }),
    ).toBe('insufficient_balance');
    expect(
      validateWalletFundingMargin({
        marginUsd: 50.12,
        rawWalletUsd: getPerpsWalletTokenUsdValue(arbUsdc),
        availableWalletUsd: arbAvailable,
      }),
    ).toBeNull();

    // Raw wallet balance below $5 minimum deposit reports minimum_deposit
    expect(
      validateWalletFundingMargin({
        marginUsd: 3,
        rawWalletUsd: 4.99,
        availableWalletUsd: 3.94,
      }),
    ).toBe('minimum_deposit');
  });
});
