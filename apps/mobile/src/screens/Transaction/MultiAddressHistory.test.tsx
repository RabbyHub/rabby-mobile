import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { syncSingleAddress, syncTop10History } from '@/databases/hooks/history';
import HistoryScreen from './MultiAddressHistory';

// Component coverage: keep the real ahooks pagination and the screen's own
// paging cursors, but isolate the API, DB rows, account selection and
// presentation outside this contract.
const mockListTxHistory = jest.fn();
const mockGetHistoryItemsPaginated = jest.fn();
const mockHistoryList = jest.fn();
const mockGetWhitelist = jest.fn();
let mockAccount: { address: string; type: string };
let mockAllAccounts: { address: string; type: string }[];
let mockSceneAccountKey: string;
let mockRouteParams: Record<string, unknown>;
let mockIsFocused: boolean;
let mockHistoryReady: boolean;
const mockNavigation = { setParams: jest.fn() };
const mockToastInfo = jest.fn();
let mockOnHistorySynced: (ctx: { taskFor: string }) => void;

jest.mock('@react-navigation/native', () => {
  // `@/utils/navigation` (pulled in through `@/hooks/navigation`) builds its
  // container ref at module scope, so the mock has to provide the navigation
  // helpers as well as the route hook this screen reads.
  const navigationRef = {
    current: null,
    isReady: () => false,
    navigate: jest.fn(),
    navigateDeprecated: jest.fn(),
    dispatch: jest.fn(),
    resetRoot: jest.fn(),
    getCurrentRoute: () => undefined,
    getRootState: () => undefined,
  };
  return {
    useRoute: () => ({ params: mockRouteParams }),
    useIsFocused: () => mockIsFocused,
    createNavigationContainerRef: () => navigationRef,
    CommonActions: {
      reset: jest.fn(() => ({})),
      navigate: jest.fn(() => ({})),
    },
    StackActions: {
      push: jest.fn(() => ({})),
      pop: jest.fn(() => ({})),
      replace: jest.fn(() => ({})),
    },
  };
});
jest.mock('react-native-gesture-handler', () => {
  // The screen now reaches this module through `@/hooks/navigation` ->
  // `CustomTouchableOpacity`; the native handler is not available under Jest.
  const RN = require('react-native');
  return {
    TouchableOpacity: RN.TouchableOpacity,
    Pressable: RN.Pressable,
    ScrollView: RN.ScrollView,
    RefreshControl: RN.RefreshControl,
  };
});
jest.mock('react-native-safe-area-context', () => {
  const insets = { top: 0, bottom: 0, left: 0, right: 0 };
  return {
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});
jest.mock('react-native-reanimated', () => {
  const RN = require('react-native');
  return {
    __esModule: true,
    default: { View: RN.View, Text: RN.Text, ScrollView: RN.ScrollView },
    View: RN.View,
    Text: RN.Text,
    ScrollView: RN.ScrollView,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (factory: () => object) => factory(),
    useAnimatedReaction: () => undefined,
    useDerivedValue: (factory: () => unknown) => ({ value: factory() }),
    useAnimatedScrollHandler: () => () => undefined,
    useAnimatedRef: () => ({ current: null }),
    useFrameCallback: () => undefined,
    makeMutable: (value: unknown) => ({ value }),
    useValue: (value: unknown) => ({ value }),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
    interpolate: () => 0,
    Extrapolation: { CLAMP: 'clamp' },
    runOnJS: (fn: unknown) => fn,
    runOnUI: (fn: unknown) => fn,
  };
});
jest.mock('@react-navigation/elements', () => ({
  // ESM module from react-navigation; the contract test does not render a
  // native header.
  __esModule: true,
  default: {},
}));
jest.mock('@/hooks/navigation', () => ({
  // The screen only needs the header back button; importing the real module
  // pulls the whole navigator/touchable/DB graph into this contract test.
  HeaderBackButton: () => null,
}));
jest.mock('@/databases/sync/_event', () => ({
  useAppOrmSyncEvents: (options: {
    onRemoteDataUpserted: typeof mockOnHistorySynced;
  }) => {
    mockOnHistorySynced = options.onRemoteDataUpserted;
  },
}));
jest.mock('@/constant/layout', () => ({
  makeTxPageBackgroundColors: () => '#fff',
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  // `@/utils/i18n` registers the plugin at module scope.
  initReactI18next: { type: '3rdParty', init: () => undefined },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({
    isSceneUsingAllAccounts: false,
    finalSceneCurrentAccount: mockAccount,
    sceneCurrentAccountDepKey: mockSceneAccountKey,
  }),
}));
jest.mock('@/utils/account', () => ({
  isSupportDBAccount: (account?: { type: string }) =>
    account?.type === 'Simple Key Pair',
}));
jest.mock('../Address/components/MultiAssets/hooks', () => ({
  useAccountInfo: () => ({
    myTop10Addresses: [],
    list: [],
    rawAllAccounts: mockAllAccounts,
  }),
}));
jest.mock('@/core/serviceApi/whitelist', () => ({
  whitelistServiceApi: { getWhitelist: () => mockGetWhitelist() },
}));
jest.mock('@/databases/entities/historyItem', () => ({
  HistoryItemEntity: {
    getHistoryItemsPaginated: (...args: unknown[]) =>
      mockGetHistoryItemsPaginated(...args),
  },
}));
jest.mock('@/databases/hooks/history', () => ({
  syncSingleAddress: jest.fn(),
  syncTop10History: jest.fn(),
}));
jest.mock('@/hooks/historyTokenDict', () => ({
  useHistoryLoading: () => ({}),
}));
jest.mock('./components/utils', () => ({
  ensureHistoryListItemFromDb: (row: unknown) => row,
  fetchHistoryTokenItem: jest.fn(),
  getHistoryItemType: jest.fn(),
}));
jest.mock('@/core/request', () => ({
  openapi: {
    listTxHistory: (...args: unknown[]) => mockListTxHistory(...args),
  },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryListSnapshot: () => ({ pendings: [], completeds: [] }),
  getTransactionHistorySucceedListSnapshot: () => [],
  getTransactionHistoryTransactions: jest.fn(async () => ({})),
  transactionHistoryServiceApi: {
    clearSuccessAndFailList: jest.fn(async () => undefined),
    updateTx: jest.fn(async () => undefined),
  },
}));
jest.mock('@/core/serviceApi/transactionHistoryHooks', () => ({
  useTransactionHistoryServiceReady: () => mockHistoryReady,
  withTransactionHistoryService: (component: unknown) => component,
}));
jest.mock('./hooks/useSyncSafeHistoryOnFocus', () => ({
  useSyncSafeHistoryOnFocus: () => undefined,
}));
jest.mock('@/utils/chain', () => ({
  findChain: jest.fn(),
  findChainByServerID: jest.fn(),
}));
jest.mock('@/utils/events', () => ({
  EVENTS: { RELOAD_TX: 'RELOAD_TX' },
  eventBus: { addListener: jest.fn(), removeListener: jest.fn() },
}));
jest.mock('@/components/AppStatusBar', () => ({
  useSafeSetNavigationOptions: () => ({
    navigation: mockNavigation,
    setNavigationOptions: jest.fn(),
  }),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: {
    error: jest.fn(),
    info: (...args: unknown[]) => mockToastInfo(...args),
  },
}));
jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components', () => ({ AssetAvatar: () => null }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/AccountSwitcher/Modal', () => ({
  AccountSwitcherModal: () => null,
}));
jest.mock('@/components/AccountSwitcher/OnScreenHeader', () => ({
  ScreenHeaderAccountSwitcher: () => null,
}));
jest.mock('@/components/TokenDetailPopup/BottomSheetModalTokenDetail', () => ({
  BottomSheetModalTokenDetail: () => null,
}));
jest.mock('@/components/TokenDetailPopup/hooks', () => ({
  useGeneralTokenDetailSheetModal: () => ({
    cleanFocusingToken: jest.fn(),
    setTokenDetailAddress: jest.fn(),
  }),
}));
jest.mock('./components/HistoryFilterMenu', () => ({
  HistoryFilterMenu: () => null,
}));
jest.mock('../TransactionRecord/components/TransactionAlert', () => ({
  TransactionAlert: () => null,
}));
jest.mock('./components/BridgeAwareHistoryList', () => ({
  BridgeAwareHistoryList: (props: { list: { id: string }[] }) => {
    mockHistoryList(props);
    return null;
  },
}));

const ADDRESS = '0xa';
const PAGE_SIZE = 20;
const apiPage = (prefix: string, firstTime: number) => ({
  project_dict: {},
  token_dict: {},
  history_list: Array.from({ length: PAGE_SIZE }, (_, i) => ({
    id: `${prefix}-${i}`,
    chain: 'eth',
    time_at: firstTime - i,
    receives: [],
    sends: [],
  })),
});
const dbPage = (prefix: string) => ({
  items: [
    {
      id: `${prefix}-0`,
      key: `${prefix}-0`,
      address: ADDRESS,
      owner_addr: ADDRESS,
      txHash: `${prefix}-0`,
    },
  ],
  hasMore: false,
});
// the API pages by the time of the last row it returned
const mockApiPages = () =>
  mockListTxHistory.mockImplementation(
    async ({ id, start_time }: { id: string; start_time: number }) =>
      start_time
        ? apiPage(`${id}-older`, start_time - 1)
        : apiPage(`${id}-newest`, 100),
  );
const shownIds = () =>
  mockHistoryList.mock.calls
    .at(-1)![0]
    .list.map((row: { id: string }) => row.id);

beforeEach(() => {
  jest.clearAllMocks();
  mockSceneAccountKey = 'scene-account';
  mockRouteParams = {};
  mockIsFocused = true;
  mockHistoryReady = false;
  mockAllAccounts = [];
  mockGetWhitelist.mockResolvedValue([]);
});

it('requests the first page of an API-backed list once on open', async () => {
  mockAccount = { address: ADDRESS, type: 'Watch Address' };
  mockApiPages();
  render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() => expect(shownIds()[0]).toBe('0xa-newest-0'));

  expect(mockListTxHistory).toHaveBeenCalledTimes(1);
});

it('loads the first page again when the scene account changes', async () => {
  mockAccount = { address: ADDRESS, type: 'Watch Address' };
  mockApiPages();
  const { rerender } = render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() => expect(shownIds()[0]).toBe('0xa-newest-0'));

  mockAccount = { address: '0xb', type: 'Watch Address' };
  mockSceneAccountKey = 'other-scene-account';
  rerender(<HistoryScreen.ForSingleAddress />);

  await waitFor(() => expect(shownIds()[0]).toBe('0xb-newest-0'));
  expect(
    mockListTxHistory.mock.calls.map(
      ([params]) => `${params.id}@${params.start_time}`,
    ),
  ).toEqual(['0xa@0', '0xb@0']);
});

it('keeps an API-backed list on its first page when a history sync lands', async () => {
  mockAccount = { address: ADDRESS, type: 'Watch Address' };
  mockApiPages();
  render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() => expect(shownIds()[0]).toBe('0xa-newest-0'));

  act(() => mockOnHistorySynced({ taskFor: 'all-history' }));
  await act(async () => undefined);

  expect(shownIds()[0]).toBe('0xa-newest-0');
  // only ever asked for the first page
  expect(
    new Set(mockListTxHistory.mock.calls.map(([params]) => params.start_time)),
  ).toEqual(new Set([0]));
});

it('reloads a DB-backed list from its first page when a history sync lands', async () => {
  mockAccount = { address: ADDRESS, type: 'Simple Key Pair' };
  mockGetHistoryItemsPaginated
    .mockResolvedValueOnce(dbPage('initial'))
    .mockResolvedValue(dbPage('synced'));
  render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() => expect(shownIds()).toEqual(['initial-0']));

  act(() => mockOnHistorySynced({ taskFor: 'all-history' }));

  await waitFor(() => expect(shownIds()).toEqual(['synced-0']));
  expect(mockGetHistoryItemsPaginated.mock.calls.at(-1)![1].cursor).toBeNull();
});

it('lets the hide-scam DB query keep small txs from the whitelist and own signing addresses', async () => {
  mockAccount = { address: ADDRESS, type: 'Simple Key Pair' };
  mockAllAccounts = [
    mockAccount,
    { address: '0xledger', type: 'Ledger Hardware' },
    { address: '0xwatched', type: 'Watch Address' },
    { address: '0xsafe', type: 'Gnosis' },
  ];
  mockGetWhitelist.mockResolvedValue(['0xcontact']);
  mockGetHistoryItemsPaginated.mockResolvedValue(dbPage('initial'));
  render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() => expect(shownIds()).toEqual(['initial-0']));

  expect(mockGetHistoryItemsPaginated.mock.calls[0][1]).toMatchObject({
    filterScamAndSmallTx: true,
    trustedSigners: ['0xcontact', ADDRESS, '0xledger'],
  });
});

it('still loads the DB-backed list when the whitelist cannot be read', async () => {
  const consoleError = jest
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  mockAccount = { address: ADDRESS, type: 'Simple Key Pair' };
  mockAllAccounts = [mockAccount];
  mockGetWhitelist.mockRejectedValue(new Error('whitelist not loaded'));
  mockGetHistoryItemsPaginated.mockResolvedValue(dbPage('initial'));
  render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() => expect(shownIds()).toEqual(['initial-0']));

  expect(mockGetHistoryItemsPaginated.mock.calls[0][1].trustedSigners).toEqual([
    ADDRESS,
  ]);
  consoleError.mockRestore();
});

it('reads only filtered local pages for a token route, even for an empty watch account', async () => {
  mockAccount = { address: ADDRESS, type: 'Watch Address' };
  mockRouteParams = {
    isInTokenDetail: true,
    isShowAll: true,
    tokenItem: { chain: 'eth', _tokenId: '0xToken' },
  };
  mockGetHistoryItemsPaginated
    .mockResolvedValueOnce({ items: [], hasMore: false })
    .mockResolvedValueOnce(dbPage('refreshed'));
  render(<HistoryScreen.ForSingleAddress />);
  await waitFor(() =>
    expect(mockGetHistoryItemsPaginated).toHaveBeenCalledTimes(1),
  );
  expect(mockGetHistoryItemsPaginated.mock.calls[0][1]).toMatchObject({
    filterScamAndSmallTx: true,
    token: { chain: 'eth', id: '0xToken' },
  });
  await act(async () => mockHistoryList.mock.calls.at(-1)![0].onRefresh());
  await waitFor(() => expect(shownIds()).toEqual(['refreshed-0']));
  expect(mockListTxHistory).not.toHaveBeenCalled();
  expect(syncSingleAddress).not.toHaveBeenCalled();
  expect(syncTop10History).not.toHaveBeenCalled();
});

describe('with a fixed account', () => {
  const FIXED = { address: '0xF', type: 'Simple Key Pair' };

  beforeEach(() => {
    jest.mocked(syncSingleAddress).mockResolvedValue(undefined);
  });

  it('lists the fixed account instead of the scene account and asks for its latest rows', async () => {
    mockAccount = { address: ADDRESS, type: 'Watch Address' };
    mockRouteParams = { fixedAccount: FIXED };
    const page = dbPage('fixed');
    mockGetHistoryItemsPaginated.mockResolvedValue({
      ...page,
      items: page.items.map(row => ({
        ...row,
        address: '0xf',
        owner_addr: '0xf',
      })),
    });
    render(<HistoryScreen.ForSingleAddress />);
    await waitFor(() => expect(shownIds()[0]).toBe('fixed-0'));

    expect(mockListTxHistory).not.toHaveBeenCalled();
    expect(JSON.stringify(mockGetHistoryItemsPaginated.mock.calls[0])).toMatch(
      /0xf/i,
    );
    expect(syncSingleAddress).toHaveBeenCalledTimes(1);
    expect(syncSingleAddress).toHaveBeenCalledWith('0xf');
  });

  it('ignores a later change of the scene account', async () => {
    mockAccount = { address: ADDRESS, type: 'Watch Address' };
    mockRouteParams = {
      fixedAccount: { address: '0xF', type: 'Watch Address' },
    };
    mockApiPages();
    const { rerender } = render(<HistoryScreen.ForSingleAddress />);
    await waitFor(() => expect(shownIds()[0]).toBe('0xf-newest-0'));

    mockAccount = { address: '0xb', type: 'Watch Address' };
    mockSceneAccountKey = 'other-scene-account';
    rerender(<HistoryScreen.ForSingleAddress />);
    await act(async () => undefined);

    expect(shownIds()[0]).toBe('0xf-newest-0');
    expect(mockListTxHistory).toHaveBeenCalledTimes(1);
  });
});

describe('locating the first pending tx', () => {
  const target = { address: ADDRESS, chainId: 1, nonce: 101 };
  const lastListProps = () => mockHistoryList.mock.calls.at(-1)![0];

  beforeEach(() => {
    jest.useFakeTimers();
    mockAccount = { address: ADDRESS, type: 'Simple Key Pair' };
    mockGetHistoryItemsPaginated.mockResolvedValue(dbPage('initial'));
    mockHistoryReady = true;
    mockRouteParams = { locatePendingTx: target };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('hands the target to the list only once the page is back in front', async () => {
    mockIsFocused = false;
    const { rerender } = render(<HistoryScreen.ForSingleAddress />);
    await act(async () => undefined);
    expect(lastListProps().locatePendingTx).toBeUndefined();

    mockIsFocused = true;
    rerender(<HistoryScreen.ForSingleAddress />);
    await act(async () => undefined);
    expect(lastListProps().locatePendingTx).toEqual(target);
  });

  it('consumes the target when the list has located it', async () => {
    const { rerender } = render(<HistoryScreen.ForSingleAddress />);
    await act(async () => undefined);
    act(() => lastListProps().onPendingTxLocated());
    expect(mockNavigation.setParams).toHaveBeenCalledWith({
      locatePendingTx: undefined,
    });

    mockRouteParams = {};
    rerender(<HistoryScreen.ForSingleAddress />);
    await act(async () => jest.advanceTimersByTime(10_000));
    expect(mockToastInfo).not.toHaveBeenCalled();
  });

  it('says so when the tx does not show up in the list', async () => {
    render(<HistoryScreen.ForSingleAddress />);
    await act(async () => jest.advanceTimersByTime(3000));

    expect(mockToastInfo).toHaveBeenCalledWith(
      'page.transactions.detail.FirstTxNotFound',
    );
    expect(mockNavigation.setParams).toHaveBeenCalledWith({
      locatePendingTx: undefined,
    });
  });
});
