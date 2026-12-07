import RNEncryptor, {
  DERIVATION_OPTIONS_OWASP2023,
  getPayloadKdfVersion,
  KDF_VERSION_PBKDF2_600000,
} from '@/core/services/encryptor';

export const appEncryptorApi = new RNEncryptor();

/**
 * Cloud backups leave the device, so new backup files are written with the
 * 600k PBKDF2 version. Decryption follows each file's own KDF metadata, so
 * existing 5k backups stay readable.
 */
export const cloudBackupEncryptorApi = new RNEncryptor({
  keyDerivationOptions: DERIVATION_OPTIONS_OWASP2023,
});

/**
 * Picks the encryptor for writing a cloud backup file. Only a path without a
 * backup gets 600k. Re-backing up the same seed phrase overwrites the existing
 * file, which keeps its own KDF version; a file whose version cannot be read
 * keeps the original 5k behaviour.
 *
 * @param existingEncrypted the stored `mnemonicEncrypted` of the file being
 * replaced, or null when no backup exists at that path.
 */
export function getCloudBackupEncryptor(existingEncrypted: string | null) {
  if (existingEncrypted === null) {
    return cloudBackupEncryptorApi;
  }
  try {
    return getPayloadKdfVersion(existingEncrypted) === KDF_VERSION_PBKDF2_600000
      ? cloudBackupEncryptorApi
      : appEncryptorApi;
  } catch {
    return appEncryptorApi;
  }
}
