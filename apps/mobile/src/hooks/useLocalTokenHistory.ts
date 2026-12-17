import { useEffect, useMemo, useRef, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { debounce } from 'lodash';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  HistoryItemEntity,
  type HistoryPageCursor,
} from '@/databases/entities/historyItem';
import { onAppOrmSyncEvents } from '@/databases/sync/_event';
import { accountStore } from '@/store/account';
import { getHistoryTrustedSigners } from '@/utils/historyTrustedSigners';
import type { KeyringAccountWithAlias } from '@/types/account';
import type { HistoryDisplayItem } from '@/types/history';
import { ensureHistoryListItemFromDb } from '@/utils/historyDisplay';

type HistoryWindow = {
  list: HistoryDisplayItem[];
  nextCursor?: HistoryPageCursor;
};

// Both the token screen and the approval sheet are read-only history consumers.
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
        if (ctx.success && isSameAddress(ctx.owner_addr, scope.address)) {
          revalidate();
        }
      },
    });
    return () => {
      subscription.remove();
      revalidate.cancel();
      cancel();
      pending.current = false;
    };
  }, [scope, active, cancel, reload]);

  const refresh = useMemoizedFn(() => {
    if (scope && active) {
      setRefreshing(true);
      reload();
    }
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
