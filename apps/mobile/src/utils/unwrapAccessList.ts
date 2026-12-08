import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

export type TxAccessList = { address: string; storageKeys: string[] }[];
export type WithAccessList<T> = T & { accessList?: TxAccessList };

export const ERC1967_IMPLEMENTATION_SLOT =
  '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
export const UNWRAP_RPC_TIMEOUT_MS = 3000;
const PROXY = '0x7702cb554e6bfb442cb743a7df23154544a7176c';
const WRAPPED_NATIVE: Record<string, string> = {
  eth: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2',
  base: '0x4200000000000000000000000000000000000006',
  op: '0x4200000000000000000000000000000000000006',
  bsc: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c',
};

type UnwrapTx = {
  from: string;
  to?: string;
  data?: string;
  value?: string;
  accessList?: TxAccessList;
};

function requestWithTimeout(
  request: (method: string, params: unknown[]) => Promise<string>,
  timeoutMs: number,
) {
  return (method: string, params: unknown[]): Promise<string> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`RPC ${method} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      request(method, params).then(
        value => {
          clearTimeout(timer);
          resolve(value);
        },
        err => {
          clearTimeout(timer);
          reject(err);
        },
      );
    });
}

/** Only internal direct unwraps use this preparation, before gas estimation. */
export async function prepareUnwrapAccessList<T extends UnwrapTx>(
  tx: T,
  chain: string,
  request: (method: string, params: unknown[]) => Promise<string>,
  timeoutMs = UNWRAP_RPC_TIMEOUT_MS,
): Promise<WithAccessList<T>> {
  if (
    !isSameAddress(tx.to || '', WRAPPED_NATIVE[chain] || '') ||
    !/^0x2e1a7d4d[0-9a-f]{64}$/i.test(tx.data || '') ||
    (tx.value && !/^(0x0*|0)$/i.test(tx.value))
  ) {
    return tx;
  }

  const boundedRequest = requestWithTimeout(request, timeoutMs);

  // Pin both reads to one state; do not assume every delegated account uses
  // ERC-1967 or that its implementation remains the one seen in an old quote.
  const block = await boundedRequest('eth_blockNumber', []);
  const code = await boundedRequest('eth_getCode', [tx.from, block]);
  if (code.toLowerCase() !== `0xef0100${PROXY.slice(2)}`) {
    return tx;
  }
  const word = await boundedRequest('eth_getStorageAt', [
    tx.from,
    ERC1967_IMPLEMENTATION_SLOT,
    block,
  ]);
  if (!/^0x0{24}[0-9a-f]{40}$/i.test(word)) {
    throw new Error('Invalid delegated account implementation');
  }
  const implementation = `0x${word.slice(-40)}`;
  if (/^0x0{40}$/i.test(implementation)) {
    return tx; // Uninitialized proxy: its default receiver is a different path.
  }

  const accessList = (tx.accessList || []).map(entry => ({
    address: entry.address,
    storageKeys: [...entry.storageKeys],
  }));
  for (const [address, keys] of [
    [tx.from, [ERC1967_IMPLEMENTATION_SLOT]],
    [implementation, []],
  ] as const) {
    const entry = accessList.find(item => isSameAddress(item.address, address));
    if (entry) {
      for (const key of keys) {
        if (!entry.storageKeys.some(value => value.toLowerCase() === key)) {
          entry.storageKeys.push(key);
        }
      }
    } else {
      accessList.push({ address, storageKeys: [...keys] });
    }
  }
  return { ...tx, accessList };
}

/** A device/SDK must sign the same access list that made pre-execution pass. */
export function assertSignedAccessList(
  expected: { accessList?: TxAccessList; from?: string },
  signed: {
    toJSON?: () => { accessList?: TxAccessList };
    getSenderAddress?: () => { toString(): string };
  },
) {
  if (!expected.accessList?.length) return;
  if (
    expected.from &&
    !isSameAddress(expected.from, signed?.getSenderAddress?.().toString() || '')
  ) {
    throw new Error('Signing device signed a different transaction');
  }
  const normalize = (list?: TxAccessList) =>
    (list || []).map(entry => ({
      address: entry.address.toLowerCase(),
      storageKeys: entry.storageKeys.map(key => key.toLowerCase()),
    }));
  if (
    JSON.stringify(normalize(expected.accessList)) !==
    JSON.stringify(normalize(signed?.toJSON?.().accessList))
  ) {
    throw new Error(
      'Signing device did not preserve the transaction access list',
    );
  }
}
