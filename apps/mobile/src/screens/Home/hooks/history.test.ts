import { AppState } from 'react-native';
import { renderHook } from '@testing-library/react-native';

const mockGetPendingsAddresses = jest.fn();
const mockRunStartupTask = jest.fn();
const mockHomeAddressListeners = new Set<() => void>();
const mockBalanceListeners = new Set<(state: any) => void>();
let mockPostStartupReady = true;
const mockPostStartupCallbacks: Array<() => void> = [];
const mockKeyringLockListeners = new Set<() => void>();
const mockAppStateListeners = new Set<(state: string) => void>();

const ADDR_A = '0x1111111111111111111111111111111111111111';
const ADDR_B = '0x2222222222222222222222222222222222222222';
const WATCH_C = '0x3333333333333333333333333333333333333333';

let mockEffectiveHome: {
  isUsingAllMode: boolean;
  singleAccount: { address: string; type: string; brandName: string } | null;
} = {
  isUsingAllMode: true,
  singleAccount: null,
};

let mockHomeStoreState: {
  mode: 'all' | 'single';
  singleAccount: { address: string; type: string; brandName: string } | null;
} = {
  mode: 'all',
  singleAccount: null,
};

let mockBalanceState: {
  balance: Record<string, unknown>;
  selectionScopeKey: string;
  selectedAddresses: string[];
} = {
  balance: { [ADDR_A]: {}, [ADDR_B]: {} },
  selectionScopeKey: 'default::all',
  selectedAddresses: [ADDR_A, ADDR_B],
};

let mockAccounts = [
  { address: ADDR_A, type: 'HD Key Tree', brandName: 'Mnemonic' },
  { address: ADDR_B, type: 'Simple Key Pair', brandName: 'Private Key' },
  { address: WATCH_C, type: 'Watch Address', brandName: 'Watch Address' },
];

let mockKeyringUnlocked = true;
let mockUnlockSessionValid = false;

jest.mock('@/core/apis/account', () => ({
  sortAccountList: (accounts: typeof mockAccounts) => accounts,
}));
jest.mock('@/core/apis/lock', () => ({
  isUnlockSessionValid: () => mockUnlockSessionValid,
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  bindKeyringEvent: (event: string, listener: () => void) => {
    if (event === 'lock') {
      mockKeyringLockListeners.add(listener);
    }
    return Promise.resolve();
  },
  isKeyringUnlockedSnapshot: () => mockKeyringUnlocked,
}));
jest.mock('@/core/utils/homeStartupReady', () => ({
  getHomePostStartupReady: () => mockPostStartupReady,
  runAfterHomePostStartupReady: (cb: () => void) => {
    if (mockPostStartupReady) {
      cb();
    } else {
      mockPostStartupCallbacks.push(cb);
    }
    return () => undefined;
  },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getPendingsAddresses: (...args: unknown[]) =>
      mockGetPendingsAddresses(...args),
    getClearSuccessAndFailListTs: jest.fn(() => Promise.resolve(0)),
    setSucceedList: jest.fn(),
    setFailedList: jest.fn(),
  },
}));
jest.mock('@/databases/entities/historyItem', () => ({
  HistoryItemEntity: {
    getUnreadHistoryCount: jest.fn(() => Promise.resolve([])),
  },
}));
jest.mock('@/databases/sync/_event', () => ({
  onAppOrmSyncEvents: jest.fn(),
}));
jest.mock('@/core/utils/reexports', () => {
  const { create } = require('zustand');
  return { zCreate: create };
});
jest.mock('@/core/utils/startupScheduler', () => ({
  runStartupTask: (...args: unknown[]) => mockRunStartupTask(...args),
}));
jest.mock('@/core/utils/startupTaskManifest', () => ({
  STARTUP_TASKS: { homeHistorySyncListener: 'homeHistorySyncListener' },
}));
jest.mock('@/hooks/appSettings', () => ({
  getHomeAssetSelectionSettings: () => ({ topN: 10 }),
  isHomeAssetSelectionExperimentEnabled: () => false,
}));
jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (store: any, selector: (s: any) => any) =>
    selector(store.getState()),
}));
jest.mock('@/store/balance', () => ({
  balanceAccountsStore: {
    getState: () => mockBalanceState,
    subscribe: (listener: (state: any) => void) => {
      mockBalanceListeners.add(listener);
      return () => mockBalanceListeners.delete(listener);
    },
  },
  getSelectedBalanceAddressesSnapshot: () => mockBalanceState.selectedAddresses,
}));
jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    getState: () => ({ accounts: mockAccounts, pinnedAddresses: [] }),
  },
}));
jest.mock('@/store/homePortfolio/accountSelection', () => ({
  pickHomeAccountSelectionFromSortedAccounts: (
    sortedAccounts: typeof mockAccounts,
    { topN }: { topN: number },
  ) => {
    const picked = sortedAccounts.slice(0, topN);
    return {
      selectedAccounts: picked,
      selectedAddresses: Array.from(
        new Set(picked.map(acc => acc.address.toLowerCase())),
      ),
    };
  },
}));
jest.mock('@/store/homeActiveAddress', () => ({
  getHomeActiveStateKey: (state: typeof mockHomeStoreState) =>
    state.mode === 'single' && state.singleAccount
      ? `single:${
          state.singleAccount.type
        }:${state.singleAccount.address.toLowerCase()}`
      : 'all',
  getHomeEffectiveAddressSnapshot: () => mockEffectiveHome,
  homeActiveAddressStore: {
    getState: () => mockHomeStoreState,
    subscribe: (listener: () => void) => {
      mockHomeAddressListeners.add(listener);
      return () => mockHomeAddressListeners.delete(listener);
    },
  },
}));
jest.mock('@/utils/account', () => ({
  filterMyAccounts: (accounts: typeof mockAccounts) =>
    accounts.filter(acc => acc.type !== 'Watch Address'),
}));

const {
  resetFetchHistoryTxCount,
  useHomeAllPendingTxCount,
  useHomePendingTxCount,
} = require('./history') as typeof import('./history');

const registeredStartupCallback = mockRunStartupTask.mock.calls[0]?.[0] as
  | (() => void)
  | undefined;

describe('Home pending tx count scope', () => {
  beforeEach(() => {
    mockGetPendingsAddresses.mockReset();
    jest.useFakeTimers();
    mockPostStartupReady = true;
    mockKeyringUnlocked = true;
    mockUnlockSessionValid = false;
    mockPostStartupCallbacks.length = 0;
    mockKeyringLockListeners.clear();
    mockAppStateListeners.clear();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
    });
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_event, listener) => {
        mockAppStateListeners.add(listener as (state: string) => void);
        return { remove: jest.fn() } as any;
      });
    mockEffectiveHome = { isUsingAllMode: true, singleAccount: null };
    mockHomeStoreState = { mode: 'all', singleAccount: null };
    mockBalanceState = {
      balance: { [ADDR_A]: {}, [ADDR_B]: {} },
      selectionScopeKey: 'default::all',
      selectedAddresses: [ADDR_A, ADDR_B],
    };
  });

  afterEach(async () => {
    mockGetPendingsAddresses.mockResolvedValue({ pendingsLength: 0 });
    await resetFetchHistoryTxCount();
    jest.useRealTimers();
  });

  it('queries all balance addresses in All Wallets mode and splits single-address vs Top-10 counts in Single Address mode', async () => {
    mockGetPendingsAddresses.mockResolvedValueOnce({ pendingsLength: 3 });
    await resetFetchHistoryTxCount();

    expect(mockGetPendingsAddresses).toHaveBeenCalledTimes(1);
    expect(mockGetPendingsAddresses).toHaveBeenCalledWith([ADDR_A, ADDR_B]);
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(3);
    expect(renderHook(() => useHomeAllPendingTxCount()).result.current).toBe(3);

    // 切到单地址（含 Watch 地址）后：顶栏 Pending 仅查该单地址，九宫格 History 角标仍查 Top 10 自有钱包
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockAccounts[2]!,
    };
    mockBalanceState = {
      balance: { [WATCH_C]: {} },
      selectionScopeKey: `default::single:${WATCH_C}`,
      selectedAddresses: [WATCH_C],
    };
    mockGetPendingsAddresses.mockImplementation(async (addrs: string[]) => ({
      pendingsLength: addrs.includes(WATCH_C) ? 1 : 2,
    }));
    await resetFetchHistoryTxCount();

    expect(mockGetPendingsAddresses).toHaveBeenCalledWith([WATCH_C]);
    expect(mockGetPendingsAddresses).toHaveBeenCalledWith([ADDR_A, ADDR_B]);
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(1);
    expect(renderHook(() => useHomeAllPendingTxCount()).result.current).toBe(2);
  });

  it('falls back to myAccounts when switching back to All Wallets before balance scope updates', async () => {
    mockEffectiveHome = { isUsingAllMode: true, singleAccount: null };
    mockBalanceState = {
      balance: { [WATCH_C]: {} },
      selectionScopeKey: `default::single:${WATCH_C}`,
      selectedAddresses: [WATCH_C],
    };
    mockGetPendingsAddresses.mockResolvedValueOnce({ pendingsLength: 2 });

    await resetFetchHistoryTxCount();

    expect(mockGetPendingsAddresses).toHaveBeenCalledWith([ADDR_A, ADDR_B]);
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(2);
  });

  it('refreshes on homeActiveAddressStore change and ignores stale async responses', async () => {
    let resolveFirst: ((v: { pendingsLength: number }) => void) | null = null;
    mockGetPendingsAddresses
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ pendingsLength: 0 });

    expect(registeredStartupCallback).toBeDefined();
    registeredStartupCallback?.();
    await Promise.resolve();

    // 在 All Wallets 请求未返回前，立刻切到单地址 A
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockAccounts[0]!,
    };
    mockHomeStoreState = {
      mode: 'single',
      singleAccount: mockAccounts[0]!,
    };
    mockGetPendingsAddresses.mockResolvedValue({ pendingsLength: 0 });
    mockHomeAddressListeners.forEach(fn => fn());
    await Promise.resolve();
    await Promise.resolve();

    // 旧的 All Wallets 响应后到达，不得覆盖单地址结果
    resolveFirst?.({ pendingsLength: 5 });
    await Promise.resolve();

    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(0);
    expect(renderHook(() => useHomeAllPendingTxCount()).result.current).toBe(0);
  });

  it('clears stale pending count when switching address fails to query pending txs', async () => {
    mockGetPendingsAddresses.mockResolvedValueOnce({ pendingsLength: 2 });
    await resetFetchHistoryTxCount();
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(2);

    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockAccounts[1]!,
    };
    mockGetPendingsAddresses.mockRejectedValueOnce(new Error('service failed'));
    await resetFetchHistoryTxCount();

    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(0);
  });

  it('defers initial pending query until homePostStartupReady in persisted Single Address cold start', async () => {
    mockPostStartupReady = false;
    mockEffectiveHome = {
      isUsingAllMode: false,
      singleAccount: mockAccounts[0]!,
    };
    mockHomeStoreState = {
      mode: 'single',
      singleAccount: mockAccounts[0]!,
    };
    mockBalanceState = {
      balance: { [ADDR_A]: {} },
      selectionScopeKey: `default::single:${ADDR_A}`,
      selectedAddresses: [ADDR_A],
    };
    mockGetPendingsAddresses.mockImplementation(async (addrs: string[]) => ({
      pendingsLength: addrs.length === 1 ? 1 : 3,
    }));

    registeredStartupCallback?.();
    await Promise.resolve();
    // 启动 registration 阶段不得抢跑拉起 TransactionHistoryService
    expect(mockGetPendingsAddresses).not.toHaveBeenCalled();

    // 进入 postStartupReady 后才查询单地址与 Top 10 Pending 数量
    mockPostStartupReady = true;
    mockPostStartupCallbacks.forEach(cb => cb());
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(mockGetPendingsAddresses).toHaveBeenCalledTimes(2);
    expect(mockGetPendingsAddresses).toHaveBeenCalledWith([ADDR_A]);
    expect(mockGetPendingsAddresses).toHaveBeenCalledWith([ADDR_A, ADDR_B]);
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(1);
    expect(renderHook(() => useHomeAllPendingTxCount()).result.current).toBe(3);

    // 锁屏后清空两套 Pending 计数并停止 5s 轮询
    mockKeyringUnlocked = false;
    mockKeyringLockListeners.forEach(fn => fn());
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(0);
    expect(renderHook(() => useHomeAllPendingTxCount()).result.current).toBe(0);
    jest.advanceTimersByTime(6000);
    expect(mockGetPendingsAddresses).toHaveBeenCalledTimes(2);

    // 未解锁且无有效免密会话时，AppState 切回 active（如锁屏切前后台或 Face ID 弹窗）不得重启轮询
    mockAppStateListeners.forEach(fn => fn('active'));
    await Promise.resolve();
    jest.advanceTimersByTime(6000);
    expect(mockGetPendingsAddresses).toHaveBeenCalledTimes(2);

    // 免密冷启动会话有效时（!isKeyringUnlockedSnapshot && isUnlockSessionValid），切回前台应恢复刷新 Pending 计数
    mockUnlockSessionValid = true;
    mockGetPendingsAddresses.mockImplementation(async (addrs: string[]) => ({
      pendingsLength: addrs.length === 1 ? 2 : 4,
    }));
    mockAppStateListeners.forEach(fn => fn('active'));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(mockGetPendingsAddresses).toHaveBeenCalledTimes(4);
    expect(renderHook(() => useHomePendingTxCount()).result.current).toBe(2);
    expect(renderHook(() => useHomeAllPendingTxCount()).result.current).toBe(4);
  });
});
