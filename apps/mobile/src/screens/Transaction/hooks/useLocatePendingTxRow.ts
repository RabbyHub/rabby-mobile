import {
  getFirstPendingNonce,
  type PendingTxTarget,
} from '@/utils/pendingTxQueue';
import { useLatest, useMemoizedFn } from 'ahooks';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { FlatList, View } from 'react-native';
import { createStore, type StoreApi } from 'zustand/vanilla';

const HIGHLIGHT_MS = 2000;
/** The pop / push that reveals the list, and an animated scroll in it. */
const TRANSITION_MS = 400;
/** Lets the rows around a far target render before scrolling to it again. */
const SCROLL_RETRY_MS = 100;

type Frame = { top: number; bottom: number };

const measureFrame = (view: View) =>
  new Promise<Frame>(resolve => {
    view.measureInWindow((_x, y, _width, height) =>
      resolve({ top: y, bottom: y + height }),
    );
  });

export type HighlightedRowStore = StoreApi<{ key: string | null }>;

/**
 * Brings the first pending tx of `target`'s address and network into view and
 * highlights its row. Waits until the list knows that tx as the first one, so
 * the row is the one showing Cancel / Speed Up.
 */
export function useLocatePendingTxRow<Row>({
  target,
  rows,
  firstPendingNonces,
  findRow,
  listRef,
  coveredTop,
  coveredBottom,
  onLocated,
}: {
  target?: PendingTxTarget;
  rows: Row[];
  firstPendingNonces: ReadonlyMap<string, number>;
  findRow: (
    rows: Row[],
    tx: PendingTxTarget,
  ) => { index: number; key: string } | undefined;
  listRef: RefObject<FlatList<Row> | null>;
  /** Heights of the list covered by a pinned row / the screen's bottom inset. */
  coveredTop: number;
  coveredBottom: number;
  onLocated?: () => void;
}) {
  const [highlightedRowStore] = useState<HighlightedRowStore>(() =>
    createStore<{ key: string | null }>(() => ({ key: null })),
  );
  const rowViewsRef = useRef(new Map<string, View>());
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  const wait = (ms: number) =>
    new Promise<void>(resolve => {
      const timer = setTimeout(() => {
        timersRef.current.delete(timer);
        resolve();
      }, ms);
      timersRef.current.add(timer);
    });

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const registerRow = useMemoizedFn((key: string, view: View | null) => {
    if (view) {
      rowViewsRef.current.set(key, view);
    } else {
      rowViewsRef.current.delete(key);
    }
  });

  const isRowFullyVisible = async (key: string) => {
    const row = rowViewsRef.current.get(key);
    const list = listRef.current?.getNativeScrollRef();
    if (!row || !list) {
      return false;
    }
    const [rowFrame, listFrame] = await Promise.all([
      measureFrame(row),
      measureFrame(list as View),
    ]);
    return (
      rowFrame.top >= listFrame.top + coveredTop &&
      rowFrame.bottom <= listFrame.bottom - coveredBottom
    );
  };

  const firstNonce = target
    ? getFirstPendingNonce(firstPendingNonces, target)
    : undefined;
  // an earlier nonce still first means the list has not caught up yet
  const located =
    target && firstNonce !== undefined && firstNonce >= target.nonce
      ? findRow(rows, { ...target, nonce: firstNonce })
      : undefined;
  const locatedKey = located?.key;
  // rows can move while the list is being revealed or scrolled
  const locatedRef = useLatest(located);

  const scrollToRow = (index: number) =>
    listRef.current?.scrollToIndex({
      index,
      viewPosition: 0.5,
      animated: true,
    });

  const locate = useMemoizedFn(async (key: string, isStale: () => boolean) => {
    await wait(TRANSITION_MS);
    if (isStale()) {
      return;
    }
    if (!(await isRowFullyVisible(key))) {
      if (isStale() || !locatedRef.current) {
        return;
      }
      scrollToRow(locatedRef.current.index);
      await wait(TRANSITION_MS);
      if (isStale()) {
        return;
      }
    }
    highlightedRowStore.setState({ key });
    wait(HIGHLIGHT_MS).then(() => {
      if (highlightedRowStore.getState().key === key) {
        highlightedRowStore.setState({ key: null });
      }
    });
    onLocated?.();
  });

  useEffect(() => {
    if (!target || !locatedKey) {
      return;
    }
    let stale = false;
    locate(locatedKey, () => stale);
    return () => {
      stale = true;
    };
  }, [target, locatedKey, locate]);

  const onScrollToIndexFailed = useMemoizedFn(
    async (info: { index: number; averageItemLength: number }) => {
      const key = locatedRef.current?.key;
      if (!key) {
        return;
      }
      listRef.current?.scrollToOffset({
        offset: info.averageItemLength * info.index,
        animated: false,
      });
      await wait(SCROLL_RETRY_MS);
      // the list may be a different one by now, and an index past its end throws
      if (locatedRef.current?.key === key) {
        scrollToRow(locatedRef.current.index);
      }
    },
  );

  return { highlightedRowStore, registerRow, onScrollToIndexFailed };
}
