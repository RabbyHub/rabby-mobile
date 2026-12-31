import {
  StorageAdapaterOptions,
  StoreServiceBase,
} from '@rabby-wallet/persist-store';
import type { Draft } from 'mutative';
import {
  BridgeHistory,
  ExplainTxResponse,
  TokenItem,
  Tx,
  TxAllHistoryResult,
  TxPushType,
  TxRequest,
} from '@rabby-wallet/rabby-api/dist/types';
import { nanoid } from 'nanoid';
import { Object as ObjectType } from 'ts-toolbelt';
import {
  findMaxGasTx,
  getRpcTxReceipt,
  type TxReceiptResult,
} from '../utils/tx';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { sortBy, minBy, maxBy, uniqBy, flatten, cloneDeep, pick } from 'lodash';
import { openapi, testOpenapi } from '../request';
import { EVENTS, eventBus } from '@/utils/events';
import {
  ActionRequireData,
  ParsedActionData,
} from '@rabby-wallet/rabby-action';
import { DappInfo } from './dappService';
import { findChain } from '@/utils/chain';
import {
  getTempoNonceKey,
  hasTempoNonceKey,
  isTempoChain,
} from '@/utils/tempoChain';
import { KeyringTypeName } from '@rabby-wallet/keyring-utils';
import { APP_STORE_NAMES } from '@/core/storage/storeConstant';
// import { updateExpiredTime } from '@/databases/sync/assets'
import { customTestnetTokenToTokenItem, getTokenSymbol } from '@/utils/token';
import {
  loadTxSaveFromLocalStore,
  txDonePatchTokenAmountInDb,
} from '@/databases/sync/history';
import { updateExpiredTime } from '@/databases/sync/utils';
import {
  CUSTOM_HISTORY_ACTION,
  CUSTOM_HISTORY_TITLE_TYPE,
} from '@/types/history';
import { callCoreService } from './serviceRegistry';

export interface TransactionHistoryItem {
  address: string;
  chainId: number;
  nonce: number;

  rawTx: Tx;
  createdAt: number;
  completedAt?: number;
  hash?: string;

  gasTokenSymbol?: string;
  gasUSDValue?: number;
  gasTokenCount?: number;

  gasUsed?: number;
  // site?: ConnectedSite;
  site?: DappInfo;

  pushType?: TxPushType;
  reqId?: string;

  isPending?: boolean;
  isWithdrawed?: boolean;
  isFailed?: boolean;
  isSubmitFailed?: boolean;
  isCompleted?: boolean;
  isGasDeposit?: boolean;
  /**
   * The network is past this nonce, but no receipt was found: the tx cannot be
   * replaced any more, and whether it was mined is unknown.
   */
  isNonceUsed?: boolean;
  /**
   * Its nonce is used and no receipt has shown up for a while. The lists of
   * pending txs leave it out, the record stays: if the tx was mined, the synced
   * history has it.
   */
  isOutcomeUnknown?: boolean;

  isSynced?: boolean;

  explain?: ObjectType.Merge<
    ExplainTxResponse,
    { approvalId: string; calcSuccess: boolean }
  >;
  action?: {
    actionData: ParsedActionData;
    requiredData: ActionRequireData;
  };

  $ctx?: any;
  keyringType?: KeyringTypeName;
}

export interface TransactionSigningItem {
  rawTx: Tx;
  explain?: ObjectType.Merge<
    ExplainTxResponse,
    { approvalId: string; calcSuccess: boolean }
  >;
  action?: {
    actionData: any;
    requiredData: any;
    // actionData: ParsedActionData;
    // requiredData: ActionRequireData;
  };
  id: string;
  isSubmitted?: boolean;
}

/** Read from the tx itself, never stored with these records. */
type LeftOutFlag = Pick<TransactionHistoryItem, 'isOutcomeUnknown'>;

export interface BridgeTxHistoryItem extends LeftOutFlag {
  address: string;
  fromChainId: number;
  toChainId: number;
  fromToken: TokenItem;
  toToken: TokenItem;
  slippage: number;
  fromAmount: number;
  toAmount: number;
  dexId: string;
  status: 'pending' | 'fromSuccess' | 'fromFailed' | 'allSuccess' | 'failed';
  acceleratedHash?: string;
  hash: string;
  estimatedDuration: number; // seconds from server
  createdAt: number;
  fromTxCompleteTs?: number;
  completedAt?: number;
  actualToToken?: TokenItem; // actual token, may be not toToken
  actualToAmount?: number; // actual amount
  toTxId?: string;
  isCanceled?: boolean;
}

export interface SwapTxHistoryItem extends LeftOutFlag {
  address: string;
  chainId: number;
  fromToken: TokenItem;
  toToken: TokenItem;
  slippage: number;
  fromAmount: number;
  toAmount: number;
  dexId: string;
  status: 'pending' | 'success' | 'failed';
  hash: string;
  createdAt: number;
  completedAt?: number;
}

export interface SendTxHistoryItem extends LeftOutFlag {
  address: string;
  chainId: number;
  from: string;
  to: string;
  token: TokenItem;
  amount: number;
  status: 'pending' | 'success' | 'failed';
  hash: string;
  createdAt: number;
  completedAt?: number;
}

export interface ApproveTokenTxHistoryItem extends LeftOutFlag {
  address: string;
  chainId: number;
  amount: number;
  token: TokenItem;
  status: 'pending' | 'success' | 'failed';
  hash: string;
  createdAt: number;
  completedAt?: number;
}

export interface CustomTxItem {
  actionType: CUSTOM_HISTORY_TITLE_TYPE;
  customData?: any;
}

interface TxHistoryStore {
  transactions: TransactionHistoryItem[];
  swapTxHistory: SwapTxHistoryItem[];
  sendTxHistory: SendTxHistoryItem[];
  bridgeTxHistory: BridgeTxHistoryItem[];
  approveSwapTxHistory: ApproveTokenTxHistoryItem[];
  approveBridgeTxHistory: ApproveTokenTxHistoryItem[];
  successList: string[];
  failList: string[];
  isNeedFetchTxHistory: Record<string, boolean>;
  clearSuccessAndFailListTs: number;
  clearSuccessAndFailListTsObj: Record<string, number>;
  lendingSuccessHistoryList: string[];
  customTxItemsMap: Record<string, CustomTxItem>; // key is address-chain-txId
}

const removeFeaturePendingFromDraft = (
  draft: Draft<TxHistoryStore>,
  localItem: TransactionHistoryItem,
) => {
  draft.swapTxHistory = draft.swapTxHistory.filter(
    tx =>
      !(
        isSameAddress(localItem.address, tx.address) &&
        tx.status === 'pending' &&
        localItem.chainId === tx.chainId &&
        localItem?.hash === tx.hash
      ),
  );
  draft.sendTxHistory = draft.sendTxHistory.filter(
    tx =>
      !(
        isSameAddress(localItem.address, tx.address) &&
        tx.status === 'pending' &&
        localItem.chainId === tx.chainId &&
        localItem?.hash === tx.hash
      ),
  );
  draft.bridgeTxHistory = draft.bridgeTxHistory.filter(
    tx =>
      !(
        isSameAddress(localItem.address, tx.address) &&
        tx.status !== 'allSuccess' &&
        localItem.chainId === tx.fromChainId &&
        localItem?.hash === tx.hash
      ),
  );
};

const isGroupableNumber = (value: unknown): value is number =>
  typeof value === 'number' && !Number.isNaN(value);

/** The nonce key of a tx with a nonce sequence of its own, if it has one. */
const getNonceKey = (tx: { chainId: number; rawTx?: object }) => {
  const nonceKey = getTempoNonceKey(tx.rawTx);
  return nonceKey && isTempoChain(findChain({ id: tx.chainId })?.serverId)
    ? nonceKey
    : undefined;
};

/**
 * Only well-formed txs get an index key, so a key hit matches exactly the
 * groups the strict `isSameAddress` / `===` comparison would match.
 */
const getTxGroupKey = (tx: TransactionHistoryItem) =>
  typeof tx.address === 'string' &&
  tx.address &&
  isGroupableNumber(tx.chainId) &&
  isGroupableNumber(tx.nonce)
    ? `${tx.address.toLowerCase()}:${tx.chainId}:${tx.nonce}:${
        getNonceKey(tx) ?? ''
      }`
    : null;

const groupTxs = (txs: TransactionHistoryItem[]) => {
  const groups: TransactionGroup[] = [];
  const groupByKey = new Map<string, TransactionGroup>();
  txs.forEach(tx => {
    const key = getTxGroupKey(tx);
    const group = key
      ? groupByKey.get(key)
      : // Malformed txs keep the original strict-equality matching.
        groups.find(
          g =>
            isSameAddress(g.address, tx.address) &&
            g.nonce === tx.nonce &&
            g.chainId === tx.chainId,
        );
    if (group) {
      group.txs.push(tx);
    } else {
      const newGroup = new TransactionGroup({ txs: [tx] });
      groups.push(newGroup);
      if (key) {
        groupByKey.set(key, newGroup);
      }
    }
  });
  return groups;
};

// TODO
export class TransactionHistoryService extends StoreServiceBase<
  TxHistoryStore,
  APP_STORE_NAMES.txHistory
> {
  /**
   * @description notice, always set store.transactions by calling `_setStoreTransaction`
   */
  preferenceService?: import('../startupServices/preference').PreferenceService;

  private _signingTxList: TransactionSigningItem[] = [];
  private _txHistoryLimit = 500;

  constructor(
    options?: StorageAdapaterOptions & {
      preferenceService: import('../startupServices/preference').PreferenceService;
    },
  ) {
    super(
      APP_STORE_NAMES.txHistory,
      {
        transactions: [],
        swapTxHistory: [],
        sendTxHistory: [],
        bridgeTxHistory: [],
        approveSwapTxHistory: [],
        approveBridgeTxHistory: [],
        successList: [],
        failList: [],
        isNeedFetchTxHistory: {},
        clearSuccessAndFailListTs: new Date().getTime(),
        clearSuccessAndFailListTsObj: {},
        lendingSuccessHistoryList: [],
        customTxItemsMap: {},
      },
      {
        storageAdapter: options?.storageAdapter,
      },
    );
    this.preferenceService = options?.preferenceService;

    this.mutateStore(draft => {
      if (!Array.isArray(draft.transactions)) draft.transactions = [];
      if (!Array.isArray(draft.successList)) draft.successList = [];
      if (!Array.isArray(draft.failList)) draft.failList = [];
      if (!Array.isArray(draft.swapTxHistory)) draft.swapTxHistory = [];
      if (!Array.isArray(draft.sendTxHistory)) draft.sendTxHistory = [];
      if (!Array.isArray(draft.bridgeTxHistory)) draft.bridgeTxHistory = [];
      if (!Array.isArray(draft.approveSwapTxHistory)) {
        draft.approveSwapTxHistory = [];
      }
      if (!Array.isArray(draft.approveBridgeTxHistory)) {
        draft.approveBridgeTxHistory = [];
      }
      if (typeof draft.isNeedFetchTxHistory !== 'object') {
        draft.isNeedFetchTxHistory = {};
      }
      if (typeof draft.clearSuccessAndFailListTs !== 'number') {
        draft.clearSuccessAndFailListTs = new Date().getTime();
      }
      if (typeof draft.clearSuccessAndFailListTsObj !== 'object') {
        draft.clearSuccessAndFailListTsObj = {};
      }
      if (!Array.isArray(draft.lendingSuccessHistoryList)) {
        draft.lendingSuccessHistoryList = [];
      }
      if (typeof draft.customTxItemsMap !== 'object') {
        draft.customTxItemsMap = {};
      }
    });

    this.init();

    // this._populateAvailableTxs();
  }

  init() {
    this.setStore(draft => {
      return uniqBy(draft, item => {
        return `${item.address}_${item.nonce}_${item.chainId}_${item.hash}_${item.reqId}`;
      });
    });
  }

  setStore = (
    recipe: (
      draft: Draft<TransactionHistoryItem>[],
    ) => Draft<TransactionHistoryItem>[],
  ) => {
    this.mutateStore(draft => {
      draft.transactions = recipe(draft.transactions || []);
    });
  };

  getPendingCount(address: string) {
    return this.getTransactionGroups({
      address,
    }).filter(item => item.isPending && !item.isOutcomeUnknown).length;
  }

  getPendingTxsByNonce(address: string, chainId: number, nonce: number) {
    return this.getTransactionGroups({
      address,
      chainId,
      nonce,
    });
  }

  getStore() {
    return this.getStoreFieldSnapshot('approveSwapTxHistory');
  }

  getLendingSuccessHistoryList(address: string) {
    const list = this.store.lendingSuccessHistoryList.filter(item => {
      return item.startsWith(address.toLowerCase());
    });
    return cloneDeep(list);
  }

  setLendingSuccessHistoryList(address: string, id: string) {
    this.mutateStore(draft => {
      const item = `${address.toLowerCase()}-${id}`;
      if (!draft.lendingSuccessHistoryList.includes(item)) {
        draft.lendingSuccessHistoryList.push(item);
      }
    });
  }

  clearLendingSuccessHistoryList(address: string) {
    this.mutateStore(draft => {
      draft.lendingSuccessHistoryList = draft.lendingSuccessHistoryList.filter(
        item => {
          return !item.startsWith(address.toLowerCase());
        },
      );
    });
  }

  getSucceedCount(address?: string) {
    const normalizedAddress = address?.toLowerCase();
    return this.store.successList.filter(item =>
      normalizedAddress
        ? item.toLowerCase().startsWith(normalizedAddress)
        : true,
    ).length;
  }
  getSucceedList() {
    return [...this.store.successList];
  }

  setSucceedList(id: string) {
    this.mutateStore(draft => {
      if (!draft.successList.includes(id)) draft.successList.push(id);
    });
  }

  setFailedList(id: string) {
    this.mutateStore(draft => {
      if (!draft.failList.includes(id)) draft.failList.push(id);
    });
  }

  getFailedCount(address?: string) {
    const normalizedAddress = address?.toLowerCase();
    return this.store.failList.filter(item =>
      normalizedAddress
        ? item.toLowerCase().startsWith(normalizedAddress)
        : true,
    ).length;
  }

  getCustomTxItemMap() {
    return this.getStoreFieldSnapshot('customTxItemsMap');
  }

  setCustomTxItem(
    address: string,
    chainId: number,
    txId: string,
    item: CustomTxItem,
  ) {
    const serverId = findChain({ id: chainId })?.serverId;
    this.mutateStore(draft => {
      draft.customTxItemsMap[`${address.toLowerCase()}-${serverId}-${txId}`] =
        cloneDeep(item);
    });
  }

  getClearSuccessAndFailListTs() {
    return this.store.clearSuccessAndFailListTs;
  }

  getClearSuccessAndFailListTsObj() {
    return { ...this.store.clearSuccessAndFailListTsObj };
  }

  setNeedFetchTxHistory(address: string) {
    if (!this.store.isNeedFetchTxHistory[address]) {
      setTimeout(() => {
        this.mutateStore(draft => {
          draft.isNeedFetchTxHistory[address] = true;
        });
      }, 5000);
    }
  }

  addApproveSwapTokenTxHistory(tx: ApproveTokenTxHistoryItem) {
    this.mutateStore(draft => {
      draft.approveSwapTxHistory = [
        ...draft.approveSwapTxHistory,
        cloneDeep(tx),
      ]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 200);
    });
  }

  addApproveBridgeTokenTxHistory(tx: ApproveTokenTxHistoryItem) {
    this.mutateStore(draft => {
      draft.approveBridgeTxHistory = [
        ...draft.approveBridgeTxHistory,
        cloneDeep(tx),
      ]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 200);
    });
  }

  addSwapTxHistory(tx: SwapTxHistoryItem) {
    this.mutateStore(draft => {
      draft.swapTxHistory.push(cloneDeep(tx));
      draft.swapTxHistory = draft.swapTxHistory
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 200);
    });
  }

  addSendTxHistory(tx: SendTxHistoryItem) {
    this.mutateStore(draft => {
      draft.sendTxHistory.push(cloneDeep(tx));
      draft.sendTxHistory = draft.sendTxHistory
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 500); // need use to show send history list
    });
  }

  addBridgeTxHistory(tx: BridgeTxHistoryItem) {
    this.mutateStore(draft => {
      draft.bridgeTxHistory.push(cloneDeep(tx));
      draft.bridgeTxHistory = draft.bridgeTxHistory
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 200);
    });
  }

  getBridgeTxHistory(address: string) {
    return this.getStoreFieldSnapshot('bridgeTxHistory').filter(item =>
      isSameAddress(item.address, address),
    );
  }

  /** Whether the lists leave out the tx of this record, see `isOutcomeUnknown`. */
  private isLeftOut(
    item: Pick<SwapTxHistoryItem, 'address' | 'hash'> & {
      status: string;
    } & ({ chainId: number } | { fromChainId: number }),
  ) {
    const chainId = 'fromChainId' in item ? item.fromChainId : item.chainId;
    return (
      item.status === 'pending' &&
      this.store.transactions.some(
        tx =>
          tx.hash === item.hash &&
          tx.chainId === chainId &&
          isSameAddress(tx.address, item.address) &&
          !!tx.isPending &&
          !!tx.isOutcomeUnknown,
      )
    );
  }

  /**
   * The last tx of a feature, while it is pending. One the lists leave out does
   * not count, except for a bridge: its card asks the bridge's own history,
   * which may still know the tx, so it is returned with `isOutcomeUnknown`.
   */
  getRecentPendingTxHistory(
    address: string,
    type: 'swap' | 'send' | 'bridge' | 'approveSwap' | 'approveBridge',
  ) {
    const recentItem = this.store[`${type}TxHistory`]
      .filter(item => {
        return (
          isSameAddress(address, item.address) &&
          (type === 'bridge' || !this.isLeftOut(item))
        );
      })
      .sort((a, b) => b.createdAt - a.createdAt)[0];

    if (
      recentItem?.status === 'pending' ||
      recentItem?.status === 'fromSuccess'
    ) {
      return { ...recentItem, isOutcomeUnknown: this.isLeftOut(recentItem) };
    } else {
      return null;
    }
  }

  getRecentTxHistory(
    address: string,
    hash: string,
    chainId: number,
    type: 'swap' | 'send' | 'approveSwap' | 'approveBridge' | 'bridge',
  ) {
    const tx = this.store[`${type}TxHistory`].find(
      item =>
        isSameAddress(address, item.address) &&
        item.hash === hash &&
        ('chainId' in item ? item.chainId : item.fromChainId) === chainId,
    );
    return tx ? { ...tx, isOutcomeUnknown: this.isLeftOut(tx) } : null;
  }

  completeRecentTxHistory(
    txs: TransactionHistoryItem[],
    chainId: number,
    status: SwapTxHistoryItem['status'],
    completedTx: TransactionHistoryItem,
  ) {
    const hashArr = txs.map(item => item.hash);

    eventBus.emit(EVENTS.INNER_HISTORY_ITEM_COMPLETE, {
      hashArr,
      chainId,
    });

    this.mutateStore(draft => {
      const histories = [
        draft.swapTxHistory,
        draft.sendTxHistory,
        draft.bridgeTxHistory,
        draft.approveSwapTxHistory,
        draft.approveBridgeTxHistory,
      ];

      histories.forEach(history => {
        const item = history.find(candidate => {
          const itemChainId =
            'fromChainId' in candidate
              ? candidate.fromChainId
              : candidate.chainId;
          return itemChainId === chainId && hashArr.includes(candidate.hash);
        });
        if (!item) return;

        if ('fromChainId' in item) {
          item.isCanceled = Boolean(completedTx.action?.actionData?.cancelTx);
          item.status =
            status === 'success' && !item.isCanceled
              ? 'fromSuccess'
              : 'fromFailed';
          item.fromTxCompleteTs = Date.now();
          item.acceleratedHash = completedTx.hash || item.hash;
        } else {
          item.status = status;
          item.completedAt = Date.now();
        }
      });
    });
  }

  completeBridgeTxHistory(
    from_tx_id: string,
    chainId: number,
    status: BridgeTxHistoryItem['status'],
    bridgeTx?: BridgeHistory,
  ) {
    this.mutateStore(draft => {
      draft.bridgeTxHistory.forEach(item => {
        if (
          item.fromChainId !== chainId ||
          (item.hash !== from_tx_id && item.acceleratedHash !== from_tx_id) ||
          item.isCanceled
        ) {
          return;
        }

        item.status = status;
        item.completedAt = Date.now();
        if (bridgeTx) {
          item.actualToToken = cloneDeep(bridgeTx.to_actual_token);
          item.actualToAmount = bridgeTx.actual?.receive_token_amount;
          item.toTxId = bridgeTx.to_tx?.tx_id || item.toTxId;
        }
      });
    });
  }

  getIsNeedFetchTxHistory(address: string) {
    const res = this.store.isNeedFetchTxHistory[address];
    if (res) {
      this.mutateStore(draft => {
        draft.isNeedFetchTxHistory[address] = false;
      });
    }
    return res;
  }

  clearSuccessAndFailList(address?: string) {
    const normalizedAddress = address?.toLowerCase();
    this.mutateStore(draft => {
      if (normalizedAddress) {
        draft.successList = draft.successList.filter(
          item => !item.toLowerCase().startsWith(normalizedAddress),
        );
        draft.failList = draft.failList.filter(
          item => !item.toLowerCase().startsWith(normalizedAddress),
        );
        draft.clearSuccessAndFailListTsObj[normalizedAddress] = Date.now();
        return;
      }

      draft.successList = [];
      draft.failList = [];
      draft.clearSuccessAndFailListTs = new Date().getTime();
      Object.keys(draft.clearSuccessAndFailListTsObj).forEach(key => {
        draft.clearSuccessAndFailListTsObj[key] = Date.now();
      });
    });
  }

  clearSuccessAndFailSingleId(id: string) {
    let removedFromSuccess = false;
    this.mutateStore(draft => {
      const successIdx = draft.successList.findIndex(item => item === id);
      if (successIdx !== -1) {
        draft.successList.splice(successIdx, 1);
        removedFromSuccess = true;
        return;
      }

      const failIdx = draft.failList.findIndex(item => item === id);
      if (failIdx !== -1) draft.failList.splice(failIdx, 1);
    });
    return removedFromSuccess || undefined;
  }

  getTransactionGroups(args?: {
    address?: string;
    chainId?: number;
    nonce?: number;
  }) {
    const { address, chainId, nonce } = args || {};
    const txs: TransactionHistoryItem[] = [];

    // Filter on the read-only store snapshot and clone only matched txs, so
    // callers still get mutable copies without cloning the whole history.
    this.store.transactions.forEach(storeTx => {
      if (address != null && !isSameAddress(address, storeTx.address)) {
        return;
      }
      if (chainId != null && storeTx.chainId !== chainId) {
        return;
      }
      if (nonce != null && storeTx.nonce !== nonce) {
        return;
      }
      if (
        !findChain({
          id: storeTx.chainId,
        })
      ) {
        return;
      }
      const tx = cloneDeep(storeTx) as TransactionHistoryItem;
      txs.push(tx);
    });

    return groupTxs(txs);
  }

  /**
   * The local txs that use the account's own nonce sequence on a chain, grouped
   * by nonce, to work out the next nonce. Tempo txs with a nonce key are left
   * out tx by tx: they are stored here too, and one can share a nonce with an
   * ordinary tx.
   *
   * Runs for every signing page, so it copies only the fields the nonce depends
   * on instead of deep cloning each tx with its `explain` and `action`. `rawTx`,
   * `site` and `$ctx` are still the store's own objects: do not modify them.
   */
  getNonceGroups({ address, chainId }: { address: string; chainId: number }) {
    const chain = findChain({ id: chainId });
    if (!chain) {
      return [];
    }
    const isTempo = isTempoChain(chain.serverId);
    const txs: TransactionHistoryItem[] = [];
    this.store.transactions.forEach(storeTx => {
      if (
        storeTx.chainId !== chainId ||
        !isSameAddress(address, storeTx.address) ||
        (isTempo && hasTempoNonceKey(storeTx.rawTx))
      ) {
        return;
      }
      txs.push(
        pick(storeTx, [
          'address',
          'chainId',
          'nonce',
          'rawTx',
          'createdAt',
          'site',
          '$ctx',
          'isCompleted',
          'isSubmitFailed',
          'isWithdrawed',
        ]) as TransactionHistoryItem,
      );
    });
    return groupTxs(txs);
  }

  getSwapFailTransactions(address: string) {
    const groups = this.getTransactionGroups({
      address,
    });

    const failedGroups = groups.filter(item => {
      const swapAction =
        item.maxGasTx.action?.actionData.swap ||
        item.maxGasTx.action?.actionData.wrapToken ||
        item.maxGasTx.action?.actionData.unWrapToken;

      const isFailed =
        item.isFailed || item.isSubmitFailed || item.isWithdrawed;

      return isFailed && swapAction;
    });

    return failedGroups;
  }

  getNonceByChain(address: string, chainId: number) {
    const list = this.getTransactionGroups({
      address,
      chainId,
    });
    const maxNonceTx = maxBy(
      list.filter(item => {
        return !item.isSubmitFailed && !item.isWithdrawed;
      }),
      item => item.nonce,
    );

    const firstSigningTx = this._signingTxList.find(item => {
      return (
        item.rawTx.chainId === chainId &&
        !item.isSubmitted &&
        isSameAddress(item.rawTx.from, address)
      );
    });
    const processingTx = this._signingTxList.find(
      item =>
        item.rawTx.chainId === chainId &&
        item.isSubmitted &&
        isSameAddress(item.rawTx.from, address),
    );

    if (!maxNonceTx) {
      return null;
    }

    const maxLocalNonce = maxNonceTx.nonce;
    const firstSigningNonce =
      parseInt(firstSigningTx?.rawTx.nonce ?? '0', 0) ?? 0;
    const processingNonce = parseInt(processingTx?.rawTx.nonce ?? '0', 0) ?? 0;

    const maxLocalOrProcessingNonce = Math.max(maxLocalNonce, processingNonce);

    if (maxLocalOrProcessingNonce < firstSigningNonce) {
      return firstSigningNonce;
    }

    return maxLocalOrProcessingNonce + 1;
  }

  getList(address: string): {
    pendings: TransactionGroup[];
    completeds: TransactionGroup[];
    /** No longer pending as far as the user is concerned, see `isOutcomeUnknown`. */
    unknowns: TransactionGroup[];
  } {
    const groups = this.getTransactionGroups({
      address,
    });
    const completeds = sortBy(
      groups.filter(item => !item.isPending),
      item => -item.createdAt,
    );
    const getSequence = (item: TransactionGroup) =>
      `${item.chainId}:${item.nonceKey ?? ''}`;
    const maxCompletedNonces = completeds.reduce((res, item) => {
      const sequence = getSequence(item);
      res[sequence] = Math.max(res[sequence] ?? -1, item.nonce);
      return res;
    }, {} as Record<string, number>);

    return {
      pendings: sortBy(
        groups.filter(
          item =>
            item.isPending &&
            !item.isOutcomeUnknown &&
            item.nonce > (maxCompletedNonces[getSequence(item)] ?? -1),
        ),
        item => {
          return -item.createdAt;
        },
      ),
      completeds,
      unknowns: groups.filter(item => item.isOutcomeUnknown),
    };
  }

  getPendingsAddresses(addresses: string[]): {
    pendings: TransactionGroup[];
    pendingsLength: number;
  } {
    let pendings: TransactionGroup[] = [];

    for (let i = 0; i < addresses.length; i++) {
      const addr = addresses[i].toLowerCase();
      const groups = this.getTransactionGroups({
        address: addr,
      });

      pendings = pendings.concat(
        groups.filter(item => item.isPending && !item.isOutcomeUnknown),
      );
    }
    return {
      pendings,
      pendingsLength: pendings.length,
    };
  }

  /**
   * Whether `getPendingsAddresses` would count any tx of this address. Runs on
   * every change of the local history while it is watched, so it reads the
   * store without cloning the txs.
   */
  hasPendingTx(address: string) {
    const txs = this.store.transactions.filter(tx =>
      isSameAddress(address, tx.address),
    ) as TransactionHistoryItem[];

    return groupTxs(txs).some(
      group =>
        group.isPending &&
        !group.isOutcomeUnknown &&
        !!findChain({ id: group.chainId }),
    );
  }

  addTx(tx: TransactionHistoryItem) {
    if (
      this.store.transactions.find(
        item =>
          isSameAddress(item.address, tx.address) &&
          item.chainId === tx.chainId &&
          item.nonce === tx.nonce &&
          ((item.hash && item.hash === tx.hash) ||
            (item.reqId && item.reqId === tx.reqId)),
      )
    ) {
      return;
    }
    this.setStore(draft => {
      return [...draft, tx];
    });
    this.clearAllExpiredTxs();
  }

  addSigningTx(tx: Tx) {
    const id = nanoid();

    this._signingTxList.push({
      rawTx: tx,
      id,
    });

    return id;
  }

  getSigningTx(id: string) {
    return this._signingTxList.find(item => item.id === id);
  }

  removeSigningTx(id: string) {
    this._signingTxList = this._signingTxList.filter(item => item.id !== id);
  }

  removeAllSigningTx() {
    this._signingTxList = [];
  }

  updateSigningTx(
    id: string,
    data: {
      explain?: Partial<TransactionSigningItem['explain']>;
      rawTx?: Partial<TransactionSigningItem['rawTx']>;
      action?: {
        actionData: any;
        requiredData: any;
      };
      isSubmitted?: boolean;
    },
  ) {
    const target = this._signingTxList.find(item => item.id === id);
    if (target) {
      target.rawTx = {
        ...target.rawTx,
        ...data.rawTx,
      };
      target.explain = {
        ...target.explain,
        ...data.explain,
      } as TransactionSigningItem['explain'];
      if (data.action) {
        target.action = data.action;
      }
      target.isSubmitted = data.isSubmitted;
    }
  }

  updateTx(tx: TransactionHistoryItem) {
    this.setStore(draft => {
      const index = draft.findIndex(
        item =>
          item.chainId === tx.chainId &&
          ((item.hash && item.hash === tx.hash) ||
            (item.reqId && item.reqId === tx.reqId)),
      );
      if (index !== -1) {
        draft[index] = { ...tx };
      }
      return [...draft];
    });
  }

  removeList(address: string) {
    this.setStore(draft => {
      return draft.filter(item => {
        return !isSameAddress(item.address, address);
      });
    });
  }

  /**
   * The txs of one nonce. On Tempo a nonce key can use the same nonce as the
   * account: `hash` or `reqId` tells which one is meant, without a match it is
   * the account's.
   */
  private findNonceGroup({
    address,
    chainId,
    nonce,
    hash,
    reqId,
  }: {
    address: string;
    chainId: number;
    nonce: number;
    hash?: string;
    reqId?: string;
  }): TransactionGroup | undefined {
    const groups = this.getTransactionGroups({ address, chainId, nonce });
    return (
      groups.find(group =>
        group.txs.some(
          tx => (!!hash && tx.hash === hash) || (!!reqId && tx.reqId === reqId),
        ),
      ) || groups.find(group => !group.nonceKey)
    );
  }

  completeTx({
    address,
    chainId,
    nonce,
    hash,
    success = true,
    gasUsed,
    reqId,
  }: {
    address: string;
    chainId: number;
    nonce: number;
    hash?: string;
    reqId?: string;
    success?: boolean;
    gasUsed?: number;
  }) {
    const target = this.findNonceGroup({
      address,
      chainId,
      nonce,
      hash,
      reqId,
    });
    if (!target) {
      return;
    }

    if (success) {
      updateExpiredTime(address.toLowerCase());
    }
    const chain = findChain({
      id: Number(target.chainId),
    });
    target.txs.forEach(tx => {
      if ((tx.hash && tx.hash === hash) || (tx.reqId && tx.reqId === reqId)) {
        const nativeToken =
          tx.explain?.native_token ||
          (chain
            ? customTestnetTokenToTokenItem({
                id: chain.nativeTokenAddress,
                chainId: chain.id,
                symbol: chain.nativeTokenSymbol,
                decimals: chain.nativeTokenDecimals,
                amount: 0,
                rawAmount: '0',
              })
            : undefined);

        const hasTokenPrice = !!nativeToken;
        const gasTokenCount =
          hasTokenPrice && tx
            ? (Number(tx.rawTx.gasPrice || tx.rawTx.maxFeePerGas || 0) *
                (gasUsed || 0)) /
              1e18
            : 0;
        const gasUSDValue =
          gasTokenCount && nativeToken
            ? (nativeToken?.price || 0) * gasTokenCount
            : 0;
        const gasTokenSymbol =
          hasTokenPrice && nativeToken ? getTokenSymbol(nativeToken) : '';

        const newTx = {
          ...tx,
          isPending: false,
          isFailed: !success,
          isCompleted: true,
          gasUsed,
          gasTokenSymbol,
          gasUSDValue,
          gasTokenCount,
          completedAt: Date.now(),
        };
        this.updateTx(newTx);
        const id = tx.hash || tx.reqId;
        if (!success) {
          id && this.setFailedList(`${address.toLowerCase()}-${id}`);
        }
        if (
          target.customActionInfo?.customAction ===
            CUSTOM_HISTORY_ACTION.LENDING &&
          id &&
          success
        ) {
          this.setLendingSuccessHistoryList(address, id);
        }
        loadTxSaveFromLocalStore(newTx); // send type tx save local db
        this.setNeedFetchTxHistory(address.toLowerCase());
        txDonePatchTokenAmountInDb(newTx);
      }
    });

    if (chain) {
      // TODO $ctx
    }
    this.clearBefore({ address, chainId, nonce, nonceKey: target.nonceKey });
  }

  private applyTxReceipt(target: TransactionGroup, receipt: TxReceiptResult) {
    const lowerHash = receipt.hash?.toLowerCase();
    const completedTx = target.txs.find(
      tx => !!tx.hash && tx.hash.toLowerCase() === lowerHash,
    );
    if (!completedTx) {
      return;
    }
    const { address, chainId, nonce, txs } = target;
    const success = receipt.status === 1;

    this.completeTx({
      address,
      chainId,
      nonce,
      hash: completedTx.hash,
      success,
      reqId: completedTx.reqId,
      gasUsed: receipt.gas_used,
    });
    this.completeRecentTxHistory(
      txs,
      chainId,
      success ? 'success' : 'failed',
      completedTx,
    );
    eventBus.emit(EVENTS.RELOAD_TX, {
      addressList: [address],
    });
    return receipt.gas_used;
  }

  /**
   * Completes the local tx this receipt belongs to right away.
   *
   * For built-in flows that read the receipt themselves and send their next
   * tx right after it: the watcher completes the local tx only on its next
   * poll, and until then the next pre-exec would replay the mined tx as one
   * of its pending txs.
   */
  completeTxByReceipt({
    address,
    chainId,
    receipt,
  }: {
    address: string;
    chainId: number;
    receipt: TxReceiptResult;
  }) {
    if (receipt.code !== 0 || !receipt.hash) {
      return;
    }
    const lowerHash = receipt.hash.toLowerCase();
    const target = this.getTransactionGroups({ address, chainId }).find(group =>
      group.txs.some(tx => !!tx.hash && tx.hash.toLowerCase() === lowerHash),
    );
    if (!target || target.isCompleted) {
      return;
    }
    return this.applyTxReceipt(target, receipt);
  }

  async reloadTx(
    {
      address,
      chainId,
      nonce,
      hash,
    }: {
      address: string;
      chainId: number;
      nonce: number;
      /** Any tx of the nonce, see `findNonceGroup`. */
      hash?: string;
    },
    duration: number | boolean = 0,
  ) {
    const target = this.findNonceGroup({ address, chainId, nonce, hash });
    if (!target) {
      return;
    }
    if (target.isCompleted) {
      // A flow may have completed it from its own receipt already
      // (completeTxByReceipt): the watcher still reports the gas used.
      return target.txs.find(tx => tx.isCompleted)?.gasUsed;
    }

    const chain = findChain({
      id: chainId,
    })!;
    const { txs } = target;

    const broadcastedTxs = txs.filter(
      tx => tx && tx.hash && !tx.isSubmitFailed && !tx.isWithdrawed,
    ) as (TransactionHistoryItem & { hash: string })[];

    try {
      const results = await Promise.all(
        broadcastedTxs.map(tx => {
          if (chain.isTestnet) {
            return callCoreService('customTestnetService', service =>
              service.getTx({
                chainId: chain.id,
                hash: tx.hash!,
              }),
            );
          } else {
            // Use standard RPC to get transaction receipt
            return getRpcTxReceipt(chain.serverId, tx.hash!);
          }
        }),
      );
      const completed = results.find(result => result.code === 0);
      if (!completed) {
        if (
          duration !== false &&
          typeof duration === 'number' &&
          duration < 1000 * 15
        ) {
          // maximum retry 15 times;
          setTimeout(() => {
            this.reloadTx({ address, chainId, nonce, hash }, false);
          }, Number(duration) + 1000);
        }
        return;
      }
      return this.applyTxReceipt(target, completed);
    } catch (e) {
      if (
        duration !== false &&
        typeof duration === 'number' &&
        duration < 1000 * 15
      ) {
        // maximum retry 15 times;
        setTimeout(() => {
          this.reloadTx({ address, chainId, nonce, hash }, false);
        }, Number(duration) + 1000);
      }
    }
  }

  updateTxByTxRequest = (txRequest: TxRequest) => {
    const { chainId, from } = txRequest.signed_tx;
    const nonce = txRequest.nonce;

    const target = this.findNonceGroup({
      address: from,
      chainId,
      nonce,
      reqId: txRequest.id,
    });
    if (!target) {
      return;
    }

    const tx = target.txs.find(
      item => item.reqId && item.reqId === txRequest.id,
    );

    if (!tx) {
      return;
    }

    const isSubmitFailed =
      txRequest.push_status === 'failed' && txRequest.is_finished;

    this.updateTx({
      ...tx,
      hash: txRequest.tx_id || undefined,
      isWithdrawed:
        txRequest.is_withdraw ||
        (txRequest.is_finished && !txRequest.tx_id && !txRequest.push_status),
      isSubmitFailed: isSubmitFailed,
    });
  };

  reloadTxRequest = async ({
    address,
    chainId,
    nonce,
  }: {
    address: string;
    chainId: number;
    nonce: number;
  }) => {
    const key = `${chainId}-${nonce}`;
    const from = address.toLowerCase();
    const target = this.store.transactions[from][key];
    const chain = findChain({
      id: chainId,
    })!;
    if (!target) {
      return;
    }
    const { txs } = target;
    const unbroadcastedTxs = txs.filter(
      tx =>
        tx && tx.reqId && !tx.hash && !tx.isSubmitFailed && !tx.isWithdrawed,
    ) as (TransactionHistoryItem & { reqId: string })[];

    if (unbroadcastedTxs.length) {
      const service = chain?.isTestnet ? testOpenapi : openapi;
      await service
        .getTxRequests(unbroadcastedTxs.map(tx => tx.reqId))
        .then(res => {
          res.forEach((item, index) => {
            this.updateTxByTxRequest(item);

            eventBus.emit(EVENTS.broadcastToUI, {
              method: EVENTS.RELOAD_TX,
              params: {
                addressList: [address],
              },
            });
          });
        })
        .catch(e => console.error(e));
    }
  };
  /**
   * @description clear expired txs, keep this.txHistoryLimit 500 completed transactions
   */
  clearAllExpiredTxs() {
    const groups = this.getTransactionGroups();
    const pendingTxGroups: TransactionGroup[] = [];
    const completedTxGroups: TransactionGroup[] = [];
    groups.forEach(item => {
      if (item.isPending) {
        pendingTxGroups.push(item);
      } else {
        completedTxGroups.push(item);
      }
    });

    const list = sortBy(completedTxGroups, item => -item.createdAt);
    if (list.length <= this._txHistoryLimit) {
      return;
    }
    this.setStore(_ => {
      return [
        ...flatten(pendingTxGroups.map(item => item.txs)),
        ...flatten(list.slice(0, this._txHistoryLimit).map(item => item.txs)),
      ];
    });
  }

  /** Marks the pending txs below the next nonce the network expects. */
  updateUsedNonces({
    address,
    chainId,
    nextNonce,
  }: {
    address: string;
    chainId: number;
    nextNonce: number;
  }) {
    const isTempo = isTempoChain(findChain({ id: chainId })?.serverId);
    const isOutdated = (
      tx: Pick<
        TransactionHistoryItem,
        'address' | 'chainId' | 'nonce' | 'isPending' | 'isNonceUsed'
      > & { rawTx: object },
    ) =>
      !!tx.isPending &&
      tx.chainId === chainId &&
      isSameAddress(address, tx.address) &&
      !(isTempo && hasTempoNonceKey(tx.rawTx)) &&
      !!tx.isNonceUsed !== tx.nonce < nextNonce;
    if (!this.store.transactions.some(isOutdated)) {
      return;
    }
    this.mutateStore(draft => {
      draft.transactions.forEach(tx => {
        if (isOutdated(tx)) {
          tx.isNonceUsed = tx.nonce < nextNonce;
          tx.isOutcomeUnknown = false;
        }
      });
    });
    eventBus.emit(EVENTS.RELOAD_TX, {
      addressList: [address],
    });
  }

  /** Takes a tx with a used nonce out of the lists, see `isOutcomeUnknown`. */
  markOutcomeUnknown({
    address,
    chainId,
    nonce,
  }: {
    address: string;
    chainId: number;
    nonce: number;
  }) {
    this.mutateStore(draft => {
      draft.transactions.forEach(tx => {
        if (
          tx.isPending &&
          tx.isNonceUsed &&
          tx.chainId === chainId &&
          tx.nonce === nonce &&
          isSameAddress(address, tx.address)
        ) {
          tx.isOutcomeUnknown = true;
        }
      });
    });
    // if it was mined after all, the synced history takes over from here
    this.setNeedFetchTxHistory(address.toLowerCase());
    eventBus.emit(EVENTS.RELOAD_TX, {
      addressList: [address],
    });
  }

  /** Drops the pending txs below a completed one of the same sequence. */
  clearBefore({
    address,
    chainId,
    nonce,
    nonceKey,
  }: {
    address: string;
    chainId: number;
    nonce: number;
    nonceKey?: string;
  }) {
    this.mutateStore(draft => {
      draft.transactions = draft.transactions.filter(item => {
        const needClear =
          isSameAddress(address, item.address) &&
          item.chainId === chainId &&
          item.nonce < nonce &&
          item.isPending &&
          getNonceKey(item) === nonceKey;
        if (needClear) {
          removeFeaturePendingFromDraft(draft, cloneDeep(item));
        }
        return !needClear;
      });
    });
  }

  clearPendingTransactions(address: string) {
    this.mutateStore(draft => {
      draft.transactions = draft.transactions.filter(item => {
        if (!isSameAddress(address, item.address)) {
          return true;
        }
        return !item.isPending;
      });
      draft.swapTxHistory = draft.swapTxHistory.filter(
        item =>
          !(isSameAddress(address, item.address) && item.status === 'pending'),
      );
      draft.sendTxHistory = draft.sendTxHistory.filter(
        item =>
          !(isSameAddress(address, item.address) && item.status === 'pending'),
      );
      draft.bridgeTxHistory = draft.bridgeTxHistory.filter(
        item =>
          !(
            isSameAddress(address, item.address) && item.status !== 'allSuccess'
          ),
      );
    });
  }

  removeFeatPendingByLocal(localItem: TransactionHistoryItem) {
    this.mutateStore(draft => {
      removeFeaturePendingFromDraft(draft, localItem);
    });
  }

  removeLocalPendingTx({
    address,
    chainId,
    nonce,
  }: {
    address: string;
    chainId?: number;
    nonce?: number;
  }) {
    const groups = this.getTransactionGroups({
      address,
      chainId,
      nonce,
    }).filter(item => item.isPending);
    if (!groups.length) {
      return;
    }
    this.mutateStore(draft => {
      groups.forEach(item => {
        if (item.originTx) {
          removeFeaturePendingFromDraft(draft, item.originTx);
        }
      });
      draft.transactions = draft.transactions.filter(item => {
        return !groups.find(txGroup => {
          return (
            isSameAddress(txGroup.address, item.address) &&
            txGroup.nonce === item.nonce &&
            txGroup.chainId === item.chainId &&
            txGroup.nonceKey === getNonceKey(item)
          );
        });
      });
    });
  }
}

export class TransactionGroup {
  txs: TransactionHistoryItem[];

  constructor({ txs }: { txs: TransactionHistoryItem[] }) {
    this.txs = txs;
  }

  get $ctx() {
    return this.maxGasTx.$ctx || this.txs[0].$ctx;
  }

  get action() {
    return this.txs[0].action;
  }

  get address() {
    return this.txs[0].address;
  }
  get nonce() {
    return this.txs[0].nonce;
  }
  get chainId() {
    return this.txs[0].chainId;
  }
  /** Set when the nonce belongs to a Tempo nonce key, not to the account. */
  get nonceKey() {
    return getNonceKey(this.txs[0]);
  }

  /**
   * The attempt that stands for the nonce: the mined one, or else the one
   * expected to land. A speed up or cancel can lose to the tx it replaces.
   */
  get maxGasTx() {
    return this.txs.find(tx => tx.isCompleted) || findMaxGasTx(this.txs);
  }

  get originTx() {
    return minBy(this.txs, 'createdAt');
  }

  get isPending() {
    return !!this.maxGasTx.isPending;
  }

  get isCompleted() {
    return !!this.maxGasTx.isCompleted;
  }

  /** Still pending, but out of the queue, see `TransactionHistoryItem`. */
  get isNonceUsed() {
    return this.isPending && !!this.maxGasTx.isNonceUsed;
  }

  /** Left out of the lists, see `TransactionHistoryItem`. */
  get isOutcomeUnknown() {
    return this.isNonceUsed && !!this.maxGasTx.isOutcomeUnknown;
  }

  get isSynced() {
    return !!this.maxGasTx.isSynced;
  }

  set isSynced(v: boolean) {
    this.maxGasTx.isSynced = v;
  }

  set isPending(v: boolean) {
    this.maxGasTx.isPending = v;
  }
  get isSubmitFailed() {
    return !!this.maxGasTx.isSubmitFailed;
  }

  set isSubmitFailed(v: boolean) {
    this.maxGasTx.isSubmitFailed = v;
  }

  get isWithdrawed() {
    return !!this.maxGasTx.isWithdrawed;
  }

  set isWithdrawed(v: boolean) {
    this.maxGasTx.isWithdrawed = v;
  }

  get isFailed() {
    return !!this.maxGasTx.isFailed;
  }

  set isFailed(v: boolean) {
    this.maxGasTx.isFailed = v;
  }

  get createdAt() {
    return minBy(this.txs, 'createdAt')?.createdAt || 0;
  }

  get completedAt() {
    return this.maxGasTx.completedAt;
  }

  get keyringType() {
    return this.maxGasTx.keyringType;
  }

  get customActionInfo() {
    const isApproveDelegation =
      this.maxGasTx?.explain?.type_call?.action === 'approveDelegation';
    const approveData =
      this.maxGasTx.action?.actionData.approveToken ||
      this.maxGasTx.action?.actionData.approveNFT ||
      this.maxGasTx.action?.actionData.approveNFTCollection;

    if (approveData || isApproveDelegation) {
      // magic method to filter approve txs before action tx
      return {
        customAction: undefined,
        customActionTitleType: undefined,
      };
    }

    const ga = this.maxGasTx.$ctx?.ga;
    return {
      customAction: ga?.customAction as CUSTOM_HISTORY_ACTION | undefined,
      customActionTitleType: ga?.customActionTitleType as
        | CUSTOM_HISTORY_TITLE_TYPE
        | undefined,
    };
  }
}
