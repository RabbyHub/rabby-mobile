import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { EVENTS, eventBus } from '@/utils/events';
import { useInterval, useMemoizedFn } from 'ahooks';
import { useEffect, useState } from 'react';

/** The local tx a detail page shows, kept up to date while it is pending. */
export function useLocalTxDetailData(initialData: TransactionGroup) {
  const [data, setData] = useState(initialData);

  const refresh = useMemoizedFn(async () => {
    if (!data.isPending) {
      // has done
      return;
    }

    const groups = await transactionHistoryServiceApi.getPendingTxsByNonce(
      data.address,
      data.chainId,
      data.nonce,
    );

    const latest = groups?.find(item => item.nonceKey === data.nonceKey);
    if (latest) {
      setData(latest);
    }
  });

  useInterval(refresh, data.isPending ? 5000 : undefined);

  // this tx, or an earlier one it waits for, has just been confirmed
  useEffect(() => {
    if (!data.isPending) {
      return;
    }
    eventBus.addListener(EVENTS.RELOAD_TX, refresh);
    return () => {
      eventBus.removeListener(EVENTS.RELOAD_TX, refresh);
    };
  }, [data.isPending, refresh]);

  useEffect(() => {
    if (!data.isPending) {
      const rawId = `${data.address.toLowerCase()}-${data.maxGasTx?.hash}`;
      void transactionHistoryServiceApi
        .clearSuccessAndFailSingleId(rawId)
        .catch(error => {
          console.error('[LocalTxDetail] clear local status failed', error);
        });
    }
  }, [data]);

  return data;
}
