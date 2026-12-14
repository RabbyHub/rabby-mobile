import BigNumber from 'bignumber.js';

export {
  getPerpsProPriceInputMaxDecimals,
  isPerpsProPriceProtocolValid,
  sanitizePerpsProDecimalEditingInput,
  sanitizePerpsProDecimalInput,
  sanitizePerpsProPriceEditingInput,
  sanitizePerpsProPriceInput,
} from '@/utils/perpsPriceProtocol';

import type { PerpsProBboStrategy } from './bbo';
import type { PerpsProScaleDistribution } from './scaleOrder';
import {
  createPerpsProAttachedTpSlDraft,
  getPerpsProAttachedTpSlCompatibilityError,
  type PerpsProAttachedTpSlDraft,
  type PerpsProAttachedTpSlModes,
} from './tpsl';

export type PerpsProTradeAmountUnit = 'base' | 'quote';
export type PerpsProTradeAmountSource = 'manual' | 'slider';
export type PerpsProSingleTradeOrderType = 'conditional' | 'limit' | 'market';
export type PerpsProTradeOrderType =
  | PerpsProSingleTradeOrderType
  | 'scale'
  | 'twap';
export type PerpsProTradeTif = 'Alo' | 'Gtc' | 'Ioc';
export type PerpsProTradeSide = 'buy' | 'sell';
export type PerpsProConditionalExecution = 'limit' | 'market';

export interface PerpsProTradeFormState {
  amount: string;
  amountUnit: PerpsProTradeAmountUnit;
  attachedTpSl: PerpsProAttachedTpSlDraft;
  bboEnabled: boolean;
  bboStrategy: PerpsProBboStrategy | null;
  conditionalExecution: PerpsProConditionalExecution;
  conditionalLimitPrice: string;
  limitPrice: string;
  orderType: PerpsProTradeOrderType;
  reduceOnly: boolean;
  tif: PerpsProTradeTif;
  triggerPrice: string;
  scaleLowerPrice: string;
  scaleUpperPrice: string;
  scaleCount: string;
  scaleDistribution: PerpsProScaleDistribution;
  twapDuration: string;
  twapRandomize: boolean;
}

export interface PerpsProResolvedTradeAmount {
  baseSize: string;
  quoteAmount: string;
}

export interface PerpsProMinimumOrderAmount {
  displayQuoteAmount: string;
  exactQuoteAmount: string;
  minimumBaseSize: string;
}

export type PerpsProReduceOnlyAvailability = {
  buyUnavailable: boolean;
  checkboxDisabled: boolean;
  hasPosition: boolean;
  sellUnavailable: boolean;
};

export type PerpsProConditionalClassification = 'sl' | 'tp';

const decimal = (value: unknown) => {
  const result = new BigNumber(
    (value as string | number | null | undefined) ?? Number.NaN,
  );
  return result.isFinite() ? result : null;
};

export const getPerpsProReduceOnlyAvailability = ({
  currentPositionSize,
  isUserDataReady,
  reduceOnly,
}: {
  currentPositionSize: string | null | undefined;
  isUserDataReady: boolean;
  reduceOnly: boolean;
}): PerpsProReduceOnlyAvailability => {
  const position = decimal(currentPositionSize);
  const hasPosition = !!position && !position.isZero();
  const canBuyToReduce =
    isUserDataReady && hasPosition && !!position?.isNegative();
  const canSellToReduce =
    isUserDataReady && hasPosition && !!position?.isPositive();

  return {
    buyUnavailable: reduceOnly && !canBuyToReduce,
    checkboxDisabled: !isUserDataReady || !hasPosition,
    hasPosition,
    sellUnavailable: reduceOnly && !canSellToReduce,
  };
};

export const resolvePerpsProTradeAmount = ({
  amount,
  amountUnit,
  price,
  szDecimals,
}: {
  amount: string;
  amountUnit: PerpsProTradeAmountUnit;
  price: string;
  szDecimals: number;
}): PerpsProResolvedTradeAmount | null => {
  const amountValue = decimal(amount);
  const priceValue = decimal(price);
  if (
    !Number.isSafeInteger(szDecimals) ||
    szDecimals < 0 ||
    !amountValue ||
    !priceValue ||
    amountValue.lte(0) ||
    priceValue.lte(0)
  ) {
    return null;
  }
  const base = (
    amountUnit === 'base' ? amountValue : amountValue.dividedBy(priceValue)
  ).decimalPlaces(szDecimals, BigNumber.ROUND_DOWN);
  if (base.lte(0)) {
    return null;
  }
  return {
    baseSize: base.toFixed(),
    quoteAmount: base.multipliedBy(priceValue).toFixed(),
  };
};

/**
 * Resolves the first protocol-valid base-size lot whose quote notional meets
 * the exchange floor. The display value is rounded up so the two-decimal hint
 * never advertises an amount that would still quantize below the floor.
 */
export const resolvePerpsProMinimumOrderAmount = ({
  minimumQuoteAmount,
  price,
  szDecimals,
}: {
  minimumQuoteAmount: string | number;
  price: string;
  szDecimals: number;
}): PerpsProMinimumOrderAmount | null => {
  const minimumQuote = decimal(minimumQuoteAmount);
  const priceValue = decimal(price);
  if (
    !Number.isSafeInteger(szDecimals) ||
    szDecimals < 0 ||
    !minimumQuote ||
    !priceValue ||
    minimumQuote.lte(0) ||
    priceValue.lte(0)
  ) {
    return null;
  }

  const minimumBaseSize = minimumQuote
    .dividedBy(priceValue)
    .decimalPlaces(szDecimals, BigNumber.ROUND_CEIL);
  if (!minimumBaseSize.gt(0)) {
    return null;
  }
  const exactQuoteAmount = minimumBaseSize.multipliedBy(priceValue);
  const displayQuoteAmount = exactQuoteAmount.gt(minimumQuote)
    ? exactQuoteAmount.decimalPlaces(2, BigNumber.ROUND_CEIL).toFixed(2)
    : minimumQuote.toFixed();

  return {
    displayQuoteAmount,
    exactQuoteAmount: exactQuoteAmount.toFixed(),
    minimumBaseSize: minimumBaseSize.toFixed(),
  };
};

export const resolvePerpsProDisplayAmount = ({
  amountUnit,
  baseAmount,
  price,
}: {
  amountUnit: PerpsProTradeAmountUnit;
  baseAmount: string;
  price: string | null;
}) => {
  const base = decimal(baseAmount);
  if (!base || base.lt(0)) {
    return null;
  }
  if (amountUnit === 'base') {
    return base.toFixed();
  }
  const quotePrice = decimal(price);
  return quotePrice?.gt(0) ? base.multipliedBy(quotePrice).toFixed() : null;
};

export const inferPerpsProConditionalClassification = ({
  isBuy,
  referencePrice,
  triggerPrice,
}: {
  isBuy: boolean;
  referencePrice: string;
  triggerPrice: string;
}): PerpsProConditionalClassification | null => {
  const reference = decimal(referencePrice);
  const trigger = decimal(triggerPrice);
  if (!reference || !trigger || reference.lte(0) || trigger.lte(0)) {
    return null;
  }
  const comparison = trigger.comparedTo(reference);
  if (comparison === 0) {
    return null;
  }
  return isBuy ? (comparison > 0 ? 'sl' : 'tp') : comparison < 0 ? 'sl' : 'tp';
};

export const getPerpsProTradeExecutionPrice = ({
  bboPrice,
  form,
  marketPrice,
}: {
  bboPrice: string | null;
  form: PerpsProTradeFormState;
  marketPrice: string;
}) => {
  if (form.orderType === 'market' || form.orderType === 'twap') {
    return marketPrice;
  }
  if (form.orderType === 'scale') {
    return null;
  }
  if (form.orderType === 'limit') {
    return form.bboEnabled ? bboPrice : form.limitPrice;
  }
  return form.conditionalExecution === 'limit'
    ? form.conditionalLimitPrice
    : marketPrice;
};

export const getPerpsProAmountInputDecimals = ({
  amountUnit,
  szDecimals,
}: {
  amountUnit: PerpsProTradeAmountUnit;
  szDecimals: number;
}) => (amountUnit === 'base' ? Math.max(0, szDecimals) : 2);

export const isPerpsProTradeCombinationSupported = (
  form: PerpsProTradeFormState,
) => {
  if (form.orderType === 'twap') {
    return !form.attachedTpSl.enabled && !form.bboEnabled;
  }
  if (form.orderType === 'scale') {
    return (
      !form.attachedTpSl.enabled &&
      !form.bboEnabled &&
      form.amountUnit === 'base'
    );
  }
  if (
    form.attachedTpSl.enabled &&
    getPerpsProAttachedTpSlCompatibilityError({
      ...form,
      orderType: form.orderType,
    })
  ) {
    return false;
  }
  if (form.orderType === 'market') {
    return true;
  }
  if (form.orderType === 'limit') {
    return !form.bboEnabled || form.tif === 'Gtc';
  }
  return !form.attachedTpSl.enabled;
};

export const createPerpsProTradeFormState = ({
  amountUnit = 'quote',
  orderType = 'market',
  tpSlModes,
}: {
  amountUnit?: PerpsProTradeAmountUnit;
  orderType?: PerpsProTradeOrderType;
  tpSlModes?: PerpsProAttachedTpSlModes;
} = {}): PerpsProTradeFormState => ({
  amount: '',
  amountUnit: orderType === 'scale' ? 'base' : amountUnit,
  attachedTpSl: createPerpsProAttachedTpSlDraft(tpSlModes),
  bboEnabled: false,
  bboStrategy: 'cp1',
  conditionalExecution: 'market',
  conditionalLimitPrice: '',
  limitPrice: '',
  orderType,
  reduceOnly: false,
  tif: 'Gtc',
  triggerPrice: '',
  scaleLowerPrice: '',
  scaleUpperPrice: '',
  scaleCount: '',
  scaleDistribution: 'flat',
  twapDuration: '',
  twapRandomize: false,
});
