import { RABBY_MOBILE_KR_PWD } from '@/constant/encryptor';
import { logger } from '@/utils/logger';
import {
  authenticateForWalletRescue,
  isWalletCredentialRequestInProgress,
} from '../apis/keychain';
import { getRegisteredService } from '../services/serviceRegistry';
import {
  createWalletRescueSession,
  isEmptyWalletBootstrap,
  selectWalletRescueSnapshots,
  type WalletRescueBackup,
  type WalletRescueCredential,
} from '../services/walletRescueSession';
import { APP_MMKV_KEYS } from '../storage/mmkvConstants';
import {
  getExistingKeyringKdfBackupMMKV,
  keyringMMKV,
} from '../storage/mmkvInstances';
import { readKeyringStateRecord } from '../storage/keyringStateMigration';
import { createReadOnlyUnlockRateLimit } from '../utils/unlockRateLimit';
import { appEncryptorApi } from './appEncryptor';

export type { WalletRescueBackup, WalletRescueCredential };

async function readSnapshots() {
  const readPrimary = () =>
    readKeyringStateRecord(keyringMMKV, APP_MMKV_KEYS.LEGACY_KEYRING_STATE);
  const primary = readPrimary();
  if (
    primary.status === 'valid' &&
    !primary.value.kdfBackupId &&
    !isEmptyWalletBootstrap(primary.value)
  ) {
    return { snapshots: [], invalid: false };
  }

  const storage = await getExistingKeyringKdfBackupMMKV();
  if (!storage) return { snapshots: [], invalid: false };

  return selectWalletRescueSnapshots(readPrimary(), storage);
}

function canAccess() {
  const service = getRegisteredService('keyringService');
  return (
    !!service &&
    (!service.isUnlocked() ||
      (service.keyrings.length === 0 &&
        isEmptyWalletBootstrap(service.store.getState()))) &&
    !service.isUnlockInProgress() &&
    !isWalletCredentialRequestInProgress()
  );
}

const session = createWalletRescueSession({
  canAccess,
  readSnapshots,
  authenticateSystem: authenticateForWalletRescue,
  decrypt: (password, ciphertext) =>
    appEncryptorApi.decrypt(password, ciphertext),
  builtInPassword: RABBY_MOBILE_KR_PWD,
  attempts: createReadOnlyUnlockRateLimit(),
});

export const walletRescueApi = {
  listBackups: session.listBackups,
  async authenticate(...args: Parameters<typeof session.authenticate>) {
    const startedAt = Date.now();
    const result = await session.authenticate(...args);
    logger.info('[keyring] wallet rescue authentication', {
      status: result.status,
      elapsedMs: Date.now() - startedAt,
    });
    return result;
  },
};
