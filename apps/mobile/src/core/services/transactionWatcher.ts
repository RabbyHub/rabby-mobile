import { findChain, findChainByEnum, findChainByID } from '@/utils/chain';
import { CHAINS_ENUM } from '@/constant/chains';
import type { Chain } from '@/types/chain';
import {
  StorageAdapaterOptions,
  StoreServiceBase,
} from '@rabby-wallet/persist-store';
import { openapi } from '../request';
import i18n from '@/utils/i18n';
import { EVENTS, eventBus } from '@/utils/events';
import interval from 'interval-promise';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { TransactionHistoryService } from './transactionHistory';
import { APP_STORE_NAMES } from '@/core/storage/storeConstant';
import { callCoreService } from './serviceRegistry';
import { groupBy, uniq } from 'lodash';

/**
 * How long a tx goes without a receipt before its nonce is looked at, and the
 * time between two looks. Every look is a request to the backend: most txs are
 * mined before the first one.
 */
const NONCE_CHECK_INTERVAL = 20 * 1000;
/**
 * How many looks in a row must find the nonce used and no receipt before the
 * lists leave the tx out, a minute at least: a node can report the nonce before
 * it can serve the receipt. Counted, not timed, because time also passes while
 * the app is suspended.
 */
const MISSING_RECEIPT_LIMIT = 4;

class Transaction {
  createdTime = 0;

  constructor(
    public nonce: string,
    public hash: string,
    public chain: CHAINS_ENUM,
    /** Earlier txs with this nonce: any of them can still be the one mined. */
    public replacedHashes: string[] = [],
  ) {
    this.createdTime = +new Date();
  }
}

interface TransactionWatcherStore {
  pendingTx: Record<string, Transaction>;
}

export class TransactionWatcherService extends StoreServiceBase<
  TransactionWatcherStore,
  APP_STORE_NAMES.transactions
> {
  timers = {};
  transactionHistoryService: TransactionHistoryService;
  private started = false;
  /** When the nonce was last looked at, by address and chain. */
  private nonceCheckedAt = new Map<string, number>();
  /** Looks that found the nonce used and no receipt, by watched id. */
  private missingReceipts = new Map<string, number>();

  constructor(
    options: StorageAdapaterOptions & {
      transactionHistoryService: TransactionHistoryService;
    },
  ) {
    super(
      APP_STORE_NAMES.transactions,
      { pendingTx: {} },
      { storageAdapter: options?.storageAdapter },
    );
    this.transactionHistoryService = options.transactionHistoryService;
    this.mutateStore(draft => {
      draft.pendingTx ||= {};
    });

    // this._populateAvailableTxs();
  }

  hasTx(id: string) {
    return !!this.store.pendingTx[id];
  }

  addTx = (
    id: string,
    { hash, chain, nonce }: { hash: string; chain: CHAINS_ENUM; nonce: string },
  ) => {
    this.missingReceipts.delete(id);
    this.mutateStore(draft => {
      const replaced = draft.pendingTx[id];
      const replacedHashes = replaced
        ? [replaced.hash, ...(replaced.replacedHashes || [])]
        : [];
      draft.pendingTx[id] = new Transaction(
        nonce,
        hash,
        chain,
        uniq(replacedHashes).filter(item => item && item !== hash),
      );
    });

    const chainItem = findChainByEnum(chain);
    if (!chainItem) {
      throw new Error(`[transactionWatcher::addTx] chain ${chain} not found`);
    }

    // const url = format(chainItem.scanLink, hash);
    // notification.create(
    //   url,
    //   i18n.t('background.transactionWatcher.submitted'),
    //   i18n.t('background.transactionWatcher.more')
    // );
  };

  /**
   * The receipt of whichever attempt is mined. `null` when the network has none
   * for any of them, `undefined` when it could not be asked.
   */
  checkStatus = async (id: string) => {
    if (!this.store.pendingTx[id]) {
      return;
    }
    const { hash, chain, replacedHashes = [] } = this.store.pendingTx[id];
    const chainItem = findChain({ enum: chain });
    if (!chainItem || !hash) {
      return;
    }

    let isMissing = true;
    for (const item of [hash, ...replacedHashes]) {
      const receipt = await this._getReceipt(chainItem, item);
      if (receipt) {
        return receipt;
      }
      isMissing = isMissing && receipt === null;
    }
    return isMissing ? null : undefined;
  };

  _getReceipt = (chain: Chain, hash: string) => {
    if (chain.isTestnet) {
      return callCoreService('customTestnetService', service =>
        service.getTransactionReceipt({
          chainId: chain.id,
          hash,
        }),
      ).catch(() => undefined);
    }

    return callCoreService('customRPCService', service =>
      service.defaultEthRPC({
        chainServerId: chain.serverId,
        method: 'eth_getTransactionReceipt',
        params: [hash],
      }),
    ).catch(() => undefined);
  };

  notify = async (id: string, txReceipt) => {
    if (!this.store.pendingTx[id]) {
      return;
    }
    const { chain, nonce } = this.store.pendingTx[id];
    const hash = txReceipt?.transactionHash || this.store.pendingTx[id].hash;

    const chainItem = findChainByEnum(chain);
    if (!chainItem) {
      throw new Error(`[transactionWatcher::notify] chain ${chain} not found`);
    }

    const url = chainItem.scanLink.replace(/_s_/, hash);
    const [address] = id.split('_');
    let gasUsed: number | undefined;

    if (txReceipt) {
      gasUsed = await this.transactionHistoryService.reloadTx({
        address,
        nonce: Number(nonce),
        chainId: chainItem.id,
      });
    }

    const title =
      txReceipt.status === '0x1'
        ? i18n.t('background.transactionWatcher.completed')
        : i18n.t('background.transactionWatcher.failed');

    const content =
      txReceipt.status === '0x1'
        ? i18n.t('background.transactionWatcher.txCompleteMoreContent', {
            chain: chainItem.name,
            nonce: Number(nonce),
          })
        : i18n.t('background.transactionWatcher.txFailedMoreContent', {
            chain: chainItem.name,
            nonce: Number(nonce),
          });

    // notification.create(url, title, content, 2);

    eventBus.emit(EVENTS.TX_COMPLETED, { address, hash, gasUsed });
  };

  // fetch pending txs status every 5s
  start = () => {
    if (this.started) {
      return;
    }
    this.started = true;
    this.roll();
  };

  roll = () => {
    interval(async () => {
      const list = Object.keys(this.store.pendingTx);

      // order by address, chain, nonce
      const idQueue = list.sort((a, b) => {
        const [aAddress, aNonceStr, aChain] = a.split('_');
        const [bAddress, bNonceStr, bChain] = b.split('_');

        const aNonce = Number(aNonceStr);
        const bNonce = Number(bNonceStr);

        if (aAddress !== bAddress) {
          return aAddress > bAddress ? 1 : -1;
        }

        if (aChain !== bChain) {
          return aChain > bChain ? 1 : -1;
        }
        return aNonce > bNonce ? 1 : -1;
      });

      return this._queryList(idQueue);
    }, 5000);
  };

  _queryList = async (ids: string[]) => {
    const missingIds: string[] = [];
    for (const id of ids) {
      try {
        const txReceipt = await this.checkStatus(id);

        if (txReceipt) {
          this.notify(id, txReceipt);
          this._removeTx(id);
        } else if (txReceipt === null) {
          missingIds.push(id);
        }
      } catch (error) {
        console.error(error);
      }
    }

    // asked after the receipts, and once for all txs of an address on a chain
    const queues = groupBy(
      missingIds.filter(id => this.hasTx(id)),
      id => {
        const [address] = id.split('_');
        return `${address.toLowerCase()}_${this.store.pendingTx[id].chain}`;
      },
    );
    for (const [key, queue] of Object.entries(queues)) {
      const lastWait = Date.now() - NONCE_CHECK_INTERVAL;
      if (
        (this.nonceCheckedAt.get(key) || 0) > lastWait ||
        queue.every(id => this.store.pendingTx[id].createdTime > lastWait)
      ) {
        continue;
      }
      this.nonceCheckedAt.set(key, Date.now());
      try {
        await this._checkUsedNonces(queue);
      } catch (error) {
        console.error(error);
      }
    }
  };

  /**
   * The fallback for txs without a receipt, all of one address and chain. Once
   * the network is past a nonce its tx waits for nothing any more, but whether
   * it was mined stays unknown: no receipt is no proof that it was not. So the
   * tx leaves the queue at once, and the lists only after a while. The record
   * is kept, and watched again from the next app start.
   */
  _checkUsedNonces = async (ids: string[]) => {
    const [address] = ids[0].split('_');
    const chain = findChain({ enum: this.store.pendingTx[ids[0]].chain });
    // a custom network has no synced history to show the tx once it is left out
    if (!chain || chain.isTestnet) {
      return;
    }
    const transactionCount = await callCoreService(
      'customRPCService',
      service =>
        service.defaultEthRPC({
          chainServerId: chain.serverId,
          method: 'eth_getTransactionCount',
          params: [address, 'latest'],
        }),
    );
    const nextNonce = transactionCount ? Number(transactionCount) : NaN;
    if (!Number.isSafeInteger(nextNonce)) {
      return;
    }
    this.transactionHistoryService.updateUsedNonces({
      address,
      chainId: chain.id,
      nextNonce,
    });

    ids.forEach(id => {
      if (!this.hasTx(id)) {
        return;
      }
      const nonce = Number(this.store.pendingTx[id].nonce);
      const [group] = this.transactionHistoryService.getPendingTxsByNonce(
        address,
        chain.id,
        nonce,
      );
      if (!group?.isNonceUsed) {
        this.missingReceipts.delete(id);
        return;
      }

      const missing = (this.missingReceipts.get(id) || 0) + 1;
      if (missing < MISSING_RECEIPT_LIMIT) {
        this.missingReceipts.set(id, missing);
        return;
      }
      this.transactionHistoryService.markOutcomeUnknown({
        address,
        chainId: chain.id,
        nonce,
      });
      this.missingReceipts.delete(id);
      this.mutateStore(draft => {
        delete draft.pendingTx[id];
      });
    });
  };

  _removeTx = (id: string) => {
    delete this.timers[id];
    this.missingReceipts.delete(id);
    const [address, nonceStr, chain] = id.split('_');
    const nonce = Number(nonceStr);
    this.mutateStore(draft => {
      Object.keys(draft.pendingTx).forEach(key => {
        if (!draft.pendingTx[key]) {
          delete draft.pendingTx[key];
          return;
        }
        const [keyAddress, keyNonceStr, keyChain] = key.split('_');
        if (
          key === id ||
          (isSameAddress(keyAddress, address) &&
            keyChain === chain &&
            Number(keyNonceStr) <= nonce)
        ) {
          delete draft.pendingTx[key];
        }
      });
    });
  };

  clearPendingTx = (address: string) => {
    this.mutateStore(draft => {
      Object.keys(draft.pendingTx).forEach(key => {
        if (!draft.pendingTx[key]) {
          delete draft.pendingTx[key];
          return;
        }
        const [keyAddress] = key.split('_');
        if (isSameAddress(address, keyAddress)) {
          delete draft.pendingTx[key];
        }
      });
    });
  };

  removeLocalPendingTx = ({
    address,
    chainId,
    nonce,
  }: {
    address: string;
    chainId?: number;
    nonce?: number;
  }) => {
    this.mutateStore(draft => {
      Object.entries(draft.pendingTx).forEach(([key, value]) => {
        const [keyAddress, , keyNonce] = key.split('_');
        const chainItem = findChainByEnum(value.chain);
        if (
          isSameAddress(address, keyAddress) &&
          (chainId == null || +chainId === chainItem?.id) &&
          (nonce == null || +keyNonce === +nonce)
        ) {
          delete draft.pendingTx[key];
        }
      });
    });
  };

  _clearBefore = (id: string) => {
    const [address, nonceStr, chain] = id.split('_');
    const nonce = Number(nonceStr);

    this.mutateStore(draft => {
      Object.keys(draft.pendingTx).forEach(key => {
        const [keyAddress, keyNonceStr, keyChain] = key.split('_');
        if (
          isSameAddress(keyAddress, address) &&
          keyChain === chain &&
          Number(keyNonceStr) <= nonce
        ) {
          delete draft.pendingTx[key];
        }
      });
    });
  };
}
