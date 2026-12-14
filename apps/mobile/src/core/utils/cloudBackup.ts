import { CloudStorage } from 'react-native-cloud-storage';
import { IS_ANDROID, IS_IOS } from '../native/utils';
import type {
  SignInResponse,
  User,
} from '@react-native-google-signin/google-signin';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import {
  appEncryptorApi,
  encryptCloudBackup,
} from '@/core/serviceApi/appEncryptor';
import { isKeyringUnlockedSnapshot } from '@/core/serviceApi/keyring';
import {
  APPLICATION_ID,
  FIREBASE_WEBCLIENT_ID,
  isNonPublicProductionEnv,
} from '@/constant';
import { getAddressFromMnemonic } from './mnemonic';
import { getMnemonicByAddress } from '../apis/mnemonic';
import { sortBy } from 'lodash';
import { devLog } from '@/utils/logger';

const REMOTE_BACKUP_WALLET_DIR = `/${APPLICATION_ID}/wallet-backups`;
const CURRENT_VERSION = 1;

export function normalizeAndroidBackupFilename(filename: string) {
  return filename.replace(`${REMOTE_BACKUP_WALLET_DIR}/`, '');
}

const generateBackupFileName = (name: string) => {
  return name;
};

// for dev
export const deleteAllBackups = async () => {
  const files = await CloudStorage.readdir(REMOTE_BACKUP_WALLET_DIR);
  if (files.length) {
    for (const file of files) {
      await CloudStorage.unlink(`${REMOTE_BACKUP_WALLET_DIR}/${file}`);
    }
  }
};

export type BackupData = {
  mnemonicEncrypted: string;
  address: string;
  createdAt: string;
  filename: string;
  version: number;
};

export type BackupDataWithMnemonic = BackupData & {
  mnemonic: string;
};

/**
 * Reads the ciphertext of the backup file a new backup would replace.
 * @returns the stored `mnemonicEncrypted`, '' when the file exists but cannot be
 * read, or null when there is no backup at this path
 */
const readExistingBackupCiphertext = async (path: string) => {
  if (!(await CloudStorage.exists(path))) {
    return null;
  }
  try {
    if (IS_IOS) {
      const downloaded = (await CloudStorage.downloadFile(
        path,
      )) as unknown as boolean;
      if (!downloaded) {
        return '';
      }
    }
    const { mnemonicEncrypted } = JSON.parse(await CloudStorage.readFile(path));
    return typeof mnemonicEncrypted === 'string' ? mnemonicEncrypted : '';
  } catch (e) {
    console.error(e);
    return '';
  }
};

/**
 * save mnemonic to cloud
 * @param param mnemonic and password
 * @returns filename
 */
export const saveMnemonicToCloud = async ({
  mnemonic,
  password,
}: {
  mnemonic: string;
  password: string;
}) => {
  await loginIfNeeded();
  await makeDirIfNeeded();

  const address = getAddressFromMnemonic(mnemonic, 0);
  const filename = generateBackupFileName(address);
  const existingEncrypted = await readExistingBackupCiphertext(
    `${REMOTE_BACKUP_WALLET_DIR}/${filename}`,
  );

  const data: Omit<BackupData, 'filename'> = {
    mnemonicEncrypted: await encryptCloudBackup(
      password,
      mnemonic,
      existingEncrypted,
    ),
    address,
    createdAt: new Date().getTime() + '',
    version: CURRENT_VERSION,
  };

  devLog(`save ${REMOTE_BACKUP_WALLET_DIR}/${filename}`);

  await CloudStorage.writeFile(
    `${REMOTE_BACKUP_WALLET_DIR}/${filename}`,
    JSON.stringify(data),
  );

  return filename;
};

/**
 * decrypt files from files
 * @param param password and filenames
 * @returns backups
 */
export const decryptFiles = async ({
  password,
  files,
}: {
  password: string;
  files: BackupData[];
}) => {
  const backups: BackupDataWithMnemonic[] = [];

  for (const file of files) {
    try {
      const mnemonic = await appEncryptorApi.decrypt(
        password,
        file.mnemonicEncrypted,
      );
      backups.push({
        ...file,
        mnemonic,
      });
    } catch (e) {
      console.error(e);
    }
  }

  return backups;
};

/**
 * get backups from cloud
 * @returns backups
 */
export const getBackupsFromCloud = async (targetFilenames?: string[]) => {
  await loginIfNeeded();
  await makeDirIfNeeded();

  const filenames =
    targetFilenames || (await CloudStorage.readdir(REMOTE_BACKUP_WALLET_DIR));
  if (!filenames.length) {
    return [];
  }

  const backups: BackupData[] = [];

  for (const filename of filenames) {
    if (IS_IOS) {
      const cantDownload = (await CloudStorage.downloadFile(
        `${REMOTE_BACKUP_WALLET_DIR}/${filename}`,
      )) as unknown as boolean;
      devLog('download file', cantDownload);
      if (!cantDownload) {
        throw new Error('cant download file');
      }
    }

    const encryptedData = await CloudStorage.readFile(
      `${REMOTE_BACKUP_WALLET_DIR}/${filename}`,
    );
    devLog(`${REMOTE_BACKUP_WALLET_DIR}/${filename}`, encryptedData);
    try {
      const result = JSON.parse(encryptedData);
      backups.push({
        filename,
        address: result.address,
        createdAt: result.createdAt,
        mnemonicEncrypted: result.mnemonicEncrypted,
        version: result.version,
      });
    } catch (e) {
      console.error(e);
    }
  }

  return sortBy(backups, 'createdAt');
};

export const checkTokenIsExpired = async () => {
  devLog('checkTokenIsExpired');
  try {
    await Promise.race([
      CloudStorage.exists(REMOTE_BACKUP_WALLET_DIR),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 5000),
      ),
    ]);
    return false;
  } catch (e) {
    console.error(e);
    return true;
  }
};

/**
 * Dev-only override for cloud availability so the "cloud unavailable" branch
 * can be reproduced deterministically on a device:
 *   `?_cmd=debug-cloud-availability&value=unavailable|available|auto`
 * In-memory only: cleared by an app restart, and ignored in production builds.
 */
let debugCloudAvailabilityOverride: boolean | null = null;

export function setDebugCloudAvailabilityOverride(value: boolean | null) {
  if (!isNonPublicProductionEnv) {
    return;
  }
  debugCloudAvailabilityOverride = value;
  devLog('setDebugCloudAvailabilityOverride', value);
}

export const detectCloudIsAvailable = async () => {
  if (debugCloudAvailabilityOverride != null) {
    return debugCloudAvailabilityOverride;
  }
  if (!IS_IOS) {
    return true;
  }
  const available = await CloudStorage.isCloudAvailable();
  devLog('detectCloudIsAvailable', available);
  return available;
};

// login to google if needed
export const loginIfNeeded = async () => {
  GoogleSignin.configure({
    // https://rnfirebase.io/auth/social-auth#google
    webClientId: FIREBASE_WEBCLIENT_ID,
    scopes: ['https://www.googleapis.com/auth/drive.appdata'],
  });

  const result = {
    needLogin: IS_ANDROID,
    accessToken: '',
  };
  if (!IS_ANDROID) {
    return result;
  }

  // // uncomment this line to force login
  // if (__DEV__ && GoogleSignin.hasPreviousSignIn()) {
  //   GoogleSignin.signOut();
  // }
  result.needLogin = true;

  // const available = await CloudStorage.isCloudAvailable();
  // console.debug('available', available);
  // if (!available) {
  //   throw new Error('Cloud is not available');
  // }

  let userInfo: User | SignInResponse | null = null;
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  try {
    if (GoogleSignin.hasPreviousSignIn()) {
      userInfo = await GoogleSignin.getCurrentUser();
      if (!userInfo) {
        await GoogleSignin.signInSilently();
        userInfo = await GoogleSignin.getCurrentUser();
      }
    }

    if (!userInfo) {
      try {
        userInfo = await GoogleSignin.signIn();
      } catch (error) {
        console.debug(JSON.stringify(error));
        throw error;
      }
    }

    if (userInfo) {
      const { accessToken } = await GoogleSignin.getTokens();
      // __DEV__ && console.debug('userInfo', userInfo);
      CloudStorage.setGoogleDriveAccessToken(accessToken);
      result.accessToken = accessToken;
    }
  } catch (e) {
    console.error('login error', e);
  }

  let loopCount = 0;
  while ((await checkTokenIsExpired()) && loopCount < 3) {
    devLog('refreshAccessToken');
    result.accessToken = '';
    try {
      result.accessToken = await refreshAccessToken();
    } catch (e) {
      console.error('refreshAccessToken error', e);
    }
    loopCount++;
  }

  devLog('loginIfNeeded', result);
  if (!result.accessToken) {
    throw new Error('login failed');
  }

  return result;
};

export const makeDirIfNeeded = async () => {
  devLog('check dir', REMOTE_BACKUP_WALLET_DIR);
  if (!(await CloudStorage.exists(REMOTE_BACKUP_WALLET_DIR))) {
    const dirs = REMOTE_BACKUP_WALLET_DIR.split('/');
    let currentDir = '';
    for (const dir of dirs) {
      if (!dir) {
        continue;
      }
      currentDir += '/' + dir;
      devLog('make dir', currentDir);
      if (!(await CloudStorage.exists(currentDir))) {
        await CloudStorage.mkdir(currentDir);
      }
    }
  }
};

// if token expired, refresh it
export const refreshAccessToken = async () => {
  const token = await CloudStorage.getGoogleDriveAccessToken();
  if (token) {
    await GoogleSignin.clearCachedAccessToken(token);
  }

  const accountToken = await (await GoogleSignin.getTokens()).accessToken;
  CloudStorage.setGoogleDriveAccessToken(accountToken);
  return accountToken;
};

/**
 * Check if a cloud backup exists for the given address (requires unlocked keyring)
 * @param address - The wallet address to check
 * @returns true if backup exists, false otherwise
 */
export const checkCloudBackupExists = async (
  address: string,
): Promise<boolean> => {
  if (!isKeyringUnlockedSnapshot()) {
    return false;
  }

  const mnemonic = getMnemonicByAddress(address);
  if (!mnemonic) {
    return false;
  }
  // Derive the index-0 address (this is the backup filename)
  const index0Address = getAddressFromMnemonic(mnemonic, 0);
  const filePath = `${REMOTE_BACKUP_WALLET_DIR}/${index0Address}`;
  try {
    if (IS_ANDROID) {
      await refreshAccessToken();
    }
    return await CloudStorage.exists(filePath);
  } catch (error) {
    console.error('Failed to check cloud backup existence:', error);
    return false;
  }
};
