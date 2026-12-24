import { act, renderHook } from '@testing-library/react-native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';

const mockGetMnemonicAddressInfo = jest.fn();
const mockGetNeedsBackupReminderSnapshot = jest.fn();
const mockStoreState = {
  accounts: [] as KeyringAccount[],
};
const mockListeners = new Set<() => void>();

jest.mock('@/core/apis/account', () => ({
  accountEvents: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
}));

jest.mock('@/core/apis/mnemonic', () => ({
  getMnemonicAddressInfo: (...args: unknown[]) =>
    mockGetMnemonicAddressInfo(...args),
}));

jest.mock('@/core/serviceApi/preference', () => ({
  clearNeedsBackupReminder: jest.fn(),
  getNeedsBackupReminderSnapshot: (basePublicKey: string) =>
    mockGetNeedsBackupReminderSnapshot(basePublicKey),
  setNeedsBackupReminder: jest.fn(),
}));

jest.mock('@/store/balance', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('@/store/account', () => ({
  __esModule: true,
  NEWLY_ADDED_ACCOUNT_DURATION: 0,
  useAccountStore: jest.fn(),
  default: {
    useStore: (selector: (state: typeof mockStoreState) => unknown) =>
      selector(mockStoreState),
  },
}));

jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (
    store: (selector: (state: typeof mockStoreState) => unknown) => unknown,
    selector: (state: typeof mockStoreState) => unknown,
  ) => store(selector),
}));

jest.mock('@/databases/entities/base', () => ({
  EntityAccountBase: { buildDBId: jest.fn() },
}));

jest.mock('@/databases/entities/_helpers', () => ({
  ormEvents: { on: jest.fn(), off: jest.fn() },
}));

jest.mock('@/databases/entities/accountInfo', () => ({
  AccountInfoEntity: {},
}));

jest.mock('@/core/events/appServiceEvents', () => ({
  appServiceEvents: {
    subscribe: (_event: string, listener: () => void) => {
      mockListeners.add(listener);
      return {
        remove: () => {
          mockListeners.delete(listener);
        },
      };
    },
  },
}));

jest.mock('@/core/utils/perf', () => ({
  perfEvents: { emit: jest.fn() },
}));

import { useBackupReminder } from './account';

describe('useBackupReminder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoreState.accounts = [];
    mockListeners.clear();
  });

  it('returns true on the first render without a false->true flicker when hdPathBasePublicKey is present', () => {
    mockGetNeedsBackupReminderSnapshot.mockImplementation(
      key => key === 'base-pub-1',
    );
    const account: KeyringAccount = {
      address: '0x1111111111111111111111111111111111111111',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Mnemonic',
      hdPathBasePublicKey: 'base-pub-1',
    };

    const firstMountValues: boolean[] = [];
    const first = renderHook(() => {
      const value = useBackupReminder(account);
      firstMountValues.push(value);
      return value;
    });

    expect(first.result.current).toBe(true);
    expect(firstMountValues).toEqual([true]);
    expect(mockGetMnemonicAddressInfo).not.toHaveBeenCalled();

    // Simulate FlatList unmounting and remounting the row during scroll
    first.unmount();

    const remountValues: boolean[] = [];
    const remount = renderHook(() => {
      const value = useBackupReminder(account);
      remountValues.push(value);
      return value;
    });

    expect(remount.result.current).toBe(true);
    expect(remountValues).toEqual([true]);
    expect(mockGetMnemonicAddressInfo).not.toHaveBeenCalled();
  });

  it('returns true on the first render when public key is available in accountStore', () => {
    mockGetNeedsBackupReminderSnapshot.mockImplementation(
      key => key === 'stored-pub-1',
    );
    mockStoreState.accounts = [
      {
        address: '0x2222222222222222222222222222222222222222',
        type: KEYRING_TYPE.HdKeyring,
        brandName: 'Mnemonic',
        hdPathBasePublicKey: 'stored-pub-1',
      },
    ];
    const accountWithoutKey: KeyringAccount = {
      address: '0x2222222222222222222222222222222222222222',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Mnemonic',
    };

    const renderedValues: boolean[] = [];
    const { result } = renderHook(() => {
      const value = useBackupReminder(accountWithoutKey);
      renderedValues.push(value);
      return value;
    });

    expect(result.current).toBe(true);
    expect(renderedValues).toEqual([true]);
    expect(mockGetMnemonicAddressInfo).not.toHaveBeenCalled();
  });

  it('falls back to async lookup when sync key is missing and resets for null accounts', async () => {
    mockGetNeedsBackupReminderSnapshot.mockImplementation(
      key => key === 'async-pub-a',
    );
    mockGetMnemonicAddressInfo.mockResolvedValue({
      basePublicKey: 'async-pub-a',
    });

    const accountA: KeyringAccount = {
      address: '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Mnemonic',
    };

    const { result, rerender } = renderHook(
      ({ account }: { account: KeyringAccount | null }) =>
        useBackupReminder(account),
      { initialProps: { account: accountA as KeyringAccount | null } },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current).toBe(true);
    expect(mockGetMnemonicAddressInfo).toHaveBeenCalledTimes(1);

    act(() => {
      rerender({ account: null });
    });
    expect(result.current).toBe(false);
  });

  it('clears stale async public key when switching to an account with a sync key', async () => {
    mockGetNeedsBackupReminderSnapshot.mockImplementation(
      key => key === 'async-pub-a',
    );
    mockGetMnemonicAddressInfo.mockImplementation(async (address: string) => {
      if (
        address.toLowerCase() === '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      ) {
        return { basePublicKey: 'async-pub-a' };
      }
      return { basePublicKey: 'async-pub-b' };
    });

    const accountA: KeyringAccount = {
      address: '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Mnemonic',
    };
    const accountBWithSyncKey: KeyringAccount = {
      address: '0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Mnemonic',
      hdPathBasePublicKey: 'sync-pub-b',
    };
    const accountBWithoutSyncKey: KeyringAccount = {
      address: '0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Mnemonic',
    };

    const renderedAfterSyncLoss: boolean[] = [];
    const { result, rerender } = renderHook(
      ({ account }: { account: KeyringAccount }) => {
        const value = useBackupReminder(account);
        if (account === accountBWithoutSyncKey) {
          renderedAfterSyncLoss.push(value);
        }
        return value;
      },
      { initialProps: { account: accountA } },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current).toBe(true);

    act(() => {
      rerender({ account: accountBWithSyncKey });
    });
    expect(result.current).toBe(false);

    // If account B later loses its sync key, it must not fall back to account A's stale async key
    await act(async () => {
      rerender({ account: accountBWithoutSyncKey });
      await Promise.resolve();
    });
    expect(renderedAfterSyncLoss.length).toBeGreaterThan(0);
    expect(renderedAfterSyncLoss.every(v => v === false)).toBe(true);
    expect(result.current).toBe(false);
  });
});
