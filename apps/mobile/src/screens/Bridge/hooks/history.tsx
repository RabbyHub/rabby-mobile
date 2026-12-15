import { useInfiniteScroll } from 'ahooks';
import React, { useCallback, useEffect, useState } from 'react';
import { uniqBy } from 'lodash';
import { openapi } from '@/core/request';
import useAsync from 'react-use/lib/useAsync';
import { bridgeServiceApi } from '@/core/serviceApi/bridge';
import type { BridgeHistory } from '@rabby-wallet/rabby-api/dist/types';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';

export const useClearBridgeHistoryRedDot = () => {
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });

  return useCallback(async () => {
    if (!account?.address) {
      return 0;
    }

    const currentTs = await bridgeServiceApi.getOpenBridgeHistoryTs(
      account.address,
    );
    await bridgeServiceApi.setOpenBridgeHistoryTs(account.address);
    return currentTs;
  }, [account?.address]);
};

const BRIDGE_HISTORY_PAGE_SIZE = 20;

const bridgeHistoryKey = (item: BridgeHistory) =>
  `${item.from_token.chain}:${item.from_tx.tx_id.toLowerCase()}`;

export const useBridgeHistory = (enabled = true) => {
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });

  const addr = currentAccount?.address || '';

  const [refreshTxListCount, setRefreshListTx] = useState(0);
  const refreshBridgeListTx = React.useCallback(() => {
    setRefreshListTx(e => e + 1);
  }, []);
  // 暂停请求和计时，保留已加载分页供恢复时继续使用。
  const isInBridge = enabled;

  const getBridgeHistoryList = React.useCallback(
    async (address: string, start = 0, limit = BRIDGE_HISTORY_PAGE_SIZE) => {
      if (!isInBridge || !address) {
        return {
          list: [] as BridgeHistory[],
          last: undefined,
          totalCount: 0,
          nextStart: start,
        };
      }
      const data = await openapi.getBridgeHistoryList({
        user_addr: address,
        start: start,
        limit: limit,
        is_all: true,
      });
      return {
        list: data?.history_list,
        last: data,
        totalCount: data?.total_cnt,
        // 后端按数据库行 offset，返回前会丢掉无法展示的行。
        // 下一页必须按本次请求的行数推进，不能用已经展示的条数。
        nextStart: start + limit,
      };
    },
    [isInBridge],
  );

  const {
    data: txList,
    loading,
    loadMore,
    loadingMore,
    noMore,
    mutate,
  } = useInfiniteScroll(
    async d => {
      const page = await getBridgeHistoryList(
        addr,
        d?.nextStart ?? 0,
        BRIDGE_HISTORY_PAGE_SIZE,
      );
      if (!d?.list?.length || !page.list?.length) {
        return page;
      }
      const seen = new Set(d.list.map(bridgeHistoryKey));
      return {
        ...page,
        list: page.list.filter(item => !seen.has(bridgeHistoryKey(item))),
      };
    },
    {
      reloadDeps: [addr],
      isNoMore(data) {
        if (!data || typeof data.totalCount !== 'number') {
          return !data;
        }
        return (data.nextStart ?? 0) >= data.totalCount;
      },
      manual: !isInBridge || !addr,
    },
  );

  // 恢复时立即刷新首页，并与已有分页合并。
  const { value } = useAsync(async () => {
    if (addr && isInBridge) {
      return getBridgeHistoryList(addr, 0, BRIDGE_HISTORY_PAGE_SIZE);
    }
  }, [addr, refreshTxListCount, isInBridge]);

  useEffect(() => {
    if (isInBridge && value?.list) {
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
            bridgeHistoryKey,
          ),
        };
      });
    }
  }, [mutate, value, isInBridge]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (
      !loading &&
      !loadingMore &&
      txList?.list?.some(e => e.status === 'pending') &&
      isInBridge
    ) {
      timer = setTimeout(refreshBridgeListTx, 2000);
    }
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [loading, loadingMore, refreshBridgeListTx, txList?.list, isInBridge]);

  return {
    loading,
    txList,
    loadingMore,
    loadMore,
    noMore,
  };
};
