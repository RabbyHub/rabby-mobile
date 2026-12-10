import BigNumber from 'bignumber.js';

export const DEFAULT_NATIVE_TRANSFER_GAS_LIMIT = 21000;

type NativeTransferChain = {
  isTestnet?: boolean;
  needEstimateGas?: boolean;
};

export function needsNativeTransferGasEstimate(chain: NativeTransferChain) {
  return !!(chain.isTestnet || chain.needEstimateGas);
}

export async function estimateNativeTransferGas({
  chain,
  from,
  to,
  estimateGas,
}: {
  chain: NativeTransferChain;
  from: string;
  to: string;
  estimateGas: (tx: {
    from: string;
    to: string;
    value: string;
    gasPrice: string;
  }) => Promise<string>;
}) {
  if (!needsNativeTransferGasEstimate(chain)) {
    return DEFAULT_NATIVE_TRANSFER_GAS_LIMIT;
  }

  try {
    const result = await estimateGas({
      from,
      to,
      gasPrice: '0x0',
      // A zero-value transfer misses new-recipient costs on chains such as
      // Somnia. Probe with 1 wei so MAX can reserve gas before setting value.
      value: chain.isTestnet ? '0x1' : '0x0',
    });
    const gas = new BigNumber(result)
      .times(1.5)
      .integerValue(BigNumber.ROUND_CEIL)
      .toNumber();
    if (Number.isSafeInteger(gas) && gas > 0) {
      return gas;
    }
  } catch (error) {
    console.error(error);
  }

  // Custom networks have no known intrinsic gas cost. Leave gas unknown on
  // failure rather than reserving an Ethereum-specific fallback for MAX.
  return chain.isTestnet ? 0 : DEFAULT_NATIVE_TRANSFER_GAS_LIMIT * 1.5;
}

/**
 * Submit drops the gas limit for a recipient with code (a contract or an
 * EIP-7702 delegated EOA), letting the sign flow estimate one above 21000.
 * Returns the buffered limit MAX should reserve and submit with, or 0 when the
 * recipient has no code or the estimate is unusable.
 */
export async function estimateCodeRecipientTransferGas({
  from,
  to,
  getCode,
  estimateGas,
}: {
  from: string;
  to: string;
  getCode: (address: string) => Promise<string | null | undefined>;
  estimateGas: (tx: {
    from: string;
    to: string;
    value: string;
    gasPrice: string;
  }) => Promise<string>;
}) {
  try {
    const code = await getCode(to);
    // Same contract check as submit.
    if (!!code && (code === '0x' || code === '0x0')) {
      return 0;
    }
    const result = await estimateGas({
      from,
      to,
      gasPrice: '0x0',
      value: '0x1',
    });
    const gas = new BigNumber(result)
      .times(1.5)
      .integerValue(BigNumber.ROUND_CEIL)
      .toNumber();
    return Number.isSafeInteger(gas) && gas > 0 ? gas : 0;
  } catch (error) {
    console.error(error);
    return 0;
  }
}

export function resolveNativeTransferGasLimit({
  estimatedGas,
  needEstimateGas,
  couldSpecifyIntrinsicGas,
  isContract,
}: {
  estimatedGas?: number;
  needEstimateGas: boolean;
  couldSpecifyIntrinsicGas: boolean;
  isContract?: boolean;
}) {
  if (isContract) {
    return undefined;
  }

  if (estimatedGas && estimatedGas > 0) {
    return estimatedGas;
  }

  if (!needEstimateGas && couldSpecifyIntrinsicGas) {
    return DEFAULT_NATIVE_TRANSFER_GAS_LIMIT;
  }

  return undefined;
}
