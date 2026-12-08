import BigNumber from 'bignumber.js';
import { transactionBroadcastWatcherServiceApi } from '@/core/serviceApi/transactionBroadcastWatcher';
import {
  getTransactionHistoryTransactions,
  transactionHistoryServiceApi,
} from '@/core/serviceApi/transactionHistory';
import { transactionWatcherServiceApi } from '@/core/serviceApi/transactionWatcher';
import { groupBy } from 'lodash';
import { findChain } from '@/utils/chain';
import { requestETHRpc } from './provider';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { Account } from '@/types/account';
import { getScopedPendingTxs } from './scopedNonce';

class ApisTransactionHistory {
  removeLocalPendingTx = async ({
    address,
    nonce,
    chainId,
  }: {
    address: string;
    nonce?: number;
    chainId?: number;
  }) => {
    await Promise.all([
      transactionHistoryServiceApi.removeLocalPendingTx({
        address,
        nonce,
        chainId,
      }),
      transactionWatcherServiceApi.removeLocalPendingTx({
        address,
        nonce,
        chainId,
      }),
      transactionBroadcastWatcherServiceApi.removeLocalPendingTx({
        address,
        nonce,
        chainId,
      }),
    ]);
  };

  clearPendingTxs = async (address: string) => {
    await Promise.all([
      transactionHistoryServiceApi.clearPendingTransactions(address),
      transactionWatcherServiceApi.clearPendingTx(address),
      transactionBroadcastWatcherServiceApi.clearPendingTx(address),
    ]);
  };

  /**
   * Local pending txs a pre-exec replays before the tx being signed.
   *
   * - `null`: replay nothing (dapp txs, internal txs without a feature).
   * - `'all'`: every local pending tx (speed up / cancel).
   * - a feature: only internal pending txs of that same feature.
   *
   * Each nonce contributes only the tx expected to land (the max-gas one),
   * not every speed-up / cancel attempt sharing that nonce.
   */
  getPendingTxs = getScopedPendingTxs;

  getSkipedTxs = async (address: string, account?: Account) => {
    const { pendings: pendingList } =
      await transactionHistoryServiceApi.getList(address);
    const dict = groupBy(pendingList, item => item.chainId);

    const res: Record<
      string,
      { chainId: number; nonce: number; address: string }[]
    > = {};
    for (const [chainId, list] of Object.entries(dict)) {
      const chain = findChain({
        id: +chainId,
      });
      if (!chain) {
        continue;
      }
      const onChainNonce = await requestETHRpc(
        {
          method: 'eth_getTransactionCount',
          params: [address, 'latest'],
        },
        chain.serverId,
        account,
      );
      const localNonce =
        (await transactionHistoryServiceApi.getNonceByChain(
          address,
          +chainId,
        )) || 0;
      for (let nonce = +onChainNonce; nonce < +localNonce; nonce++) {
        if (
          !list.find(txGroup => {
            return +txGroup.nonce === nonce;
          })
        ) {
          if (res[chainId]) {
            res[chainId].push({ nonce, chainId: +chainId, address });
          } else {
            res[chainId] = [{ nonce, chainId: +chainId, address }];
          }
        }
      }
    }

    return res;
  };

  getRabbySendPendingTxs = async ({ address }: { address: string }) => {
    const { pendings } = await transactionHistoryServiceApi.getList(address);

    return pendings.filter(
      item =>
        isSameAddress(address, item.address) &&
        item.action?.actionData.send &&
        item.$ctx?.ga?.source === 'sendToken',
    );
  };

  updateBridgeGasAccountTx = async ({
    address,
    chainId,
    hash,
  }: {
    address: string;
    chainId?: number;
    hash: string;
  }) => {
    if (!chainId) {
      return;
    }
    const transactions = await getTransactionHistoryTransactions();
    const tx = transactions.find(item => {
      return (
        isSameAddress(item.address, address) &&
        item.chainId === chainId &&
        item.hash === hash
      );
    });

    if (tx) {
      await transactionHistoryServiceApi.updateTx({
        ...tx,
        isGasDeposit: true,
      });
    }
  };

  checkIsGasDepositTx = async ({
    chainId,
    hash,
  }: {
    chainId?: number;
    hash: string;
  }) => {
    if (!hash || !chainId) {
      return false;
    }

    const transactions = await getTransactionHistoryTransactions();
    return transactions.some(item => {
      return (
        item.chainId === chainId && item.hash === hash && item.isGasDeposit
      );
    });
  };
}

export const apisTransactionHistory = new ApisTransactionHistory();
