import { useEffect, useState } from 'react';

import type { TransactionGroup } from '@/core/services/transactionHistory';
import { HistoryItemEntity } from '@/databases/entities/historyItem';
import type { SyncedReceive } from '../utils/localSwapReceive';

/** What the synced history row says a local tx group received; undefined until synced. */
export function useSyncedHistoryReceives(
  group: TransactionGroup,
  chainServerId: string | undefined,
) {
  const owner = group.address;
  const hash = group.isPending ? undefined : group.maxGasTx?.hash;
  const [receives, setReceives] = useState<SyncedReceive[]>();

  useEffect(() => {
    setReceives(undefined);
    if (!owner || !hash || !chainServerId) {
      return;
    }

    let active = true;
    HistoryItemEntity.findOwnerTx(owner, chainServerId, hash)
      .then(row => {
        if (active) {
          setReceives(row?.receives);
        }
      })
      .catch(error => {
        console.error('[useSyncedHistoryReceives] lookup failed', error);
      });
    return () => {
      active = false;
    };
  }, [owner, hash, chainServerId]);

  return receives;
}
