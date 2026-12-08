import { act, renderHook } from '@testing-library/react-native';
import type { KeyringAccountWithAlias } from '@/types/account';

const mockGetSnapshotAccounts = jest.fn<KeyringAccountWithAlias[], []>();

jest.mock('@/store/account', () => ({
  accountStore: {
    useStore: require('zustand/vanilla').createStore(() => ({
      accounts: [],
      hasFetchedAccounts: false,
    })),
  },
}));
jest.mock('@/hooks/account', () => ({
  useMyAccounts: () => ({
    accounts: require('zustand').useStore(
      require('@/store/account').accountStore.useStore,
      (state: { accounts: KeyringAccountWithAlias[] }) => state.accounts,
    ),
  }),
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  getPublicAccountSnapshotAccounts: () => mockGetSnapshotAccounts(),
}));
jest.mock('@/core/serviceApi/contact', () => ({
  getContactAliasSnapshot: (address: string) =>
    address === '0xAAA' ? { alias: 'Main wallet' } : undefined,
}));
jest.mock('@/core/apis/account', () => ({
  filterMyAccounts: (accounts: KeyringAccountWithAlias[]) =>
    accounts.filter(account => account.type !== 'Watch Address'),
}));
jest.mock('@/utils/account', () => ({
  findAccountByPriority: (accounts: KeyringAccountWithAlias[]) => accounts[0],
}));

import { accountStore } from '@/store/account';
import {
  useFindHomePositionAccount,
  useHomePositionAccounts,
} from './useHomePositionAccounts';

const ownSnapshotAccount = {
  address: '0xAAA',
  type: 'HD Key Tree',
  brandName: 'HD Key Tree',
} as KeyringAccountWithAlias;
const watchSnapshotAccount = {
  address: '0xBBB',
  type: 'Watch Address',
  brandName: 'Watch Address',
} as KeyringAccountWithAlias;
const fetchedAccounts = [
  { ...ownSnapshotAccount, aliasName: 'Main wallet', balance: 12 },
] as KeyringAccountWithAlias[];

const store = accountStore.useStore as unknown as {
  setState: (state: object) => void;
};

function finishAccountFetch(accounts = fetchedAccounts) {
  act(() => {
    store.setState({ accounts, hasFetchedAccounts: true });
  });
}

// Unit coverage: the account store, keyring and contact services are mocked.
// Proves which account source the Home Perps positions read and when.
describe('useHomePositionAccounts', () => {
  beforeEach(() => {
    store.setState({ accounts: [], hasFetchedAccounts: false });
    mockGetSnapshotAccounts.mockReset();
    mockGetSnapshotAccounts.mockReturnValue([
      ownSnapshotAccount,
      watchSnapshotAccount,
    ]);
  });

  it('reads the own accounts from the keyring snapshot until the store has fetched', () => {
    const view = renderHook(() => useHomePositionAccounts());

    expect(view.result.current).toEqual([
      { ...ownSnapshotAccount, aliasName: 'Main wallet' },
    ]);
    view.rerender({});
    expect(mockGetSnapshotAccounts).toHaveBeenCalledTimes(1);

    finishAccountFetch();
    expect(view.result.current).toBe(fetchedAccounts);
  });

  it('keeps the fetched list once the store has fetched, even an empty one', () => {
    const view = renderHook(() => useHomePositionAccounts());

    finishAccountFetch([]);
    expect(view.result.current).toEqual([]);
  });

  it('waits for the store when the snapshot has no accounts', () => {
    mockGetSnapshotAccounts.mockReturnValue([]);
    const view = renderHook(() => useHomePositionAccounts());

    expect(view.result.current).toEqual([]);
    finishAccountFetch();
    expect(view.result.current).toBe(fetchedAccounts);
  });

  it('finds the account of a position address, ignoring case', () => {
    const view = renderHook(() => useFindHomePositionAccount());

    expect(view.result.current('0xaaa')).toEqual({
      ...ownSnapshotAccount,
      aliasName: 'Main wallet',
    });
    expect(view.result.current('0xbbb')).toBeUndefined();

    finishAccountFetch();
    expect(view.result.current('0xaaa')).toBe(fetchedAccounts[0]);
  });
});
