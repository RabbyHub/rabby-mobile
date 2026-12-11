import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import React from 'react';

const mockBottomSheetFlatListProps = jest.fn();
const mockPresent = jest.fn();
const mockDismiss = jest.fn();
const mockScrollToOffset = jest.fn();
const mockPagerSetPage = jest.fn();
const mockPagerSetPageWithoutAnimation = jest.fn();

const mockUiRefreshTimeout = jest.fn();

jest.mock('@/assets2024/icons/perps/PerpsProMarketTabFavorite.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/core/apis/autoLock', () => ({
  uiRefreshTimeout: mockUiRefreshTimeout,
}));

jest.mock('react-native-pager-view', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return ReactModule.forwardRef(
    (
      { children, ...props }: { children: React.ReactNode },
      ref: React.Ref<unknown>,
    ) => {
      ReactModule.useImperativeHandle(ref, () => ({
        setPage: mockPagerSetPage,
        setPageWithoutAnimation: mockPagerSetPageWithoutAnimation,
      }));
      return ReactModule.createElement(View, props, children);
    },
  );
});

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return {
    __esModule: true,
    default: {
      ScrollView: ReactNative.ScrollView,
      Text: ReactNative.Text,
      View: ReactNative.View,
      createAnimatedComponent: (Component: React.ComponentType) => Component,
    },
    makeMutable: (initial: unknown) => {
      const mutable = { value: initial } as {
        value: unknown;
        get: () => unknown;
        set: (next: unknown) => void;
        modify: (mutator: (current: unknown) => unknown) => void;
      };
      mutable.get = () => mutable.value;
      mutable.set = next => {
        mutable.value = next;
      };
      mutable.modify = mutator => {
        mutable.value = mutator(mutable.value);
      };
      return mutable;
    },
    Easing: { bezier: jest.fn(() => jest.fn()) },
    ReduceMotion: { System: 'system' },
    cancelAnimation: jest.fn(),
    runOnJS: (callback: (...args: unknown[]) => unknown) => callback,
    useAnimatedScrollHandler:
      (handlers: { onScroll: (event: unknown) => void }) =>
      (event: { nativeEvent?: unknown }) =>
        handlers.onScroll(event.nativeEvent ?? event),
    useEvent:
      (handler: (event: object) => void) => (event: { nativeEvent?: object }) =>
        handler({
          ...(event.nativeEvent ?? event),
          eventName: 'onPageScroll',
        }),
    useSharedValue: (value: unknown) => ReactModule.useRef({ value }).current,
    useAnimatedStyle: (factory: () => object) => factory(),
    withTiming: (target: number) => target,
  };
});

jest.mock('@/assets2024/icons/perps/PerpsProFavoriteStar.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProFavoriteStarInactive.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProSortArrowDown.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/assets2024/icons/perps/PerpsProSortArrowUp.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/components', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');

  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (
        {
          children,
          onDismiss,
        }: {
          children: React.ReactNode;
          onDismiss?: () => void;
        },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          dismiss: () => {
            mockDismiss();
            onDismiss?.();
          },
          present: mockPresent,
        }));
        return ReactModule.createElement(
          View,
          { testID: 'market-selector-sheet' },
          children,
        );
      },
    ),
  };
});

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/hooks/lang', () => ({
  useAppLanguage: () => ({ currentLanguage: 'en-US' }),
}));

jest.mock('@/components/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));

jest.mock('@/components2024/SearchBar', () => {
  const ReactModule = require('react');
  const { TextInput } = require('react-native');
  return {
    NextSearchBar: ({
      onChangeText,
      value,
    }: {
      onChangeText: (value: string) => void;
      value: string;
    }) =>
      ReactModule.createElement(TextInput, {
        onChangeText,
        testID: 'market-search',
        value,
      }),
  };
});

jest.mock('./PerpsProMarketSearchBar', () => {
  const ReactModule = require('react');
  const { Pressable, Text, TextInput, View } = require('react-native');
  return {
    PerpsProMarketSearchBar: ReactModule.forwardRef(
      (
        {
          onChangeText,
          onFocusChange,
          value,
        }: {
          onChangeText: (value: string) => void;
          onFocusChange: (focused: boolean) => void;
          value: string;
        },
        ref: React.Ref<unknown>,
      ) => {
        const [focused, setFocused] = ReactModule.useState(false);
        const focus = () => {
          setFocused(true);
          onFocusChange(true);
        };
        const blur = () => {
          setFocused(false);
          onFocusChange(false);
        };
        ReactModule.useImperativeHandle(ref, () => ({
          blur,
          clear: () => undefined,
          focus,
        }));
        return ReactModule.createElement(
          View,
          null,
          ReactModule.createElement(TextInput, {
            onBlur: blur,
            onChangeText,
            onFocus: focus,
            testID: 'market-search',
            value,
          }),
          focused
            ? ReactModule.createElement(
                Pressable,
                {
                  onPress: () => {
                    onChangeText('');
                    blur();
                  },
                  testID: 'market-search-cancel',
                },
                ReactModule.createElement(Text, null, 'Cancel'),
              )
            : null,
        );
      },
    ),
  };
});

jest.mock('./usePerpsProMarketSelectorDismiss', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProMarketSelectorDismissProvider: ({
      children,
    }: {
      children: React.ReactNode;
    }) => children,
    PerpsProMarketSelectorEdgeDismiss: () => null,
    usePerpsProMarketSelectorDismiss: ({
      windowHeight,
    }: {
      windowHeight: number;
    }) => ({
      markDismissed: jest.fn(),
      markPresent: jest.fn(),
      stableWindowHeight: windowHeight,
    }),
  };
});

jest.mock('@/hooks/perps/usePerpsStore', () => {
  const { create } = require('zustand');
  const createMarketData = (index: number) => {
    const name = `MARKET${String(index).padStart(3, '0')}`;
    return {
      brief: `Market ${index}`,
      categoryId: index < 20 ? 'layer-one' : undefined,
      dayBaseVlm: String(index + 1),
      dayNtlVlm: String(index + 1),
      dexId: '',
      displayName: name,
      funding: '0.0001',
      index,
      logoUrl: `https://example.test/${name}.png`,
      markPx: String(index + 100),
      maxLeverage: 20,
      maxUsdValueSize: '1000000',
      midPx: String(index + 100),
      minLeverage: 1,
      name,
      openInterest: '1',
      oraclePx: String(index + 100),
      premium: '0',
      prevDayPx: String(index + 99),
      pxDecimals: 2,
      quoteAsset: 'USDC',
      szDecimals: 2,
    };
  };
  const marketData = Array.from({ length: 296 }, (_, index) =>
    createMarketData(index),
  );
  const buildMarketDataMap = (items: ReturnType<typeof createMarketData>[]) =>
    Object.fromEntries(items.map(item => [item.name, item]));
  const initialState = {
    categories: [
      {
        id: 'layer-one',
        is_disable: false,
        name: 'Layer 1',
        priority: 1,
      },
    ],
    favoriteMarkets: ['MARKET000', 'MARKET001'],
    marketData,
    marketDataMap: buildMarketDataMap(marketData),
    marketDataStatus: 'success',
  };
  const perpsStore = create(() => initialState);

  return {
    __resetStore: () => {
      perpsStore.setState(
        {
          ...initialState,
          favoriteMarkets: [...initialState.favoriteMarkets],
          marketData: [...marketData],
          marketDataMap: buildMarketDataMap(marketData),
        },
        true,
      );
    },
    __updateMarket: (
      canonicalCoin: string,
      patch: Partial<ReturnType<typeof createMarketData>>,
    ) => {
      perpsStore.setState((state: typeof initialState) => {
        const nextMarketData = state.marketData.map(item =>
          item.name === canonicalCoin ? { ...item, ...patch } : item,
        );
        return {
          marketData: nextMarketData,
          marketDataMap: buildMarketDataMap(nextMarketData),
        };
      }, false);
    },
    addFavoriteMarket: jest.fn(),
    perpsStore,
    removeFavoriteMarket: jest.fn((market: string) => {
      perpsStore.setState(
        (state: typeof initialState) => ({
          favoriteMarkets: state.favoriteMarkets.filter(
            item => item.toUpperCase() !== market.toUpperCase(),
          ),
        }),
        false,
      );
    }),
  };
});

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy(
      {},
      {
        get: (_target, key) => String(key),
      },
    );
    return {
      colorsTurbo,
      isLight: true,
      styles: getStyle({ colorsTurbo }),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const { FlatList, TouchableOpacity } = require('react-native');

  return {
    BottomSheetFlatList: ReactModule.forwardRef(
      (props: Record<string, unknown>, ref: React.Ref<unknown>) => {
        mockBottomSheetFlatListProps(props);
        ReactModule.useImperativeHandle(ref, () => ({
          scrollToOffset: mockScrollToOffset,
        }));
        return ReactModule.createElement(FlatList, {
          ...props,
        });
      },
    ),
    TouchableOpacity,
  };
});

jest.mock('@shopify/flash-list', () => {
  throw new Error('Selector integration must not load FlashList');
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { pair?: string }) =>
      options?.pair ? `${key}:${options.pair}` : key,
  }),
}));

jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({
    bottom: 0,
    left: 0,
    right: 0,
    top: 0,
  }),
}));

jest.mock('./PerpsProMarketLogo', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProMarketLogo: ({
      logoUrl,
      marketKey,
    }: {
      logoUrl: string;
      marketKey: string;
    }) =>
      ReactModule.createElement(View, {
        accessibilityLabel: `${marketKey}:${logoUrl}`,
      }),
  };
});

const { PerpsProMarketSelector } =
  require('./PerpsProMarketSelector') as typeof import('./PerpsProMarketSelector');
type PerpsProMarketSelectorHandle =
  import('./PerpsProMarketSelector').PerpsProMarketSelectorHandle;
const { resetPerpsProMarketSessionForTests } =
  require('../../session/perpsProMarketSession') as typeof import('../../session/perpsProMarketSession');
const { __resetStore, __updateMarket, removeFavoriteMarket } = jest.requireMock(
  '@/hooks/perps/usePerpsStore',
) as {
  __resetStore: () => void;
  __updateMarket: (
    canonicalCoin: string,
    patch: Record<string, unknown>,
  ) => void;
  removeFavoriteMarket: jest.Mock;
};

const getLatestListProps = (pageTab: string = 'all') => {
  const call = [...mockBottomSheetFlatListProps.mock.calls]
    .reverse()
    .find(
      ([props]) => props.testID === `perps-pro-market-flat-list-${pageTab}`,
    );
  if (!call) {
    throw new Error(`Missing rendered ${pageTab} market list`);
  }
  return call[0];
};

describe('PerpsProMarketSelector component', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    __resetStore();
    resetPerpsProMarketSessionForTests();
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('keeps the real virtualized list operable through full-catalog sorting and filtering', () => {
    const onClose = jest.fn();
    const onSelect = jest.fn();
    const selectorRef = React.createRef<PerpsProMarketSelectorHandle>();
    render(
      <PerpsProMarketSelector
        currentMarketKey="hyperliquid::MARKET000"
        onClose={onClose}
        onSelect={onSelect}
        ref={selectorRef}
      />,
    );

    expect(mockPresent).not.toHaveBeenCalled();
    act(() => {
      selectorRef.current?.present();
    });
    expect(mockPresent).toHaveBeenCalledTimes(1);
    // Supply the native layout pass before exercising dynamic Favorites.
    act(() => {
      screen.getAllByRole('tab').forEach((tab, index) => {
        fireEvent(tab, 'layout', {
          nativeEvent: {
            layout: { height: 34, width: 60, x: 16 + index * 76, y: 0 },
          },
        });
      });
    });
    expect(getLatestListProps().data).toHaveLength(296);
    expect(
      within(screen.getByTestId('perps-pro-market-page-all')).getAllByLabelText(
        /page\.perps\.pro\.marketSelector\.select:/,
      ).length,
    ).toBeLessThanOrEqual(12);

    const nameSortControl = screen.getByTestId('perps-pro-market-sort-name');
    const volumeSortControl = screen.getByTestId(
      'perps-pro-market-sort-volume',
    );
    const sequence = [
      nameSortControl,
      nameSortControl,
      volumeSortControl,
      volumeSortControl,
    ];

    for (let index = 0; index < 20; index += 1) {
      act(() => {
        fireEvent.press(sequence[index % sequence.length]);
      });
      act(() => {
        jest.runOnlyPendingTimers();
      });

      expect(getLatestListProps().data).toHaveLength(296);
      expect(
        within(
          screen.getByTestId('perps-pro-market-page-all'),
        ).getAllByLabelText(/page\.perps\.pro\.marketSelector\.select:/).length,
      ).toBeLessThanOrEqual(12);
    }

    const allPage = within(screen.getByTestId('perps-pro-market-page-all'));
    expect(
      allPage.getByLabelText(
        'page.perps.pro.marketSelector.select:MARKET000USDC',
      ).props.accessibilityState,
    ).toEqual({ selected: true });
    expect(
      allPage.getByLabelText(
        'page.perps.pro.marketSelector.removeFavorite:MARKET000USDC',
      ),
    ).toBeTruthy();
    expect(
      allPage.getByLabelText(
        'hyperliquid::MARKET000:https://example.test/MARKET000.png',
      ),
    ).toBeTruthy();
    expect(allPage.getByText('100')).toBeTruthy();
    expect(allPage.getByText('+1.01%')).toBeTruthy();

    const listRenderCountBeforeMarkUpdate =
      mockBottomSheetFlatListProps.mock.calls.length;
    const slotsBeforeMarkUpdate = getLatestListProps().data;
    act(() => {
      __updateMarket('MARKET000', { markPx: '150' });
    });
    expect(mockBottomSheetFlatListProps).toHaveBeenCalledTimes(
      listRenderCountBeforeMarkUpdate,
    );
    expect(getLatestListProps().data).toBe(slotsBeforeMarkUpdate);
    expect(allPage.getByText('150')).toBeTruthy();
    expect(allPage.getByText('+51.52%')).toBeTruthy();

    fireEvent(
      screen.getByTestId('perps-pro-market-flat-list-all'),
      'scrollEndDrag',
      {
        nativeEvent: {
          contentSize: {
            height: 60 * 296,
            width: 320,
          },
          contentOffset: {
            x: 0,
            y: 60 * 120,
          },
          layoutMeasurement: {
            height: 560,
            width: 320,
          },
        },
      },
    );
    act(() => {
      fireEvent.press(nameSortControl);
    });
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(mockScrollToOffset).toHaveBeenCalledWith({
      animated: false,
      offset: 0,
    });

    act(() => {
      fireEvent.press(
        screen.getByLabelText('page.perps.pro.marketSelector.favorites'),
      );
    });
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(getLatestListProps('favorites').data).toHaveLength(2);

    fireEvent.press(
      within(
        screen.getByTestId('perps-pro-market-page-favorites'),
      ).getByLabelText(
        'page.perps.pro.marketSelector.removeFavorite:MARKET000USDC',
      ),
      { stopPropagation: jest.fn() },
    );
    expect(removeFavoriteMarket).toHaveBeenCalledWith('MARKET000');
    expect(getLatestListProps('favorites').data).toHaveLength(1);

    act(() => {
      fireEvent(screen.getByTestId('market-search'), 'focus');
      fireEvent.changeText(screen.getByTestId('market-search'), 'MARKET295');
    });
    expect(
      screen.queryByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeNull();
    expect(screen.queryByText('page.perps.pro.marketSelector.all')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-pager')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-column-header')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-sort-name')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-sort-volume')).toBeNull();
    expect(getLatestListProps('search').data).toHaveLength(1);

    act(() => {
      fireEvent.press(screen.getByTestId('market-search-cancel'));
    });
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(getLatestListProps('favorites').data).toHaveLength(1);
    expect(
      screen.getByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeTruthy();
    expect(screen.getByTestId('perps-pro-market-column-header')).toBeTruthy();

    fireEvent.press(
      within(
        screen.getByTestId('perps-pro-market-page-favorites'),
      ).getByLabelText(
        'page.perps.pro.marketSelector.removeFavorite:MARKET001USDC',
      ),
      { stopPropagation: jest.fn() },
    );
    expect(removeFavoriteMarket).toHaveBeenCalledWith('MARKET001');
    expect(
      screen.queryByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeNull();
    expect(getLatestListProps('all').data).toHaveLength(296);

    act(() => {
      fireEvent(screen.getByTestId('market-search'), 'focus');
      fireEvent.changeText(screen.getByTestId('market-search'), 'MARKET295');
    });
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(getLatestListProps('search').data).toHaveLength(1);

    fireEvent.press(
      screen.getByLabelText(
        'page.perps.pro.marketSelector.select:MARKET295USDC',
      ),
    );
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalCoin: 'MARKET295',
        marketKey: 'hyperliquid::MARKET295',
      }),
    );
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the prior tab selected when the iOS pager emits a mount-time page-zero scroll after Search Cancel', () => {
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );

    act(() => {
      fireEvent.press(screen.getByTestId('perps-pro-market-tab-layer-one'));
      jest.runOnlyPendingTimers();
    });
    expect(
      screen.getByTestId('perps-pro-market-tab-layer-one').props
        .accessibilityState,
    ).toEqual({ selected: true });

    act(() => {
      fireEvent(screen.getByTestId('market-search'), 'focus');
    });
    expect(screen.queryByTestId('perps-pro-market-tabs')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-pager')).toBeNull();
    expect(getLatestListProps('search').data).toHaveLength(296);

    act(() => {
      fireEvent.press(screen.getByTestId('market-search-cancel'));
      jest.runOnlyPendingTimers();
    });
    fireEvent.scroll(screen.getByTestId('perps-pro-market-pager'), {
      nativeEvent: { contentOffset: { x: 0, y: 0 } },
    });

    expect(
      screen.getByTestId('perps-pro-market-tab-layer-one').props
        .accessibilityState,
    ).toEqual({ selected: true });
    expect(
      screen.getByTestId('perps-pro-market-tab-favorites').props
        .accessibilityState,
    ).toEqual({ selected: false });
  });

  it('resolves a touch intent from the latest market data and forwards cancellation by key', () => {
    const onRealtimeIntentCancel = jest.fn();
    const onRealtimeIntentStart = jest.fn();
    const selectorRef = React.createRef<PerpsProMarketSelectorHandle>();
    render(
      <PerpsProMarketSelector
        currentMarketKey="hyperliquid::MARKET000"
        onClose={jest.fn()}
        onRealtimeIntentCancel={onRealtimeIntentCancel}
        onRealtimeIntentStart={onRealtimeIntentStart}
        onSelect={jest.fn()}
        ref={selectorRef}
      />,
    );
    act(() => selectorRef.current?.present());
    act(() => {
      __updateMarket('MARKET295', { markPx: '777' });
    });
    const row = screen.getByLabelText(
      'page.perps.pro.marketSelector.select:MARKET295USDC',
    );

    fireEvent(row, 'pressIn');
    expect(onRealtimeIntentStart).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalCoin: 'MARKET295',
        marketKey: 'hyperliquid::MARKET295',
        price: 777,
      }),
    );

    fireEvent(row, 'pressOut');
    expect(onRealtimeIntentCancel).not.toHaveBeenCalled();
    act(() => jest.runOnlyPendingTimers());
    expect(onRealtimeIntentCancel).toHaveBeenCalledWith(
      'hyperliquid::MARKET295',
    );
  });
});
