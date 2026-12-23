import type {
  Account,
  IPinAddress,
  KeyringAccountWithAlias,
} from '@/types/account';

const mockSnapshotAccounts = jest.fn<KeyringAccountWithAlias[], []>();
const mockAccountStoreState: {
  accounts: KeyringAccountWithAlias[];
  hasFetchedAccounts: boolean;
  pinnedAddresses: IPinAddress[];
} = {
  accounts: [],
  hasFetchedAccounts: false,
  pinnedAddresses: [],
};
let mockAccountStoreSubscribeListener:
  | ((
      state: typeof mockAccountStoreState,
      prevState: typeof mockAccountStoreState,
    ) => void)
  | null = null;

jest.mock('@/core/apis/account', () => ({
  filterMyAccounts: (accounts: KeyringAccountWithAlias[]) =>
    accounts.filter(account => account.type !== 'Watch Address'),
  sortAccountList: (
    accounts: Account[],
    { highlightedAddresses }: { highlightedAddresses: IPinAddress[] },
  ) => {
    const pinned = new Set(
      highlightedAddresses.map(
        item => `${item.brandName}-${item.address.toLowerCase()}`,
      ),
    );
    return [...accounts].sort((a, b) => {
      const aPinned = pinned.has(`${a.brandName}-${a.address.toLowerCase()}`);
      const bPinned = pinned.has(`${b.brandName}-${b.address.toLowerCase()}`);
      if (aPinned !== bPinned) {
        return aPinned ? -1 : 1;
      }
      return a.address.toLowerCase().localeCompare(b.address.toLowerCase());
    });
  },
}));

jest.mock('@/core/serviceApi/keyring', () => ({
  getPublicAccountSnapshotAccounts: () => mockSnapshotAccounts(),
}));
jest.mock('@/core/serviceApi/contact', () => ({
  getContactAliasSnapshot: (address: string) =>
    address === '0xBBBB' ? { alias: 'Pinned wallet' } : undefined,
}));

jest.mock('@/store/account', () => ({
  accountStore: {
    getState: () => mockAccountStoreState,
    subscribe: (
      listener: (
        state: typeof mockAccountStoreState,
        prevState: typeof mockAccountStoreState,
      ) => void,
    ) => {
      mockAccountStoreSubscribeListener = listener;
      return () => undefined;
    },
  },
}));

import {
  HOME_POSITION_ACCOUNT_LIMIT,
  getCurrentHomePositionTopAccounts,
  selectHomePositionTopAccounts,
  subscribeHomePositionAccountSources,
} from './homePositionAccounts';

const account = (
  address: string,
  type = 'HD Key Tree',
): KeyringAccountWithAlias =>
  ({
    address,
    type,
    brandName: 'HD Key Tree',
  } as KeyringAccountWithAlias);

describe('homePositionAccounts', () => {
  beforeEach(() => {
    mockSnapshotAccounts.mockReset();
    mockSnapshotAccounts.mockReturnValue([]);
    mockAccountStoreState.accounts = [];
    mockAccountStoreState.hasFetchedAccounts = false;
    mockAccountStoreState.pinnedAddresses = [];
    mockAccountStoreSubscribeListener = null;
  });

  it('keeps pinned accounts first, dedupes addresses and limits to 10', () => {
    const accounts = [
      account('0xBBBB'),
      account('0xAAAA'),
      account('0xaaaa'),
      ...Array.from({ length: 8 }, (_, index) =>
        account(`0x${(index + 1).toString(16).padStart(4, '0')}`),
      ),
    ];
    const selected = selectHomePositionTopAccounts(accounts, [
      { address: '0xBBBB', brandName: 'HD Key Tree' },
    ]);

    expect(selected).toHaveLength(HOME_POSITION_ACCOUNT_LIMIT);
    expect(selected[0]?.address).toBe('0xBBBB');
    expect(
      selected.filter(item => item.address.toLowerCase() === '0xaaaa'),
    ).toHaveLength(1);
  });

  it('reads the keyring snapshot before the account store has fetched', () => {
    mockSnapshotAccounts.mockReturnValue([
      account('0xBBBB'),
      {
        ...account('0xCCCC'),
        type: 'Watch Address',
        brandName: 'Watch Address',
      },
      account('0xAAAA'),
    ]);
    mockAccountStoreState.pinnedAddresses = [
      { address: '0xBBBB', brandName: 'HD Key Tree' },
    ];

    expect(getCurrentHomePositionTopAccounts()).toEqual([
      expect.objectContaining({
        address: '0xBBBB',
        aliasName: 'Pinned wallet',
      }),
      expect.objectContaining({ address: '0xAAAA' }),
    ]);
  });

  it('switches to the fetched account store list once it owns accounts', () => {
    mockAccountStoreState.hasFetchedAccounts = true;
    mockAccountStoreState.accounts = [account('0xDDDD'), account('0xEEEE')];

    expect(getCurrentHomePositionTopAccounts()).toEqual([
      expect.objectContaining({ address: '0xDDDD' }),
      expect.objectContaining({ address: '0xEEEE' }),
    ]);
    expect(mockSnapshotAccounts).not.toHaveBeenCalled();
  });

  it('notifies only when the account source inputs change', () => {
    const listener = jest.fn();
    subscribeHomePositionAccountSources(listener);
    const previous = { ...mockAccountStoreState };
    mockAccountStoreSubscribeListener?.({ ...previous }, previous);
    expect(listener).not.toHaveBeenCalled();

    const next = { ...previous, hasFetchedAccounts: true };
    mockAccountStoreSubscribeListener?.(next, previous);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
