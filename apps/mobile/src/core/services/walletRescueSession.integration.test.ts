import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import RNEncryptor, {
  DERIVATION_OPTIONS_OWASP2023,
  LEGACY_DERIVATION_OPTIONS,
} from './encryptor';
import {
  createWalletRescueSession,
  selectWalletRescueSnapshots,
} from './walletRescueSession';
import {
  confirmKdfBackup,
  prepareKdfBackupAttempt,
  type KeyringKdfBackupOrigin,
  type KeyringKdfBackupStorage,
} from '../storage/keyringKdfBackup';
import { readKeyringStateRecord } from '../storage/keyringStateMigration';

// JS integration with the real envelope parser/encryptor and backup reader.
// Node replaces the native cryptography boundary. In-memory stores model MMKV.
jest.mock('react-native-aes-crypto', () => {
  const crypto: typeof import('node:crypto') = require('node:crypto');
  const { Buffer } = require('node:buffer');

  return {
    randomKey: async (length: number) =>
      crypto.randomBytes(length).toString('hex'),
    pbkdf2: async (
      password: string,
      salt: string,
      iterations: number,
      length: number,
      digest: string,
    ) =>
      crypto
        .pbkdf2Sync(password, salt, iterations, length / 8, digest)
        .toString('hex'),
    encrypt: async (
      text: string,
      key: string,
      iv: string,
      algorithm: string,
    ) => {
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
    decrypt: async (
      text: string,
      key: string,
      iv: string,
      algorithm: string,
    ) => {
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
  };
});

// 5k fixtures: the default writes 600k.
const legacyEncryptor = new RNEncryptor({
  keyDerivationOptions: LEGACY_DERIVATION_OPTIONS,
});
const strongEncryptor = new RNEncryptor({
  keyDerivationOptions: DERIVATION_OPTIONS_OWASP2023,
});
const OLD_PASSWORD = 'rescue-integration-older-password';
const CURRENT_PASSWORD = 'rescue-integration-current-password';
const BUILT_IN_PASSWORD = 'rescue-integration-built-in-password';
const PRIMARY_KEY = 'keyringState';
const mnemonics = [
  'synthetic test seed words one',
  'synthetic test seed words two',
];
const privateKeys = ['22'.repeat(32), '33'.repeat(32)];
const historicalVault = [
  { type: KEYRING_TYPE.HdKeyring, data: { mnemonic: mnemonics[0] } },
  { type: KEYRING_TYPE.SimpleKeyring, data: privateKeys },
  { type: KEYRING_TYPE.HdKeyring, data: { mnemonic: mnemonics[1] } },
  { type: KEYRING_TYPE.WatchAddressKeyring, data: ['public-only'] },
];

function mapStorage(values: Iterable<[string, string]> = []) {
  const contents = new Map(values);
  const storage = {
    contains: (key: string) => contents.has(key),
    getString: (key: string) => contents.get(key),
    getAllKeys: () => [...contents.keys()],
    set: jest.fn((key: string, value: string) => {
      contents.set(key, value);
    }),
    delete: jest.fn((key: string) => {
      contents.delete(key);
    }),
  } satisfies KeyringKdfBackupStorage;
  return { contents, storage };
}

type SessionDeps = Parameters<typeof createWalletRescueSession>[0];

async function fixture({
  origin = 'user',
  oldPassword = OLD_PASSWORD,
  confirm = true,
  systemAuth = async () => ({ status: 'unavailable' as const }),
}: {
  origin?: KeyringKdfBackupOrigin;
  oldPassword?: string;
  confirm?: boolean;
  systemAuth?: SessionDeps['authenticateSystem'];
} = {}) {
  const source = {
    vault: await legacyEncryptor.encrypt(oldPassword, historicalVault),
    booted: await strongEncryptor.encrypt(oldPassword, 'true'),
  };
  const { contents: backups, storage: backupStorage } = mapStorage();
  const staged = prepareKdfBackupAttempt({
    storage: backupStorage,
    source,
    sourceRaw: JSON.stringify(source),
    verified: {
      vault: await strongEncryptor.encrypt(oldPassword, historicalVault),
    },
    passwordOrigin: origin,
  })!;
  staged.stage();
  if (confirm) confirmKdfBackup(backupStorage, staged.attempt.candidate);
  const { contents: primary, storage: primaryStorage } = mapStorage([
    [PRIMARY_KEY, staged.attempt.candidateRaw],
  ]);

  const authenticateSystem = jest.fn(systemAuth);
  const attempts = {
    isBlocked: jest.fn(() => false),
    recordFailure: jest.fn(),
    reset: jest.fn(),
  };
  let available = true;
  const session = createWalletRescueSession({
    canAccess: () => available,
    readSnapshots: async () =>
      selectWalletRescueSnapshots(
        readKeyringStateRecord(primaryStorage, PRIMARY_KEY),
        backupStorage,
      ),
    authenticateSystem,
    decrypt: (password, payload) => legacyEncryptor.decrypt(password, payload),
    builtInPassword: BUILT_IN_PASSWORD,
    attempts,
  });
  backupStorage.set.mockClear();
  backupStorage.delete.mockClear();
  const assertReadOnly = () => {
    expect(primaryStorage.set).not.toHaveBeenCalled();
    expect(primaryStorage.delete).not.toHaveBeenCalled();
    expect(backupStorage.set).not.toHaveBeenCalled();
    expect(backupStorage.delete).not.toHaveBeenCalled();
  };
  return {
    backups,
    primary,
    session,
    source,
    attempts,
    authenticateSystem,
    assertReadOnly,
    stopWalletAccess: () => {
      available = false;
    },
    id: staged.attempt.snapshot.id,
    candidate: staged.attempt.candidate,
  };
}

describe('read-only wallet rescue', () => {
  it('recovers only credentials from the selected historical vault after actual password validation', async () => {
    const { id, primary, session, candidate, assertReadOnly, attempts } =
      await fixture();
    primary.set(
      PRIMARY_KEY,
      JSON.stringify({
        ...candidate,
        booted: await strongEncryptor.encrypt(CURRENT_PASSWORD, 'true'),
        vault: await strongEncryptor.encrypt(CURRENT_PASSWORD, []),
      }),
    );

    const listed = await session.listBackups();
    expect(listed).toEqual({
      backups: [expect.objectContaining({ id, status: 'current' })],
      invalid: false,
    });
    expect(listed.backups[0]).not.toHaveProperty('rawState');
    await expect(
      session.authenticate(
        id,
        { kind: 'password', password: CURRENT_PASSWORD },
        () => true,
      ),
    ).resolves.toEqual({ status: 'wrongPassword' });
    expect(attempts.recordFailure).toHaveBeenCalledTimes(1);
    await expect(
      session.authenticate(
        id,
        { kind: 'password', password: OLD_PASSWORD },
        () => true,
      ),
    ).resolves.toEqual({
      status: 'authenticated',
      credentials: [
        { kind: 'mnemonic', value: mnemonics[0] },
        { kind: 'privateKey', value: privateKeys[0] },
        { kind: 'privateKey', value: privateKeys[1] },
        { kind: 'mnemonic', value: mnemonics[1] },
      ],
    });
    expect(attempts.reset).toHaveBeenCalledTimes(1);
    assertReadOnly();
  });

  it('lists history if primary is lost and hides it once primary is replaced or cleared', async () => {
    const { id, session, assertReadOnly, primary, candidate } = await fixture();
    primary.set(PRIMARY_KEY, 'corrupted keyring state');
    await expect(session.listBackups()).resolves.toMatchObject({
      backups: [{ id, status: 'history' }],
    });
    primary.set(PRIMARY_KEY, JSON.stringify({ booted: candidate.booted }));
    await expect(session.listBackups()).resolves.toEqual({
      backups: [],
      invalid: false,
    });
    primary.set(
      PRIMARY_KEY,
      JSON.stringify({
        unencryptedKeyringData: [],
        hasEncryptedKeyringData: false,
      }),
    );
    await expect(session.listBackups()).resolves.toEqual({
      backups: [],
      invalid: false,
    });
    primary.delete(PRIMARY_KEY);
    await expect(session.listBackups()).resolves.toMatchObject({
      backups: [{ id, status: 'history' }],
    });
    primary.set(
      PRIMARY_KEY,
      JSON.stringify({
        booted: candidate.booted,
        hasEncryptedKeyringData: false,
        passwordState: { version: 1, origin: 'built-in' },
      }),
    );
    await expect(session.listBackups()).resolves.toMatchObject({
      backups: [{ id, status: 'history' }],
    });
    assertReadOnly();
  });

  it('validates only the selected unconfirmed snapshot when primary and pending candidate are unreadable', async () => {
    const a = await fixture({ confirm: false });
    const anotherPassword = 'second-test-backup-password';
    const b = await fixture({ confirm: false, oldPassword: anotherPassword });
    a.primary.set(PRIMARY_KEY, '{malformed-primary');
    a.backups.set('candidate:' + a.id, 'malformed-candidate');
    a.backups.set('snapshot:' + b.id, b.backups.get('snapshot:' + b.id)!);

    await expect(a.session.listBackups()).resolves.toMatchObject({
      backups: [
        { id: a.id, status: 'staged' },
        { id: b.id, status: 'staged' },
      ],
    });
    await expect(
      a.session.authenticate(
        a.id,
        { kind: 'password', password: anotherPassword },
        () => true,
      ),
    ).resolves.toEqual({ status: 'wrongPassword' });
    await expect(
      a.session.authenticate(
        b.id,
        { kind: 'password', password: anotherPassword },
        () => true,
      ),
    ).resolves.toMatchObject({ status: 'authenticated' });
    a.backups.set(
      'snapshot:' + b.id,
      JSON.stringify({ id: b.id, rawState: '{}' }),
    );
    await expect(
      a.session.authenticate(
        b.id,
        { kind: 'password', password: anotherPassword },
        () => true,
      ),
    ).resolves.toEqual({ status: 'invalid' });
    a.assertReadOnly();
  });

  it('requires current system authentication plus decryption for a stored password and abandons a closed session', async () => {
    const {
      id,
      session,
      authenticateSystem,
      assertReadOnly,
      stopWalletAccess,
    } = await fixture({ origin: 'auto-generated' });
    await expect(
      session.authenticate(
        id,
        { kind: 'password', password: OLD_PASSWORD },
        () => true,
      ),
    ).resolves.toEqual({ status: 'unavailable' });
    authenticateSystem.mockResolvedValueOnce({ status: 'cancelled' });
    await expect(
      session.authenticate(id, { kind: 'system' }, () => true),
    ).resolves.toEqual({ status: 'cancelled' });
    authenticateSystem.mockResolvedValueOnce({
      status: 'authenticated',
      password: CURRENT_PASSWORD,
    });
    await expect(
      session.authenticate(id, { kind: 'system' }, () => true),
    ).resolves.toEqual({ status: 'wrongPassword' });
    let isSessionOpen = true;
    authenticateSystem.mockImplementationOnce(async () => {
      isSessionOpen = false;
      return { status: 'authenticated', password: OLD_PASSWORD };
    });
    await expect(
      session.authenticate(id, { kind: 'system' }, () => isSessionOpen),
    ).resolves.toEqual({ status: 'unavailable' });
    authenticateSystem.mockResolvedValueOnce({
      status: 'authenticated',
      password: OLD_PASSWORD,
    });
    await expect(
      session.authenticate(id, { kind: 'system' }, () => true),
    ).resolves.toMatchObject({ status: 'authenticated' });
    stopWalletAccess();
    await expect(session.listBackups()).resolves.toEqual({
      backups: [],
      invalid: false,
    });
    expect(authenticateSystem.mock.calls).toEqual([
      [true],
      [true],
      [true],
      [true],
    ]);
    assertReadOnly();
  });

  it('requires device authentication for a manually entered built-in password of unknown origin', async () => {
    const { id, session, authenticateSystem, assertReadOnly } = await fixture({
      origin: 'unknown',
      oldPassword: BUILT_IN_PASSWORD,
    });
    const method = { kind: 'password', password: BUILT_IN_PASSWORD } as const;
    authenticateSystem.mockResolvedValueOnce({ status: 'cancelled' });
    await expect(session.authenticate(id, method, () => true)).resolves.toEqual(
      { status: 'cancelled' },
    );
    authenticateSystem.mockResolvedValueOnce({ status: 'authenticated' });
    await expect(
      session.authenticate(id, method, () => true),
    ).resolves.toMatchObject({ status: 'authenticated' });
    expect(authenticateSystem.mock.calls).toEqual([[false], [false]]);
    assertReadOnly();
  });
});
