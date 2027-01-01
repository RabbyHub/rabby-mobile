import React, { useEffect, useMemo, useRef, useState } from 'react';

import { makeTxPageBackgroundColors } from '@/constant/layout';
import {
  HistoryItemEntity,
  type HistoryPageCursor,
} from '@/databases/entities/historyItem';
import { openapi } from '@/core/request';
import {
  getTransactionHistoryListSnapshot,
  getTransactionHistorySucceedListSnapshot,
  getTransactionHistoryTransactions,
  transactionHistoryServiceApi,
} from '@/core/serviceApi/transactionHistory';
import { findChain, findChainByServerID } from '@/utils/chain';
import { EVENTS, eventBus } from '@/utils/events';
import {
  useInfiniteScroll,
  useInterval,
  useMemoizedFn,
  useRequest,
  useUpdateEffect,
} from 'ahooks';
import PQueue from 'p-queue';
import { last, orderBy, debounce } from 'lodash';
import { View } from 'react-native';
import { useIsFocused, useRoute } from '@react-navigation/native';
import type { TxHistoryResult } from '@rabby-wallet/rabby-api/dist/types';
import { BridgeAwareHistoryList } from './components/BridgeAwareHistoryList';
import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';
import { BottomSheetModalTokenDetail } from '@/components/TokenDetailPopup/BottomSheetModalTokenDetail';
import { useGeneralTokenDetailSheetModal } from '@/components/TokenDetailPopup/hooks';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { toast } from '@/components2024/Toast';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useSafeSetNavigationOptions } from '@/components/AppStatusBar';
import { syncTop10History, syncSingleAddress } from '@/databases/hooks/history';
import { useHistoryLoading } from '@/hooks/historyTokenDict';
import {
  useTransactionHistoryServiceReady,
  withTransactionHistoryService,
} from '@/core/serviceApi/transactionHistoryHooks';
import { TransactionAlert } from '../TransactionRecord/components/TransactionAlert';
import {
  ensureHistoryListItemFromDb,
  fetchHistoryTokenItem,
  getHistoryItemType,
} from './components/utils';
import { useAppOrmSyncEvents } from '@/databases/sync/_event';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { useTranslation } from 'react-i18next';
import { useAccountInfo } from '../Address/components/MultiAssets/hooks';
import type { HistoryDisplayItem } from '@/types/history';
import { isSupportDBAccount } from '@/utils/account';
import { useSyncSafeHistoryOnFocus } from './hooks/useSyncSafeHistoryOnFocus';
import { getHistoryTrustedSigners } from '@/utils/historyTrustedSigners';

export type { HistoryDisplayItem } from '@/types/history';

const HISTORY_API_PAGE_COUNT = 20;
/** How long a pending tx to locate may take to show up in the list. */
const LOCATE_PENDING_TX_TIMEOUT = 3000;

interface IFetchHistory {
  last: number;
  list: HistoryDisplayItem[];
}

const waitQueueFinished = (q: PQueue) => q.onIdle();

function HistoryContent({
  isTestnet = false,
  isForMultipleAddress,
}: {
  isTestnet?: boolean;
  isForMultipleAddress: boolean;
}): JSX.Element {
  const {
    myTop10Addresses,
    list: accountList,
    rawAllAccounts,
  } = useAccountInfo();
  const route =
    useRoute<
      GetNestedScreenRouteProp<
        'TransactionNavigatorParamList',
        'MultiAddressHistory'
      >
    >();
  const {
    tokenItem,
    isInTokenDetail,
    fixedAccount,
    currentAddress = fixedAccount?.address,
  } = route.params || {};
  // Owned by the route-level header: the switch publishes the new value and the
  // data side effects below react to the change.
  const isShowAll = route.params?.isShowAll ?? false;
  const prevIsShowAllRef = useRef(isShowAll);
  const { t } = useTranslation();
  const isReady = useRef(false);
  const lastMap = useRef<Record<string, number>>({});
  const dbLastCursorRef = useRef<HistoryPageCursor | null>(null);
  const dbFetchLoadingRef = useRef<boolean>(false);
  const hasMoreMap = useRef<Record<string, boolean>>({});
  const { colors2024, isLight } = useTheme2024({ getStyle });
  const [dbData, setDbData] = useState<HistoryDisplayItem[]>([]);
  const sceneAccountInfo = useSceneAccountInfo({
    forScene: isForMultipleAddress ? 'MultiHistory' : 'History',
  });
  const {
    isSceneUsingAllAccounts,
    finalSceneCurrentAccount,
    sceneCurrentAccountDepKey,
  } = fixedAccount
    ? {
        isSceneUsingAllAccounts: false,
        finalSceneCurrentAccount: fixedAccount,
        sceneCurrentAccountDepKey: [
          fixedAccount.address,
          fixedAccount.brandName,
          fixedAccount.type,
        ].join('-'),
      }
    : sceneAccountInfo;
  const [firstFetchDone, setFirstFetchDone] = useState(false);
  const transactionHistoryReady = useTransactionHistoryServiceReady();
  const hasConsumedLocalStatusRef = useRef(false);
  const [historySuccessList, setHistorySuccessList] = useState<string[]>(
    getTransactionHistorySucceedListSnapshot(),
  );
  const isSupportAccount =
    isSceneUsingAllAccounts || isSupportDBAccount(finalSceneCurrentAccount);
  const isNeedFetchFromApi = !isInTokenDetail && !isSupportAccount;
  const safeHistorySyncAddress = useSyncSafeHistoryOnFocus({
    account: finalSceneCurrentAccount,
    isInTokenDetail,
    isSceneUsingAllAccounts,
    isTestnet,
  });

  // The other lists rely on Home keeping their addresses in sync. A fixed
  // account can be any wallet, so ask for its latest rows on open.
  const fixedAccountSyncAddress =
    fixedAccount && isSupportAccount
      ? fixedAccount.address.toLowerCase()
      : undefined;
  useEffect(() => {
    if (fixedAccountSyncAddress) {
      syncSingleAddress(fixedAccountSyncAddress).catch(error => {
        console.error('[MultiAddressHistory] sync on open failed', error);
      });
    }
  }, [fixedAccountSyncAddress]);

  const mergeDataWithDeduplication = useMemoizedFn(
    (
      existingData: HistoryDisplayItem[],
      newData: HistoryDisplayItem[],
      insertType: 'front' | 'back',
    ) => {
      const existingKeys = new Set(existingData.map(item => item.key));
      const uniqueNewData = newData.filter(item => !existingKeys.has(item.key));
      return insertType === 'front'
        ? [...uniqueNewData, ...existingData]
        : [...existingData, ...uniqueNewData];
    },
  );

  const historyLoading = useHistoryLoading();

  const historyListRef = useRef<{ scrollToTop: () => void }>(null);

  const batchFetchDataFromDb = useMemoizedFn(
    async (filterScamAndSmallTx?: boolean) => {
      // fetch data from local database

      // judge if is need
      if (dbFetchLoadingRef.current) {
        console.warn('loading multi time , pls check what happened');
        return {
          list: [],
          hasMore: true,
        };
      }
      const isFilter =
        !!isInTokenDetail || (filterScamAndSmallTx ?? !isShowAll);
      dbFetchLoadingRef.current = true;
      const addresses = isSceneUsingAllAccounts
        ? myTop10Addresses.map(i => i.toLowerCase())
        : [finalSceneCurrentAccount?.address.toLowerCase() || ''];
      const trustedSigners = isFilter
        ? await getHistoryTrustedSigners(rawAllAccounts)
        : undefined;
      const {
        items: historyList,
        hasMore,
        nextCursor,
      } = await HistoryItemEntity.getHistoryItemsPaginated(addresses, {
        pageSize: 20,
        cursor: dbLastCursorRef.current,
        token: isInTokenDetail
          ? { chain: tokenItem?.chain ?? '', id: tokenItem?._tokenId ?? '' }
          : undefined,
        filterScamAndSmallTx: isFilter,
        trustedSigners,
      });

      const list = historyList.map(item => {
        return {
          ...ensureHistoryListItemFromDb(item),
          // hidden small and scam no need this prop
          isSmallUsdTx: isFilter ? false : item.is_small_tx,
          isShowSuccess: historySuccessList.includes(
            `${item.owner_addr.toLowerCase()}-${item.txHash}`,
          ),
        } as HistoryDisplayItem;
      });

      if (dbLastCursorRef.current === null) {
        setDbData(list);
      } else {
        setDbData(prev => mergeDataWithDeduplication(prev, list, 'back'));
      }
      dbLastCursorRef.current = nextCursor ?? null;
      dbFetchLoadingRef.current = false;
      setFirstFetchDone(true);
      return { list, hasMore };
    },
  );
  const batchFetchData = useMemoizedFn(async () => {
    const list: HistoryDisplayItem[] = [];

    if (!isNeedFetchFromApi) {
      const res = await batchFetchDataFromDb();
      if (!isReady.current) {
        isReady.current = true;
      }
      return res;
    } else {
      const accountListArr = isSceneUsingAllAccounts
        ? accountList.slice(0, 10)
        : [finalSceneCurrentAccount];

      const queue = new PQueue({
        interval: 2000,
        intervalCap: 10,
      });
      for (let i = 0; i < accountListArr.length; i++) {
        queue.add(async () => {
          const account = accountListArr[i];
          if (!account) {
            return;
          }
          const addr = account.address.toLowerCase();
          if (addr in hasMoreMap.current && !hasMoreMap.current[addr]) {
            return;
          }
          const result = await fetchData(addr, lastMap.current[addr] || 0);
          if (result.list.length < HISTORY_API_PAGE_COUNT) {
            hasMoreMap.current[addr] = false;
          } else {
            hasMoreMap.current[addr] = true;
          }
          lastMap.current[addr] = result.last || 0;
          // const pinedQueue = preferenceService.getPinToken();

          list.push(
            ...result.list.map(item => {
              return {
                ...item,
                account,
              };
            }),
          );
        });
      }
      if (!isReady.current) {
        isReady.current = true;
      }
      await waitQueueFinished(queue);
      setFirstFetchDone(true);
      return {
        list: orderBy(list, 'time_at', 'desc'),
        hasMore: Object.values(hasMoreMap.current).some(item => item),
      };
    }
  });

  const fetchData = async (
    address: string,
    startTime = 0,
  ): Promise<IFetchHistory> => {
    if (isTestnet) {
      return {
        last: 0,
        list: [],
      };
    }
    if (!address) {
      throw new Error('no account');
    }

    try {
      const [res, transactions] = await Promise.all([
        openapi.listTxHistory({
          id: address,
          start_time: startTime,
          page_count: HISTORY_API_PAGE_COUNT,
        }),
        getTransactionHistoryTransactions(),
      ]);

      const { project_dict, history_list: list } = res;
      const tokenDict = (res as TxHistoryResult).token_dict;

      const displayList = list
        .map(item => ({
          ...item,
          address,
          key: `${address}_${item.chain}_${item.id}`,
          project_item: project_dict[item.project_id || ''] || null,
          token_approve: item.token_approve
            ? {
                ...item.token_approve,
                token: fetchHistoryTokenItem(
                  item.token_approve?.token_id || '',
                  item.chain,
                  tokenDict,
                ),
              }
            : null,
          receives: item.receives.map(e => ({
            ...e,
            token: fetchHistoryTokenItem(e.token_id, item.chain, tokenDict),
          })),
          sends: item.sends.map(e => ({
            ...e,
            token: fetchHistoryTokenItem(e.token_id, item.chain, tokenDict),
          })),
          historyType: getHistoryItemType(item, transactions),
        }))
        .sort((v1, v2) => v2.time_at - v1.time_at);
      return {
        last: last(displayList)?.time_at || 0,
        list: displayList,
      };
    } catch (e) {
      toast.error(`${address} fetch failed, ${e}`);
      return {
        last: 0,
        list: [],
      };
    }
  };

  const batchFetchLocalTx = async () => {
    if (isInTokenDetail) {
      return [];
    }

    const list: TransactionGroup[] = [];
    const addressList = isSceneUsingAllAccounts
      ? myTop10Addresses
      : [finalSceneCurrentAccount?.address.toLowerCase()];
    for (let i = 0; i < addressList.length; i++) {
      const addr = addressList[i];
      if (!addr) {
        continue;
      }
      const localTxs = await fetchLocalTx(addr);
      list.push(...localTxs);
    }
    return list;
  };

  const fetchLocalTx = useMemoizedFn(async (address: string) => {
    const { pendings: _pendings, completeds: _completeds } =
      getTransactionHistoryListSnapshot(address);

    const pendings = _pendings.filter(item => {
      const chain = findChain({ id: item.chainId });
      return isTestnet ? chain?.isTestnet : !chain?.isTestnet;
    });

    const completeds = _completeds.filter(item => {
      const chain = findChain({ id: item.chainId });
      return isTestnet ? chain?.isTestnet : !chain?.isTestnet;
    });

    return [
      ...pendings,
      ...(isTestnet
        ? completeds
        : completeds.filter(item => {
            const localTx = item.maxGasTx;
            if (!localTx) {
              return false;
            }
            const isSynced =
              !!rawDataList?.list.find(tx => {
                return (
                  tx.id === localTx.hash &&
                  findChainByServerID(tx.chain)?.id === item.chainId
                );
              }) || item.isSynced;

            if (isSynced && !item.isSynced) {
              transactionHistoryServiceApi
                .updateTx({
                  ...localTx,
                  isSynced: true,
                })
                .catch(error => {
                  console.error(
                    '[MultiAddressHistory] mark tx synced failed',
                    error,
                  );
                });
            }

            return (
              item.createdAt >= Date.now() - 3600000 && // gap smaller 1 hour
              !item.isSubmitFailed && // not submit failed
              !isSynced // not has synced and not in history list
            );
          })),
    ];
  });

  const { data: groups, runAsync: runFetchLocalTx } = useRequest(
    async () => {
      if (!transactionHistoryReady) {
        return [];
      }
      return batchFetchLocalTx();
    },
    {
      refreshDeps: [transactionHistoryReady],
    },
  );

  useInterval(() => runFetchLocalTx(), groups?.length ? 5000 : 60 * 1000);

  const refresh = useMemoizedFn(() => {
    lastMap.current = {};
    hasMoreMap.current = {};
    runFetchLocalTx();
    if (isInTokenDetail) {
      dbLastCursorRef.current = null;
      reloadAsync();
    } else if (isNeedFetchFromApi) {
      reloadAsync();
    } else {
      dbLastCursorRef.current = null;
      isSceneUsingAllAccounts
        ? syncTop10History(myTop10Addresses, true)
        : syncSingleAddress(finalSceneCurrentAccount?.address.toLowerCase()!);
    }
  });

  useEffect(() => {
    if (
      !isInTokenDetail &&
      dbData.length === 0 &&
      !isSceneUsingAllAccounts &&
      firstFetchDone &&
      !safeHistorySyncAddress
    ) {
      syncSingleAddress(finalSceneCurrentAccount?.address.toLowerCase()!);
    }
  }, [
    dbData.length,
    isInTokenDetail,
    isSceneUsingAllAccounts,
    firstFetchDone,
    finalSceneCurrentAccount?.address,
    safeHistorySyncAddress,
  ]);
  const {
    data: fetchApiData,
    loading,
    loadingMore,
    loadMore,
    noMore,
    reloadAsync,
    mutate,
    cancel,
  } = useInfiniteScroll(() => batchFetchData(), {
    isNoMore: d => (d ? !d.hasMore : false),
    // isNoMore: ({ hasMore }) => {
    //   if (loadingMore) {
    //     console.log('11111111111111111111111111');
    //     return true;
    //   }
    //   if (!isNeedFetchFromApi) {
    //     // load from db
    //     return hasMore;
    //   }
    //   console.log('?????????????');
    //   return Object.values(hasMoreMap.current).every(item => !item);
    // },
    onSuccess() {
      runFetchLocalTx();
    },
  });

  // Account changes only: useInfiniteScroll already loads on mount, and the
  // API path sets isReady before this would first run.
  useUpdateEffect(() => {
    if (isReady.current) {
      if (!isNeedFetchFromApi) {
        setFirstFetchDone(false);
        dbLastCursorRef.current = null;
        reloadAsync();
        runFetchLocalTx();
      } else {
        cancel();
        refresh();
      }
      historyListRef.current?.scrollToTop();
    }
  }, [sceneCurrentAccountDepKey, isSceneUsingAllAccounts]);

  const batchFetchDataFromDbUpsert = useMemoizedFn(async () => {
    // An API-backed list shows no DB rows, and reloading it here would resume
    // from its paging cursor and replace the list with the next page.
    if (isNeedFetchFromApi) {
      return;
    }
    dbLastCursorRef.current = null;
    reloadAsync();
  });

  const throttleBatchFetchData = useMemo(
    () =>
      debounce(batchFetchDataFromDbUpsert, 1000, {
        leading: true,
        trailing: true,
      }),
    [batchFetchDataFromDbUpsert],
  );

  useEffect(() => {
    return () => {
      throttleBatchFetchData.cancel();
    };
  }, [throttleBatchFetchData]);

  useAppOrmSyncEvents({
    taskFor: ['all-history'],
    onRemoteDataUpserted: ctx => {
      switch (ctx.taskFor) {
        case 'all-history':
          throttleBatchFetchData();
          break;
        default:
          break;
      }
    },
  });

  const rawDataList = useMemo(() => {
    return isNeedFetchFromApi ? fetchApiData : { list: dbData };
  }, [fetchApiData, isNeedFetchFromApi, dbData]);

  // const allTxHistory = useMemo(() => {
  //   // make receive front of send by cate_id order by asc
  //   return orderBy(data?.list || [], ['time_at', 'cate_id'], ['desc', 'asc']);
  // }, [data]);

  useEffect(() => {
    if (!transactionHistoryReady || hasConsumedLocalStatusRef.current) {
      return;
    }
    hasConsumedLocalStatusRef.current = true;
    const list = getTransactionHistorySucceedListSnapshot();
    setHistorySuccessList(list);
    transactionHistoryServiceApi
      .clearSuccessAndFailList(
        isForMultipleAddress ? undefined : currentAddress,
      )
      .catch(error => {
        console.error('[MultiAddressHistory] clear local status failed', error);
      });
  }, [currentAddress, isForMultipleAddress, transactionHistoryReady]);

  const displayList = useMemo(() => {
    const dataList = isNeedFetchFromApi ? fetchApiData : { list: dbData };

    return (
      dataList?.list.filter(tx => {
        // based on tx type
        const shouldShowBasedOnType =
          !isSupportAccount || isShowAll || !tx.is_scam;

        // based on account
        const shouldShowBasedOnAccount =
          isSceneUsingAllAccounts ||
          isSameAddress(finalSceneCurrentAccount?.address || '', tx.address);

        // both conditions need to be met
        return shouldShowBasedOnType && shouldShowBasedOnAccount;
      }) || []
    );
  }, [
    fetchApiData,
    dbData,
    isNeedFetchFromApi,
    isSupportAccount,
    isShowAll,
    // currentPage,
    isSceneUsingAllAccounts,
    finalSceneCurrentAccount,
  ]);

  useEffect(() => {
    eventBus.addListener(EVENTS.RELOAD_TX, runFetchLocalTx);
    return () => {
      eventBus.removeListener(EVENTS.RELOAD_TX, runFetchLocalTx);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { navigation } = useSafeSetNavigationOptions();

  useEffect(() => {
    navigation.setParams({
      headerIsSupportAccount: !isInTokenDetail && isSupportAccount,
    });
  }, [navigation, isInTokenDetail, isSupportAccount]);

  useEffect(() => {
    const prevIsShowAll = prevIsShowAllRef.current;
    if (prevIsShowAll === isShowAll) {
      return;
    }
    prevIsShowAllRef.current = isShowAll;

    historyListRef.current?.scrollToTop();
    if (!isNeedFetchFromApi) {
      dbLastCursorRef.current = null;
      // this refetch bypasses useInfiniteScroll, keep its noMore in sync
      batchFetchDataFromDb(prevIsShowAll).then(mutate);
    }
  }, [isShowAll, isNeedFetchFromApi, batchFetchDataFromDb, mutate]);

  const ensureCurrentIsLoading = useMemo(() => {
    if (isNeedFetchFromApi) {
      return false;
    }

    const addresses = isSceneUsingAllAccounts
      ? myTop10Addresses.map(a => a.toLowerCase())
      : [finalSceneCurrentAccount?.address.toLowerCase()!];
    const isLoading = addresses.some(address => {
      return historyLoading[address];
    });
    return isLoading;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoading, sceneCurrentAccountDepKey]);

  const fetchFromDbLoading = useMemo(
    () =>
      Boolean(
        firstFetchDone &&
          !rawDataList?.list.length &&
          !groups?.length &&
          ensureCurrentIsLoading,
      ),
    [
      firstFetchDone,
      rawDataList?.list.length,
      groups?.length,
      ensureCurrentIsLoading,
    ],
  );

  const isListLoading = isNeedFetchFromApi ? loading : fetchFromDbLoading;
  const isFocused = useIsFocused();
  const locatePendingTx = isFocused ? route.params?.locatePendingTx : undefined;
  const finishLocatePendingTx = useMemoizedFn(() => {
    navigation.setParams({ locatePendingTx: undefined });
  });
  const failLocatePendingTx = useMemoizedFn(() => {
    finishLocatePendingTx();
    toast.info(t('page.transactions.detail.FirstTxNotFound'));
  });
  useEffect(() => {
    if (!locatePendingTx || !transactionHistoryReady || isListLoading) {
      return;
    }
    runFetchLocalTx();
    const timer = setTimeout(failLocatePendingTx, LOCATE_PENDING_TX_TIMEOUT);
    return () => clearTimeout(timer);
  }, [
    locatePendingTx,
    transactionHistoryReady,
    isListLoading,
    runFetchLocalTx,
    failLocatePendingTx,
  ]);

  const combinedList = useMemo(() => {
    // create a key Set for the recent transactions, for quick lookup
    const recentTxKeys = new Set(
      displayList
        .slice(0, 10)
        .map(item => `${item.address.toLowerCase()}-${item.id}`),
    );

    // filter out groups that are the same as the recent transactions
    // completed groups can only be deduped after the first page arrives
    const uniqueGroups =
      groups?.filter(
        group =>
          !!group.maxGasTx &&
          (group.isPending || firstFetchDone) &&
          !recentTxKeys.has(
            `${group.address.toLowerCase()}-${group.maxGasTx.hash}`,
          ),
      ) || [];
    // newest first across addresses, pending ones above the just completed
    const sortedGroups = orderBy(
      uniqueGroups,
      [group => group.isPending, group => group.createdAt],
      ['desc', 'desc'],
    );
    return [...sortedGroups, ...(displayList || [])];
  }, [groups, displayList, firstFetchDone]);

  return (
    // eslint-disable-next-line react-native/no-inline-styles
    <View style={{ paddingTop: 0, position: 'relative', height: '100%' }}>
      <>
        <TransactionAlert pendingTxs={groups?.filter(item => item.isPending)} />
        <BridgeAwareHistoryList
          bridgeEnabled={!isTestnet && !isInTokenDetail}
          accounts={accountList}
          scopeKey={`${sceneCurrentAccountDepKey}:${
            isSceneUsingAllAccounts
              ? myTop10Addresses
                  .map(address => address.toLowerCase())
                  .sort()
                  .join(',')
              : 'single'
          }`}
          ref={historyListRef}
          historySuccessList={historySuccessList}
          list={combinedList}
          localTxList={groups}
          loading={isListLoading}
          isNeedFetchFromApi={isNeedFetchFromApi}
          firstFetchDone={firstFetchDone}
          loadingMore={loadingMore}
          refreshLoading={isNeedFetchFromApi && loading}
          isForMultipleAddress={isForMultipleAddress}
          account={isSceneUsingAllAccounts ? null : finalSceneCurrentAccount}
          stickyDateBackgroundColor={makeTxPageBackgroundColors({
            isLight,
            colors2024,
          })}
          noMoreText={
            noMore
              ? isNeedFetchFromApi
                ? t('page.activities.signedTx.noMore.title')
                : t('page.activities.signedTx.noMore.titleInLast90Days')
              : undefined
          }
          loadMore={() => {
            // avoid exec multi times loadMore
            if (loadingMore || noMore) {
              return;
            }
            loadMore();
          }}
          onRefresh={refresh}
          locatePendingTx={locatePendingTx}
          onPendingTxLocated={finishLocatePendingTx}
        />
      </>
    </View>
  );
}

const History = withTransactionHistoryService(HistoryContent);

const HistoryScreen = ({ isForMultipleAddress = true }) => {
  const {
    sheetModalRef: tokenDetailModalRef,
    cleanFocusingToken,
    focusingToken,
    tokenDetailAddress,
    setTokenDetailAddress,
  } = useGeneralTokenDetailSheetModal();

  const { styles } = useTheme2024({ getStyle });

  return (
    <NormalScreenContainer2024 type="bg0" overwriteStyle={styles.container}>
      {isForMultipleAddress && (
        <AccountSwitcherModal
          forScene="MultiHistory"
          inScreen
          // panelLinearGradientProps={{ type: 'tx-page' }}
        />
      )}
      <History isTestnet={false} isForMultipleAddress={isForMultipleAddress} />
      {/* TODO: it seems to be useless, drop it after confirming */}
      <BottomSheetModalTokenDetail
        __shouldSwitchSceneAccountBeforeRedirect__
        ref={tokenDetailModalRef}
        token={focusingToken}
        onDismiss={() => {
          cleanFocusingToken({ noNeedCloseModal: true });
          setTokenDetailAddress(undefined);
        }}
        onTriggerDismissFromInternal={() => {
          // toggleShowSheetModal('tokenDetailModalRef', false);
          cleanFocusingToken();
          setTokenDetailAddress(undefined);
        }}
        address={tokenDetailAddress}
        nextTxRedirectAccount={tokenDetailAddress}
      />
    </NormalScreenContainer2024>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  container: {
    backgroundColor: makeTxPageBackgroundColors({ isLight, colors2024 }),
  },
  menuContainer: {
    elevation: 5,
    shadowColor: 'rgba(25, 35, 60, 0.2)', // Shadow color
    shadowOffset: { width: 0, height: 12 }, // Horizontal and vertical offsets
    shadowOpacity: 0.2, // Shadow opacity
    shadowRadius: 8, // Blur radius
    // flexDirection: 'row',
    zIndex: 1,
    // justifyContent: 'space-between',
    position: 'absolute',
    top: 0,
    right: 16,
    alignItems: 'center',
    width: 270,
    // height: 56,
    backgroundColor: colors2024['neutral-bg-1'],
    paddingHorizontal: 12,
    paddingVertical: 16,
    // paddingVertical: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    gap: 16,
  },
  menuItem: {
    // height: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    // alignItems: 'center',
  },
  menuItemText: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  valueView: {
    // width: '50%',
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  link: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: colors2024['brand-light-1'],
    borderRadius: 6,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderColor: colors2024['brand-light-1'],
    borderWidth: 1,
  },
  linkText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    color: colors2024['brand-default'],
  },
  netTabs: {
    marginBottom: 12,
  },
  notFound: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '80%',
  },
  notFoundText: {
    fontSize: 14,
    lineHeight: 17,
    color: colors2024['neutral-body'],
    marginTop: 16,
  },
}));

const ForSingleAddress = () => {
  // const { sceneCurrentAccountDepKey } = useSceneAccountInfo({
  //   forScene: 'MakeTransactionAbout',
  // });

  return <HistoryScreen isForMultipleAddress={false} />;
};
HistoryScreen.ForSingleAddress = ForSingleAddress;

export const HistoryScreenForSingleAddress = ForSingleAddress;

export default HistoryScreen;
