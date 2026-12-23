import { unionBy } from 'lodash';

import { filterMyAccounts, sortAccountList } from '@/core/apis/account';
import { getContactAliasSnapshot } from '@/core/serviceApi/contact';
import { getPublicAccountSnapshotAccounts } from '@/core/serviceApi/keyring';
import { accountStore } from '@/store/account';
import type { Account, IPinAddress } from '@/types/account';

export const HOME_POSITION_ACCOUNT_LIMIT = 10;

export function selectHomePositionTopAccounts(
  accounts: Account[],
  pinnedAddresses: IPinAddress[],
): Account[] {
  return unionBy(
    sortAccountList(accounts, { highlightedAddresses: pinnedAddresses }),
    account => account.address.toLowerCase(),
  ).slice(0, HOME_POSITION_ACCOUNT_LIMIT);
}

function getHomePositionAccountsFromSnapshot() {
  const state = accountStore.getState();
  return selectHomePositionTopAccounts(
    filterMyAccounts(getPublicAccountSnapshotAccounts()).map(account => ({
      ...account,
      aliasName: getContactAliasSnapshot(account.address)?.alias || '',
    })),
    state.pinnedAddresses,
  );
}

function getHomePositionAccountsFromStore() {
  const state = accountStore.getState();
  return selectHomePositionTopAccounts(
    filterMyAccounts(state.accounts),
    state.pinnedAddresses,
  );
}

/**
 * The accounts Home's Perps position subscription should track, read without
 * React so bootstrap can start the subscription before Home mounts.
 */
export function getCurrentHomePositionTopAccounts() {
  return accountStore.getState().hasFetchedAccounts
    ? getHomePositionAccountsFromStore()
    : getHomePositionAccountsFromSnapshot();
}

export function subscribeHomePositionAccountSources(listener: () => void) {
  return accountStore.subscribe((state, prevState) => {
    if (
      state.accounts === prevState.accounts &&
      state.hasFetchedAccounts === prevState.hasFetchedAccounts &&
      state.pinnedAddresses === prevState.pinnedAddresses
    ) {
      return;
    }
    listener();
  });
}
