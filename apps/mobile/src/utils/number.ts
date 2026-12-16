export * from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';

import BigNumber from 'bignumber.js';
import { getDimensionsSnapshot } from '@/core/dimensions';

import {
  formatNumber,
  formatSpeicalAmount as normalizeSpeicalAmount,
  formatUsdValue,
  splitNumberByStep,
} from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';
import { coerceNumber } from './coerce';

export const truncateAmountToDecimals = (
  inputValue: string,
  tokenDecimals?: number | null,
): string => {
  if (tokenDecimals === undefined || tokenDecimals === null) {
    return inputValue;
  }

  const decimalsLimit =
    Number.isFinite(tokenDecimals) && tokenDecimals > 0
      ? Math.floor(tokenDecimals)
      : 0;
  const [whole = '', decimals] = inputValue.split('.');

  if (decimals === undefined) {
    return inputValue;
  }

  if (decimalsLimit === 0) {
    return whole;
  }

  if (decimals.length <= decimalsLimit) {
    return inputValue;
  }

  return `${whole}.${decimals.slice(0, decimalsLimit)}`;
};

export const formatTokenAmountInput = (
  inputValue: number | string,
  tokenDecimals?: number | null,
) =>
  truncateAmountToDecimals(normalizeSpeicalAmount(inputValue), tokenDecimals);

export function calcAspectRatio(
  orig?: null | { height?: number; width?: number },
  {
    maxWidth = getDimensionsSnapshot('window').width - 20,
    maxHeight,
  }: { maxWidth?: number; maxHeight?: number } = {},
) {
  const shaped = {
    height: coerceNumber(orig?.height, 100),
    width: coerceNumber(orig?.width, 100),
  };

  const aspectRatio = coerceNumber(
    maxHeight ? shaped.height / maxHeight : shaped.width / maxWidth,
    1,
  );

  return {
    aspectRatio,
    height: Math.floor(shaped.height / aspectRatio),
    width: Math.floor(shaped.width / aspectRatio),
  };
}

export function isMeaningfulNumber(input: any): input is number {
  return typeof input === 'number' && !Number.isNaN(input);
}

export const formatAssetUsdValue = (
  value: string | number,
  decimal?: number,
  formatMillion?: boolean,
) => {
  const bnValue = new BigNumber(value);
  if (bnValue.isFinite() && bnValue.abs().lt(0.01)) {
    return `$${formatNumber(0, decimal, {}, formatMillion)}`;
  }
  return formatUsdValue(value, decimal, formatMillion);
};

export const formatCompactAddressUsd = (value: string | number | BigNumber) => {
  const bnValue = BigNumber.isBigNumber(value) ? value : new BigNumber(value);
  if (bnValue.isFinite() && bnValue.abs().lt(0.01)) {
    return '$0.00';
  }
  return `$${splitNumberByStep(
    bnValue.isGreaterThan(10)
      ? bnValue.decimalPlaces(0, BigNumber.ROUND_FLOOR).toString()
      : bnValue.toFixed(2),
  )}`;
};
