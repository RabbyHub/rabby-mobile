import { getTransactionHistoryListSnapshot } from '@/core/serviceApi/transactionHistory';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import {
  getFirstPendingNonces,
  getPendingTxPosition,
} from '@/utils/pendingTxQueue';
import { useMemo, useState } from 'react';

/**
 * Where a tx stands in the pending queue of its address and network. Reads the
 * queue again whenever `data` is refreshed.
 */
export function usePendingTxQueueStatus(data: TransactionGroup) {
  const position = useMemo(
    () =>
      data.isPending
        ? getPendingTxPosition(
            getFirstPendingNonces(
              getTransactionHistoryListSnapshot(data.address).pendings,
            ),
            data,
          )
        : undefined,
    [data],
  );
  const isQueued = position === 'queued';
  const [wasQueued, setWasQueued] = useState(isQueued);
  if (isQueued && !wasQueued) {
    setWasQueued(true);
  }

  return {
    isFirst: position === 'first',
    isQueued,
    /** Stays on once the tx becomes the first one, until it leaves the queue. */
    showQueueGuide: !!position && (isQueued || wasQueued),
  };
}
