import RNEncryptor, {
  getPayloadKdfVersion,
  LEGACY_DERIVATION_OPTIONS,
} from '@/core/services/encryptor';

export const appEncryptorApi = new RNEncryptor();

const legacyEncryptorApi = new RNEncryptor({
  keyDerivationOptions: LEGACY_DERIVATION_OPTIONS,
});

/**
 * Encrypts a seed phrase for a cloud backup file. A new file uses the default
 * KDF. Re-backing up the same seed phrase overwrites the existing file, which
 * keeps its own KDF version; a file whose version cannot be read keeps the
 * original 5k behaviour.
 *
 * @param existingEncrypted the stored `mnemonicEncrypted` of the file being
 * replaced, or null when no backup exists at that path.
 */
export function encryptCloudBackup(
  password: string,
  mnemonic: string,
  existingEncrypted: string | null,
) {
  if (existingEncrypted === null) {
    return appEncryptorApi.encrypt(password, mnemonic);
  }
  try {
    getPayloadKdfVersion(existingEncrypted);
  } catch {
    return legacyEncryptorApi.encrypt(password, mnemonic);
  }
  return appEncryptorApi.encryptInheriting(
    password,
    mnemonic,
    existingEncrypted,
  );
}
