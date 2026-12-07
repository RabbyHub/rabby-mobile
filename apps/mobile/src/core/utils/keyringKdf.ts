export const KDF_VERSION_ORIGINAL = 'original' as const;
export const KDF_VERSION_PBKDF2_600000 = '20261022' as const;

export type KdfVersion =
  | typeof KDF_VERSION_ORIGINAL
  | typeof KDF_VERSION_PBKDF2_600000;

/**
 * Public KDF metadata stored beside the ciphertext. `version` is authoritative;
 * the remaining fields are checked against the registry for diagnostics and
 * corruption detection.
 */
export type KeyDerivationOptions = {
  version: KdfVersion;
  algorithm: 'PBKDF2';
  hash: 'sha256';
  iterations: 5_000 | 600_000;
};

export const KDF_REGISTRY: Record<KdfVersion, KeyDerivationOptions> =
  Object.freeze({
    [KDF_VERSION_ORIGINAL]: Object.freeze({
      version: KDF_VERSION_ORIGINAL,
      algorithm: 'PBKDF2',
      hash: 'sha256',
      iterations: 5_000,
    }),
    [KDF_VERSION_PBKDF2_600000]: Object.freeze({
      version: KDF_VERSION_PBKDF2_600000,
      algorithm: 'PBKDF2',
      hash: 'sha256',
      iterations: 600_000,
    }),
  });

export const LEGACY_DERIVATION_OPTIONS = KDF_REGISTRY[KDF_VERSION_ORIGINAL];
export const DERIVATION_OPTIONS_OWASP2023 =
  KDF_REGISTRY[KDF_VERSION_PBKDF2_600000];
/**
 * Version used by every new write that does not inherit an existing
 * ciphertext's version. Do not pass 600k explicitly; pin
 * `LEGACY_DERIVATION_OPTIONS` (with a comment) only where 5k is required.
 */
export const DEFAULT_KDF_VERSION: KdfVersion = KDF_VERSION_PBKDF2_600000;

type LegacyKeyMetadata = {
  algorithm: 'PBKDF2';
  params: {
    iterations: number;
  };
};

export type EncryptedData = {
  cipher: string;
  iv: string;
  salt: string;
  kdf?: unknown;
  /** Read-only compatibility with the previous metadata draft. */
  keyMetadata?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function cloneKdfOptions(
  options: KeyDerivationOptions,
): KeyDerivationOptions {
  return {
    version: options.version,
    algorithm: options.algorithm,
    hash: options.hash,
    iterations: options.iterations,
  };
}

function isKnownKdfVersion(value: unknown): value is KdfVersion {
  return value === KDF_VERSION_ORIGINAL || value === KDF_VERSION_PBKDF2_600000;
}

export function parseKdfMetadata(value: unknown): KeyDerivationOptions {
  if (!isRecord(value) || !isKnownKdfVersion(value.version)) {
    throw new Error('Unsupported RNEncryptor KDF version');
  }

  const expected = KDF_REGISTRY[value.version];
  if (
    (value.algorithm !== undefined && value.algorithm !== expected.algorithm) ||
    (value.hash !== undefined && value.hash !== expected.hash) ||
    (value.iterations !== undefined && value.iterations !== expected.iterations)
  ) {
    throw new Error('Unsupported RNEncryptor KDF parameters');
  }

  return cloneKdfOptions(expected);
}

function parseLegacyKeyMetadata(value: unknown): KeyDerivationOptions {
  if (value === undefined) {
    return cloneKdfOptions(LEGACY_DERIVATION_OPTIONS);
  }

  const metadata = value as LegacyKeyMetadata | null;
  if (
    !metadata ||
    metadata.algorithm !== 'PBKDF2' ||
    !isRecord(metadata.params) ||
    typeof metadata.params.iterations !== 'number' ||
    !Number.isSafeInteger(metadata.params.iterations)
  ) {
    throw new Error('Unsupported RNEncryptor key derivation options');
  }

  const matched = Object.values(KDF_REGISTRY).find(
    options => options.iterations === metadata.params.iterations,
  );
  if (!matched) {
    throw new Error('Unsupported RNEncryptor key derivation options');
  }

  return cloneKdfOptions(matched);
}

export function resolvePayloadKdfOptions(
  encryptedData: Pick<EncryptedData, 'kdf' | 'keyMetadata'>,
): KeyDerivationOptions {
  if (encryptedData.kdf !== undefined) {
    const versioned = parseKdfMetadata(encryptedData.kdf);
    if (
      encryptedData.keyMetadata !== undefined &&
      parseLegacyKeyMetadata(encryptedData.keyMetadata).version !==
        versioned.version
    ) {
      throw new Error('Conflicting RNEncryptor KDF metadata');
    }
    return versioned;
  }

  return parseLegacyKeyMetadata(encryptedData.keyMetadata);
}

export function parseEncryptedData(encryptedString: string): EncryptedData {
  const payload = JSON.parse(encryptedString) as EncryptedData | null;
  if (
    !payload ||
    typeof payload.cipher !== 'string' ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.cipher) ||
    typeof payload.iv !== 'string' ||
    !/^[0-9a-f]{32}$/i.test(payload.iv) ||
    typeof payload.salt !== 'string' ||
    !payload.salt
  ) {
    throw new Error('Invalid RNEncryptor payload');
  }
  return payload;
}

export function getPayloadKdfVersion(encryptedString: string): KdfVersion {
  return resolvePayloadKdfOptions(parseEncryptedData(encryptedString)).version;
}
