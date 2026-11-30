import { useMemoizedFn, useRequest } from 'ahooks';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { uniqBy } from 'lodash';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { eventBus, EVENTS } from '@/utils/events';

const PAGE_SIZE = 20;
type HistoryPage<Item> = { list: Item[]; totalCount?: number };
type LoadedHistory<Item> = HistoryPage<Item> & {
  owner: string;
  nextStart: number;
};
type RequestKind = 'open' | 'more' | 'refresh';

export function useTransactionHistoryList<Item>(
  address: string | undefined,
  enabled: boolean,
  getPage: (
    address: string,
    start: number,
    limit: number,
  ) => Promise<HistoryPage<Item>>,
  key: (item: Item) => string,
  pending: (item: Item) => boolean,
) {
  const owner = address?.toLowerCase();
  const [data, setData] = useState<LoadedHistory<Item>>();
  const txList = data?.owner === owner ? data : undefined;
  const noMore =
    !txList ||
    (txList.totalCount != null && txList.nextStart >= txList.totalCount);
  const busy = useRef(false);
  const refreshQueued = useRef(false);
  const { run, cancel, params, loading } = useRequest(
    (_kind: RequestKind, addressAtRequest: string, start: number) =>
      getPage(addressAtRequest, start, PAGE_SIZE),
    {
      manual: true,
      onSuccess(page, [kind, addressAtRequest, start]) {
        const pageOwner = addressAtRequest.toLowerCase();
        setData(previous => {
          // The API can omit rows. Its offset counts every requested row.
          const next = {
            ...page,
            owner: pageOwner,
            nextStart: start + PAGE_SIZE,
          };
          if (previous?.owner !== pageOwner) return next;
          if (kind === 'more') {
            return {
              ...next,
              list: uniqBy([...previous.list, ...page.list], key),
            };
          }
          if (page.totalCount != null && page.totalCount <= PAGE_SIZE) {
            return next;
          }
          return {
            ...previous,
            totalCount: page.totalCount ?? previous.totalCount,
            list: uniqBy([...page.list, ...previous.list], key),
          };
        });
      },
      onFinally() {
        busy.current = false;
        if (refreshQueued.current) {
          refreshQueued.current = false;
          request('refresh');
        }
      },
    },
  );

  const request = useMemoizedFn((kind: RequestKind) => {
    if (!enabled || !address || (kind === 'more' && noMore)) return;
    if (busy.current) {
      if (kind === 'refresh') refreshQueued.current = true;
      return;
    }
    busy.current = true;
    run(kind, address, kind === 'more' && txList ? txList.nextStart : 0);
  });

  useLayoutEffect(() => {
    if (enabled && address) request('open');
    return () => {
      cancel();
      busy.current = false;
      refreshQueued.current = false;
    };
  }, [address, enabled, cancel, request]);

  const refresh = useMemoizedFn(() => request('refresh'));
  useEffect(() => {
    if (!enabled || !address) return;
    const onTransaction = (event?: { addressList?: string[] }) => {
      if (
        !event?.addressList ||
        event.addressList.some(item => isSameAddress(address, item))
      )
        refresh();
    };
    eventBus.addListener(EVENTS.RELOAD_TX, onTransaction);
    return () => {
      eventBus.removeListener(EVENTS.RELOAD_TX, onTransaction);
    };
  }, [address, enabled, refresh]);

  useEffect(() => {
    if (!enabled || loading || !txList?.list.some(pending)) return;
    // Each attempt has new params even when a fast failure batches the loading updates.
    const timer = setTimeout(refresh, 2000);
    return () => clearTimeout(timer);
  }, [enabled, loading, params, txList, pending, refresh]);

  const loadMore = useMemoizedFn(() => request('more'));
  return {
    txList,
    loading: loading && params?.[0] === 'open',
    loadingMore: loading && params?.[0] === 'more',
    loadMore,
    noMore,
  };
}
