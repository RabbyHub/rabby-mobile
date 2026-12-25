import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { AppState, View } from 'react-native';
import type { Company, StockListData } from './types';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockFocused = true;
const mockNavigateToSimpleMarketDetail = jest.fn();
const mockPreparePerpsNavigation = jest.fn();

const mockCompany: Company = {
  symbol: 'NVDA',
  name: 'NVIDIA',
  class_name: '',
  logo_url: '',
  siblings: [],
  perps: { pair_id: 'xyz:NVDA', pair_name: 'NVDA/USDC', max_leverage: 20 },
  tags: [],
};

const mockList: {
  data?: StockListData;
  directory?: undefined;
  received: number;
  error: boolean;
  retry: jest.Mock;
} = {
  data: {
    server_time: Math.floor(Date.now() / 1000),
    session: 'regular',
    items: [
      {
        ...mockCompany,
        price: '120',
        change_pct: 0.02,
        market_cap: 3_000_000_000_000,
      },
    ],
    tags: [],
  },
  received: Date.now(),
  error: false,
  retry: jest.fn(),
};

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({ goBack: mockBack, push: mockPush }),
}));
jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({ goBack: mockBack, push: mockPush }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 54, bottom: 34 }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (factory: unknown) => factory,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: (ctx: object) => object } = {}) => {
    const colors2024 = {
      'neutral-bg-0': '#f6f7f7',
      'neutral-bg-1': '#fff',
      'neutral-info': '#c5c5cf',
      'neutral-title-1': '#000',
      'neutral-foot': '#666',
    };
    return {
      colors2024,
      styles: getStyle ? getStyle({ colors2024, isLight: true }) : {},
    };
  },
}));
jest.mock(
  '@/assets2024/icons/perps/PerpsHeaderBack.svg',
  () => require('react-native').View,
);
jest.mock('./visual', () => ({
  StockPlaceholder: require('react-native').View,
  StockText: require('react-native').Text,
  SessionIcon: require('react-native').View,
}));
jest.mock('./useStockListResource', () => ({
  useStockListResource: () => mockList,
}));
jest.mock('./stockDetailResource', () => ({
  getStockDetailResource: () => ({ load: jest.fn() }),
}));
jest.mock('./stockKlineResource', () => ({
  getStockKlineResource: () => ({ load: jest.fn() }),
}));
jest.mock('./useStockSessionsResource', () => ({
  useStockSessionsPrefetch: jest.fn(),
}));
jest.mock('@/core/apis/stocks', () => ({
  stockApi: {
    market: jest.fn(() => new Promise(() => {})),
    quotes: jest.fn(() => new Promise(() => {})),
  },
}));
jest.mock('./StockList', () => ({
  StockList: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      testID: 'stock-list',
      ...props,
    }),
}));
jest.mock('./MarketSessionsSheet', () => ({
  MarketSessionsSheet: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      testID: 'market-sessions-sheet',
      ...props,
    }),
}));
jest.mock('./StockDetailSheet', () => ({
  StockDetailSheet: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').View, {
      testID: 'stock-detail-sheet',
      ...props,
    }),
}));

const mockModalDismiss = jest.fn();
jest.mock('./StockSheet', () => ({
  StockSheet: ({
    modal,
    onDismiss,
    children,
  }: {
    modal: React.MutableRefObject<{ dismiss: () => void } | null>;
    onDismiss: () => void;
    children: React.ReactNode;
  }) => {
    modal.current = {
      dismiss: () => {
        mockModalDismiss();
      },
    };
    return require('react').createElement(
      require('react-native').View,
      { testID: 'stock-sheet', onDismiss },
      children,
    );
  },
}));
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({
  navigateToSimpleMarketDetail: (...args: unknown[]) =>
    mockNavigateToSimpleMarketDetail(...args),
}));
jest.mock('@/perfs/preloads', () => ({
  prepareTransactionNavigatorForPerpsNavigation: () =>
    mockPreparePerpsNavigation(),
}));

import StocksScreen from './index';

const appStateDescriptor = Object.getOwnPropertyDescriptor(
  AppState,
  'currentState',
)!;

beforeEach(() => {
  mockFocused = true;
  mockList.data = {
    server_time: Math.floor(Date.now() / 1000),
    session: 'regular',
    items: [
      {
        ...mockCompany,
        price: '120',
        change_pct: 0.02,
        market_cap: 3_000_000_000_000,
      },
    ],
    tags: [],
  };
  mockList.received = Date.now();
  jest.clearAllMocks();
  mockPreparePerpsNavigation.mockResolvedValue(undefined);
  mockNavigateToSimpleMarketDetail.mockImplementation(
    async ({ prepareNavigator }: { prepareNavigator: () => Promise<void> }) => {
      await prepareNavigator();
      return 'simple';
    },
  );
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() });
});

afterEach(() => {
  jest.restoreAllMocks();
  Object.defineProperty(AppState, 'currentState', appStateDescriptor);
});

describe('StocksScreen Perps navigation sheet lifecycle', () => {
  it('does not reopen the stock detail sheet after navigating to Perps and returning', async () => {
    const page = render(<StocksScreen />);

    // Open stock detail sheet
    const stockList = screen.getByTestId('stock-list');
    expect(stockList.props.sheetOpen).toBe(false);
    act(() => {
      stockList.props.onOpen(mockCompany);
    });
    expect(screen.getByTestId('stock-sheet')).toBeTruthy();
    expect(screen.getByTestId('stock-detail-sheet')).toBeTruthy();
    expect(screen.getByTestId('stock-list').props.sheetOpen).toBe(true);

    // Tap Trade -> dismisses modal
    act(() => {
      screen.getByTestId('stock-detail-sheet').props.onTrade('xyz:NVDA');
    });
    expect(mockModalDismiss).toHaveBeenCalledTimes(1);

    // Modal finishes dismissing -> triggers Perps navigation
    await act(async () => {
      screen.getByTestId('stock-sheet').props.onDismiss();
    });
    expect(screen.queryByTestId('stock-sheet')).toBeNull();
    expect(mockNavigateToSimpleMarketDetail).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalMarket: 'xyz:NVDA',
      }),
    );

    // Simulate pushing Perps (screen loses focus)
    mockFocused = false;
    page.rerender(<StocksScreen />);
    expect(screen.queryByTestId('stock-sheet')).toBeNull();

    // Simulate returning from Perps (screen regains focus)
    mockFocused = true;
    page.rerender(<StocksScreen />);
    expect(screen.queryByTestId('stock-sheet')).toBeNull();
    expect(screen.getByTestId('stock-list').props.sheetOpen).toBe(false);

    // Tapping a stock again opens the detail sheet normally
    act(() => {
      screen.getByTestId('stock-list').props.onOpen(mockCompany);
    });
    expect(screen.getByTestId('stock-sheet')).toBeTruthy();
  });

  it('keeps the list non-interactive while leaving and resets if Perps navigation fails', async () => {
    let resolveNav!: (value: false | 'simple') => void;
    mockNavigateToSimpleMarketDetail.mockImplementation(
      () =>
        new Promise<false | 'simple'>(resolve => {
          resolveNav = resolve;
        }),
    );

    render(<StocksScreen />);
    act(() => {
      screen.getByTestId('stock-list').props.onOpen(mockCompany);
    });
    act(() => {
      screen.getByTestId('stock-detail-sheet').props.onTrade('xyz:NVDA');
    });
    act(() => {
      screen.getByTestId('stock-sheet').props.onDismiss();
    });

    // While navigation is in flight, sheet is closed and list remains non-interactive
    expect(screen.queryByTestId('stock-sheet')).toBeNull();
    expect(screen.getByTestId('stock-list').props.sheetOpen).toBe(true);

    // Opening another stock while leaving is ignored
    act(() => {
      screen.getByTestId('stock-list').props.onOpen(mockCompany);
    });
    expect(screen.queryByTestId('stock-sheet')).toBeNull();

    // Navigation fails -> leaving resets, list becomes interactive, sheet stays closed
    await act(async () => {
      resolveNav(false);
    });
    expect(screen.queryByTestId('stock-sheet')).toBeNull();
    expect(screen.getByTestId('stock-list').props.sheetOpen).toBe(false);
  });

  it('clears pending trade state if the screen blurs before modal onDismiss fires', async () => {
    const page = render(<StocksScreen />);
    act(() => {
      screen.getByTestId('stock-list').props.onOpen(mockCompany);
    });
    act(() => {
      screen.getByTestId('stock-detail-sheet').props.onTrade('xyz:NVDA');
    });
    expect(mockModalDismiss).toHaveBeenCalledTimes(1);

    // Screen blurs before onDismiss fires
    mockFocused = false;
    page.rerender(<StocksScreen />);
    expect(screen.queryByTestId('stock-sheet')).toBeNull();

    // Return to screen -> sheet does not reopen, and a new trade works cleanly
    mockFocused = true;
    page.rerender(<StocksScreen />);
    expect(screen.queryByTestId('stock-sheet')).toBeNull();

    act(() => {
      screen.getByTestId('stock-list').props.onOpen(mockCompany);
    });
    act(() => {
      screen.getByTestId('stock-detail-sheet').props.onTrade('xyz:NVDA');
    });
    expect(mockModalDismiss).toHaveBeenCalledTimes(2);
    expect(screen.UNSAFE_queryAllByType(View).length).toBeGreaterThan(0);
  });
});
