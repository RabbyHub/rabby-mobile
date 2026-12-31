import { openapi } from '@/core/request';
import type { SwapItem } from '@rabby-wallet/rabby-api/dist/types';
import useInfiniteScroll from 'ahooks/lib/useInfiniteScroll';
import { useAtomValue } from 'jotai';
import { uniqBy } from 'lodash';
import { useCallback, useEffect, useState } from 'react';
import useAsyncFn from 'react-use/lib/useAsyncFn';
import { refreshIdAtom } from './atom';
import { useInterval } from 'ahooks';
import { swapServiceApi } from '@/core/serviceApi/swap';
import {
  getTransactionHistoryRecentPendingSnapshot,
  getTransactionHistoryRecentTxSnapshot,
} from '@/core/serviceApi/transactionHistory';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import type {
  SwapTxHistoryItem,
  SendTxHistoryItem,
} from '@/core/services/transactionHistory';
import { useTransactionHistoryServiceReady } from '@/core/serviceApi/transactionHistoryHooks';
const SWAP_HISTORY_PAGE_SIZE = 20;

const swapHistoryKey = (item: SwapItem) =>
  `${item.chain}:${item.tx_id.toLowerCase()}`;

const getSwapList = async (
  addr: string,
  start = 0,
  limit = SWAP_HISTORY_PAGE_SIZE,
) => {
  const data = await openapi.getSwapTradeList({
    user_addr: addr,
    start: `${start}`,
    limit: `${limit}`,
  });
  return {
    list: data?.history_list,
    last: data,
    totalCount: data?.total_cnt,
    // 后端按数据库行 offset，返回前会丢掉无法展示的行。
    // 下一页必须按本次请求的行数推进，不能用已经展示的条数。
    nextStart: start + limit,
  };
};

export const useSwapHistory = () => {
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const addr = currentAccount?.address || '';

  const refreshId = useAtomValue(refreshIdAtom);

  if (!addr) {
    throw new Error('no addr');
  }

  const {
    data: txList,
    loading,
    loadMore,
    loadingMore,
    noMore,
    mutate,
    reload,
  } = useInfiniteScroll(
    async d => {
      const page = await getSwapList(
        addr,
        d?.nextStart ?? 0,
        SWAP_HISTORY_PAGE_SIZE,
      );
      if (!d?.list?.length || !page.list?.length) {
        return page;
      }
      const seen = new Set(d.list.map(swapHistoryKey));
      return {
        ...page,
        list: page.list.filter(item => !seen.has(swapHistoryKey(item))),
      };
    },
    {
      isNoMore(data) {
        if (!data || typeof data.totalCount !== 'number') {
          return !data;
        }
        return (data.nextStart ?? 0) >= data.totalCount;
      },
      manual: !addr,
    },
  );

  const [{ value }, refreshFirstPage] = useAsyncFn(
    () => getSwapList(addr, 0, SWAP_HISTORY_PAGE_SIZE),
    [addr],
  );
  useEffect(() => {
    refreshFirstPage();
  }, [refreshFirstPage, refreshId]);

  useEffect(() => {
    if (value?.list) {
      mutate(d => {
        if (!d) {
          return value;
        }
        return {
          last: d?.last,
          totalCount: value.totalCount ?? d?.totalCount,
          nextStart: d.nextStart,
          list: uniqBy(
            [...(value.list || []), ...(d?.list || [])],
            swapHistoryKey,
          ),
        };
      });
    }
  }, [mutate, value]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (
      !loading &&
      !loadingMore &&
      txList?.list?.some(e => e.status !== 'Finished')
    ) {
      timer = setTimeout(refreshFirstPage, 2000);
    }
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [loading, loadingMore, txList?.list, refreshFirstPage]);

  return {
    loading,
    txList,
    loadingMore,
    loadMore,
    noMore,
    reload,
  };
};

const fetchLocalSwapPendingTx = (address: string) => {
  return getTransactionHistoryRecentPendingSnapshot(
    address,
    'swap',
  ) as SwapTxHistoryItem;
};

/**
 * What has become of a pending tx on display: the finished tx, `null` when it
 * is not to be shown any more (the lists leave it out, or its record is gone),
 * and `undefined` while nothing has changed.
 */
export const fetchRefreshLocalData = (
  data: SwapTxHistoryItem | SendTxHistoryItem,
  type: 'swap' | 'send',
) => {
  if (data.status !== 'pending') {
    // has done
    return;
  }

  const address = data.address;
  const chainId = data.chainId;
  const hash = data.hash;
  const newData = getTransactionHistoryRecentTxSnapshot(
    address,
    hash,
    chainId,
    type,
  );

  if (!newData || newData.isOutcomeUnknown) {
    return null;
  }
  if (newData.status !== 'pending') {
    return newData;
  }
};

export const useClearSwapHistoryRedDot = () => {
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });

  return useCallback(async () => {
    if (!currentAccount?.address) {
      return 0;
    }

    const currentTs = await swapServiceApi.getOpenSwapHistoryTs(
      currentAccount.address,
    );
    await swapServiceApi.setOpenSwapHistoryTs(currentAccount.address);
    return currentTs;
  }, [currentAccount?.address]);
};

export const usePollSwapPendingNumber = (enabled = true) => {
  const transactionHistoryReady = useTransactionHistoryServiceReady();
  const [localPendingTxData, setLocalPendingTxData] = useState<
    SwapTxHistoryItem | SendTxHistoryItem | null
  >(null);
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });

  const runFetchLocalPendingTx = useCallback(() => {
    if (enabled && transactionHistoryReady && currentAccount?.address) {
      const resTx = fetchLocalSwapPendingTx(currentAccount.address);
      setLocalPendingTxData(resTx);
    }
  }, [
    currentAccount?.address,
    enabled,
    setLocalPendingTxData,
    transactionHistoryReady,
  ]);

  useEffect(() => {
    runFetchLocalPendingTx();
  }, [runFetchLocalPendingTx]);

  useInterval(
    () => {
      if (localPendingTxData) {
        const refreshTx = fetchRefreshLocalData(localPendingTxData, 'swap') as
          | SwapTxHistoryItem
          | null
          | undefined;
        if (refreshTx !== undefined) {
          setLocalPendingTxData(refreshTx);
        }
      }
    },
    enabled && localPendingTxData?.status === 'pending' ? 1000 : undefined,
  );

  const clearLocalPendingTxData = () => {
    setLocalPendingTxData(null);
  };

  return {
    localPendingTxData,
    clearLocalPendingTxData,
    runFetchLocalPendingTx,
  };
};
