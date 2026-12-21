import { useEffect, useMemo, useRef, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { debounce } from 'lodash';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  HistoryItemEntity,
  type HistoryPageCursor,
} from '@/databases/entities/historyItem';
import { onAppOrmSyncEvents } from '@/databases/sync/_event';
import { syncSingleAddress } from '@/databases/hooks/history';
import { accountStore } from '@/store/account';
import { isSupportDBAccount } from '@/utils/account';
import { getHistoryTrustedSigners } from '@/utils/historyTrustedSigners';
import type { KeyringAccountWithAlias } from '@/types/account';
import type { HistoryDisplayItem } from '@/types/history';
import { ensureHistoryListItemFromDb } from '@/utils/historyDisplay';

type HistoryWindow = {
  list: HistoryDisplayItem[];
  nextCursor?: HistoryPageCursor;
};

type ManualSync = { wrote: boolean };

// Both the token screen and the approval sheet read token history from the
// local DB. A pull to refresh runs the same incremental address sync as the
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
  const scope = useMemo(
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
  const [refreshing, setRefreshing] = useState(false);
  // useRequest commits the rows and cursor together, only for the latest
  // successful request. A failed refresh leaves the previous window usable.
  const { data, loading, params, run, cancel } = useRequest(
    async (previous?: HistoryWindow, count = pageSize) => {
      if (!scope) {
        return;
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
      const rows = page.items.map(item => ({
        ...ensureHistoryListItemFromDb(item),
        account: account ?? undefined,
        isSmallUsdTx: false,
        isShowSuccess: false,
      }));
      return {
        scope,
        list: previous ? previous.list.concat(rows) : rows,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      };
    },
    {
      manual: true,
      onBefore: () => {
        pending.current = true;
      },
      onFinally: () => {
        pending.current = false;
        setRefreshing(false);
      },
      onError,
    },
  );
  const currentPage = data?.scope === scope ? data : undefined;
  const reload = useMemoizedFn(() => {
    if (scope && active) {
      run(undefined, Math.max(pageSize, currentPage?.list.length ?? 0));
    }
  });
  useEffect(() => {
    if (!active || !scope) {
      setRefreshing(false);
      return;
    }
    reload();
    const revalidate = debounce(reload, 1000, {
      leading: true,
      trailing: true,
    });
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
    if (!isSupportDBAccount(account)) {
      // no address sync writes this account's history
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
        if (sync.wrote) {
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
    loading: loading && !params[0],
    loadingMore: loading && !!params[0],
    noMore: !scope || currentPage?.hasMore === false,
    refreshing: !!scope && refreshing,
    refresh,
    loadMore,
  };
}
