import React from 'react';
import { FlatList, Platform, View } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import type { HistoryDisplayItem } from '@/types/history';
import { HistoryList } from './HistoryGroupList';

// Component coverage: the list footer, empty-state, date-row and clipping
// contracts only;
// rows, skeletons and the empty illustration are presentation stubs.
jest.mock('../utils/bridgeHistory', () => ({
  isBridgeHistoryRow: (item: { kind?: string } | null | undefined) =>
    !!item && item.kind === 'bridge',
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-native-gesture-handler', () => ({
  RefreshControl: require('react-native').RefreshControl,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('@/utils/time', () => ({
  formatTimestamp: (time: number) => `day ${new Date(time).getDate()}`,
}));
jest.mock('../hook', () => ({
  useGetCexList: () => ({ getCexInfoByAddress: jest.fn() }),
}));
jest.mock('./HistoryItem', () => ({
  HistoryItem: ({ data }: { data: { id: string } }) => {
    const { Text } = require('react-native');
    return <Text>{data.id}</Text>;
  },
}));
jest.mock('@/screens/TransactionRecord/components/TransactionItem2025', () => ({
  TransactionItem: ({
    data,
    canCancel,
    isQueued,
    highlighted,
  }: {
    data: { nonce: number };
    canCancel?: boolean;
    isQueued?: boolean;
    highlighted?: boolean;
  }) => {
    const { Text } = require('react-native');
    const marks = [
      `#${data.nonce}`,
      canCancel && 'actions',
      isQueued && 'queued',
      highlighted && 'highlighted',
    ];
    return <Text>{marks.filter(Boolean).join(' ')}</Text>;
  },
}));
jest.mock('@/utils/chain', () => ({
  findChain: () => ({ serverId: 'eth' }),
}));
jest.mock('./SkeletonCard', () => ({
  SkeletonCard: () => {
    const { Text } = require('react-native');
    return <Text>skeleton</Text>;
  },
}));
jest.mock('./Empty', () => ({
  Empty: ({ title }: { title: string }) => {
    const { Text } = require('react-native');
    return <Text>{title}</Text>;
  },
}));

const NO_MORE = 'No more transactions in the last 90 days.';

const row = (id: string, time_at = 100) =>
  ({
    id,
    address: '0xa',
    chain: 'eth',
    time_at,
    project_item: null,
  } as unknown as HistoryDisplayItem);

// local time, like the grouping itself
const at = (day: number, hour: number) =>
  new Date(2026, 0, day, hour).getTime() / 1000;
const twoDays = [
  row('tx-1', at(2, 12)),
  row('tx-2', at(2, 8)),
  row('tx-3', at(1, 12)),
];

describe('HistoryList no-more footer', () => {
  it('shows the footer under the last row', () => {
    render(
      <HistoryList
        list={[row('tx-1'), row('tx-2')]}
        firstFetchDone
        noMoreText={NO_MORE}
      />,
    );

    expect(screen.getByText('tx-2')).toBeTruthy();
    expect(screen.getByText(NO_MORE)).toBeTruthy();
  });

  it('shows the 90-day empty state instead of the footer when there are no rows', () => {
    render(<HistoryList list={[]} firstFetchDone noMoreText={NO_MORE} />);

    expect(
      screen.getByText('page.activities.signedTx.empty.titleInLast90Days'),
    ).toBeTruthy();
    expect(screen.queryByText(NO_MORE)).toBeNull();
  });

  it('drops the 90-day wording for API-backed lists', () => {
    render(<HistoryList list={[]} firstFetchDone isNeedFetchFromApi />);

    expect(
      screen.getByText('page.activities.signedTx.empty.titleNoTransactions'),
    ).toBeTruthy();
  });

  it('hides the footer while the next page is loading', () => {
    render(
      <HistoryList
        list={[row('tx-1')]}
        firstFetchDone
        loadingMore
        noMoreText={NO_MORE}
      />,
    );

    expect(screen.getByText('skeleton')).toBeTruthy();
    expect(screen.queryByText(NO_MORE)).toBeNull();
  });
});

describe('HistoryList date rows', () => {
  it("shows one date per day, ahead of that day's rows", () => {
    render(<HistoryList list={twoDays} firstFetchDone />);

    expect(
      screen.getAllByText(/^(day|tx)/).map(node => node.props.children),
    ).toEqual(['day 2', 'tx-1', 'tx-2', 'day 1', 'tx-3']);
    expect(
      screen.UNSAFE_getByType(FlatList).props.stickyHeaderIndices,
    ).toBeUndefined();
  });

  it('pins the dates once a background is given', () => {
    render(
      <HistoryList
        list={twoDays}
        firstFetchDone
        stickyDateBackgroundColor="#fff"
      />,
    );

    expect(screen.UNSAFE_getByType(FlatList).props.stickyHeaderIndices).toEqual(
      [0, 3],
    );
  });

  it('swaps in the scroll view that tracks pinned rows only when pinning', () => {
    const { rerender } = render(<HistoryList list={twoDays} firstFetchDone />);
    expect(
      screen.UNSAFE_getByType(FlatList).props.renderScrollComponent,
    ).toBeUndefined();

    rerender(
      <HistoryList
        list={twoDays}
        firstFetchDone
        stickyDateBackgroundColor="#fff"
      />,
    );
    expect(
      screen.UNSAFE_getByType(FlatList).props.renderScrollComponent,
    ).toEqual(expect.any(Function));
  });

  it('skips the list header when pinning the dates', () => {
    render(
      <HistoryList
        list={twoDays}
        firstFetchDone
        stickyDateBackgroundColor="#fff"
        ListHeaderComponent={<View />}
      />,
    );

    expect(screen.UNSAFE_getByType(FlatList).props.stickyHeaderIndices).toEqual(
      [1, 4],
    );
  });

  it('reports only transactions as visible', () => {
    const onVisibleItemsChange = jest.fn();
    render(
      <HistoryList
        list={twoDays}
        firstFetchDone
        onVisibleItemsChange={onVisibleItemsChange}
      />,
    );

    const { data, onViewableItemsChanged } =
      screen.UNSAFE_getByType(FlatList).props;
    onViewableItemsChanged({
      viewableItems: data.map((item: unknown) => ({ item })),
      changed: [],
    });

    expect(onVisibleItemsChange).toHaveBeenCalledWith(twoDays);
  });
});

// React Native switches clipping off natively once an Android list has sticky
// headers, and that switch on a mounted list loses rows and crashes.
describe('HistoryList subview clipping', () => {
  const clipping = () =>
    screen.UNSAFE_getByType(FlatList).props.removeClippedSubviews;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is off on Android before the first pinned date arrives, and stays off', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { rerender } = render(
      <HistoryList list={[]} firstFetchDone stickyDateBackgroundColor="#fff" />,
    );
    expect(clipping()).toBe(false);

    rerender(
      <HistoryList
        list={twoDays}
        firstFetchDone
        stickyDateBackgroundColor="#fff"
      />,
    );
    expect(clipping()).toBe(false);
  });

  it('stays on for Android lists without pinned dates', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    render(<HistoryList list={twoDays} firstFetchDone />);

    expect(clipping()).toBe(true);
  });

  it('stays on for iOS, where pinned dates do not switch it', () => {
    render(
      <HistoryList
        list={twoDays}
        firstFetchDone
        stickyDateBackgroundColor="#fff"
      />,
    );

    expect(clipping()).toBe(true);
  });
});

// Android stretches the whole list, pinned date included, when a fling runs
// into the end of the rows loaded so far.
describe('HistoryList overscroll effect', () => {
  const overScrollMode = () =>
    screen.UNSAFE_getByType(FlatList).props.overScrollMode;

  it('is off once the dates are pinned', () => {
    render(
      <HistoryList
        list={twoDays}
        firstFetchDone
        stickyDateBackgroundColor="#fff"
      />,
    );

    expect(overScrollMode()).toBe('never');
  });

  it('keeps the platform default for lists without pinned dates', () => {
    render(<HistoryList list={twoDays} firstFetchDone />);

    expect(overScrollMode()).toBeUndefined();
  });
});

const localTx = (
  nonce: number,
  { address = '0xA', chainId = 1, isPending = true } = {},
) =>
  ({
    address,
    chainId,
    nonce,
    isPending,
    completedAt: isPending ? undefined : 1,
    maxGasTx: { hash: `0x${nonce}`, rawTx: {} },
  } as unknown as TransactionGroup);

const localRows = () =>
  screen.getAllByText(/^#/).map(node => node.props.children);

describe('HistoryList pending queue', () => {
  it('gives the actions to the first pending tx and marks the others as queued', () => {
    const txs = [
      localTx(102),
      localTx(101),
      localTx(100),
      localTx(7, { chainId: 56 }),
      localTx(99, { isPending: false }),
    ];
    render(<HistoryList list={txs} localTxList={txs} firstFetchDone />);

    expect(localRows()).toEqual([
      '#102 queued',
      '#101 queued',
      '#100 actions',
      '#7 actions',
      '#99',
    ]);
  });

  it('judges by the complete queue, not by the rows it shows', () => {
    render(
      <HistoryList
        list={[localTx(102)]}
        localTxList={[localTx(102), localTx(100)]}
        firstFetchDone
      />,
    );

    expect(localRows()).toEqual(['#102 queued']);
  });
});

describe('HistoryList locating the first pending tx', () => {
  const LIST_FRAME = { y: 100, height: 600 };
  const target = { address: '0xa', chainId: 1, nonce: 100 };
  const txs = [localTx(102), localTx(101), localTx(100)];
  const scrollToIndex = jest.fn();
  const onPendingTxLocated = jest.fn();
  let rowTop: number;

  const renderList = (
    list = txs,
    locatePendingTx: typeof target | null = target,
  ) => (
    <HistoryList
      list={list}
      localTxList={list}
      firstFetchDone
      stickyDateBackgroundColor="#fff"
      locatePendingTx={locatePendingTx ?? undefined}
      onPendingTxLocated={onPendingTxLocated}
    />
  );
  const passTime = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest
      .spyOn(FlatList.prototype, 'scrollToIndex')
      .mockImplementation(scrollToIndex);
    jest.spyOn(FlatList.prototype, 'getNativeScrollRef').mockReturnValue({
      measureInWindow: (
        cb: (x: number, y: number, w: number, h: number) => void,
      ) => cb(0, LIST_FRAME.y, 390, LIST_FRAME.height),
    } as never);
    jest
      .spyOn(View.prototype as unknown as View, 'measureInWindow')
      .mockImplementation(cb => cb(0, rowTop, 390, 120));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('only highlights a row that is already in full view, for 2 seconds', async () => {
    rowTop = 300;
    render(renderList());
    await passTime(500);

    expect(localRows()[2]).toBe('#100 actions highlighted');
    expect(scrollToIndex).not.toHaveBeenCalled();
    expect(onPendingTxLocated).toHaveBeenCalledTimes(1);

    await passTime(2000);
    expect(localRows()[2]).toBe('#100 actions');
  });

  it.each([
    ['its buttons are below the list', 600],
    ['a pinned date covers its top', 110],
  ])('scrolls first when %s', async (_, top) => {
    rowTop = top;
    render(renderList());
    await passTime(450);

    // row 0 is the date
    expect(scrollToIndex).toHaveBeenCalledWith({
      index: 3,
      viewPosition: 0.5,
      animated: true,
    });
    expect(localRows()[2]).toBe('#100 actions');

    await passTime(400);
    expect(localRows()[2]).toBe('#100 actions highlighted');
  });

  describe('in a row that is not rendered yet', () => {
    const scrollToOffset = jest.fn();
    const failToScroll = () =>
      act(async () => {
        screen
          .UNSAFE_getByType(FlatList)
          .props.onScrollToIndexFailed({ index: 3, averageItemLength: 100 });
      });

    beforeEach(() => {
      rowTop = 600;
      jest
        .spyOn(FlatList.prototype, 'scrollToOffset')
        .mockImplementation(scrollToOffset);
    });

    it('scrolls near it, then to where it is by then', async () => {
      const { rerender } = render(renderList());
      await passTime(450);
      scrollToIndex.mockClear();
      await failToScroll();
      expect(scrollToOffset).toHaveBeenCalledWith({
        offset: 300,
        animated: false,
      });

      rerender(renderList([localTx(101), localTx(100)]));
      await passTime(100);
      expect(scrollToIndex).toHaveBeenCalledTimes(1);
      expect(scrollToIndex).toHaveBeenCalledWith(
        expect.objectContaining({ index: 2 }),
      );
    });

    it.each([
      ['the tx has left the list', [localTx(102)], target],
      ['there is nothing to locate any more', txs, null],
    ])('gives up when %s', async (_, list, nextTarget) => {
      const { rerender } = render(renderList());
      await passTime(450);
      scrollToIndex.mockClear();
      await failToScroll();

      rerender(renderList(list, nextTarget));
      await passTime(100);
      expect(scrollToIndex).not.toHaveBeenCalled();
    });
  });

  it('waits for the list to know the tx as the first one', async () => {
    rowTop = 300;
    const { rerender } = render(renderList([...txs, localTx(99)]));
    await passTime(1000);
    expect(onPendingTxLocated).not.toHaveBeenCalled();

    rerender(renderList());
    await passTime(500);
    expect(localRows()[2]).toBe('#100 actions highlighted');
  });

  it('moves on to the new first tx when the target has just been confirmed', async () => {
    rowTop = 300;
    render(renderList([localTx(102), localTx(101)]));
    await passTime(500);

    expect(localRows()).toEqual(['#102 queued', '#101 actions highlighted']);
  });
});
