import { bindLedgerEvents } from '@/utils/ledger';
import { addressUtils } from '@rabby-wallet/base-utils';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { getKeyring } from './keyring';
import type { LedgerKeyring } from '@rabby-wallet/eth-keyring-ledger';
import { keyringServiceApi } from '@/core/serviceApi/keyring';
import { preferenceServiceApi } from '@/core/serviceApi/preference';
import TransportBLE from '@ledgerhq/react-native-hw-transport-ble';
import { LedgerHDPathType } from '@rabby-wallet/eth-keyring-ledger/dist/utils';
import type PQueue from 'p-queue';
import { t } from 'i18next';
import { ledgerErrorHandler, LEDGER_ERROR_CODES } from '@/hooks/ledger/error';
import { UpdateFirmwareAlert } from '@/utils/bluetoothPermissions';

const { isSameAddress } = addressUtils;

let queue: PQueue;
setTimeout(() => {
  queue = new (require('p-queue/dist').default)({ concurrency: 1 });
}, 0);

// Connecting can include a 4s reconnect after pairing, then each address takes
// well under a second.
const CONNECT_TIMEOUT = 10_000;
const READ_TIMEOUT = 1_000;
const DISCONNECT_TIMEOUT = 1_000;
let unansweredReads = 0;

const createNoAnswerError = () =>
  Object.assign(
    new Error(t('page.newAddress.ledger.error.lockedOrNoEthApp')),
    // Handled like the error of a connection that drops
    { name: 'DisconnectedDevice' },
  );

/**
 * A locked Ledger can leave a connection or a read without any answer, and the
 * transport waits forever. Give up then and drop the connection, so that the
 * next read opens a new one. Only for reads: a signature waits for the user.
 */
async function readDevice<T>(
  read: (keyring: LedgerKeyring) => Promise<T>,
  readCount: (keyring: LedgerKeyring) => number = () => 1,
): Promise<T> {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);
  const reading = (async () => {
    await keyring.makeApp();
    return read(keyring);
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const noAnswer = new Promise<'no-answer'>(resolve => {
    timer = setTimeout(
      () => resolve('no-answer'),
      CONNECT_TIMEOUT + READ_TIMEOUT * readCount(keyring),
    );
  });
  const result = await Promise.race([
    reading.then(value => ({ value })),
    noAnswer,
  ]).finally(() => clearTimeout(timer));
  if (result !== 'no-answer') {
    return result.value;
  }

  unansweredReads++;
  const deviceId = keyring.getDeviceId();
  if (deviceId) {
    TransportBLE.disconnectDevice(deviceId).catch(() => {});
  }
  // Disconnecting ends the read. Let it finish before the next one starts.
  await Promise.race([
    reading.catch(() => {}),
    new Promise(resolve => setTimeout(resolve, DISCONNECT_TIMEOUT)),
  ]);
  throw createNoAnswerError();
}

/** Joins the queue at once, so reads run in the order they were called. */
function queueRead<T>(...args: Parameters<typeof readDevice<T>>) {
  const unansweredBefore = unansweredReads;
  return queue.add(() => {
    // The read ahead got no answer, don't make the user wait once more
    if (unansweredReads !== unansweredBefore) {
      throw createNoAnswerError();
    }
    return readDevice(...args);
  });
}

export async function initLedgerKeyring() {
  return getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring, keyring => {
    bindLedgerEvents(keyring);
  });
}

/**
 * @param expectedAddress the address the user picked. The index alone is
 * derived with the keyring's current HD path, so nothing is imported when the
 * device answers with another address.
 */
export async function importAddress(index: number, expectedAddress?: string) {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);

  await queue.clear();
  const result = await queue.add(async () => {
    if (expectedAddress) {
      const [account] = await readDevice(() =>
        keyring.getAddresses(index, index + 1),
      );
      if (!account || !isSameAddress(account.address, expectedAddress)) {
        throw new Error(t('page.newAddress.ledger.error.address_mismatch'));
      }
    }
    keyring.setAccountToUnlock(index);
    return keyringServiceApi.addNewAccount(keyring as any);
  });
  await preferenceServiceApi.initCurrentAccount();
  return result;
}

export async function getAddresses(start: number, end: number) {
  return queueRead(
    keyring => keyring.getAddresses(start, end),
    () => end - start,
  );
}

export async function setDeviceId(deviceId: string) {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);

  return keyring.setDeviceId(deviceId);
}

export async function cleanUp() {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);

  return keyring.cleanUp();
}

export async function isConnected(
  address: string,
  skipBLEOpen = false,
): Promise<[boolean, string?]> {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);
  const detail = keyring.getAccountInfo(address);

  if (!detail?.deviceId) {
    return [false];
  }

  keyring.setDeviceId(detail.deviceId);
  try {
    if (!skipBLEOpen) {
      const transport = await TransportBLE.open(detail.deviceId, 1000);
      await transport.close();
    }
    return [true, detail.deviceId];
  } catch (e) {
    await TransportBLE.disconnectDevice(detail.deviceId);
    console.log('ledger is disconnect', e);
    return [false, detail.deviceId];
  }
}

export async function getCurrentUsedHDPathType() {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);
  try {
    return await queueRead(() => keyring.getCurrentUsedHDPathType());
  } catch (e) {
    const deviceId = await keyring.getDeviceId();
    if (deviceId) {
      TransportBLE.disconnectDevice(deviceId);
    }
  }
}

export async function setCurrentUsedHDPathType(hdPathType: LedgerHDPathType) {
  // Switch inside the queue: a running task reads the HD path between device
  // calls, and getInitialAccounts restores the previous one when it finishes.
  const switched = queue.add(() => setHDPathType(hdPathType));
  const remembered = queueRead(keyring => keyring.setCurrentUsedHDPathType());
  await Promise.all([switched, remembered]);
}

export async function setHDPathType(hdPathType: LedgerHDPathType) {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);
  return keyring.setHDPathType(hdPathType);
}

export async function getInitialAccounts() {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);
  return queue.add(async () => {
    const { hdPath } = keyring;
    try {
      // Three addresses for each of the three HD paths
      return await readDevice(
        () => keyring.getInitialAccounts(),
        () => 9,
      );
    } finally {
      // It switches the HD path while reading and keeps it after a failure
      keyring.setHdPath(hdPath);
    }
  });
}

export async function getCurrentAccounts() {
  return queueRead(
    keyring => keyring.getCurrentAccounts(),
    // An account imported by an old version is read again
    keyring => 1 + 2 * keyring.accounts.length,
  );
}

export async function importFirstAddress({
  retryCount = 1,
}: {
  retryCount?: number;
}): Promise<string | false> {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);
  let address;

  const task = async () => {
    try {
      await keyring.setHDPathType(LedgerHDPathType.LedgerLive);
      await keyring.setAccountToUnlock(0);
      address = (await keyringServiceApi.addNewAccount(keyring as any))[0];
    } catch (e: any) {
      // only catch not `duplicate import` error
      if (!e.message?.includes('import is invalid')) {
        throw e;
      }
      return false;
    }
  };

  for (let i = 0; i < retryCount; i++) {
    try {
      await task();
      break;
    } catch (e) {
      if (i === retryCount - 1) {
        throw e;
      }
    }
  }
  await preferenceServiceApi.initCurrentAccount();

  return address;
}

// Fork from https://github.com/MetaMask/metamask-mobile/blob/0c45fbfb082da964403fc230e84f20921d980598/app/components/hooks/Ledger/useLedgerBluetooth.ts#L151
export async function checkEthApp(cb: (result: boolean) => void) {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);

  try {
    await keyring.makeApp();
  } catch (e: any) {
    const message = ledgerErrorHandler(e);

    if (message === LEDGER_ERROR_CODES.FIRMWARE_OR_APP_UPDATE_REQUIRED) {
      UpdateFirmwareAlert();
      throw new Error(message);
    }
  }
  const { appName } = await keyring.getAppAndVersion();

  if (appName === 'BOLOS') {
    try {
      cb(false);
      await keyring.openEthApp();
      return false;
    } catch (e: any) {
      if (e.name === 'TransportStatusError') {
        switch (e.statusCode) {
          case 0x6984:
          case 0x6807:
            throw new Error(
              t(
                'page.newAddress.ledger.error.ethereum_app_not_installed_error',
              ),
            );
          case 0x6985:
          case 0x5501:
            throw new Error(
              t('page.newAddress.ledger.error.ethereum_app_unconfirmed_error'),
            );
        }
      }

      throw new Error(
        t('page.newAddress.ledger.error.ethereum_app_open_error'),
      );
    }
  } else if (appName !== 'Ethereum') {
    try {
      await keyring.quitApp();
    } catch (e) {
      throw new Error(
        t('page.newAddress.ledger.error.running_app_close_error'),
      );
    }

    return checkEthApp(cb);
  }

  return true;
}

export function getMaxAccountLimit() {
  return undefined;
}

export async function fixDeviceId(address: string, deviceId: string) {
  const keyring = await getKeyring<LedgerKeyring>(KEYRING_TYPE.LedgerKeyring);

  keyring.setDeviceId(deviceId);
  await keyring.fixDeviceId(address, deviceId);
  await keyringServiceApi.persistKeyringsForKeyring(keyring);
  return;
}
