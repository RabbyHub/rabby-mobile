import Aes from 'react-native-aes-crypto';
import { CloudStorage } from 'react-native-cloud-storage';
import { appEncryptorApi } from '@/core/serviceApi/appEncryptor';
import {
  decryptFiles,
  getBackupsFromCloud,
  saveMnemonicToCloud,
} from './cloudBackup';

// Unit test: the encryptor and the backup envelope are real; only the native
// crypto, cloud storage, sign-in and keyring boundaries are replaced.
jest.mock('react-native-aes-crypto', () => {
  const crypto: typeof import('node:crypto') = require('node:crypto');
  const { Buffer } = require('node:buffer');

  return {
    randomKey: jest.fn(async (length: number) =>
      crypto.randomBytes(length).toString('hex'),
    ),
    pbkdf2: jest.fn(
      async (
        password: string,
        salt: string,
        iterations: number,
        length: number,
        algorithm: string,
      ) =>
        crypto
          .pbkdf2Sync(password, salt, iterations, length / 8, algorithm)
          .toString('hex'),
    ),
    encrypt: jest.fn(
      async (text: string, key: string, iv: string, algorithm: string) => {
        const cipher = crypto.createCipheriv(
          algorithm,
          Buffer.from(key, 'hex'),
          Buffer.from(iv, 'hex'),
        );
        return Buffer.concat([
          cipher.update(text, 'utf8'),
          cipher.final(),
        ]).toString('base64');
      },
    ),
    decrypt: jest.fn(
      async (text: string, key: string, iv: string, algorithm: string) => {
        const decipher = crypto.createDecipheriv(
          algorithm,
          Buffer.from(key, 'hex'),
          Buffer.from(iv, 'hex'),
        );
        return Buffer.concat([
          decipher.update(text, 'base64'),
          decipher.final(),
        ]).toString('utf8');
      },
    ),
  };
});

const mockCloudFiles = new Map<string, string>();
const mockCloudDirs = new Set<string>();

jest.mock('react-native-cloud-storage', () => ({
  CloudStorage: {
    exists: jest.fn(
      async (path: string) =>
        mockCloudDirs.has(path) || mockCloudFiles.has(path),
    ),
    mkdir: jest.fn(async (path: string) => {
      mockCloudDirs.add(path);
    }),
    writeFile: jest.fn(async (path: string, content: string) => {
      mockCloudFiles.set(path, content);
    }),
    readFile: jest.fn(async (path: string) => {
      const content = mockCloudFiles.get(path);
      if (content === undefined) {
        throw new Error(`missing cloud file ${path}`);
      }
      return content;
    }),
    readdir: jest.fn(async (dir: string) =>
      [...mockCloudFiles.keys()]
        .filter(path => path.startsWith(`${dir}/`))
        .map(path => path.slice(dir.length + 1)),
    ),
  },
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn() },
}));

jest.mock('../native/utils', () => ({
  IS_ANDROID: false,
  IS_IOS: false,
}));

jest.mock('@/constant', () => ({
  APPLICATION_ID: 'com.debank.rabby.test',
  FIREBASE_WEBCLIENT_ID: 'test-web-client-id',
  isNonPublicProductionEnv: true,
}));

jest.mock('@/core/serviceApi/keyring', () => ({
  isKeyringUnlockedSnapshot: jest.fn(() => true),
}));

jest.mock('../apis/mnemonic', () => ({
  getMnemonicByAddress: jest.fn(),
}));

jest.mock('./mnemonic', () => ({
  getAddressFromMnemonic: jest.fn((mnemonic: string) => `0x-${mnemonic}`),
}));

jest.mock('@/utils/logger', () => ({
  devLog: jest.fn(),
}));

// Writes a 5k backup like those created before 600k: rewriting an
// unversioned envelope keeps the original version.
const legacyEncryptor = {
  encrypt: (secret: string, value: string): Promise<string> =>
    appEncryptorApi.encryptInheriting(secret, value, '{}'),
};
const password = 'test-only backup password';
const mnemonic = 'test-only cloud backup mnemonic';
const backupDir = '/com.debank.rabby.test/wallet-backups';
const backupPath = `${backupDir}/0x-${mnemonic}`;

function pbkdf2Iterations() {
  return jest.mocked(Aes.pbkdf2).mock.calls.map(call => call[2]);
}

function storedKdfVersion(path: string) {
  return JSON.parse(JSON.parse(mockCloudFiles.get(path)!).mnemonicEncrypted).kdf
    .version;
}

async function seedBackupFile(
  path: string,
  mnemonicEncrypted: string,
): Promise<string> {
  const content = JSON.stringify({
    mnemonicEncrypted,
    address: path.slice(backupDir.length + 1),
    createdAt: '1',
    version: 1,
  });
  mockCloudFiles.set(path, content);
  return content;
}

describe('cloud backup KDF', () => {
  beforeEach(() => {
    mockCloudFiles.clear();
    mockCloudDirs.clear();
    jest.clearAllMocks();
  });

  it('writes a new backup with the 600k PBKDF2 version and reads it back', async () => {
    const filename = await saveMnemonicToCloud({ mnemonic, password });

    expect(pbkdf2Iterations()).toEqual([600000]);
    const [file] = await getBackupsFromCloud([filename]);
    expect(JSON.parse(file.mnemonicEncrypted).kdf).toEqual({
      version: '20261022',
      algorithm: 'PBKDF2',
      hash: 'sha256',
      iterations: 600000,
    });

    const backups = await decryptFiles({ password, files: [file] });

    expect(backups).toEqual([expect.objectContaining({ mnemonic, filename })]);
    expect(pbkdf2Iterations()).toEqual([600000, 600000]);
  });

  it('keeps 5k when re-backing up over an existing 5k backup', async () => {
    await seedBackupFile(
      backupPath,
      await legacyEncryptor.encrypt(password, mnemonic),
    );
    jest.clearAllMocks();

    await saveMnemonicToCloud({ mnemonic, password });

    expect(pbkdf2Iterations()).toEqual([5000]);
    expect(storedKdfVersion(backupPath)).toBe('original');
  });

  it('keeps 600k when re-backing up over an existing 600k backup', async () => {
    await saveMnemonicToCloud({ mnemonic, password });
    jest.clearAllMocks();

    await saveMnemonicToCloud({ mnemonic, password });

    expect(pbkdf2Iterations()).toEqual([600000]);
    expect(storedKdfVersion(backupPath)).toBe('20261022');
  });

  it('keeps 5k when the existing backup cannot be read', async () => {
    mockCloudFiles.set(backupPath, 'not json');
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await saveMnemonicToCloud({ mnemonic, password });
    } finally {
      errorSpy.mockRestore();
    }

    expect(pbkdf2Iterations()).toEqual([5000]);
    expect(storedKdfVersion(backupPath)).toBe('original');
  });

  it('does not touch other existing backups when adding a new one', async () => {
    const otherPath = `${backupDir}/0x-other`;
    const otherContent = await seedBackupFile(
      otherPath,
      await legacyEncryptor.encrypt(password, 'other mnemonic'),
    );

    await saveMnemonicToCloud({ mnemonic, password });

    expect(mockCloudFiles.get(otherPath)).toBe(otherContent);
    expect(storedKdfVersion(backupPath)).toBe('20261022');
  });

  it('restores existing 5k backups without trying 600k or writing back', async () => {
    const content = await seedBackupFile(
      backupPath,
      await legacyEncryptor.encrypt(password, mnemonic),
    );
    jest.clearAllMocks();

    const files = await getBackupsFromCloud();
    const backups = await decryptFiles({ password, files });

    expect(backups).toEqual([expect.objectContaining({ mnemonic })]);
    expect(pbkdf2Iterations()).toEqual([5000]);
    expect(CloudStorage.writeFile).not.toHaveBeenCalled();
    expect(mockCloudFiles.get(backupPath)).toBe(content);
  });

  it('skips backups that the password cannot decrypt', async () => {
    const filename = await saveMnemonicToCloud({ mnemonic, password });
    const files = await getBackupsFromCloud([filename]);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        decryptFiles({ password: 'wrong password', files }),
      ).resolves.toEqual([]);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
