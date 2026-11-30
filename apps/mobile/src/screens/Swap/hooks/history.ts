import { openapi } from '@/core/request';
import type { SwapItem } from '@rabby-wallet/rabby-api/dist/types';
import { atom, useAtom } from 'jotai';
import { useCallback, useEffect, useState } from 'react';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { useTransactionHistoryList } from '@/screens/SwapBridge/hooks/useTransactionHistoryList';
import {
  ensureServiceApiReady,
  isServiceApiReady,
} from '@/core/serviceApi/createDeferredServiceApi';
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
const swapTxHistoryVisibleAtom = atom(false);

export const useSwapTxHistoryVisible = () => {
  const [visible, setVisible] = useAtom(swapTxHistoryVisibleAtom);
  return {
    visible,
    setVisible,
  };
};

const swapHistoryKey = (item: SwapItem) =>
  `${item.chain}:${item.tx_id.toLowerCase()}`;

const isPending = (item: SwapItem) => item.status !== 'Finished';
async function getPage(address: string, start: number, limit: number) {
  const data = await openapi.getSwapTradeList({
    user_addr: address,
    start: String(start),
    limit: String(limit),
  });
  return { list: data.history_list, totalCount: data.total_cnt };
}

export function useSwapHistory(enabled = true) {
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  return useTransactionHistoryList(
    account?.address,
    enabled,
    getPage,
    swapHistoryKey,
    isPending,
  );
}

export const fetchLocalSwapPendingTx = (address: string) => {
  return getTransactionHistoryRecentPendingSnapshot(
    address,
    'swap',
  ) as SwapTxHistoryItem;
};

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

  if (newData?.status !== 'pending') {
    return newData;
  }
};

export const useMarkSwapHistoryOpened = () => {
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const address = account?.address;
  return useCallback(async () => {
    if (!address) return 0;
    const previous = await swapServiceApi.getOpenSwapHistoryTs(address);
    await swapServiceApi.setOpenSwapHistoryTs(address);
    return previous;
  }, [address]);
};

export function useLocalPendingSwap(enabled: boolean) {
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const address = account?.address;
  const [local, setLocal] = useState<SwapTxHistoryItem | null>(null);
  const current =
    local && address && isSameAddress(local.address, address) ? local : null;
  const refreshLocal = useCallback(() => {
    if (enabled && address) setLocal(fetchLocalSwapPendingTx(address));
  }, [address, enabled]);
  const clearLocal = useCallback(() => setLocal(null), []);

  useEffect(() => {
    if (!enabled || !address) return;
    let active = true;
    refreshLocal();
    if (!isServiceApiReady('transactionHistoryService')) {
      ensureServiceApiReady('transactionHistoryService')
        .then(() => {
          if (active) refreshLocal();
        })
        .catch(() => undefined);
    }
    // The row's unread marker uses the first visit as its initial timestamp.
    swapServiceApi
      .getOpenSwapHistoryTs(address)
      .then(previous => {
        if (active && !previous)
          return swapServiceApi.setOpenSwapHistoryTs(address);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [enabled, address, refreshLocal]);

  useEffect(() => {
    if (!enabled || current?.status !== 'pending') return;
    const timer = setInterval(() => {
      const next = fetchRefreshLocalData(current, 'swap') as
        | SwapTxHistoryItem
        | null
        | undefined;
      if (next) setLocal(next);
    }, 1000);
    return () => clearInterval(timer);
  }, [enabled, current]);

  return { localPendingTxData: current, refreshLocal, clearLocal };
}
