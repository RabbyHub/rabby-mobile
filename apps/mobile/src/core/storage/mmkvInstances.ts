import { MMKV } from 'react-native-mmkv';
import { Platform } from 'react-native';
import { MMKV_FILE_NAMES } from './mmkvConstants';

export const appMMKV = new MMKV({
  id: MMKV_FILE_NAMES.DEFAULT,
});

/** The established encrypted primary keyring file. */
export const keyringMMKV = new MMKV({
  id: MMKV_FILE_NAMES.KEYRING,
  encryptionKey: 'keyring',
});

/** One-generation encrypted rollback point for the established primary. */
export const keyringCheckpointMMKV = new MMKV({
  id: MMKV_FILE_NAMES.KEYRING_CHECKPOINT,
  encryptionKey: 'keyring',
});

const KDF_BACKUP_CONFIGURATION = {
  id: MMKV_FILE_NAMES.KEYRING_KDF_BACKUP,
  encryptionKey: 'keyring',
};
let keyringKdfBackupMMKV: MMKV | undefined;

/** Historical storage is deliberately omitted from the devtools registry. */
export function getKeyringKdfBackupMMKV() {
  if (!keyringKdfBackupMMKV) {
    keyringKdfBackupMMKV = new MMKV(KDF_BACKUP_CONFIGURATION);
    if (Platform.OS === 'ios') {
      const { MMKV_ROOT_PATH } =
        require('../utils/appFS') as typeof import('../utils/appFS');
      const { default: RNHelpers } =
        require('../native/RNHelpers') as typeof import('../native/RNHelpers');
      const path = `${MMKV_ROOT_PATH}/${KDF_BACKUP_CONFIGURATION.id}`;
      void Promise.allSettled([
        RNHelpers.iosExcludeFileFromBackup(path),
        RNHelpers.iosExcludeFileFromBackup(`${path}.crc`),
      ]);
    }
  }
  return keyringKdfBackupMMKV;
}

export async function getExistingKeyringKdfBackupMMKV(): Promise<
  Pick<MMKV, 'contains' | 'getAllKeys' | 'getString'> | undefined
> {
  if (keyringKdfBackupMMKV) return keyringKdfBackupMMKV;

  const { default: RNFS } = await import('@rabby-wallet/react-native-fs');
  const { MMKV_ROOT_PATH } = await import('../utils/appFS');
  const path = `${MMKV_ROOT_PATH}/${KDF_BACKUP_CONFIGURATION.id}`;
  const [fileExists, crcExists] = await Promise.all([
    RNFS.exists(path),
    RNFS.exists(`${path}.crc`),
  ]);
  if (!fileExists && !crcExists) return undefined;
  if (!fileExists || !crcExists)
    throw new Error('Incomplete KDF backup storage.');

  return (
    keyringKdfBackupMMKV ??
    new MMKV({
      ...KDF_BACKUP_CONFIGURATION,
      readOnly: true,
    })
  );
}

export const keychainMMKV = new MMKV({
  id: MMKV_FILE_NAMES.KEYCHAIN,
});

export const chainsMMKV = new MMKV({
  id: MMKV_FILE_NAMES.CHAINS,
});

export const dayCurveMMKV = new MMKV({
  id: MMKV_FILE_NAMES.DAYCURVE,
});

export const cexIdMMKV = new MMKV({
  id: MMKV_FILE_NAMES.CEXID,
});

export const balance24hMMKV = new MMKV({
  id: MMKV_FILE_NAMES.BALANCE_24H,
});

export const testnetBalanceMMKV = new MMKV({
  id: MMKV_FILE_NAMES.TESTNET_BALANCE,
});

export const walletConnectMMKV = new MMKV({
  id: MMKV_FILE_NAMES.WALLETCONNECT,
  encryptionKey: 'walletconnect',
});

export const lendingDataCacheMMKV = new MMKV({
  id: MMKV_FILE_NAMES.LENDING_DATA_CACHE,
});

export const ALL_KNOWN_MMKV_INSTANCES = {
  [MMKV_FILE_NAMES.DEFAULT]: appMMKV,
  [MMKV_FILE_NAMES.KEYCHAIN]: keychainMMKV,
  [MMKV_FILE_NAMES.KEYRING]: keyringMMKV,
  [MMKV_FILE_NAMES.KEYRING_CHECKPOINT]: keyringCheckpointMMKV,
  [MMKV_FILE_NAMES.CHAINS]: chainsMMKV,
  [MMKV_FILE_NAMES.DAYCURVE]: dayCurveMMKV,
  [MMKV_FILE_NAMES.CEXID]: cexIdMMKV,
  [MMKV_FILE_NAMES.BALANCE_24H]: balance24hMMKV,
  [MMKV_FILE_NAMES.TESTNET_BALANCE]: testnetBalanceMMKV,
  [MMKV_FILE_NAMES.WALLETCONNECT]: walletConnectMMKV,
  [MMKV_FILE_NAMES.LENDING_DATA_CACHE]: lendingDataCacheMMKV,
} as const;
