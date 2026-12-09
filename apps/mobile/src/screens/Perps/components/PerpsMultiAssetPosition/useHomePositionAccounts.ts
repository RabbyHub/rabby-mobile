import { useCallback, useMemo } from 'react';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import { filterMyAccounts } from '@/core/apis/account';
import { getContactAliasSnapshot } from '@/core/serviceApi/contact';
import { getPublicAccountSnapshotAccounts } from '@/core/serviceApi/keyring';
import { useMyAccounts } from '@/hooks/account';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { accountStore, type AccountStoreState } from '@/store/account';
import type { KeyringAccountWithAlias } from '@/types/account';
import { findAccountByPriority } from '@/utils/account';

const NO_ACCOUNTS: KeyringAccountWithAlias[] = [];

const selectHasFetchedAccounts = (state: AccountStoreState) =>
  state.hasFetchedAccounts;

/**
 * One read of the snapshot for every Home position hook until the store has
 * fetched: the cards, the presence check and the subscription each ask for it
 * during the same cold start. An empty read is not kept, so a snapshot
 * written later still gets read.
 */
let snapshotAccounts: KeyringAccountWithAlias[] | null = null;

function readSnapshotAccounts(): KeyringAccountWithAlias[] {
  if (snapshotAccounts) {
    return snapshotAccounts;
  }
  const accounts = filterMyAccounts(getPublicAccountSnapshotAccounts()).map(
    account => ({
      ...account,
      aliasName: getContactAliasSnapshot(account.address)?.alias || '',
    }),
  );
  if (accounts.length) {
    snapshotAccounts = accounts;
  }
  return accounts;
}

/**
 * The wallet's own accounts for the Home Perps positions, which need who the
 * accounts are and not what they hold. The account store publishes nothing
 * until it has read every cached balance, seconds into a cold Android start,
 * so until that first fetch the accounts come from the keyring's public
 * snapshot instead.
 */
export function useHomePositionAccounts(): KeyringAccountWithAlias[] {
  const { accounts } = useMyAccounts();
  const hasFetchedAccounts = useActivityStore(
    accountStore.useStore,
    selectHasFetchedAccounts,
    Object.is,
    { storeLabel: 'home-perps-position-accounts' },
  );
  const accountsBeforeFetch = useMemo(() => {
    if (hasFetchedAccounts) {
      // The store's accounts take over for good: let the snapshot go.
      snapshotAccounts = null;
      return NO_ACCOUNTS;
    }
    return readSnapshotAccounts();
  }, [hasFetchedAccounts]);

  return hasFetchedAccounts ? accounts : accountsBeforeFetch;
}

/** The account a Home position card belongs to, if it is one of the wallet's. */
export function useFindHomePositionAccount() {
  const accounts = useHomePositionAccounts();

  return useCallback(
    (address: string): KeyringAccountWithAlias | undefined =>
      findAccountByPriority(
        accounts.filter(account => isSameAddress(account.address, address)),
      ),
    [accounts],
  );
}
