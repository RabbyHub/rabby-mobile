import React, { Profiler } from 'react';
import { Platform } from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import { NavigationContext } from '@react-navigation/native';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { StoreApi, UseBoundStore } from 'zustand';
import type { MarketData } from '@/hooks/perps/usePerpsStore';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { PerpsMarketHomeList } from './PerpsMarketHomeList';

const mockNavigationListeners = {
  focus: new Set<() => void>(),
  blur: new Set<() => void>(),
};
const mockNavigation = {
  focused: true,
  isFocused: () => mockNavigation.focused,
  addListener: (event: 'focus' | 'blur', listener: () => void) => {
    mockNavigationListeners[event].add(listener);
    return () => mockNavigationListeners[event].delete(listener);
  },
};
const mockRowRender = jest.fn();
const mockHeaderRender = jest.fn();
const mockTranslate = (key: string) => key;

jest.mock('@/core/dimensions', () => ({
  useWindowDimensions: jest.fn(() => ({
    width: 360,
    height: 720,
    scale: 3,
    fontScale: 1,
  })),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mockTranslate }),
}));
jest.mock('@/hooks/lang', () => ({
  useAppLanguage: () => ({ currentLanguage: 'en' }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: { card: {} } }),
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  // Exercise real Zustand subscriptions with a bounded market fixture. Native
  // Perps services and network convergence are outside this component contract.
  perpsStore: require('zustand').create(() => ({
    marketData: [],
    marketDataMap: {},
    favoriteMarkets: [],
    categories: [],
    unrelated: 0,
  })),
}));
jest.mock('./PerpsMarketItem', () => {
  const ReactModule = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    PerpsMarketItem: ({ item, rank, onPress }) => {
      mockRowRender(item.name);
      return ReactModule.createElement(
        Pressable,
        { onPress, testID: `market-${rank ?? 'unranked'}-${item.name}` },
        ReactModule.createElement(
          Text,
          null,
          `${item.name}:${item.markPx}:${rank ?? 'unranked'}`,
        ),
      );
    },
  };
});
jest.mock('./PerpsCategorySectionHeader', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    PerpsCategorySectionHeader: ({ cfg }) => {
      mockHeaderRender(cfg.id);
      return ReactModule.createElement(
        Text,
        { testID: `category-${cfg.id}` },
        cfg.label,
      );
    },
  };
});

type MarketFixture = {
  marketData: MarketData[];
  marketDataMap: Record<string, MarketData>;
  favoriteMarkets: string[];
  categories: { id: string; name: string; translations?: { en: string } }[];
  unrelated: number;
};
const mockStore = perpsStore as unknown as UseBoundStore<
  StoreApi<MarketFixture>
>;

const market = (
  name: string,
  markPx: string,
  dayNtlVlm: string,
  categoryId = 'crypto',
) => ({ name, markPx, dayNtlVlm, categoryId } as MarketData);

function setMarkets(marketData: MarketData[]) {
  mockStore.setState({
    marketData,
    marketDataMap: Object.fromEntries(
      marketData.map(item => [item.name, item]),
    ),
  });
}

function setFocused(focused: boolean) {
  act(() => {
    mockNavigation.focused = focused;
    mockNavigationListeners[focused ? 'focus' : 'blur'].forEach(listener =>
      listener(),
    );
  });
}

describe('PerpsMarketHomeList activity', () => {
  beforeEach(() => {
    mockNavigation.focused = true;
    mockNavigationListeners.focus.clear();
    mockNavigationListeners.blur.clear();
    setMarkets([market('BTC', '100', '20'), market('ETH', '10', '10')]);
    mockStore.setState({
      favoriteMarkets: [],
      categories: [],
      unrelated: 0,
    });
  });

  it('covers the Android window, pauses remaining sections on blur and reads current quotes on resume', () => {
    jest.useFakeTimers();
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      const categories = ['one', 'two', 'three', 'four'].map(id => ({
        id,
        name: id,
      }));
      const quotes = categories.flatMap(({ id }) =>
        Array.from({ length: 5 }, (_, index) =>
          market(id + index, '100', '20', id),
        ),
      );
      setMarkets(quotes);
      mockStore.setState({ categories });
      const screen = render(
        <NavigationContext.Provider value={mockNavigation as never}>
          <PerpsMarketHomeList onItemPress={jest.fn()} />
        </NavigationContext.Provider>,
      );
      expect(screen.getByTestId('category-topVolume')).toBeTruthy();
      expect(screen.getByTestId('category-one')).toBeTruthy();
      // The first card and one row of the next fill the usable viewport.
      expect(screen.getByText('one0:100:unranked')).toBeTruthy();
      expect(screen.queryByText('one1:100:unranked')).toBeNull();
      expect(screen.queryByTestId('category-two')).toBeNull();
      setFocused(false);
      act(() => {
        jest.advanceTimersByTime(500);
        setMarkets(quotes.map(q => ({ ...q, markPx: '999' })));
      });
      expect(screen.queryByTestId('category-two')).toBeNull();
      setFocused(true);
      act(() => {
        jest.advanceTimersByTime(20);
      });
      expect(screen.getByText('two0:999:unranked')).toBeTruthy();
      expect(screen.queryByTestId('category-three')).toBeNull();
      act(() => {
        jest.advanceTimersByTime(20);
      });
      act(() => {
        jest.advanceTimersByTime(20);
      });
      expect(screen.getByText('four0:999:unranked')).toBeTruthy();
      expect(screen.queryByText('four4:999:unranked')).toBeNull();
      act(() => {
        jest.advanceTimersByTime(20);
      });
      expect(screen.getByText('four4:999:unranked')).toBeTruthy();
      screen.unmount();
      expect(mockNavigationListeners.focus.size).toBe(0);
      expect(mockNavigationListeners.blur.size).toBe(0);
    } finally {
      os.restore();
      jest.useRealTimers();
    }
  });

  it('fills newly exposed rows synchronously when the fixed action row disappears', () => {
    jest.useFakeTimers();
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      const quotes = Array.from({ length: 20 }, (_, i) =>
        market(`COIN${i}`, '10', '1'),
      );
      setMarkets(quotes);
      mockStore.setState({ favoriteMarkets: quotes.map(q => q.name) });
      const list = (footerHeight: number) => (
        <NavigationContext.Provider value={mockNavigation as never}>
          <PerpsMarketHomeList
            footerHeight={footerHeight}
            onItemPress={jest.fn()}
          />
        </NavigationContext.Provider>
      );
      const screen = render(list(108));
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(6);
      screen.rerender(list(0));
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(7);
      screen.rerender(list(108));
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(7);
      act(() => jest.advanceTimersByTime(20));
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(12);
      screen.unmount();
    } finally {
      os.restore();
      jest.useRealTimers();
    }
  });

  it('bounds large favorites by rows, fills a taller window immediately and cancels remaining work', () => {
    jest.useFakeTimers();
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    const dimensions = jest.mocked(useWindowDimensions);
    try {
      const quotes = Array.from({ length: 40 }, (_, i) =>
        market(`COIN${i}`, '10', '1'),
      );
      setMarkets(quotes);
      mockStore.setState({ favoriteMarkets: quotes.map(q => q.name) });
      const renderList = () => (
        <NavigationContext.Provider value={mockNavigation as never}>
          <PerpsMarketHomeList onItemPress={jest.fn()} />
        </NavigationContext.Provider>
      );
      const screen = render(renderList());
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(7);
      expect(screen.queryByTestId('category-topVolume')).toBeNull();
      act(() => {
        jest.advanceTimersByTime(20);
      });
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(12);
      dimensions.mockReturnValue({
        width: 640,
        height: 1280,
        scale: 2,
        fontScale: 1,
      });
      screen.rerender(renderList());
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(15);
      dimensions.mockReturnValue({
        width: 360,
        height: 720,
        scale: 3,
        fontScale: 1,
      });
      screen.rerender(renderList());
      expect(screen.getAllByText(/:unranked$/)).toHaveLength(15);
      screen.unmount();
      mockRowRender.mockClear();
      act(() => {
        jest.advanceTimersByTime(500);
      });
      expect(mockRowRender).not.toHaveBeenCalled();
      expect(mockNavigationListeners.focus.size).toBe(0);
      expect(mockNavigationListeners.blur.size).toBe(0);
    } finally {
      dimensions.mockReturnValue({
        width: 360,
        height: 720,
        scale: 3,
        fontScale: 1,
      });
      os.restore();
      jest.useRealTimers();
    }
  });

  it('publishes only the changed quote while ranks and membership are stable', () => {
    const onItemPress = jest.fn();
    const screen = render(<PerpsMarketHomeList onItemPress={onItemPress} />);
    mockHeaderRender.mockClear();
    mockRowRender.mockClear();
    for (let tick = 1; tick <= 12; tick++) {
      act(() => {
        setMarkets([
          market('BTC', String(100 + tick), '20'),
          { ...market('ETH', '10', '10'), midPx: String(10 + tick) },
        ]);
      });
    }

    expect(mockHeaderRender).not.toHaveBeenCalled();
    expect(mockRowRender.mock.calls).toEqual(
      Array.from({ length: 12 }, () => ['BTC']),
    );
    expect(screen.getByText('BTC:112:1')).toBeTruthy();
    expect(screen.getByText('ETH:10:2')).toBeTruthy();

    act(() =>
      setMarkets([market('BTC', '113', '20'), market('ETH', '12', '30')]),
    );
    expect(screen.getByText('ETH:12:1')).toBeTruthy();
    fireEvent.press(screen.getByTestId('market-1-ETH'));
    expect(onItemPress).toHaveBeenCalledWith('ETH');
  });

  it('pauses hidden ticker renders, keeps the source live, then catches up once', () => {
    const onRender = jest.fn();
    const onItemPress = jest.fn();
    const screen = render(
      <Profiler id="market-list" onRender={onRender}>
        <PerpsMarketHomeList onItemPress={onItemPress} />
      </Profiler>,
    );
    expect(screen.getByText('BTC:100:1')).toBeTruthy();

    act(() => {
      setMarkets([market('BTC', '101', '20'), market('ETH', '11', '10')]);
    });
    expect(screen.getByText('BTC:101:1')).toBeTruthy();

    setFocused(false);
    const beforeHiddenUpdates = onRender.mock.calls.length;
    for (let tick = 1; tick <= 12; tick++) {
      act(() => {
        setMarkets([
          market('BTC', String(101 + tick), '20'),
          market('ETH', String(11 + tick), '30'),
        ]);
      });
    }

    expect(mockStore.getState().marketData[0].markPx).toBe('113');
    expect(onRender).toHaveBeenCalledTimes(beforeHiddenUpdates);
    expect(screen.getByText('BTC:101:1')).toBeTruthy();

    setFocused(true);
    expect(onRender).toHaveBeenCalledTimes(beforeHiddenUpdates + 1);
    expect(screen.getByText('ETH:23:1')).toBeTruthy();
    expect(screen.getByText('BTC:113:2')).toBeTruthy();
    fireEvent.press(screen.getByTestId('market-1-ETH'));
    expect(onItemPress).toHaveBeenCalledWith('ETH');

    const beforeUnrelatedUpdate = onRender.mock.calls.length;
    act(() => mockStore.setState({ unrelated: 1 }));
    expect(onRender).toHaveBeenCalledTimes(beforeUnrelatedUpdate);
  });

  it('publishes latest hidden favorites and translated category membership on focus', () => {
    const screen = render(<PerpsMarketHomeList onItemPress={jest.fn()} />);
    setFocused(false);
    act(() => {
      mockStore.setState({ favoriteMarkets: ['btc'] });
    });
    act(() => {
      mockStore.setState({
        favoriteMarkets: ['eth'],
        categories: [
          {
            id: 'crypto',
            name: 'Crypto',
            translations: { en: 'Crypto latest' },
          },
        ],
      });
    });
    expect(screen.queryByTestId('category-favorite')).toBeNull();
    expect(screen.queryByTestId('category-crypto')).toBeNull();

    setFocused(true);
    expect(screen.getByTestId('category-favorite')).toBeTruthy();
    expect(screen.getByText('Crypto latest')).toBeTruthy();
    // ETH appears in favorites and its category; BTC only in its category.
    expect(screen.getAllByText('ETH:10:unranked')).toHaveLength(2);
    expect(screen.getAllByText('BTC:100:unranked')).toHaveLength(1);
  });

  it('starts covered without a live source subscription and removes listeners on unmount', () => {
    mockNavigation.focused = false;
    const originalSubscribe = mockStore.subscribe;
    const liveSubscriptions = new Set<() => void>();
    const subscribeSpy = jest
      .spyOn(mockStore, 'subscribe')
      .mockImplementation(listener => {
        const unsubscribe = originalSubscribe(listener);
        liveSubscriptions.add(unsubscribe);
        return () => {
          liveSubscriptions.delete(unsubscribe);
          unsubscribe();
        };
      });
    let screen: ReturnType<typeof render> | undefined;
    try {
      screen = render(<PerpsMarketHomeList onItemPress={jest.fn()} />);
      expect(liveSubscriptions.size).toBe(0);
      act(() => {
        setMarkets([market('SOL', '30', '50')]);
      });
      expect(screen.queryByText('SOL:30:1')).toBeNull();

      setFocused(true);
      expect(liveSubscriptions.size).toBe(1);
      expect(screen.getByText('SOL:30:1')).toBeTruthy();
      setFocused(false);
      expect(liveSubscriptions.size).toBe(0);
      setFocused(true);
      expect(liveSubscriptions.size).toBe(1);

      screen.unmount();
      screen = undefined;
      expect(liveSubscriptions.size).toBe(0);
      expect(mockNavigationListeners.focus.size).toBe(0);
      expect(mockNavigationListeners.blur.size).toBe(0);
    } finally {
      screen?.unmount();
      subscribeSpy.mockRestore();
    }
  });
});
