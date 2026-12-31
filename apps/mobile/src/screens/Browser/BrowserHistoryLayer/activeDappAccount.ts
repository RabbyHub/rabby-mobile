import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import type { Account, KeyringAccountWithAlias } from '@/types/account';

type ConnectedDapp = {
  isConnected?: boolean;
  currentAccount?: Account | null;
};

/**
 * The account whose history the layer shows: the one the dapp is connected
 * with, and nothing else. There is deliberately no fallback to another wallet,
 * since that would show an address the page has nothing to do with.
 */
export function resolveConnectedDappAccount(
  dapp: ConnectedDapp | undefined,
  accounts: KeyringAccountWithAlias[],
): KeyringAccountWithAlias | null {
  const connected = dapp?.isConnected ? dapp.currentAccount : null;
  if (!connected) {
    return null;
  }
  const matches = accounts.filter(
    item =>
      item.type === connected.type &&
      isSameAddress(item.address, connected.address),
  );

  // One address can sit in two keyrings of the same type under two brands.
  return (
    matches.find(item => item.brandName === connected.brandName) ??
    matches[0] ??
    null
  );
}
