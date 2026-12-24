import BigNumber from 'bignumber.js';
import { t } from 'i18next';
import { decodeFunctionResult, encodeFunctionData } from 'viem';
import { Abis as TempoAbis, Addresses as TempoAddresses } from 'viem/tempo';

import type { Account } from '@/types/account';
import type { PreExecScope } from '@/utils/preExecScope';
import { findChain } from '@/utils/chain';
import { isTempoChain } from '@/utils/tempoChain';
import { requestReadOnlyETHRpc } from './readOnlyRpc';
import { getNextLocalNonce } from './scopedNonce';

export const getRecommendNonce = async ({
  from,
  chainId,
  account,
  nonceKey,
  scope,
}: {
  from: string;
  chainId: number;
  account: Account | null;
  nonceKey?: string | number | bigint;
  /**
   * The feature sending the tx: the nonce follows all of that feature's own
   * local txs. Leave it out for dapp txs, which only follow completed and
   * recent pending ones.
   */
  scope?: PreExecScope | null;
}) => {
  const chain = findChain({
    id: chainId,
  });
  if (!chain) {
    throw new Error(t('background.error.invalidChainId'));
  }
  const normalizedNonceKey = (() => {
    if (!isTempoChain(chain.serverId)) {
      return undefined;
    }
    if (typeof nonceKey === 'undefined' || nonceKey === null) {
      return undefined;
    }
    if (typeof nonceKey === 'bigint') {
      return nonceKey > 0n ? nonceKey : undefined;
    }
    if (typeof nonceKey === 'number') {
      if (!Number.isFinite(nonceKey) || nonceKey <= 0) {
        return undefined;
      }
      return BigInt(Math.trunc(nonceKey));
    }
    if (typeof nonceKey === 'string') {
      const trimmed = nonceKey.trim();
      if (!trimmed || trimmed === '0x' || trimmed === '0X') {
        return undefined;
      }
      const value = BigInt(trimmed);
      return value > 0n ? value : undefined;
    }
    return undefined;
  })();

  if (typeof normalizedNonceKey !== 'undefined') {
    const data = encodeFunctionData({
      abi: TempoAbis.nonce,
      functionName: 'getNonce',
      args: [from as `0x${string}`, normalizedNonceKey],
    });
    const result = await requestReadOnlyETHRpc<string>(
      {
        method: 'eth_call',
        params: [
          {
            to: TempoAddresses.nonceManager,
            data,
          },
          'latest',
        ],
      },
      chain.serverId,
      account,
    );
    const onChainNonce = decodeFunctionResult({
      abi: TempoAbis.nonce,
      functionName: 'getNonce',
      data: result as `0x${string}`,
    }) as bigint;
    return `0x${onChainNonce.toString(16)}`;
  }

  const onChainNonce = await requestReadOnlyETHRpc(
    {
      method: 'eth_getTransactionCount',
      params: [from, 'latest'],
    },
    chain.serverId,
    account,
  );
  const nonce = await getNextLocalNonce({
    address: from,
    chainId,
    chainNonce: new BigNumber(onChainNonce).toNumber(),
    scope,
  });
  return `0x${nonce.toString(16)}`;
};
