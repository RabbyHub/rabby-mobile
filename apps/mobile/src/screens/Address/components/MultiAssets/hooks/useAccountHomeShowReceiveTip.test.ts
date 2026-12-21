import { act, renderHook, waitFor } from '@testing-library/react-native';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { KeyringAccountWithAlias } from '@/hooks/account';

const mockFetchAccounts = jest.fn();
const mockGetAddressValue = jest.fn();
const mockGetAppChains = jest.fn();
const mockAddrDesc = jest.fn();

let mockBalanceStoreState: {
  valueMap: Record<string, { evmBalance?: number }>;
};
let mockBalanceSubscribers: Array<() => void> = [];
const mockPerfListeners: Record<string, Array<() => void>> = {};
const mockEventListeners: Record<string, Array<() => void>> = {};

const HD_ACCOUNT_A: KeyringAccountWithAlias = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_TYPE.HdKeyring,
  brandName: KEYRING_CLASS.MNEMONIC,
  aliasName: 'Wallet A',
  evmBalance: 0,
  balance: 0,
};

const HD_ACCOUNT_B: KeyringAccountWithAlias = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_TYPE.HdKeyring,
  brandName: KEYRING_CLASS.MNEMONIC,
  aliasName: 'Wallet B',
  evmBalance: 0,
  balance: 0,
};

const WATCH_ACCOUNT: KeyringAccountWithAlias = {
  address: '0x3333333333333333333333333333333333333333',
  type: KEYRING_TYPE.WatchAddressKeyring,
  brandName: KEYRING_CLASS.WATCH,
  aliasName: 'Watch Wallet',
  evmBalance: 0,
  balance: 0,
};

jest.mock('@/core/apis/account', () => {
  const { KEYRING_TYPE: keyringType } = require('@rabby-wallet/keyring-utils');
  return {
    filterMyAccounts: (accounts: KeyringAccountWithAlias[]) => accounts,
    accountEvents: {
      subscribe: jest.fn(() => ({ remove: jest.fn() })),
    },
    isDirectlySignableAccount: (account: { type: string }) =>
      account.type === keyringType.HdKeyring ||
      account.type === keyringType.SimpleKeyring,
    isHardwareAccount: (account: { type: string }) =>
      account.type === keyringType.LedgerKeyring,
  };
});

jest.mock('@/core/request', () => ({
  openapi: {
    addrDesc: (...args: unknown[]) => mockAddrDesc(...args),
  },
}));

jest.mock('@/core/utils/perf', () => ({
  perfEvents: {
    subscribe: (event: string, listener: () => void) => {
      mockPerfListeners[event] ||= [];
      mockPerfListeners[event].push(listener);
      return {
        remove: () => {
          mockPerfListeners[event] = (mockPerfListeners[event] || []).filter(
            item => item !== listener,
          );
        },
      };
    },
  },
}));

jest.mock('@/utils/events', () => ({
  EVENTS: {
    TX_COMPLETED: 'TX_COMPLETED',
  },
  eventBus: {
    addListener: (event: string, listener: () => void) => {
      mockEventListeners[event] ||= [];
      mockEventListeners[event].push(listener);
    },
    removeListener: (event: string, listener: () => void) => {
      mockEventListeners[event] = (mockEventListeners[event] || []).filter(
        item => item !== listener,
      );
    },
  },
}));

jest.mock('@/hooks/account', () => ({
  storeApiAccounts: {
    fetchAccounts: (...args: unknown[]) => mockFetchAccounts(...args),
  },
}));

jest.mock('@/hooks/appSettings', () => ({
  useHomeAssetSelectionSettings: () => ({
    topN: 10,
    includeWatchAddresses: false,
    isExperimentEnabled: false,
  }),
}));

jest.mock('@/hooks/storeActivity/useActivityStore', () => {
  const React = require('react');
  return {
    useActivityStore: (
      store: {
        getState: () => typeof mockBalanceStoreState;
        subscribe: (cb: () => void) => () => void;
      },
      selector: (state: typeof mockBalanceStoreState) => unknown,
    ) => {
      const [, forceUpdate] = React.useReducer((c: number) => c + 1, 0);
      React.useEffect(() => store.subscribe(forceUpdate), [store]);
      return selector(store.getState());
    },
  };
});

jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    useStore: {
      getState: () => ({ accounts: [] }),
      subscribe: () => jest.fn(),
    },
  },
}));

jest.mock('@/store/balance', () => ({
  __esModule: true,
  default: {
    getAddressValue: (...args: unknown[]) => mockGetAddressValue(...args),
    useStore: {
      getState: () => mockBalanceStoreState,
      subscribe: (listener: () => void) => {
        mockBalanceSubscribers.push(listener);
        return () => {
          mockBalanceSubscribers = mockBalanceSubscribers.filter(
            item => item !== listener,
          );
        };
      },
    },
  },
  balanceAccountsStore: {
    getState: () => ({ selectedAddresses: [], hasResolvedSelection: false }),
    subscribe: () => jest.fn(),
  },
}));

jest.mock('@/store/appchain', () => ({
  __esModule: true,
  default: {
    getState: () => ({
      getAppChains: (...args: unknown[]) => mockGetAppChains(...args),
    }),
  },
}));

jest.mock('@/store/homePortfolio/accountSelection', () => ({
  pickHomeAccountSelectionFromAddresses: jest.fn(),
  pickHomeAccountSelectionFromSortedAccounts: jest.fn(),
}));

jest.mock('@/screens/Address/useSortAddressList', () => ({
  useSortAddressList: (list: unknown[]) => list,
}));

import { useAccountHomeShowReceiveTip } from './index';

describe('useAccountHomeShowReceiveTip', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBalanceStoreState = { valueMap: {} };
    mockBalanceSubscribers = [];
    Object.keys(mockPerfListeners).forEach(
      key => delete mockPerfListeners[key],
    );
    Object.keys(mockEventListeners).forEach(
      key => delete mockEventListeners[key],
    );
    mockFetchAccounts.mockResolvedValue([HD_ACCOUNT_A, HD_ACCOUNT_B]);
    mockGetAddressValue.mockReturnValue({ evmBalance: 0 });
    mockGetAppChains.mockResolvedValue([]);
    mockAddrDesc.mockResolvedValue({ desc: { born_at: null } });
  });

  it('returns caredAccount for a brand-new 0-balance signable wallet even when multiple accounts exist', async () => {
    const { result } = renderHook(() =>
      useAccountHomeShowReceiveTip(HD_ACCOUNT_A),
    );

    await waitFor(() => {
      expect(result.current.isLoadingAccountToShowReceiveTip).toBe(false);
    });

    expect(result.current.accountToShowReceiveTip).toEqual(HD_ACCOUNT_A);
    expect(mockFetchAccounts).not.toHaveBeenCalled();
    expect(mockAddrDesc).toHaveBeenCalledWith(HD_ACCOUNT_A.address);
  });

  it('skips appchain and addrDesc checks when caredAccount already has evmBalance > 0 or is non-signable', async () => {
    mockGetAddressValue.mockReturnValue({ evmBalance: 12 });
    const funded = renderHook(() => useAccountHomeShowReceiveTip(HD_ACCOUNT_A));

    await waitFor(() => {
      expect(funded.result.current.isLoadingAccountToShowReceiveTip).toBe(
        false,
      );
    });
    expect(funded.result.current.accountToShowReceiveTip).toBeNull();
    expect(mockGetAppChains).not.toHaveBeenCalled();
    expect(mockAddrDesc).not.toHaveBeenCalled();

    mockGetAddressValue.mockReturnValue({ evmBalance: 0 });
    const watch = renderHook(() => useAccountHomeShowReceiveTip(WATCH_ACCOUNT));
    await waitFor(() => {
      expect(watch.result.current.isLoadingAccountToShowReceiveTip).toBe(false);
    });
    expect(watch.result.current.accountToShowReceiveTip).toBeNull();
    expect(mockGetAppChains).not.toHaveBeenCalled();
    expect(mockAddrDesc).not.toHaveBeenCalled();
  });

  it('re-detects on manual Home refresh and hides immediately when live evmBalance becomes positive', async () => {
    const { result } = renderHook(() =>
      useAccountHomeShowReceiveTip(HD_ACCOUNT_A),
    );

    await waitFor(() => {
      expect(result.current.accountToShowReceiveTip).toEqual(HD_ACCOUNT_A);
    });
    expect(mockAddrDesc).toHaveBeenCalledTimes(1);

    await act(async () => {
      mockPerfListeners.HOME_WILL_BE_REFRESHED_MANUALLY?.forEach(cb => cb());
    });
    await waitFor(() => {
      expect(mockAddrDesc).toHaveBeenCalledTimes(2);
    });

    act(() => {
      mockBalanceStoreState = {
        valueMap: {
          [HD_ACCOUNT_A.address.toLowerCase()]: { evmBalance: 50 },
        },
      };
      mockBalanceSubscribers.forEach(cb => cb());
    });

    expect(result.current.accountToShowReceiveTip).toBeNull();
  });

  it('reports loading on the first render after switching wallets, before detection starts', async () => {
    const loadingForB: boolean[] = [];
    const { result, rerender } = renderHook(
      account => {
        const tip = useAccountHomeShowReceiveTip(account);
        if (account === HD_ACCOUNT_B) {
          loadingForB.push(tip.isLoadingAccountToShowReceiveTip);
        }
        return tip;
      },
      { initialProps: HD_ACCOUNT_A },
    );
    await waitFor(() =>
      expect(result.current.accountToShowReceiveTip).toEqual(HD_ACCOUNT_A),
    );

    rerender(HD_ACCOUNT_B);
    expect(loadingForB[0]).toBe(true);
    await waitFor(() =>
      expect(result.current.accountToShowReceiveTip).toEqual(HD_ACCOUNT_B),
    );
    expect(result.current.isLoadingAccountToShowReceiveTip).toBe(false);
  });

  it('never exposes the previous single wallet while All Wallets is resolving', async () => {
    let resolveAccounts!: (accounts: KeyringAccountWithAlias[]) => void;
    mockFetchAccounts.mockReturnValueOnce(
      new Promise(resolve => {
        resolveAccounts = resolve;
      }),
    );
    const allWalletsResults: Array<KeyringAccountWithAlias | null> = [];
    const { result, rerender } = renderHook(
      ({ account }: { account: KeyringAccountWithAlias | null }) => {
        const tip = useAccountHomeShowReceiveTip(account);
        if (!account) {
          allWalletsResults.push(tip.accountToShowReceiveTip);
        }
        return tip;
      },
      {
        initialProps: {
          account: HD_ACCOUNT_A as KeyringAccountWithAlias | null,
        },
      },
    );
    await waitFor(() =>
      expect(result.current.accountToShowReceiveTip).toEqual(HD_ACCOUNT_A),
    );

    rerender({ account: null });
    expect(result.current.isLoadingAccountToShowReceiveTip).toBe(true);
    await act(async () => resolveAccounts([HD_ACCOUNT_A, HD_ACCOUNT_B]));
    expect(result.current.isLoadingAccountToShowReceiveTip).toBe(false);
    expect(allWalletsResults.every(account => account === null)).toBe(true);
  });

  it('skips addrDesc when AppChain assets already exist', async () => {
    mockGetAppChains.mockResolvedValue([{ netWorth: 12 }]);
    const { result } = renderHook(() =>
      useAccountHomeShowReceiveTip(HD_ACCOUNT_A),
    );
    await waitFor(() =>
      expect(result.current.isLoadingAccountToShowReceiveTip).toBe(false),
    );
    expect(result.current.accountToShowReceiveTip).toBeNull();
    expect(mockAddrDesc).not.toHaveBeenCalled();
  });

  it('keeps the current wallet during refresh but hides it immediately on receipt', async () => {
    const { result, rerender } = renderHook(
      account => useAccountHomeShowReceiveTip(account),
      { initialProps: HD_ACCOUNT_A },
    );
    await waitFor(() =>
      expect(result.current.accountToShowReceiveTip).toEqual(HD_ACCOUNT_A),
    );
    const renamed = { ...HD_ACCOUNT_A, aliasName: 'Renamed' };
    rerender(renamed);
    expect(mockAddrDesc).toHaveBeenCalledTimes(1);
    let finish!: (value: { desc: { born_at: null } }) => void;
    mockAddrDesc.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    await act(async () => {
      mockEventListeners.TX_COMPLETED.forEach(cb => cb());
    });
    expect(result.current.isLoadingAccountToShowReceiveTip).toBe(true);
    expect(result.current.accountToShowReceiveTip).toEqual(renamed);
    act(() => {
      mockBalanceStoreState = {
        valueMap: { [HD_ACCOUNT_A.address]: { evmBalance: 8 } },
      };
      mockBalanceSubscribers.forEach(cb => cb());
    });
    expect(result.current.accountToShowReceiveTip).toBeNull();
    await act(async () => finish({ desc: { born_at: null } }));
    expect(result.current.accountToShowReceiveTip).toBeNull();
  });

  it('drops stale in-flight result when caredAccount switches mid-request', async () => {
    let resolveFirst!: (val: { desc: { born_at: number | null } }) => void;
    mockAddrDesc
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ desc: { born_at: 1700000000 } });

    const { result, rerender } = renderHook(
      ({ account }: { account: KeyringAccountWithAlias | null }) =>
        useAccountHomeShowReceiveTip(account),
      { initialProps: { account: HD_ACCOUNT_A } },
    );

    rerender({ account: HD_ACCOUNT_B });

    await waitFor(() => {
      expect(result.current.isLoadingAccountToShowReceiveTip).toBe(false);
    });
    expect(result.current.accountToShowReceiveTip).toBeNull();

    await act(async () => {
      resolveFirst({ desc: { born_at: null } });
    });

    expect(result.current.accountToShowReceiveTip).toBeNull();
  });
});
