import type { Account, IPinAddress } from '@/core/startupServices/preference';
import {
  useAccounts,
  useIsPinnedAccount,
  usePinAddresses,
} from '@/hooks/account';
import { getAccountSelectorDisplayGroups } from '@/utils/accountSelectorList';
import { isSameAccount } from '@/utils/isSameAccount';
import { useMemo } from 'react';

function computeAccountInfo({
  accounts = [],
  pinAddresses,
  currentAccount,
  isUsingAllAccounts = false,
}: {
  accounts: Account[];
  pinAddresses?: IPinAddress[];
  currentAccount?: Account | null;
  isUsingAllAccounts?: boolean;
}) {
  const result = {
    isUsingAllAccounts,
    totalCountOfAccount: accounts.length,
    myAddresses: [] as Account[],
    watchAddresses: [] as Account[],
    shouldWatchAddressesExpanded: false,
    safeAddresses: [] as Account[],
    shouldSafeAddressesExpanded: false,
  };

  Object.assign(
    result,
    getAccountSelectorDisplayGroups({
      accounts,
      pinAddresses,
    }),
  );

  if (!result.isUsingAllAccounts && currentAccount) {
    result.shouldSafeAddressesExpanded = !!result.safeAddresses.find(account =>
      isSameAccount(account, currentAccount),
    );
    if (!result.shouldSafeAddressesExpanded) {
      result.shouldWatchAddressesExpanded = !!result.watchAddresses.find(
        account => isSameAccount(account, currentAccount),
      );
    }
  }

  return result;
}

export function useAccountSelectorList({
  selectedAccount,
}: {
  selectedAccount?: Account | null;
}) {
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const { pinAddresses } = usePinAddresses({
    disableAutoFetch: true,
  });
  const isPinnedAccount = useIsPinnedAccount(pinAddresses);

  const computed = useMemo(() => {
    return computeAccountInfo({
      currentAccount: selectedAccount ?? null,
      isUsingAllAccounts: false,
      accounts,
      pinAddresses,
    });
  }, [selectedAccount, accounts, pinAddresses]);

  return {
    ...computed,
    isPinnedAccount,
  };
}
