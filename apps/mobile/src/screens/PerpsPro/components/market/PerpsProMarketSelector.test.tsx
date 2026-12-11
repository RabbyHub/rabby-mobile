import { act, fireEvent, render, screen } from '@testing-library/react-native';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Keyboard, StyleSheet } from 'react-native';

const mockPresent = jest.fn();
const mockDismiss = jest.fn();
const mockBottomSheetModalProps = jest.fn();
const mockMarketListProps = jest.fn();
const mockScrollToTopIfNeeded = jest.fn();
const mockMarkDismissed = jest.fn();
const mockMarkPresent = jest.fn();
const mockMakeBottomSheetProps = jest.fn(() => ({}));
const mockPagerSetPage = jest.fn();
const mockPagerSetPageWithoutAnimation = jest.fn();
const mockAnimatedStyles = jest.fn();
let mockSelectorIsIOS = true;
let mockLanguage = 'en-US';

const mockUiRefreshTimeout = jest.fn();

jest.mock('@/assets2024/icons/perps/PerpsProMarketTabFavorite.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});

jest.mock('@/core/apis/autoLock', () => ({
  uiRefreshTimeout: mockUiRefreshTimeout,
}));

jest.mock('@/core/native/utils', () => ({
  get IS_IOS() {
    return mockSelectorIsIOS;
  },
}));

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  const ReactNative = require('react-native');
  return {
    __esModule: true,
    default: { Text: ReactNative.Text, View: ReactNative.View },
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
    useAnimatedStyle: (factory: () => object) => {
      const style = factory();
      mockAnimatedStyles(style);
      return style;
    },
    useSharedValue: (value: unknown) => ReactModule.useRef({ value }).current,
    withTiming: (target: number) => target,
  };
});

jest.mock('./PerpsProMarketPager', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    PerpsProMarketPager: ReactModule.forwardRef(
      (
        {
          children,
          onPagePreview,
          onPageSelected,
          ...props
        }: {
          children: React.ReactNode;
          onPagePreview: (position: number | null) => void;
          onPageSelected: (position: number) => void;
        },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          setPage: mockPagerSetPage,
          setPageWithoutAnimation: mockPagerSetPageWithoutAnimation,
        }));
        return ReactModule.createElement(
          View,
          { ...props, onPagePreview, onPageSelected },
          children,
        );
      },
    ),
  };
});

jest.mock('@/assets2024/icons/perps/PerpsProSortArrowDown.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, {
      ...props,
      testID: 'sort-arrow-down',
    });
});

jest.mock('@/assets2024/icons/perps/PerpsProSortArrowUp.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, {
      ...props,
      testID: 'sort-arrow-up',
    });
});

jest.mock('@/components', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');

  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      (
        props: {
          children: React.ReactNode;
          [key: string]: unknown;
        },
        ref: React.Ref<unknown>,
      ) => {
        const { children, ...modalProps } = props;
        mockBottomSheetModalProps(modalProps);
        ReactModule.useImperativeHandle(ref, () => ({
          dismiss: mockDismiss,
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
  useAppLanguage: () => ({ currentLanguage: mockLanguage }),
}));

jest.mock('@/components/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: (props: object) => mockMakeBottomSheetProps(props),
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
          placeholder,
          style,
          value,
        }: {
          onChangeText: (value: string) => void;
          onFocusChange: (focused: boolean) => void;
          placeholder: string;
          style: object;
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
          {
            accessibilityLabel: placeholder,
            style,
            testID: 'perps-pro-market-search-container',
          },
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
      markDismissed: mockMarkDismissed,
      markPresent: mockMarkPresent,
      stableWindowHeight: windowHeight,
    }),
  };
});

jest.mock('@/hooks/perps/usePerpsStore', () => {
  const initialMarketData = [
    {
      dayBaseVlm: '100',
      dayNtlVlm: '1000000',
      categoryId: '',
      dexId: '',
      displayName: 'BTC',
      funding: '0.0001',
      index: 0,
      logoUrl: '',
      markPx: '64000',
      maxLeverage: 40,
      maxUsdValueSize: '1000000',
      midPx: '64000',
      minLeverage: 1,
      name: 'BTC',
      openInterest: '1',
      oraclePx: '64000',
      premium: '0',
      prevDayPx: '63000',
      pxDecimals: 0,
      quoteAsset: 'USDC',
      szDecimals: 5,
    },
    {
      dayBaseVlm: '200',
      dayNtlVlm: '2000000',
      categoryId: '',
      dexId: '',
      displayName: 'ETH',
      funding: '0.0002',
      index: 1,
      logoUrl: '',
      markPx: '3200',
      maxLeverage: 25,
      maxUsdValueSize: '1000000',
      midPx: '3200',
      minLeverage: 1,
      name: 'ETH',
      openInterest: '2',
      oraclePx: '3200',
      premium: '0',
      prevDayPx: '3100',
      pxDecimals: 1,
      quoteAsset: 'USDC',
      szDecimals: 4,
    },
    {
      dayBaseVlm: '50',
      dayNtlVlm: '500000',
      categoryId: '',
      dexId: '',
      displayName: 'SOL',
      funding: '0.0003',
      index: 2,
      logoUrl: '',
      markPx: '180',
      maxLeverage: 20,
      maxUsdValueSize: '1000000',
      midPx: '180',
      minLeverage: 1,
      name: 'SOL',
      openInterest: '3',
      oraclePx: '180',
      premium: '0',
      prevDayPx: '175',
      pxDecimals: 2,
      quoteAsset: 'USDC',
      szDecimals: 2,
    },
  ];
  const state = {
    categories: [] as Array<{
      id: string;
      is_disable: boolean;
      name: string;
      priority: number;
      translations: Record<string, string>;
    }>,
    favoriteMarkets: [],
    marketData: [...initialMarketData],
    marketDataMap: Object.fromEntries(
      initialMarketData.map(item => [item.name, item]),
    ),
    marketDataStatus: 'success',
  };
  const perpsStore = Object.assign(
    jest.fn((selector: (current: typeof state) => unknown) => selector(state)),
    {
      getState: () => state,
    },
  );

  return {
    __resetMarketData: () => {
      state.marketData = [...initialMarketData];
      state.marketDataMap = Object.fromEntries(
        state.marketData.map(item => [item.name, item]),
      );
    },
    __setMarketData: (marketData: typeof initialMarketData) => {
      state.marketData = marketData;
      state.marketDataMap = Object.fromEntries(
        marketData.map(item => [item.name, item]),
      );
    },
    __setFavoriteMarkets: (favoriteMarkets: string[]) => {
      state.favoriteMarkets = favoriteMarkets;
    },
    __setCategories: (categories: typeof state.categories) => {
      state.categories = categories;
    },
    addFavoriteMarket: jest.fn(),
    perpsStore,
    removeFavoriteMarket: jest.fn(),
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
  const { TouchableOpacity, View } = require('react-native');
  return {
    BottomSheetBackdrop: View,
    TouchableOpacity,
  };
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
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

jest.mock('./PerpsProMarketList', () => {
  const ReactModule = require('react');
  const { Pressable, Text, View } = require('react-native');
  return {
    PerpsProMarketList: ReactModule.forwardRef(
      (
        props: {
          data: {
            canonicalCoin: string;
            marketKey: string;
            slotKey: string;
          }[];
          onSelect: (marketKey: string) => void;
          pageTab: string;
          renderProfile: 'active' | 'prepared';
        },
        ref: React.Ref<unknown>,
      ) => {
        mockMarketListProps(props);
        ReactModule.useImperativeHandle(ref, () => ({
          scrollToTopIfNeeded: mockScrollToTopIfNeeded,
        }));
        return ReactModule.createElement(
          View,
          {
            testID: `perps-pro-market-list-${props.pageTab}`,
          },
          props.data.slice(0, 10).map(slot => {
            const { perpsStore } = require('@/hooks/perps/usePerpsStore');
            const source =
              perpsStore.getState().marketDataMap[slot.canonicalCoin];
            const displayBase = source?.displayName.includes(':')
              ? source.displayName.split(':').slice(-1)[0]
              : source?.displayName;
            const displayPair = source
              ? `${displayBase}${source.quoteAsset}`
              : null;
            return displayPair
              ? ReactModule.createElement(
                  Pressable,
                  {
                    key: slot.slotKey,
                    onPress: () => props.onSelect(slot.marketKey),
                    testID: `market-row-${displayPair}`,
                  },
                  ReactModule.createElement(Text, null, displayPair),
                )
              : null;
          }),
        );
      },
    ),
  };
});

const { PerpsProMarketSelector } =
  require('./PerpsProMarketSelector') as typeof import('./PerpsProMarketSelector');
const { resetPerpsProMarketSessionForTests } =
  require('../../session/perpsProMarketSession') as typeof import('../../session/perpsProMarketSession');
type MarketData = import('@/hooks/perps/usePerpsStore').MarketData;
type PerpsProMarketSelectorHandle =
  import('./PerpsProMarketSelector').PerpsProMarketSelectorHandle;
const {
  __resetMarketData,
  __setCategories,
  __setFavoriteMarkets,
  __setMarketData,
} = jest.requireMock('@/hooks/perps/usePerpsStore') as {
  __resetMarketData: () => void;
  __setCategories: (
    categories: Array<{
      id: string;
      is_disable: boolean;
      name: string;
      priority: number;
      translations: Record<string, string>;
    }>,
  ) => void;
  __setFavoriteMarkets: (favoriteMarkets: string[]) => void;
  __setMarketData: (marketData: MarketData[]) => void;
};
const { perpsStore: mockPerpsStore } = jest.requireMock(
  '@/hooks/perps/usePerpsStore',
) as {
  perpsStore: {
    getState: () => {
      marketData: MarketData[];
      marketDataMap: Record<string, MarketData>;
    };
  };
};

const createAllTabMarketData = () =>
  Array.from({ length: 296 }, (_, index): MarketData => {
    const name = `MARKET${String(index).padStart(3, '0')}`;
    return {
      dayBaseVlm: String(index + 1),
      dayNtlVlm: String(index + 1),
      dexId: '',
      displayName: name,
      funding: '0.0001',
      index,
      logoUrl: '',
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
  });

const getRowsFromListProps = (props: {
  data: { canonicalCoin: string; marketKey: string }[];
}) =>
  props.data.map(slot => {
    const source = mockPerpsStore.getState().marketDataMap[slot.canonicalCoin];
    if (!source) {
      throw new Error(`Missing selector row for ${slot.marketKey}`);
    }
    const displayBase = source.displayName.includes(':')
      ? source.displayName.split(':').slice(-1)[0]
      : source.displayName;
    const volume = Number(source.dayNtlVlm);
    return {
      displayPair: `${displayBase}${source.quoteAsset}`,
      volume24h:
        source.dayNtlVlm !== '' && Number.isFinite(volume) && volume >= 0
          ? volume
          : null,
    };
  });

const getLatestMarketListProps = (pageTab: string = 'all') => {
  const call = [...mockMarketListProps.mock.calls]
    .reverse()
    .find(([props]) => props.pageTab === pageTab);
  if (!call) {
    throw new Error(`Missing rendered ${pageTab} market list`);
  }
  return call[0];
};

// Node has no Yoga layout pass. Supply the native measurements explicitly;
// the production Selector/Tabs still own readiness and geometry publication.
const measureMarketTabs = (widths: Record<string, number> = {}) => {
  act(() => {
    let x = 16;
    for (const tab of screen.getAllByRole('tab')) {
      const id = tab.props.testID.replace('perps-pro-market-tab-', '');
      const width = widths[id] ?? 60;
      fireEvent(tab, 'layout', {
        nativeEvent: { layout: { height: 34, width, x, y: 0 } },
      });
      x += width + 16;
    }
    const extra = screen.queryByTestId('perps-pro-market-tab-extra-measure', {
      includeHiddenElements: true,
    });
    if (extra) {
      fireEvent(extra, 'layout', {
        nativeEvent: {
          layout: { height: 18, width: widths.favorites ?? 70, x: 0, y: 0 },
        },
      });
    }
  });
};

describe('PerpsProMarketSelector', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSelectorIsIOS = true;
    mockLanguage = 'en-US';
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation(callback => {
      callback(0);
      return 1;
    });
    __resetMarketData();
    __setCategories([]);
    __setFavoriteMarkets([]);
    resetPerpsProMarketSessionForTests();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('prewarms while closed and presents synchronously only through its ref', () => {
    const onClose = jest.fn();
    const onSelect = jest.fn();
    const selectorRef = React.createRef<PerpsProMarketSelectorHandle>();
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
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
    expect(mockMarkPresent).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('market-selector-sheet')).toBeTruthy();
    expect(screen.getAllByTestId('sort-arrow-up')).toHaveLength(2);
    expect(screen.getAllByTestId('sort-arrow-down')).toHaveLength(2);

    fireEvent.press(screen.getByTestId('market-row-BTCUSDC'));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalCoin: 'BTC',
        displayPair: 'BTCUSDC',
      }),
    );
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    const modalProps =
      mockBottomSheetModalProps.mock.calls[
        mockBottomSheetModalProps.mock.calls.length - 1
      ][0];
    act(() => {
      modalProps.onDismiss();
    });
    expect(mockMarkDismissed).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mounts adjacent tab content and commits pager selection', () => {
    __setFavoriteMarkets(['BTC']);
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );

    expect(screen.getByTestId('perps-pro-market-list-all')).toBeTruthy();
    expect(screen.getByTestId('perps-pro-market-list-favorites')).toBeTruthy();
    expect(getLatestMarketListProps('all').renderProfile).toBe('active');
    expect(getLatestMarketListProps('favorites').renderProfile).toBe(
      'prepared',
    );
    fireEvent.press(screen.getByTestId('perps-pro-market-tab-favorites'));
    expect(mockPagerSetPage).toHaveBeenCalledWith(0);
    expect(mockPagerSetPageWithoutAnimation).not.toHaveBeenCalled();

    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pageSelected', 0);

    expect(
      screen.getByTestId('perps-pro-market-tab-favorites').props
        .accessibilityState,
    ).toEqual({ selected: true });
    expect(getLatestMarketListProps('favorites').renderProfile).toBe('active');
    expect(getLatestMarketListProps('all').renderProfile).toBe('prepared');
  });

  it('keeps a distant page jump direct without traversing intermediate tabs', () => {
    __setCategories([
      {
        id: 'category-a',
        is_disable: false,
        name: 'Category A',
        priority: 0,
        translations: {},
      },
      {
        id: 'category-b',
        is_disable: false,
        name: 'Category B',
        priority: 1,
        translations: {},
      },
      {
        id: 'category-c',
        is_disable: false,
        name: 'Category C',
        priority: 2,
        translations: {},
      },
    ]);
    __setMarketData(
      mockPerpsStore.getState().marketData.map((market, index) => ({
        ...market,
        categoryId: `category-${String.fromCharCode(97 + index)}`,
      })),
    );
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-market-tab-category-c'));

    expect(mockPagerSetPage).not.toHaveBeenCalled();
    expect(mockPagerSetPageWithoutAnimation).toHaveBeenCalledWith(3);
    expect(
      screen.getByTestId('perps-pro-market-tab-category-c').props
        .accessibilityState,
    ).toEqual({ selected: true });
  });

  it('keeps the latest reverse command when old pager callbacks arrive first', () => {
    const queuedFrames = new Map<number, FrameRequestCallback>();
    let nextFrameId = 0;
    (
      global.requestAnimationFrame as jest.MockedFunction<
        typeof requestAnimationFrame
      >
    ).mockImplementation(callback => {
      nextFrameId += 1;
      queuedFrames.set(nextFrameId, callback);
      return nextFrameId;
    });
    jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(frameId => {
      queuedFrames.delete(frameId);
    });
    __setFavoriteMarkets(['BTC']);
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );
    const flushQueuedFrames = () => {
      act(() => {
        const callbacks = [...queuedFrames.values()];
        queuedFrames.clear();
        callbacks.forEach(callback => callback(0));
      });
    };
    flushQueuedFrames();

    fireEvent.press(screen.getByTestId('perps-pro-market-tab-favorites'));
    flushQueuedFrames();
    expect(mockPagerSetPage.mock.calls).toEqual([[0]]);

    fireEvent.press(screen.getByTestId('perps-pro-market-tab-all'));
    const pager = screen.getByTestId('perps-pro-market-pager');
    fireEvent(pager, 'pagePreview', 0);
    fireEvent(pager, 'pageSelected', 0);

    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });
    flushQueuedFrames();

    expect(mockPagerSetPage.mock.calls).toEqual([[0], [1]]);
    expect(mockPagerSetPageWithoutAnimation).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });
  });

  it('previews the swipe target without feeding it back into pager state', () => {
    __setFavoriteMarkets(['BTC']);
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );
    const pager = screen.getByTestId('perps-pro-market-pager');

    expect(pager.props.initialPage).toBe(1);
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent(pager, 'pagePreview', 0);
    expect(
      screen.getByTestId('perps-pro-market-tab-favorites').props
        .accessibilityState,
    ).toEqual({ selected: true });
    expect(screen.getByTestId('perps-pro-market-pager').props.initialPage).toBe(
      1,
    );
    expect(mockPagerSetPage).not.toHaveBeenCalled();
    expect(mockPagerSetPageWithoutAnimation).not.toHaveBeenCalled();
    expect(getLatestMarketListProps('all').renderProfile).toBe('active');
    expect(getLatestMarketListProps('favorites').renderProfile).toBe(
      'prepared',
    );

    fireEvent(screen.getByTestId('market-search'), 'focus');
    expect(
      screen.queryByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-pager')).toBeNull();
    expect(getLatestMarketListProps('search').renderProfile).toBe('active');
    fireEvent.press(screen.getByTestId('market-search-cancel'));
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pagePreview', 1);
    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pagePreview', 0);
    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pageSelected', 0);
    expect(
      screen.getByTestId('perps-pro-market-tab-favorites').props
        .accessibilityState,
    ).toEqual({ selected: true });

    const modalProps =
      mockBottomSheetModalProps.mock.calls[
        mockBottomSheetModalProps.mock.calls.length - 1
      ][0];
    const indicatorPosition = screen.getByTestId('perps-pro-market-pager').props
      .indicatorPosition as { value: number };
    indicatorPosition.value = 0.25;
    act(() => {
      modalProps.onDismiss();
    });
    expect(mockPagerSetPageWithoutAnimation).toHaveBeenCalledWith(1);
    expect(indicatorPosition.value).toBe(1);
    expect(
      screen.getByTestId('perps-pro-market-tab-all').props.accessibilityState,
    ).toEqual({ selected: true });
  });

  it('prepares the following iOS neighbor at preview time for consecutive swipes', () => {
    __setFavoriteMarkets(['BTC']);
    __setCategories([
      {
        id: 'category-a',
        is_disable: false,
        name: 'Category A',
        priority: 0,
        translations: {},
      },
      {
        id: 'category-b',
        is_disable: false,
        name: 'Category B',
        priority: 1,
        translations: {},
      },
      {
        id: 'category-c',
        is_disable: false,
        name: 'Category C',
        priority: 2,
        translations: {},
      },
    ]);
    __setMarketData(
      mockPerpsStore.getState().marketData.map((market, index) => ({
        ...market,
        categoryId: `category-${String.fromCharCode(97 + index)}`,
      })),
    );
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );
    const pager = screen.getByTestId('perps-pro-market-pager');

    expect(pager.props.initialPage).toBe(1);
    expect(screen.getByTestId('perps-pro-market-list-category-a')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-market-list-category-b')).toBeNull();

    fireEvent(pager, 'pagePreview', 2);
    expect(screen.getByTestId('perps-pro-market-list-category-b')).toBeTruthy();
    expect(screen.queryByTestId('perps-pro-market-list-favorites')).toBeNull();
    expect(screen.getByTestId('perps-pro-market-pager').props.initialPage).toBe(
      1,
    );
    expect(mockPagerSetPage).not.toHaveBeenCalled();
    expect(mockPagerSetPageWithoutAnimation).not.toHaveBeenCalled();

    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pageSelected', 2);
    expect(
      screen.getByTestId('perps-pro-market-tab-category-a').props
        .accessibilityState,
    ).toEqual({ selected: true });
    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pagePreview', 3);
    expect(screen.getByTestId('perps-pro-market-list-category-c')).toBeTruthy();
  });

  it('keeps Android list preparation centered on the settled tab', () => {
    mockSelectorIsIOS = false;
    __setFavoriteMarkets(['BTC']);
    __setCategories([
      {
        id: 'category-a',
        is_disable: false,
        name: 'Category A',
        priority: 0,
        translations: {},
      },
      {
        id: 'category-b',
        is_disable: false,
        name: 'Category B',
        priority: 1,
        translations: {},
      },
    ]);
    __setMarketData(
      mockPerpsStore.getState().marketData.map((market, index) => ({
        ...market,
        categoryId: index === 0 ? 'category-a' : 'category-b',
      })),
    );
    render(
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />,
    );

    fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pagePreview', 2);
    expect(screen.queryByTestId('perps-pro-market-list-category-b')).toBeNull();
  });

  it('keeps the selector open until an asynchronous market preparation commits', async () => {
    let resolveSelection!: (value: boolean) => void;
    const onSelect = jest.fn(
      () =>
        new Promise<boolean>(resolve => {
          resolveSelection = resolve;
        }),
    );
    render(
      <PerpsProMarketSelector
        currentMarketKey="hyperliquid::BTC"
        onSelect={onSelect}
      />,
    );

    fireEvent.press(screen.getByTestId('market-row-ETHUSDC'));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ canonicalCoin: 'ETH' }),
    );
    expect(mockDismiss).not.toHaveBeenCalled();

    await act(async () => {
      resolveSelection(true);
      await Promise.resolve();
    });
    expect(mockDismiss).toHaveBeenCalledTimes(1);
  });

  it('forwards bounded visible-row prefetch through the market list', () => {
    const onPrefetch = jest.fn();
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onPrefetch={onPrefetch}
        onSelect={jest.fn()}
      />,
    );

    const marketListProps = getLatestMarketListProps('all');
    marketListProps.onPrefetch('SUI');
    expect(onPrefetch).toHaveBeenCalledWith('SUI');
  });

  it('resets transient query and tab state on dismiss without resetting sort', () => {
    __setFavoriteMarkets(['BTC']);
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );

    fireEvent.press(screen.getByTestId('perps-pro-market-sort-name'));
    fireEvent.press(screen.getByTestId('perps-pro-market-sort-name'));
    fireEvent.press(
      screen.getByLabelText('page.perps.pro.marketSelector.favorites'),
    );
    fireEvent(screen.getByTestId('market-search'), 'focus');
    expect(
      getRowsFromListProps(
        mockMarketListProps.mock.calls[
          mockMarketListProps.mock.calls.length - 1
        ][0],
      ).map(market => market.displayPair),
    ).toEqual(['ETHUSDC', 'BTCUSDC', 'SOLUSDC']);
    fireEvent.changeText(screen.getByTestId('market-search'), 'usdc');

    expect(screen.queryByTestId('market-row-ETHUSDC')).toBeTruthy();
    expect(
      getRowsFromListProps(
        mockMarketListProps.mock.calls[
          mockMarketListProps.mock.calls.length - 1
        ][0],
      ).map(market => market.displayPair),
    ).toEqual(['ETHUSDC', 'BTCUSDC', 'SOLUSDC']);
    expect(
      screen.queryByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-column-header')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-sort-name')).toBeNull();
    expect(screen.queryByTestId('perps-pro-market-sort-volume')).toBeNull();
    expect(
      mockMarketListProps.mock.calls[
        mockMarketListProps.mock.calls.length - 1
      ][0].searchMode,
    ).toBe(true);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-pro-market-search-results').props.style,
      ),
    ).toMatchObject({ flex: 1, paddingTop: 16 });

    const modalProps =
      mockBottomSheetModalProps.mock.calls[
        mockBottomSheetModalProps.mock.calls.length - 1
      ][0];
    act(() => {
      modalProps.onDismiss();
    });

    expect(screen.getByTestId('market-search').props.value).toBe('');
    const marketListProps = getLatestMarketListProps('all');
    expect(
      getRowsFromListProps(marketListProps).map(market => market.displayPair),
    ).toEqual(['SOLUSDC', 'ETHUSDC', 'BTCUSDC']);
    expect(marketListProps.searchMode).toBe(false);
    expect(screen.getByTestId('perps-pro-market-column-header')).toBeTruthy();
  });

  it('hides Favorites without an effective favorite and restores the prior tab after Cancel', () => {
    const emptyFavoritesRender = render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );

    expect(
      screen.queryByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeNull();
    emptyFavoritesRender.unmount();

    __setFavoriteMarkets(['DELISTED']);
    const staleFavoritesRender = render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );
    expect(
      screen.queryByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeNull();
    staleFavoritesRender.unmount();

    __setFavoriteMarkets(['BTC']);
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );
    fireEvent.press(
      screen.getByLabelText('page.perps.pro.marketSelector.favorites'),
    );
    fireEvent(screen.getByTestId('market-search'), 'focus');
    fireEvent.changeText(screen.getByTestId('market-search'), 'eth');

    expect(screen.queryByTestId('market-row-ETHUSDC')).toBeTruthy();
    fireEvent.press(screen.getByTestId('market-search-cancel'));

    const marketListProps = getLatestMarketListProps('favorites');
    expect(
      getRowsFromListProps(marketListProps).map(market => market.displayPair),
    ).toEqual(['BTCUSDC']);
    expect(
      screen.getByLabelText('page.perps.pro.marketSelector.favorites'),
    ).toBeTruthy();
    expect(marketListProps.searchMode).toBe(false);
    expect(screen.getByTestId('perps-pro-market-column-header')).toBeTruthy();
  });

  describe.each([true, false])('tab presentation (iOS=%s)', isIOS => {
    let windowWidth: number | null = null;
    const getPosition = () =>
      screen.getByTestId('perps-pro-market-pager').props.indicatorPosition as {
        value: number;
      };
    const renderSelector = () => (
      <PerpsProMarketSelector currentMarketKey={null} onSelect={jest.fn()} />
    );
    const selectPage = (position: number) => {
      getPosition().value = position;
      fireEvent(
        screen.getByTestId('perps-pro-market-pager'),
        'pageSelected',
        position,
      );
    };
    // Reanimated computes the initial style during render, before layout effects.
    // Capture that output so an eventual correction cannot hide a wrong first frame.
    // Favorites renders an icon, so only the text tabs carry font styles.
    const expectFirstHighlight = (count: number, selected: number) => {
      const styles = mockAnimatedStyles.mock.calls
        .map(([style]) => style)
        .filter(style => 'fontWeight' in style)
        .slice(0, count);
      expect(styles).toHaveLength(count);
      expect(styles.map(style => style.fontWeight)).toEqual(
        Array.from({ length: count }, (_, index) =>
          index === selected ? '700' : '500',
        ),
      );
      expect(styles.map(style => style.color)).toEqual(
        Array.from({ length: count }, (_, index) =>
          index === selected ? 'neutral-title-1' : 'neutral-secondary',
        ),
      );
    };

    beforeEach(() => {
      mockSelectorIsIOS = isIOS;
      windowWidth = null;
      const native = require('react-native');
      const useDimensions = native.useWindowDimensions;
      jest.spyOn(native, 'useWindowDimensions').mockImplementation(() => {
        const dimensions = useDimensions();
        return { ...dimensions, width: windowWidth ?? dimensions.width };
      });
      __setCategories(
        ['category-a', 'category-b'].map((id, index) => ({
          id,
          is_disable: false,
          name: id,
          priority: index,
          translations: { 'de-DE': `${id} translated` },
        })),
      );
      __setMarketData(
        mockPerpsStore.getState().marketData.map((market, index) => ({
          ...market,
          categoryId: index === 0 ? 'category-a' : 'category-b',
        })),
      );
    });

    it.each(['all', 'category-a', 'category-b'])(
      'keeps %s highlighted from the first render when Favorites appears or disappears',
      tab => {
        const view = render(renderSelector());
        measureMarketTabs();
        const index = ['all', 'category-a', 'category-b'].indexOf(tab);
        selectPage(index);
        let previousPosition = getPosition();
        for (const favorites of [['BTC'], []]) {
          __setFavoriteMarkets(favorites);
          mockAnimatedStyles.mockClear();
          // This unit Store fake does not publish; rerender supplies its new snapshot.
          view.rerender(renderSelector());
          const expectedIndex = index + (favorites.length ? 1 : 0);
          expectFirstHighlight(3, index);
          expect(getPosition()).not.toBe(previousPosition);
          expect(getPosition().value).toBe(expectedIndex);
          expect(
            screen.getByTestId('perps-pro-market-pager').props.initialPage,
          ).toBe(expectedIndex);
          expect(
            screen.getByTestId(`perps-pro-market-tab-${tab}`).props
              .accessibilityState,
          ).toEqual({ selected: true });
          expect(getLatestMarketListProps(tab).renderProfile).toBe('active');
          // A detached pager's late UI-thread write must not change the new presentation.
          previousPosition.value = 99;
          expect(getPosition().value).toBe(expectedIndex);
          previousPosition = getPosition();
        }
        expect(mockPagerSetPage).not.toHaveBeenCalled();
        expect(mockPagerSetPageWithoutAnimation).not.toHaveBeenCalled();
      },
    );

    it('falls back to All immediately when the last favorite is removed on Favorites', () => {
      __setFavoriteMarkets(['BTC']);
      const view = render(renderSelector());
      measureMarketTabs();
      selectPage(0);
      __setFavoriteMarkets([]);
      mockAnimatedStyles.mockClear();
      view.rerender(renderSelector());
      expectFirstHighlight(3, 0);
      expect(getPosition().value).toBe(0);
      expect(screen.queryByTestId('perps-pro-market-tab-favorites')).toBeNull();
      expect(getLatestMarketListProps('all').renderProfile).toBe('active');
    });

    it.each([false, true])(
      'restores the saved category after search changes Favorites (initially present=%s)',
      hadFavorites => {
        __setFavoriteMarkets(hadFavorites ? ['BTC'] : []);
        const view = render(renderSelector());
        measureMarketTabs();
        selectPage(hadFavorites ? 2 : 1);
        const previousPosition = getPosition();
        fireEvent(screen.getByTestId('market-search'), 'focus');
        expect(screen.queryByTestId('perps-pro-market-pager')).toBeNull();
        __setFavoriteMarkets(hadFavorites ? [] : ['BTC']);
        view.rerender(renderSelector());
        mockAnimatedStyles.mockClear();
        fireEvent.press(screen.getByTestId('market-search-cancel'));
        const expectedIndex = hadFavorites ? 1 : 2;
        expectFirstHighlight(3, 1);
        expect(getPosition()).not.toBe(previousPosition);
        expect(getPosition().value).toBe(expectedIndex);
        expect(getLatestMarketListProps('category-a').renderProfile).toBe(
          'active',
        );
      },
    );

    it('preserves fractional progress for ordinary changes within the same tab sequence', () => {
      __setFavoriteMarkets(['BTC']);
      const view = render(renderSelector());
      const position = getPosition();
      position.value = 1.4;
      fireEvent(screen.getByTestId('perps-pro-market-pager'), 'pagePreview', 2);
      expect(getPosition()).toBe(position);
      expect(position.value).toBe(1.4);
      __setFavoriteMarkets(['BTC', 'ETH']);
      view.rerender(renderSelector());
      expect(getPosition()).toBe(position);
      expect(position.value).toBe(1.4);
      mockLanguage = 'de-DE';
      mockAnimatedStyles.mockClear();
      view.rerender(renderSelector());
      expectFirstHighlight(3, 0);
      expect(getPosition()).toBe(position);
      expect(position.value).toBe(1.4);
      windowWidth = 430;
      view.rerender(renderSelector());
      expect(getPosition()).toBe(position);
      expect(position.value).toBe(1.4);
      fireEvent.press(screen.getByTestId('perps-pro-market-tab-category-b'));
      expect(getPosition()).toBe(position);
      expect(mockPagerSetPageWithoutAnimation).toHaveBeenCalledWith(3);
      selectPage(3);
      expect(getPosition()).toBe(position);
      expect(position.value).toBe(3);
    });

    it.each([
      [200, 152, 68],
      [300, 52, 0],
    ])(
      'mounts the first-favorite strip at its final offset with a visible underline (viewport=%s)',
      (viewport, addedOffset, removedOffset) => {
        windowWidth = viewport;
        const view = render(renderSelector());
        measureMarketTabs({
          favorites: 70,
          all: 30,
          'category-a': 80,
          'category-b': 90,
        });
        selectPage(2);
        const oldPosition = getPosition();
        __setFavoriteMarkets(['BTC']);
        mockAnimatedStyles.mockClear();
        view.rerender(renderSelector());

        // Assert before ANY layout event from the newly mounted strip. The
        // previous implementation only reached this position after those events.
        expect(
          screen.getByTestId('perps-pro-market-tabs').props.contentOffset,
        ).toEqual({ x: addedOffset, y: 0 });
        const firstUnderline = mockAnimatedStyles.mock.calls
          .map(([style]) => style)
          .find(style => 'left' in style && 'opacity' in style);
        expect(firstUnderline).toMatchObject({
          left: 240.5,
          width: 93,
          opacity: 1,
        });
        expectFirstHighlight(3, 2);
        expect(getPosition().value).toBe(3);
        expect(getPosition()).not.toBe(oldPosition);
        expect(mockPagerSetPage).not.toHaveBeenCalled();
        expect(mockPagerSetPageWithoutAnimation).not.toHaveBeenCalled();

        __setFavoriteMarkets([]);
        view.rerender(renderSelector());
        expect(
          screen.getByTestId('perps-pro-market-tabs').props.contentOffset,
        ).toEqual({ x: removedOffset, y: 0 });
        expect(
          StyleSheet.flatten(
            screen.getByTestId('perps-pro-market-tab-indicator', {
              includeHiddenElements: true,
            }).props.style,
          ),
        ).toMatchObject({ left: 156.5, width: 93, opacity: 1 });
      },
    );

    it('keeps the current tab sequence until the missing favorite measurement arrives', () => {
      windowWidth = 200;
      const view = render(renderSelector());
      selectPage(2);
      const position = getPosition();
      __setFavoriteMarkets(['BTC']);
      view.rerender(renderSelector());
      expect(screen.queryByTestId('perps-pro-market-tab-favorites')).toBeNull();
      expect(getPosition()).toBe(position);
      expect(getLatestMarketListProps('category-b').renderProfile).toBe(
        'active',
      );
      measureMarketTabs({
        favorites: 70,
        all: 30,
        'category-a': 80,
        'category-b': 90,
      });
      expect(
        screen.getByTestId('perps-pro-market-tabs').props.contentOffset,
      ).toEqual({ x: 152, y: 0 });
      expect(getPosition().value).toBe(3);
    });
  });

  it('matches the Figma header spacing and keeps 44pt gesture-aware sort targets', () => {
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );

    const modalProps =
      mockBottomSheetModalProps.mock.calls[
        mockBottomSheetModalProps.mock.calls.length - 1
      ][0];
    expect(modalProps.enableContentPanningGesture).toBe(false);
    expect(modalProps.enablePanDownToClose).toBe(true);
    expect(modalProps.keyboardBehavior).toBe('extend');
    expect(modalProps.keyboardBlurBehavior).toBe('restore');
    expect(modalProps.android_keyboardInputMode).toBe('adjustPan');
    const backdrop = modalProps.backdropComponent({
      animatedIndex: { value: 0 },
      animatedPosition: { value: 104 },
    });
    expect(backdrop.props).toMatchObject({
      opacity: 0.3,
      pressBehavior: 'close',
      appearsOnIndex: 0,
      disappearsOnIndex: -1,
    });
    const dismissKeyboard = jest
      .spyOn(Keyboard, 'dismiss')
      .mockImplementation(() => {});
    backdrop.props.onPress();
    expect(mockUiRefreshTimeout).toHaveBeenCalledTimes(1);
    expect(dismissKeyboard).toHaveBeenCalledTimes(1);
    dismissKeyboard.mockRestore();
    expect(modalProps.handleStyle).toMatchObject({
      height: 40,
      paddingTop: 10,
      paddingBottom: 24,
    });
    expect(modalProps.handleIndicatorStyle).toMatchObject({
      width: 50,
      height: 6,
      borderRadius: 3,
    });
    expect(mockMakeBottomSheetProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ linearGradientType: 'bg1' }),
    );

    const sheetStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-market-selector-content').props.style,
    );
    expect(sheetStyle).toEqual(
      expect.objectContaining({
        flex: 1,
        paddingTop: 0,
      }),
    );
    const searchStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-market-search-container').props.style,
    );
    expect(searchStyle).toEqual(
      expect.objectContaining({
        marginLeft: 20,
        marginRight: 16,
        marginTop: 0,
      }),
    );

    const headerStyle = StyleSheet.flatten(
      screen.getByTestId('perps-pro-market-column-header').props.style,
    );
    expect(headerStyle).toEqual(
      expect.objectContaining({
        height: 44,
        marginTop: -6,
      }),
    );

    ['name', 'volume'].forEach(field => {
      const controlStyle = StyleSheet.flatten(
        screen.getByTestId(`perps-pro-market-sort-${field}`).props.style,
      );
      expect(controlStyle).toEqual(
        expect.objectContaining({
          height: 44,
          minWidth: 44,
          paddingTop: 18,
        }),
      );
    });
  });

  it('applies every rapid sort press against the latest atomic sort state', () => {
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );

    const nameSortControl = screen.getByTestId('perps-pro-market-sort-name');
    act(() => {
      fireEvent.press(nameSortControl);
      fireEvent.press(nameSortControl);
    });

    const marketListProps =
      mockMarketListProps.mock.calls[
        mockMarketListProps.mock.calls.length - 1
      ][0];
    expect(
      getRowsFromListProps(marketListProps).map(market => market.displayPair),
    ).toEqual(['SOLUSDC', 'ETHUSDC', 'BTCUSDC']);
  });

  it('applies 20 independently committed Name/Vol presses to the full All catalog', () => {
    __setMarketData(createAllTabMarketData());
    render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );

    const nameSortControl = screen.getByTestId('perps-pro-market-sort-name');
    const volumeSortControl = screen.getByTestId(
      'perps-pro-market-sort-volume',
    );
    const pressSequence = [
      nameSortControl,
      nameSortControl,
      volumeSortControl,
      volumeSortControl,
    ];
    const initialVolumeDescSlots = getLatestMarketListProps('all').data;
    let direction: 'asc' | 'desc' = 'desc';
    let field: 'name' | 'volume' = 'volume';

    for (let index = 0; index < 20; index += 1) {
      const control = pressSequence[index % pressSequence.length];
      const nextField = index % pressSequence.length < 2 ? 'name' : 'volume';
      const callsBeforePress = mockMarketListProps.mock.calls.length;

      act(() => {
        fireEvent.press(control);
      });

      if (field !== nextField) {
        field = nextField;
        direction = nextField === 'name' ? 'asc' : 'desc';
      } else {
        direction = direction === 'asc' ? 'desc' : 'asc';
      }

      expect(mockMarketListProps.mock.calls.length).toBeGreaterThan(
        callsBeforePress,
      );
      const marketListProps = getLatestMarketListProps('all');
      const volumes = getRowsFromListProps(marketListProps).map(
        market => market.volume24h,
      );
      const expectedVolumes = Array.from(
        { length: 296 },
        (_, marketIndex) => marketIndex + 1,
      );

      expect(marketListProps.data).toHaveLength(296);
      expect(
        marketListProps.data.map((slot: { slotKey: string }) => slot.slotKey),
      ).toEqual(
        Array.from({ length: 296 }, (_, slotIndex) => `slot:${slotIndex}`),
      );
      if (index % pressSequence.length === 2) {
        expect(marketListProps.data).toBe(initialVolumeDescSlots);
      }
      expect(volumes).toEqual(
        direction === 'asc' ? expectedVolumes : expectedVolumes.reverse(),
      );
    }
  });

  it('defers list resets until after data commit and cancels superseded frames', () => {
    const frames: FrameRequestCallback[] = [];
    const requestFrameSpy = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        frames.push(callback);
        return frames.length;
      });
    const cancelFrameSpy = jest
      .spyOn(global, 'cancelAnimationFrame')
      .mockImplementation(jest.fn());

    const { unmount } = render(
      <PerpsProMarketSelector
        currentMarketKey={null}
        onClose={jest.fn()}
        onSelect={jest.fn()}
      />,
    );

    const nameSortControl = screen.getByTestId('perps-pro-market-sort-name');
    act(() => {
      fireEvent.press(nameSortControl);
      fireEvent.press(nameSortControl);
    });

    expect(requestFrameSpy).toHaveBeenCalledTimes(2);
    expect(cancelFrameSpy).toHaveBeenCalledWith(1);
    expect(mockScrollToTopIfNeeded).not.toHaveBeenCalled();

    act(() => {
      frames[1](0);
    });
    expect(mockScrollToTopIfNeeded).toHaveBeenCalledTimes(1);

    unmount();
    requestFrameSpy.mockRestore();
    cancelFrameSpy.mockRestore();
  });

  it('keeps the downloaded sort glyphs free of web-only root display styles', () => {
    const assetDirectory = path.resolve(
      __dirname,
      '../../../../assets2024/icons/perps',
    );

    ['PerpsProSortArrowUp.svg', 'PerpsProSortArrowDown.svg'].forEach(file => {
      const source = fs.readFileSync(path.join(assetDirectory, file), 'utf8');
      expect(source).not.toContain('display: block');
      expect(source).toContain('fill="currentColor"');
    });
  });

  it('uses the approved English Search copy', () => {
    const localePath = path.resolve(
      __dirname,
      '../../../../assets/locales/en/messages.json',
    );
    const messages = JSON.parse(fs.readFileSync(localePath, 'utf8'));

    expect(messages.page.perps.pro.marketSelector.search).toBe('Search Token');
  });
});
