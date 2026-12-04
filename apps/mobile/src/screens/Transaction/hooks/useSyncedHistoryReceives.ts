import { useEffect, useRef, useState } from 'react';

import type { TransactionGroup } from '@/core/services/transactionHistory';
import { HistoryItemEntity } from '@/databases/entities/historyItem';
import { syncSingleAddress } from '@/databases/hooks/history';
import { historyTimeStore } from '@/hooks/historyTokenDict';
import type { SyncedReceive } from '../utils/localSwapReceive';

type LookupResult = { key: string; receives?: SyncedReceive[] };

/**
 * What the synced history row says a local tx group received; undefined until synced.
 *
 * A detail opened right after the tx completes usually comes before the row,
 * so the lookup runs again after every finished history sync of the owner,
 * and a missing row asks for one sync per visit.
 */
export function useSyncedHistoryReceives(
  group: TransactionGroup,
  chainServerId: string | undefined,
) {
  const owner = group.address?.toLowerCase();
  const hash = group.isPending ? undefined : group.maxGasTx?.hash;
  const key =
    owner && hash && chainServerId ? `${owner}:${chainServerId}:${hash}` : '';
  const syncedAt = historyTimeStore(state =>
    owner ? state[owner] : undefined,
  );
  const [result, setResult] = useState<LookupResult>();
  const syncRequestedFor = useRef('');

  useEffect(() => {
    if (!owner || !hash || !chainServerId) {
      return;
    }

    let active = true;
    HistoryItemEntity.findOwnerTx(owner, chainServerId, hash)
      .then(row => {
        if (!active) {
          return;
        }
        setResult({ key, receives: row?.receives });
        // the server may not list the tx yet: asking again would loop on every sync
        if (!row && syncRequestedFor.current !== key) {
          syncRequestedFor.current = key;
          syncSingleAddress(owner).catch(error => {
            console.error('[useSyncedHistoryReceives] sync failed', error);
          });
        }
      })
      .catch(error => {
        console.error('[useSyncedHistoryReceives] lookup failed', error);
      });
    return () => {
      active = false;
    };
  }, [owner, hash, chainServerId, key, syncedAt]);

  return key && result?.key === key ? result.receives : undefined;
}
