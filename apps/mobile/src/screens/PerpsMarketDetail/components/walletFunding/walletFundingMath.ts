import {
  ARB_USDC_TOKEN_ID,
  ARB_USDC_TOKEN_ITEM,
  ARB_USDC_TOKEN_SERVER_CHAIN,
  HYPE_USDC_TOKEN_ID,
  HYPE_USDC_TOKEN_SERVER_CHAIN,
} from '@/constant/perps';
import type { ITokenItem } from '@/store/tokens';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { PerpBridgeQuote } from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';

export const WALLET_DEPOSIT_MIN_USD = 5;
export const WALLET_DEPOSIT_ACTIVATION_FEE_USD = 1;
export const WALLET_DEPOSIT_SLIPPAGE_ESTIMATE_RATIO = 0.01;

/**
 * Resolves the actual USD amount to deposit from the wallet.
 * All wallet-funded deposits enforce a $5 floor (matching Hyperliquid's
 * Bridge2 minimum and existing Perps deposit flow), so when a user enters
 * a smaller margin (e.g. $3), we deposit $5 and open with $3, leaving the
 * remainder in their Perps balance.
 */
export const resolveWalletDepositUsd = (
  marginUsd: number,
  options?: {
    token?: Pick<ITokenItem, 'chain' | 'id' | 'amount' | 'price'> | null;
    isNewAccount?: boolean;
  },
) => {
  if (!marginUsd || marginUsd <= 0) {
    return 0;
  }
  const token = options?.token;
  if (!token || isPerpsDirectDepositToken(token)) {
    return Math.max(marginUsd, WALLET_DEPOSIT_MIN_USD);
  }
  const rawWalletUsd = getPerpsWalletTokenUsdValue(token);
  const requiredBeforeSlippage = new BigNumber(marginUsd).plus(
    options?.isNewAccount ? WALLET_DEPOSIT_ACTIVATION_FEE_USD : 0,
  );
  const grossedUpUsd = requiredBeforeSlippage
    .div(1 - WALLET_DEPOSIT_SLIPPAGE_ESTIMATE_RATIO)
    .decimalPlaces(2, BigNumber.ROUND_UP)
    .toNumber();
  const targetDepositUsd = Math.max(grossedUpUsd, WALLET_DEPOSIT_MIN_USD);
  if (rawWalletUsd > 0) {
    return Math.min(targetDepositUsd, rawWalletUsd);
  }
  return targetDepositUsd;
};

export const resolveWalletOrderMarginUsd = ({
  marginUsd,
  estimatedReceiveUsd,
}: {
  marginUsd: number;
  estimatedReceiveUsd: number;
}) => {
  if (!marginUsd || marginUsd <= 0 || estimatedReceiveUsd <= 0) {
    return 0;
  }
  return Math.min(marginUsd, estimatedReceiveUsd);
};

export const validateWalletFundingMargin = ({
  marginUsd,
  rawWalletUsd,
  availableWalletUsd,
}: {
  marginUsd: number;
  rawWalletUsd: number;
  availableWalletUsd: number;
}): 'minimum_deposit' | 'insufficient_balance' | null => {
  if (rawWalletUsd < WALLET_DEPOSIT_MIN_USD) {
    return 'minimum_deposit';
  }
  const depositUsd = resolveWalletDepositUsd(marginUsd);
  if (marginUsd > availableWalletUsd || depositUsd > rawWalletUsd) {
    return 'insufficient_balance';
  }
  return null;
};

export const isPerpsHypeDepositToken = (
  token?: Pick<ITokenItem, 'chain' | 'id'> | null,
) =>
  !!token &&
  token.chain === HYPE_USDC_TOKEN_SERVER_CHAIN &&
  isSameAddress(token.id, HYPE_USDC_TOKEN_ID);

export const isPerpsArbDirectDepositToken = (
  token?: Pick<ITokenItem, 'chain' | 'id'> | null,
) =>
  !!token &&
  token.chain === ARB_USDC_TOKEN_SERVER_CHAIN &&
  isSameAddress(token.id, ARB_USDC_TOKEN_ID);

export const isPerpsDirectDepositToken = (
  token?: Pick<ITokenItem, 'chain' | 'id'> | null,
) => isPerpsArbDirectDepositToken(token) || isPerpsHypeDepositToken(token);

export const getPerpsWalletTokenUsdValue = (
  token?: Pick<ITokenItem, 'chain' | 'id' | 'amount' | 'price'> | null,
) => {
  if (!token) {
    return 0;
  }
  const amount = Number(token.amount) || 0;
  if (isPerpsDirectDepositToken(token)) {
    return amount;
  }
  const price = Number(token.price) || 0;
  return amount * price;
};

/**
 * Estimates the Perps-usable Available USD value for a selected wallet token.
 * - Direct deposit tokens (Arbitrum USDC / HyperEVM USDC) have 0 slippage and
 *   no immediate $1 activation fee on deposit.
 * - Cross-chain (Relay) tokens:
 *   - Before a live quote is loaded for the selected deposit amount, reserve
 *     estimated slippage (and $1 activation fee for unactivated accounts).
 *   - Once Relay returns `bridgeQuote`, its `to_token_amount` already reflects
 *     the $1 activation fee + bridge fee + slippage, so never subtract $1 twice.
 */
export const estimateWalletAvailableBalance = ({
  token,
  isNewAccount,
}: {
  token: Pick<ITokenItem, 'chain' | 'id' | 'amount' | 'price'>;
  isNewAccount: boolean;
}) => {
  const rawUsd = getPerpsWalletTokenUsdValue(token);
  if (rawUsd <= 0) {
    return 0;
  }
  if (isPerpsDirectDepositToken(token)) {
    return new BigNumber(rawUsd)
      .decimalPlaces(2, BigNumber.ROUND_DOWN)
      .toNumber();
  }
  const afterSlippage = new BigNumber(rawUsd).times(
    1 - WALLET_DEPOSIT_SLIPPAGE_ESTIMATE_RATIO,
  );
  const afterActivation = isNewAccount
    ? afterSlippage.minus(WALLET_DEPOSIT_ACTIVATION_FEE_USD)
    : afterSlippage;
  return BigNumber.max(afterActivation, 0)
    .decimalPlaces(2, BigNumber.ROUND_DOWN)
    .toNumber();
};

export const resolveEstimatedDepositReceiveUsd = ({
  token,
  depositUsdValue,
  bridgeQuote,
  isNewAccount,
}: {
  token: Pick<ITokenItem, 'chain' | 'id' | 'amount' | 'price'>;
  depositUsdValue: number;
  bridgeQuote?: PerpBridgeQuote | null;
  isNewAccount: boolean;
}) => {
  if (depositUsdValue <= 0) {
    return 0;
  }
  if (isPerpsDirectDepositToken(token)) {
    return depositUsdValue;
  }
  if (bridgeQuote?.to_token_amount != null) {
    // Relay's to_token_amount already deducts the $1 activation fee & slippage.
    return BigNumber.max(
      new BigNumber(bridgeQuote.to_token_amount).times(
        ARB_USDC_TOKEN_ITEM.price,
      ),
      0,
    )
      .decimalPlaces(2, BigNumber.ROUND_DOWN)
      .toNumber();
  }
  const afterSlippage = new BigNumber(depositUsdValue).times(
    1 - WALLET_DEPOSIT_SLIPPAGE_ESTIMATE_RATIO,
  );
  const estimated = isNewAccount
    ? afterSlippage.minus(WALLET_DEPOSIT_ACTIVATION_FEE_USD)
    : afterSlippage;
  return BigNumber.max(estimated, 0)
    .decimalPlaces(2, BigNumber.ROUND_DOWN)
    .toNumber();
};

export const computeSettledOpenPositionSize = ({
  targetMargin,
  settledAvailable,
  leverage,
  bothFee,
  effectivePx,
  szDecimals,
}: {
  targetMargin: number;
  settledAvailable: number;
  leverage: number;
  bothFee: number;
  effectivePx: number;
  szDecimals: number;
}) => {
  if (
    !effectivePx ||
    effectivePx <= 0 ||
    !leverage ||
    leverage <= 0 ||
    settledAvailable <= 0
  ) {
    return '0';
  }
  const maxSafeMargin = BigNumber.max(
    new BigNumber(settledAvailable)
      .div(1 + bothFee * leverage + 0.001)
      .decimalPlaces(2, BigNumber.ROUND_DOWN),
    0,
  ).toNumber();
  const effectiveMargin = Math.min(targetMargin, maxSafeMargin);
  if (effectiveMargin <= 0) {
    return '0';
  }
  return new BigNumber(effectiveMargin)
    .times(leverage)
    .div(effectivePx)
    .decimalPlaces(szDecimals, BigNumber.ROUND_DOWN)
    .toFixed(szDecimals);
};
