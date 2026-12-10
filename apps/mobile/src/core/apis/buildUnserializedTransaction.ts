import { omit } from 'lodash';
import { Common, Hardfork } from '@ethereumjs/common';
import { TransactionFactory } from '@ethereumjs/tx';

// Only a serializable payload is needed for the l1 fee oracles: the tx is never
// signed or broadcast, so 7702 authorizations get fixed-size placeholder
// signatures to keep the serialized size close to the real one.
const EIP7702_PLACEHOLDER_R = `0x${'11'.repeat(32)}`;
const EIP7702_PLACEHOLDER_S = `0x${'22'.repeat(32)}`;

type TxMeta = {
  txParams: Record<string, any>;
  /** Fallback when txParams carries no chainId, e.g. the chain being estimated. */
  chainId?: number | string;
};

const toHex = (value: unknown) => {
  if (typeof value === 'number' || typeof value === 'bigint') {
    return `0x${value.toString(16)}`;
  }
  return value;
};

const isFeeMarketType = (type: unknown) => {
  const n = Number(type);
  return n === 2 || n === 4;
};

function buildAuthorizationList(authorizationList: unknown) {
  if (!Array.isArray(authorizationList)) {
    return authorizationList;
  }
  return authorizationList.map(item => {
    if (!Array.isArray(item)) {
      return item;
    }
    // Pre-sign authorizations (e.g. the 7702 revoke flow) are
    // `[chainId, address, nonce]` tuples without a signature yet.
    const [chainId, address, nonce] = item;
    return {
      chainId: toHex(chainId),
      address,
      nonce: toHex(nonce),
      yParity: '0x',
      r: EIP7702_PLACEHOLDER_R,
      s: EIP7702_PLACEHOLDER_S,
    };
  });
}

function buildTxParams(txMeta: TxMeta) {
  const { txParams } = txMeta;
  const params: Record<string, any> = {
    ...omit(txParams, 'gas'),
    gasLimit: txParams.gas || txParams.gasLimit,
  };

  // The signing page keeps a dapp's `type: 2` but only tracks `gasPrice`;
  // carry it into the 1559 fee fields so the payload is not undersized.
  if (
    isFeeMarketType(params.type) &&
    params.maxFeePerGas === undefined &&
    params.gasPrice !== undefined
  ) {
    params.maxFeePerGas = params.gasPrice;
    params.maxPriorityFeePerGas =
      params.maxPriorityFeePerGas ?? params.gasPrice;
    delete params.gasPrice;
  }

  if ('authorizationList' in params) {
    params.authorizationList = buildAuthorizationList(params.authorizationList);
  }

  return params;
}

function buildTransactionCommon(txMeta: TxMeta) {
  const rawChainId = txMeta.txParams?.chainId ?? txMeta.chainId;
  const chainId = Number(rawChainId);

  // A NaN chainId used to reach `BigInt()` inside @ethereumjs and throw
  // `RangeError: number is not integral` for every typed tx.
  if (!Number.isInteger(chainId) || chainId <= 0) {
    throw new Error(
      `buildUnserializedTransaction requires a valid chainId, got ${String(
        rawChainId,
      )}`,
    );
  }

  // Prague + 7702 keeps legacy txs serializing byte-for-byte as before while
  // also accepting 2930/1559/7702 typed txs.
  return Common.custom(
    { chainId },
    { hardfork: Hardfork.Prague, eips: [7702] },
  );
}

export default function buildUnserializedTransaction(txMeta: TxMeta) {
  const txParams = buildTxParams(txMeta);
  const common = buildTransactionCommon(txMeta);
  return TransactionFactory.fromTxData(txParams, { common });
}
