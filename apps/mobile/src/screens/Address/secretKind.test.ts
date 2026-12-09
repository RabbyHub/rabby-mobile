jest.mock('i18next', () => ({ t: (key: string) => key }));
jest.mock('@/core/serviceApi/keyring', () => ({ keyringServiceApi: {} }));
jest.mock('@/core/apis/keyring', () => ({
  _setCurrentAccountFromKeyring: jest.fn(),
}));
jest.mock('@/core/apis/lock', () => ({ verifyPasswordOrUnlock: jest.fn() }));
jest.mock('@/core/apis/account', () => ({ accountEvents: {} }));
jest.mock('@/utils/walletUnlockGuard', () => ({
  withWalletUnlock: (operation: unknown) => operation,
}));

import { cleanPrivateKeySecret } from './secretKind';

// Public scalar fixture only. The real validator stays in place: the point of
// these cases is that detection asks it instead of guessing from separators.
const PRIVATE_KEY = `${'0'.repeat(63)}1`;
const MNEMONIC = 'test test test test test test test test test test test junk';

describe('cleanPrivateKeySecret', () => {
  it('keeps a clipboard-wrapped key (CRLF) on the private-key path', () => {
    expect(
      cleanPrivateKeySecret(
        `0x${PRIVATE_KEY.slice(0, 32)}\r\n${PRIVATE_KEY.slice(32)}`,
      ),
    ).toBe(PRIVATE_KEY);
  });

  it('keeps a line-feed wrapped key on the private-key path', () => {
    expect(
      cleanPrivateKeySecret(
        `${PRIVATE_KEY.slice(0, 32)}\n${PRIVATE_KEY.slice(32)}`,
      ),
    ).toBe(PRIVATE_KEY);
  });

  it('never claims a word-separated mnemonic as a private key', () => {
    expect(cleanPrivateKeySecret(MNEMONIC.replace(/ /g, '\n'))).toBeUndefined();
  });
});
