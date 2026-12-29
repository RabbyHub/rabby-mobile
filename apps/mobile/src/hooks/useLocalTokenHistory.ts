import { useEffect, useMemo, useRef, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { debounce, last, uniqBy } from 'lodash';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { openapi } from '@/core/request';
import { getTransactionHistoryTransactions } from '@/core/serviceApi/transactionHistory';
import {
  HistoryItemEntity,
  type HistoryPageCursor,
} from '@/databases/entities/historyItem';
import { onAppOrmSyncEvents } from '@/databases/sync/_event';
import { syncSingleAddress } from '@/databases/hooks/history';
import { accountStore } from '@/store/account';
import { isSupportDBAccount } from '@/utils/account';
import { fetchHistoryTokenItem, getHistoryItemType } from '@/utils/history';
import { getHistoryTrustedSigners } from '@/utils/historyTrustedSigners';
import type { KeyringAccountWithAlias } from '@/types/account';
import type { HistoryDisplayItem } from '@/types/history';
import { ensureHistoryListItemFromDb } from '@/utils/historyDisplay';

type HistoryScope = {
  address: string;
  token: { chain: string; id: string };
};

export type TokenHistorySource = 'db' | 'api';

type HistoryWindow = {
  scope: HistoryScope;
  source: TokenHistorySource;
  list: HistoryDisplayItem[];
  hasMore: boolean;
  /** next local page */
  nextCursor?: HistoryPageCursor;
  /** next remote page: the API `start_time` */
  nextStartTime?: number;
};

type ManualSync = { wrote: boolean };

/**
 * Watch addresses are never synced into the local DB, and a Safe only while
 * its history screen is open. With no local rows their token history is read
 * from the API, as before history moved to the local DB.
 */
const canReadRemoteHistory = (account?: KeyringAccountWithAlias | null) =>
  account?.type === KEYRING_CLASS.WATCH ||
  account?.type === KEYRING_CLASS.GNOSIS;

const fetchRemoteTokenHistoryPage = async (
  scope: HistoryScope,
  account: KeyringAccountWithAlias | undefined,
  startTime: number,
  pageSize: number,
) => {
  const [res, transactions] = await Promise.all([
    openapi.listTxHistory({
      id: scope.address,
      chain_id: scope.token.chain,
      token_id: scope.token.id,
      start_time: startTime,
      page_count: pageSize,
    }),
    getTransactionHistoryTransactions(),
  ]);
  const { project_dict, token_dict, history_list } = res;
  // Only gas deposits decide a row's type. Pick them once per page instead of
  // scanning every local tx for each row.
  const gasDeposits = transactions.filter(tx => tx.isGasDeposit);
  const rows = history_list
    .map(
      (item): HistoryDisplayItem => ({
        ...item,
        address: scope.address,
        key: `${scope.address}_${item.chain}_${item.id}`,
        project_item: project_dict[item.project_id || ''] || null,
        token_approve: item.token_approve
          ? {
              ...item.token_approve,
              token: fetchHistoryTokenItem(
                item.token_approve.token_id || '',
                item.chain,
                token_dict,
              ),
            }
          : null,
        receives: item.receives.map(e => ({
          ...e,
          token: fetchHistoryTokenItem(e.token_id, item.chain, token_dict),
        })),
        sends: item.sends.map(e => ({
          ...e,
          token: fetchHistoryTokenItem(e.token_id, item.chain, token_dict),
        })),
        historyType: getHistoryItemType(item, gasDeposits),
        account,
        isSmallUsdTx: false,
        isShowSuccess: false,
      }),
    )
    .sort((a, b) => b.time_at - a.time_at);
  const nextStartTime = last(rows)?.time_at;
  return {
    // the page is counted before scam txs are hidden
    rows: rows.filter(row => !row.is_scam),
    hasMore: history_list.length >= pageSize && !!nextStartTime,
    nextStartTime,
  };
};

// The token screen and the approval sheet read token history from the local
// DB. A pull to refresh runs the same incremental address sync as the
// transaction history screen: it only fetches txs newer than the synced range.
export function useLocalTokenHistory({
  account,
  chain,
  tokenId,
  enabled,
  active = true,
  pageSize,
  onError,
}: {
  account?: KeyringAccountWithAlias | null;
  chain?: string;
  tokenId?: string;
  enabled: boolean;
  active?: boolean;
  pageSize: number;
  onError: (error: Error) => void;
}) {
  const address = account?.address.toLowerCase();
  const scope = useMemo<HistoryScope | null>(
    () =>
      enabled && address && chain && tokenId
        ? { address, token: { chain, id: tokenId } }
        : null,
    [enabled, address, chain, tokenId],
  );
  const pending = useRef(false);
  // The pull-to-refresh sync in flight. Its writes are read back once, after
  // it settles, instead of on every written batch.
  const manualSync = useRef<ManualSync | null>(null);
  // Whether the latest first-page read failed or never finished: the window is
  // then missing or stale, and a pull must read it even with no newer txs.
  const needsRead = useRef(true);
  const [refreshing, setRefreshing] = useState(false);
  // useRequest commits the rows and cursor together, only for the latest
  // successful request. A failed refresh leaves the previous window usable.
  const { data, loading, params, run, cancel } = useRequest(
    async (
      previous?: HistoryWindow,
      count = pageSize,
      // a background revalidation keeps this remote window while the local
      // DB still has no rows, instead of requesting it again
      kept?: HistoryWindow,
    ): Promise<HistoryWindow | undefined> => {
      if (!scope) {
        return;
      }
      const owner = account ?? undefined;
      if (previous?.source === 'api') {
        const page = await fetchRemoteTokenHistoryPage(
          scope,
          owner,
          previous.nextStartTime ?? 0,
          pageSize,
        );
        return {
          ...previous,
          list: uniqBy(previous.list.concat(page.rows), row => row.key),
          hasMore: page.hasMore,
          nextStartTime: page.nextStartTime,
        };
      }
      const trustedSigners = await getHistoryTrustedSigners(
        accountStore.getState().accounts,
      );
      const page = await HistoryItemEntity.getHistoryItemsPaginated(
        [scope.address],
        {
          token: scope.token,
          cursor: previous?.nextCursor ?? null,
          pageSize: count,
          filterScamAndSmallTx: true,
          trustedSigners,
        },
      );
      if (!previous && !page.items.length && canReadRemoteHistory(account)) {
        if (kept?.source === 'api') {
          return kept;
        }
        const remote = await fetchRemoteTokenHistoryPage(
          scope,
          owner,
          0,
          pageSize,
        );
        return {
          scope,
          source: 'api',
          list: remote.rows,
          hasMore: remote.hasMore,
          nextStartTime: remote.nextStartTime,
        };
      }
      const rows = page.items.map(item => ({
        ...ensureHistoryListItemFromDb(item),
        account: owner,
        isSmallUsdTx: false,
        isShowSuccess: false,
      }));
      return {
        scope,
        source: 'db',
        list: previous ? previous.list.concat(rows) : rows,
        hasMore: page.hasMore,
        nextCursor: page.nextCursor,
      };
    },
    {
      manual: true,
      onBefore: () => {
        pending.current = true;
      },
      onSuccess: (_, [previous]) => {
        // an appended page does not make up for a failed first page
        if (!previous) {
          needsRead.current = false;
        }
      },
      onError: (error, [previous]) => {
        if (!previous) {
          needsRead.current = true;
        }
        onError(error);
      },
      onFinally: () => {
        pending.current = false;
        // a read finishing mid-sync does not end the pull
        if (!manualSync.current) {
          setRefreshing(false);
        }
      },
    },
  );
  const currentPage = data?.scope === scope ? data : undefined;
  const reload = useMemoizedFn((revalidate = false) => {
    if (scope && active) {
      // A local revalidation must not collapse a paginated window back to page
      // one. Remote history keeps its fixed API page size.
      run(
        undefined,
        Math.max(
          pageSize,
          currentPage?.source === 'db' ? currentPage.list.length : 0,
        ),
        revalidate ? currentPage : undefined,
      );
    }
  });
  useEffect(() => {
    if (!active || !scope) {
      setRefreshing(false);
      return;
    }
    reload(true);
    // A sync emits one event per written batch, and each read covers the whole
    // window: read once after the writes pause.
    const revalidate = debounce(() => reload(true), 1000);
    const subscription = onAppOrmSyncEvents({
      taskFor: 'all-history',
      onRemoteDataUpserted: ctx => {
        if (!ctx.success || !isSameAddress(ctx.owner_addr, scope.address)) {
          return;
        }
        if (manualSync.current) {
          manualSync.current.wrote = true;
        } else {
          revalidate();
        }
      },
    });
    return () => {
      subscription.remove();
      revalidate.cancel();
      cancel();
      pending.current = false;
      // the focus reload above catches up with whatever the sync writes later
      manualSync.current = null;
    };
  }, [scope, active, cancel, reload]);

  const refresh = useMemoizedFn(() => {
    if (!scope || !active || manualSync.current) {
      return;
    }
    setRefreshing(true);
    if (!isSupportDBAccount(account) || currentPage?.source === 'api') {
      // nothing local to sync: read the local DB, else the API, again
      reload();
      return;
    }
    const sync: ManualSync = { wrote: false };
    manualSync.current = sync;
    syncSingleAddress(scope.address)
      .catch(error => {
        console.error('[TokenHistory] sync on refresh failed', error);
      })
      .finally(() => {
        if (manualSync.current !== sync) {
          return;
        }
        manualSync.current = null;
        if (sync.wrote || needsRead.current) {
          reload();
        } else if (!pending.current) {
          setRefreshing(false);
        }
      });
  });
  const loadMore = useMemoizedFn(() => {
    if (active && !pending.current && !loading && currentPage?.hasMore) {
      run(currentPage);
    }
  });
  return {
    list: currentPage?.list,
    source: currentPage?.source,
    loading: loading && !params[0],
    loadingMore: loading && !!params[0],
    noMore: !scope || currentPage?.hasMore === false,
    refreshing: !!scope && refreshing,
    refresh,
    loadMore,
  };
}
