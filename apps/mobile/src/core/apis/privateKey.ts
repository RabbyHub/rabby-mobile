import * as ethUtil from 'ethereumjs-util';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { t } from 'i18next';
import { _setCurrentAccountFromKeyring } from './keyring';
import { verifyPasswordOrUnlock } from './lock';
import { accountEvents } from './account';
import { withWalletUnlock } from '@/utils/walletUnlockGuard';

/**
 * Validates and cleans a private key string.
 * Strips the hex prefix, removes line breaks, trims, and validates the key format.
 * @param privateKey - The raw private key string (with or without 0x prefix)
 * @returns The cleaned private key string
 * @throws Error if the private key is invalid
 */
export function validateAndCleanPrivateKey(privateKey: string): string {
  const privateKeyPrefix = ethUtil.stripHexPrefix(privateKey);
  const cleanedPrivateKey = privateKeyPrefix
    .replace(/\n/g, '')
    .replace(/\r/g, '')
    .trim();

  if (
    !/^[0-9a-fA-F]{64}$/.test(cleanedPrivateKey) ||
    !ethUtil.isValidPrivate(Buffer.from(cleanedPrivateKey, 'hex'))
  ) {
    throw new Error(t('background.error.invalidPrivateKey'));
  }

  return cleanedPrivateKey;
}

export const getPrivateKey = async (
  password: string,
  { address, type }: { address: string; type: string },
) => {
  await verifyPasswordOrUnlock(password);
  const keyring = await keyringServiceApi.getKeyringForAccount(address, type);
  if (!keyring) {
    return null;
  }
  return await keyring.exportAccount(address);
};

const importCleanPrivateKey = withWalletUnlock(
  async (cleanedPrivateKey: string) => {
    const keyring = await keyringServiceApi.importPrivateKey(cleanedPrivateKey);
    const accounts = await _setCurrentAccountFromKeyring(keyring);

    // accountEvents.emit('ACCOUNT_ADDED', {
    //   accounts,
    //   scene: 'privateKey',
    // });

    return accounts;
  },
);

export const importPrivateKey = async (data: string) => {
  const cleanedPrivateKey = validateAndCleanPrivateKey(data);
  await keyringServiceApi.assertPersistenceWritable();
  return importCleanPrivateKey(cleanedPrivateKey);
};
