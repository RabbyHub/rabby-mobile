import Aes from 'react-native-aes-crypto';
import { Platform } from 'react-native';
import type { EncryptorAdapter } from '@rabby-wallet/service-keyring';
import {
  cloneKdfOptions,
  DEFAULT_KDF_VERSION,
  KDF_REGISTRY,
  KDF_VERSION_ORIGINAL,
  KDF_VERSION_PBKDF2_600000,
  LEGACY_DERIVATION_OPTIONS,
  parseEncryptedData,
  parseKdfMetadata,
  resolvePayloadKdfOptions,
  type EncryptedData,
  type KdfVersion,
  type KeyDerivationOptions,
} from '../utils/keyringKdf';

export {
  DEFAULT_KDF_VERSION,
  DERIVATION_OPTIONS_OWASP2023,
  getPayloadKdfVersion,
  KDF_VERSION_ORIGINAL,
  KDF_VERSION_PBKDF2_600000,
  LEGACY_DERIVATION_OPTIONS,
  type KdfVersion,
  type KeyDerivationOptions,
} from '../utils/keyringKdf';

const algorithms = 'aes-256-cbc';
const algorithms_pbkdf2 = 'sha256';

const KDF_VERSION_RANK: Record<KdfVersion, number> = {
  [KDF_VERSION_ORIGINAL]: 0,
  [KDF_VERSION_PBKDF2_600000]: 20261022,
};

type DerivationDiagnostic = (data: {
  version: KdfVersion;
  backend: 'quick-crypto' | 'aes';
  outcome: 'success' | 'failure';
  elapsedMs: number;
}) => void;

type ExportedRNEncryptorKey = {
  version: 1;
  salt: string;
  key: string;
  kdf?: unknown;
  /** Read-only compatibility with the previous metadata draft. */
  keyMetadata?: unknown;
};

async function _generateSalt(byteCount = 32) {
  const saltStr = await Aes.randomKey(byteCount);

  return btoa(saltStr);
}

function needsAndroidJavaEncoding(input: string): boolean {
  // With the Unicode flag, valid surrogate pairs are single code points.
  return input.includes('\0') || /[\uD800-\uDFFF]/u.test(input);
}

async function _keyFromPassword(
  password: string,
  salt: string,
  options: KeyDerivationOptions,
  onDiagnostic?: DerivationDiagnostic,
) {
  if (options.version !== KDF_VERSION_PBKDF2_600000) {
    return Aes.pbkdf2(
      password,
      salt,
      options.iterations,
      256,
      algorithms_pbkdf2,
    );
  }

  // Keep the original Android string conversion for existing ciphertexts.
  if (
    Platform.OS === 'android' &&
    !needsAndroidJavaEncoding(password) &&
    !needsAndroidJavaEncoding(salt)
  ) {
    const started = Date.now();
    try {
      // Load on demand so a missing native module can fall back to AES.
      const { pbkdf2 } = await import('react-native-quick-crypto');
      const key = await new Promise<string>((resolve, reject) => {
        pbkdf2(
          password,
          salt,
          options.iterations,
          32,
          algorithms_pbkdf2,
          (error, keyBytes) => {
            if (error || !keyBytes || keyBytes.length !== 32) {
              reject(new Error('QuickCrypto PBKDF2 failed'));
              return;
            }
            resolve(keyBytes.toString('hex'));
          },
        );
      });
      onDiagnostic?.({
        version: options.version,
        backend: 'quick-crypto',
        outcome: 'success',
        elapsedMs: Date.now() - started,
      });
      return key;
    } catch {
      onDiagnostic?.({
        version: options.version,
        backend: 'quick-crypto',
        outcome: 'failure',
        elapsedMs: Date.now() - started,
      });
    }
  }

  const started = Date.now();
  try {
    const key = await Aes.pbkdf2(
      password,
      salt,
      options.iterations,
      256,
      algorithms_pbkdf2,
    );
    onDiagnostic?.({
      version: options.version,
      backend: 'aes',
      outcome: 'success',
      elapsedMs: Date.now() - started,
    });
    return key;
  } catch (error) {
    onDiagnostic?.({
      version: options.version,
      backend: 'aes',
      outcome: 'failure',
      elapsedMs: Date.now() - started,
    });
    throw error;
  }
}

async function _encryptWithKey(text: string, key: string) {
  const iv = await Aes.randomKey(16);
  return Aes.encrypt(text, key, iv, algorithms).then(cipher => ({
    cipher,
    iv,
    salt: '',
  }));
}

async function _decryptWithKey(encryptedData: EncryptedData, key: string) {
  return Aes.decrypt(encryptedData.cipher, key, encryptedData.iv, algorithms);
}

async function decryptWithPassword(
  password: string,
  encryptedData: EncryptedData,
  onDiagnostic?: DerivationDiagnostic,
) {
  const options = resolvePayloadKdfOptions(encryptedData);
  const key = await _keyFromPassword(
    password,
    encryptedData.salt,
    options,
    onDiagnostic,
  );
  const data = await _decryptWithKey(encryptedData, key);
  return { data: JSON.parse(data), options, key };
}

async function encryptWithPassword(
  password: string,
  object: unknown,
  options: KeyDerivationOptions,
  onDiagnostic?: DerivationDiagnostic,
) {
  const salt = await _generateSalt(16);
  const key = await _keyFromPassword(password, salt, options, onDiagnostic);
  const result = await _encryptWithKey(JSON.stringify(object), key);

  return {
    encryptedData: {
      ...result,
      salt,
      kdf: cloneKdfOptions(options),
    },
    key,
  };
}

function serializeExportedKey(
  key: string,
  salt: string,
  options: KeyDerivationOptions,
) {
  const exportedKey: ExportedRNEncryptorKey = {
    version: 1,
    salt,
    key,
    kdf: cloneKdfOptions(options),
  };

  return JSON.stringify(exportedKey);
}

function parseExportedKey(exportedKeyString: string): ExportedRNEncryptorKey {
  const exportedKey = JSON.parse(exportedKeyString) as ExportedRNEncryptorKey;

  if (
    exportedKey?.version !== 1 ||
    typeof exportedKey.salt !== 'string' ||
    typeof exportedKey.key !== 'string' ||
    !exportedKey.key
  ) {
    throw new Error('Invalid exported RNEncryptor key');
  }

  return exportedKey;
}

export default class RNEncryptor implements EncryptorAdapter {
  key = null;
  private readonly keyDerivationOptions: KeyDerivationOptions;
  private readonly onDerivationDiagnostic?: DerivationDiagnostic;

  constructor({
    keyDerivationOptions = KDF_REGISTRY[DEFAULT_KDF_VERSION],
    onDerivationDiagnostic,
  }: {
    keyDerivationOptions?: KeyDerivationOptions;
    onDerivationDiagnostic?: DerivationDiagnostic;
  } = {}) {
    const parsed = parseKdfMetadata(keyDerivationOptions);
    this.keyDerivationOptions = cloneKdfOptions(parsed);
    this.onDerivationDiagnostic = onDerivationDiagnostic;
  }

  isVaultUpdated(encryptedString: string): boolean {
    let payload: EncryptedData;
    try {
      payload = JSON.parse(encryptedString) as EncryptedData;
      const version = resolvePayloadKdfOptions(payload).version;
      return (
        KDF_VERSION_RANK[version] >=
        KDF_VERSION_RANK[this.keyDerivationOptions.version]
      );
    } catch {
      // Never rewrite a payload we cannot understand.
      return true;
    }
  }

  /**
   * Adds explicit KDF metadata to a legacy payload without changing its
   * ciphertext, IV or salt. Returns null when no metadata update is needed.
   */
  normalizeKdfMetadata(
    encryptedString: string,
    resolvedVersion?: string,
  ): string | null {
    let payload: EncryptedData;
    try {
      payload = JSON.parse(encryptedString) as EncryptedData;
      if (payload.kdf !== undefined) {
        return null;
      }

      const resolved =
        payload.keyMetadata !== undefined
          ? resolvePayloadKdfOptions(payload)
          : resolvedVersion === KDF_VERSION_ORIGINAL
          ? LEGACY_DERIVATION_OPTIONS
          : null;
      if (!resolved) {
        return null;
      }
      const { keyMetadata: _legacyMetadata, ...rest } = payload;
      return JSON.stringify({
        ...rest,
        kdf: cloneKdfOptions(resolved),
      });
    } catch {
      return null;
    }
  }

  async encrypt(password: string, object: any) {
    const { encryptedData } = await encryptWithPassword(
      password,
      object,
      this.keyDerivationOptions,
      this.onDerivationDiagnostic,
    );

    return JSON.stringify(encryptedData);
  }

  /**
   * Rewrites data that may already exist without changing its KDF version:
   * with a current ciphertext, its own version is reused; without one, the
   * instance's configured version (the default for `appEncryptorApi`) is used.
   */
  async encryptInheriting(
    password: string,
    object: unknown,
    currentEncryptedString?: string,
  ) {
    const options: KeyDerivationOptions = currentEncryptedString
      ? resolvePayloadKdfOptions(
          JSON.parse(currentEncryptedString) as EncryptedData,
        )
      : this.keyDerivationOptions;

    const { encryptedData } = await encryptWithPassword(
      password,
      object,
      options,
      this.onDerivationDiagnostic,
    );

    return JSON.stringify(encryptedData);
  }

  /**
   * Encrypts keyring state with the new-wallet policy: a fresh wallet uses the
   * strongest registered version, while rewrites inherit the version of the
   * ciphertext they replace so a password change never downgrades it.
   */
  async encryptKeyringState(
    password: string,
    object: unknown,
    currentEncryptedString?: string,
  ) {
    const options: KeyDerivationOptions = currentEncryptedString
      ? resolvePayloadKdfOptions(
          JSON.parse(currentEncryptedString) as EncryptedData,
        )
      : KDF_REGISTRY[KDF_VERSION_PBKDF2_600000];

    const { encryptedData } = await encryptWithPassword(
      password,
      object,
      options,
      this.onDerivationDiagnostic,
    );

    return JSON.stringify(encryptedData);
  }

  async encryptWithDetail(password: string, object: any) {
    const { encryptedData, key } = await encryptWithPassword(
      password,
      object,
      this.keyDerivationOptions,
      this.onDerivationDiagnostic,
    );

    return {
      vault: JSON.stringify(encryptedData),
      exportedKeyString: serializeExportedKey(
        key,
        encryptedData.salt,
        this.keyDerivationOptions,
      ),
    };
  }

  async decrypt(password: string, encryptedString: string) {
    const encryptedData = parseEncryptedData(encryptedString);
    const result = await decryptWithPassword(
      password,
      encryptedData,
      this.onDerivationDiagnostic,
    );
    return result.data;
  }

  async decryptWithDetail(password: string, encryptedString: string) {
    const encryptedData = parseEncryptedData(encryptedString);
    const result = await decryptWithPassword(
      password,
      encryptedData,
      this.onDerivationDiagnostic,
    );
    return {
      vault: result.data,
      exportedKeyString: serializeExportedKey(
        result.key,
        encryptedData.salt,
        result.options,
      ),
      salt: encryptedData.salt,
      kdfVersion: result.options.version,
    };
  }

  async decryptWithExportedKey(
    encryptedString: string,
    exportedKeyString: string,
  ) {
    const encryptedData = parseEncryptedData(encryptedString);
    const exportedKey = parseExportedKey(exportedKeyString);

    if (
      exportedKey.salt !== encryptedData.salt ||
      resolvePayloadKdfOptions(exportedKey).version !==
        resolvePayloadKdfOptions(encryptedData).version
    ) {
      throw new Error('Invalid exported RNEncryptor key');
    }

    const data = await _decryptWithKey(encryptedData, exportedKey.key);
    return JSON.parse(data);
  }
}
