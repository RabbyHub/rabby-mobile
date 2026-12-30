import { getContactAliasSnapshot } from '@/core/serviceApi/contact';
import type { Account, KeyringAccountWithAlias } from '@/types/account';
import {
  HARDWARE_KEYRING_TYPES,
  KEYRING_CLASS,
  KEYRING_TYPE,
} from '@rabby-wallet/keyring-utils';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { ellipsisAddress } from './address';

const priority = {
  [KEYRING_TYPE.HdKeyring]: 1,
  [KEYRING_TYPE.SimpleKeyring]: 2,
  [KEYRING_TYPE.LedgerKeyring]: 3,
  [KEYRING_TYPE.OneKeyKeyring]: 4,
  [KEYRING_TYPE.KeystoneKeyring]: 5,
  [KEYRING_TYPE.GnosisKeyring]: 6,
};

export const sortAccountByPriority = (
  item1: KeyringAccountWithAlias,
  item2: KeyringAccountWithAlias,
) => (priority[item1.type] || 100) - (priority[item2.type] || 100);

export function findAccountByPriority(accounts: KeyringAccountWithAlias[]) {
  return accounts.sort(sortAccountByPriority)[0];
}

/** The account that sent a local tx, else the best one able to sign for it. */
export function findTxSigningAccount(
  accounts: KeyringAccountWithAlias[],
  tx: { address: string; keyringType?: string },
): KeyringAccountWithAlias | undefined {
  const candidates = accounts.filter(
    account =>
      isSameAddress(account.address, tx.address) &&
      account.type !== KEYRING_TYPE.WatchAddressKeyring,
  );
  return (
    (tx.keyringType &&
      candidates.find(account => account.type === tx.keyringType)) ||
    findAccountByPriority(candidates)
  );
}

export { sortAccountsByBalance, filterMyAccounts } from '@/core/apis/account';

export function isWatchOrSafeAccount(account: Account | Account['type']) {
  if (!account) {
    return false;
  }

  const accType = typeof account === 'string' ? account : account.type;

  return (
    accType && [KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS].includes(accType)
  );
}

export const isSupportDBAccount = (account?: Account | null) => {
  if (!account) {
    return false;
  }

  return (
    (
      [
        KEYRING_CLASS.MNEMONIC,
        KEYRING_CLASS.PRIVATE_KEY,
        KEYRING_CLASS.GNOSIS,
      ] as string[]
    ).includes(account.type) ||
    Object.values(HARDWARE_KEYRING_TYPES).some(
      item => item.type === account.type,
    )
  );
};

export {
  isAccountSupportMiniApproval,
  isHardWareAccountAccountSupportMiniApproval,
  isAccountSupportDirectSign,
} from './miniApprovalAccount';

export function stableSortByAddress<T extends { address: string }[] | string[]>(
  accounts: T,
) {
  return accounts.sort((a, b) => {
    const aAddr = typeof a === 'string' ? a : a.address;
    const bAddr = typeof b === 'string' ? b : b.address;
    return aAddr.localeCompare(bAddr);
  }) as T;
}

export function stableSerializeAccounts<T extends KeyringAccountWithAlias[]>(
  accounts: T,
) {
  return JSON.stringify(
    accounts.sort((a, b) => a.address.localeCompare(b.address)),
    null,
    0,
  );
}

export function stableSerializeItems<
  T extends any[],
  Sorter extends (a: T[number], b: T[number]) => number,
>(items: T, sorter: Sorter) {
  return JSON.stringify(items.sort(sorter), null, 0);
}

export function makeAccountObject<T extends Account>({
  address,
  brandName,
}: {
  address: string;
  brandName?: string;
}): T {
  return {
    address,
    brandName: brandName || KEYRING_CLASS.WATCH,
    aliasName:
      getContactAliasSnapshot(address)?.alias || ellipsisAddress(address),
    balance: 0,
    type: KEYRING_CLASS.WATCH,
  } as any as T;
}
