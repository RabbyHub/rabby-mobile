import React from 'react';
import { ScrollView } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockLoadMore = jest.fn().mockResolvedValue(undefined);
let mockHistoryReady = true;

jest.mock('../hooks', () => ({
  useGasAccountHistory: () => ({
    ready: mockHistoryReady,
    loading: false,
    loadingMore: false,
    noMore: false,
    hasHistory: true,
    loadMore: mockLoadMore,
    txList: {
      rechargeList: [],
      withdrawList: [],
      list: Array.from({ length: 10 }, (_, index) => ({
        id: `history-${index}`,
        tx_id: `0xtx${index}`,
        chain_id: 'eth',
        user_addr: '0xuser',
        create_at: 1,
        usd_value: 1,
        history_type: 'recharge',
      })),
    },
  }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@rneui/themed', () => ({
  Skeleton: () => null,
}));

jest.mock('@/core/utils/startupDiagnostics', () => ({
  traceStartupDiagnostic: jest.fn(),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, isLight: true }),
}));

jest.mock('@/utils/number', () => ({
  formatUsdValue: (value: number) => `$${value}`,
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));

jest.mock('@/utils/time', () => ({
  sinceTime: () => 'now',
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));

jest.mock('./GiftInfoModal', () => ({
  GiftInfoModal: () => null,
}));

const { GasAccountHistory } =
  require('./History') as typeof import('./History');

const flushAutoLoad = () => {
  act(() => {
    jest.advanceTimersByTime(1000);
  });
};

const renderHistory = (height: number) => {
  const view = render(<GasAccountHistory />);
  const scroll = view.UNSAFE_getByType(ScrollView);
  fireEvent(scroll, 'layout', { nativeEvent: { layout: { height } } });
  fireEvent(scroll, 'contentSizeChange', 350, 500);

  return {
    drag(distanceFromEnd = 0) {
      const nativeEvent = {
        layoutMeasurement: { width: 350, height },
        contentSize: { width: 350, height: 500 },
        contentOffset: { x: 0, y: 500 - height - distanceFromEnd },
      };
      fireEvent(scroll, 'scrollBeginDrag', { nativeEvent });
      fireEvent.scroll(scroll, { timeStamp: Date.now(), nativeEvent });
      fireEvent(scroll, 'scrollEndDrag', { nativeEvent });
    },
    setReady(ready: boolean) {
      mockHistoryReady = ready;
      // Re-render the memoized component without another layout event.
      view.rerender(<GasAccountHistory listStyle={{}} />);
    },
  };
};

describe('GasAccountHistory', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockHistoryReady = true;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads another page when the initial content cannot leave the end threshold', () => {
    renderHistory(494);
    flushAutoLoad();
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
  });

  it('still prefetches near the end and retries at the bottom without a resize', () => {
    const { drag } = renderHistory(250);
    drag(200);
    expect(mockLoadMore).not.toHaveBeenCalled();
    drag(100);
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
    drag(50);
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
    drag();
    expect(mockLoadMore).toHaveBeenCalledTimes(2);
  });

  it.each([250, 400])('tries once per bottom drag at height %i', height => {
    const { drag } = renderHistory(height);
    drag();
    flushAutoLoad();
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
    drag();
    expect(mockLoadMore).toHaveBeenCalledTimes(2);
  });

  it('pauses automatic loading until the first page is ready again', () => {
    const { setReady } = renderHistory(400);
    setReady(false);
    flushAutoLoad();
    expect(mockLoadMore).not.toHaveBeenCalled();
    setReady(true);
    flushAutoLoad();
    expect(mockLoadMore).toHaveBeenCalledTimes(1);
  });
});
