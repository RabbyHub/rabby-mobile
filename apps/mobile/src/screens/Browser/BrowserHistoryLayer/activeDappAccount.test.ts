import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import type { KeyringAccountWithAlias } from '@/types/account';
import { resolveConnectedDappAccount } from './activeDappAccount';

const ADDRESS = '0x5AEDA56215b167893e80B4fE645BA6d5Bab767DE';
const make = (
  address: string,
  type: string,
  brandName: string = type,
): KeyringAccountWithAlias =>
  ({ address, type, brandName } as KeyringAccountWithAlias);

const watch = make(ADDRESS, KEYRING_CLASS.WATCH);
const seed = make(ADDRESS, KEYRING_CLASS.MNEMONIC);
const other = make(
  '0x0000000000000000000000000000000000000001',
  KEYRING_CLASS.MNEMONIC,
);
const accounts = [other, watch, seed];

describe('resolveConnectedDappAccount', () => {
  it('returns the connected wallet whatever the address case', () => {
    expect(
      resolveConnectedDappAccount(
        {
          isConnected: true,
          currentAccount: make(ADDRESS.toLowerCase(), KEYRING_CLASS.MNEMONIC),
        },
        accounts,
      ),
    ).toBe(seed);
  });

  it('tells two brands of one address and keyring type apart', () => {
    const metamask = make(ADDRESS, KEYRING_CLASS.WALLETCONNECT, 'MetaMask');
    const trust = make(ADDRESS, KEYRING_CLASS.WALLETCONNECT, 'TrustWallet');

    expect(
      resolveConnectedDappAccount(
        { isConnected: true, currentAccount: trust },
        [metamask, trust],
      ),
    ).toBe(trust);
  });

  it.each([
    ['the dapp is unknown', undefined],
    [
      'the dapp is disconnected but remembers a wallet',
      { isConnected: false, currentAccount: seed },
    ],
    ['the dapp has no wallet', { isConnected: true, currentAccount: null }],
    [
      'the connected wallet was removed',
      {
        isConnected: true,
        currentAccount: make(
          '0x0000000000000000000000000000000000000002',
          KEYRING_CLASS.MNEMONIC,
        ),
      },
    ],
  ])('never falls back to another wallet when %s', (_, dapp) => {
    expect(resolveConnectedDappAccount(dapp, accounts)).toBeNull();
  });
});
