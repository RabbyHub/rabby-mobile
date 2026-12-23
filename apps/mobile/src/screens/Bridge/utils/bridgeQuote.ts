import BigNumber from 'bignumber.js';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';

import type { SelectedBridgeQuote } from '../types';

export const bridgeQuoteEstimatedValueBn = (
  quote: SelectedBridgeQuote,
  receiveToken: TokenItem,
) => {
  const receiveAmount = new BigNumber(quote.to_token_amount);

  if (!receiveToken.price) {
    return receiveAmount;
  }

  return receiveAmount.times(receiveToken.price).minus(quote.gas_fee.usd_value);
};

const PER_MINUTE_TIME_COST = 20000; // $20k USD per minute time cost

/**
 * Best quote scoring formula: score = amount_usd - gas_fee_usd - time_cost_usd
 * Time cost per second = amount_usd / 20K / 60, capped at $1 USD
 * If the receive-token price is unavailable, rank by receive amount only.
 */
export const bridgeQuoteScore = (
  quote: SelectedBridgeQuote,
  receiveToken: TokenItem,
) => {
  const receiveAmount = new BigNumber(quote.to_token_amount);

  if (!receiveToken.price) {
    return receiveAmount;
  }

  const amountUsd = receiveAmount.times(receiveToken.price);
  const gasFeeUsd = new BigNumber(quote.gas_fee.usd_value);
  const timeCostUsd = BigNumber.min(
    amountUsd.div(PER_MINUTE_TIME_COST).times(quote.duration).div(60),
    1,
  );
  return amountUsd.minus(gasFeeUsd).minus(timeCostUsd);
};

export const getBridgeToTokenRawAmount = (quote: {
  to_token_raw_amount_hex_str?: string;
  to_token_raw_amount?: number;
}) =>
  quote.to_token_raw_amount_hex_str ??
  (Number.isSafeInteger(quote.to_token_raw_amount)
    ? String(quote.to_token_raw_amount)
    : undefined);

export const isSameBridgeQuote = (
  left?: SelectedBridgeQuote,
  right?: SelectedBridgeQuote,
) => {
  return (
    !!left &&
    !!right &&
    left.aggregator.id === right.aggregator.id &&
    left.bridge_id === right.bridge_id
  );
};

export const isMatchingBridgeQuoteId = (
  quoteId?: { aggregatorId: string; bridgeId: string },
  quote?: { aggregator?: { id?: string }; bridge_id?: string },
) =>
  !!quoteId &&
  !!quote &&
  quoteId.aggregatorId === quote.aggregator?.id &&
  quoteId.bridgeId === quote.bridge_id;

const EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO = 0.03;

const getTokenUsdValue = ({
  token,
  amount,
}: {
  token?: TokenItem;
  amount: string;
}) => new BigNumber(amount || 0).times(token?.price || 0);

const getBridgeQuoteToTokenUsdValue = ({
  quote,
  toToken,
}: {
  quote: SelectedBridgeQuote;
  toToken: TokenItem;
}) => new BigNumber(quote.to_token_amount || 0).times(toToken.price || 0);

/**
 * A quote may be displayed before every aggregator finished, but only when it
 * is not obviously worse than the pay USD value (guard against a wildly
 * under-quoted early row).
 */
export const canDisplayBridgeQuoteBeforeAllQuotesLoaded = ({
  quote,
  fromToken,
  toToken,
  amount,
}: {
  quote: SelectedBridgeQuote;
  fromToken?: TokenItem;
  toToken: TokenItem;
  amount: string;
}) => {
  const fromUsdValue = getTokenUsdValue({
    token: fromToken,
    amount,
  });

  if (!fromUsdValue.gt(0)) {
    return true;
  }

  return getBridgeQuoteToTokenUsdValue({ quote, toToken }).gte(
    fromUsdValue.times(EARLY_QUOTE_DISPLAY_MIN_TO_FROM_USD_RATIO),
  );
};

export const getBestBridgeQuote = (
  quotes: SelectedBridgeQuote[],
  receiveToken: TokenItem,
) => {
  return quotes.reduce<
    | {
        quote: SelectedBridgeQuote;
        score: BigNumber;
      }
    | undefined
  >((best, quote) => {
    if (quote.loading) {
      return best;
    }

    const score = bridgeQuoteScore(quote, receiveToken);
    if (!best || score.gt(best.score)) {
      return { quote, score };
    }

    return best;
  }, undefined);
};
