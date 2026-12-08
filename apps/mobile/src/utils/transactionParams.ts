import * as Sentry from '@sentry/react-native';
import { intToHex } from '@/utils/number';
import { addHexPrefix, isHexPrefixed } from 'ethereumjs-util';
import { stringUtils } from '@rabby-wallet/base-utils';
import { normalizeAccessList } from './eip7702Unwrap';

const { isStringOrNumber } = stringUtils;

export const normalizeHex = (value: string | number) => {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`${value} is not int`);
    }
    return intToHex(Math.floor(value));
  }
  if (typeof value === 'string') {
    if (!isHexPrefixed(value)) {
      return addHexPrefix(value);
    }
    return value;
  }
  return value;
};

export const normalizeTxParams = (tx, throwOnError = false) => {
  const copy = tx;
  try {
    if ('nonce' in copy && isStringOrNumber(copy.nonce)) {
      copy.nonce = normalizeHex(copy.nonce);
    }
    if ('gas' in copy && isStringOrNumber(copy.gas)) {
      copy.gas = normalizeHex(copy.gas);
    }
    if ('gasLimit' in copy && isStringOrNumber(copy.gasLimit)) {
      copy.gas = normalizeHex(copy.gasLimit);
    }
    if ('gasPrice' in copy && isStringOrNumber(copy.gasPrice)) {
      copy.gasPrice = normalizeHex(copy.gasPrice);
    }
    if ('maxFeePerGas' in copy && isStringOrNumber(copy.maxFeePerGas)) {
      copy.maxFeePerGas = normalizeHex(copy.maxFeePerGas);
    }
    if (
      'maxPriorityFeePerGas' in copy &&
      isStringOrNumber(copy.maxPriorityFeePerGas)
    ) {
      copy.maxPriorityFeePerGas = normalizeHex(copy.maxPriorityFeePerGas);
    }
    if ('value' in copy) {
      if (!isStringOrNumber(copy.value)) {
        copy.value = '0x0';
      } else {
        copy.value = normalizeHex(copy.value);
      }
    }
    if ('data' in copy) {
      if (!tx.data.startsWith('0x')) {
        copy.data = `0x${tx.data}`;
      }
    }

    if ('authorizationList' in copy) {
      copy.authorizationList = copy.authorizationList.map(item => {
        return normalizeHex(item);
      });
    }
    if ('accessList' in copy && Array.isArray(copy.accessList)) {
      const normalized = normalizeAccessList(copy.accessList);
      if (normalized) {
        copy.accessList = normalized;
      } else {
        delete copy.accessList;
      }
    }
  } catch (e) {
    if (throwOnError) {
      throw e;
    }
    Sentry.captureException(
      new Error(`normalizeTxParams failed, ${JSON.stringify(e)}`),
    );
    console.error(`normalizeTxParams failed, ${JSON.stringify(e)}`);
  }
  return copy;
};
