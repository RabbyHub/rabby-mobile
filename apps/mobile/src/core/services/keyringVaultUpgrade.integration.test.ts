import Aes from 'react-native-aes-crypto';
import SimpleKeyring from '@rabby-wallet/eth-simple-keyring';
import { ObservableStore } from '@metamask/obs-store';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import {
  KeyringService,
  type KeyringServiceOptions,
} from '../../../../../packages/service-keyring/src/keyringService';
import RNEncryptor, { DERIVATION_OPTIONS_OWASP2023 } from './encryptor';
import { createStartupKeyringVaultOptions } from './startupKeyringVaultOptions';
import { createKeyringStatePersistence } from '../storage/keyringStatePersistence';
import {
  normalizePersistedKeyringState,
  type KeyringStateStorage,
} from '../storage/keyringStateMigration';
import {
  readKdfBackupSnapshots,
  type KeyringKdfBackupStorage,
} from '../storage/keyringKdfBackup';

// JS integration: real encryptor, service, keyring and ObservableStore. Node
// crypto substitutes only the native AES/PBKDF2 boundary. The durable callback
// below models synchronous storage; this does not prove native durability.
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

const nativePbkdf2 = jest.mocked(Aes.pbkdf2).getMockImplementation()!;
const nativeEncrypt = jest.mocked(Aes.encrypt).getMockImplementation()!;
const nativeDecrypt = jest.mocked(Aes.decrypt).getMockImplementation()!;
const password = 'integration-only password 🔐';
const privateKey = '11'.repeat(32);
const strongerMetadata = DERIVATION_OPTIONS_OWASP2023;
const legacyEncryptor = new RNEncryptor();
const upgradedEncryptor = new RNEncryptor({
  keyDerivationOptions: strongerMetadata,
});
type PersistedState = ReturnType<KeyringService['store']['getState']>;
const subscriptions: (() => void)[] = [];

function memoryStorage(initial: PersistedState = {}): KeyringKdfBackupStorage {
  const data = new Map<string, string>();
  if (Object.keys(initial).length) {
    data.set('keyring', JSON.stringify(initial));
  }
  return {
    contains: key => data.has(key),
    delete: key => {
      data.delete(key);
    },
    getString: key => data.get(key),
    getAllKeys: () => [...data.keys()],
    set: (key, value) => {
      data.set(key, value);
    },
  };
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function stripKdfMetadata(encrypted: string) {
  const {
    kdf: _kdf,
    keyMetadata: _keyMetadata,
    ...envelope
  } = JSON.parse(encrypted);
  return JSON.stringify(envelope);
}

function toPreviousDraftMetadata(encrypted: string) {
  const { kdf, ...envelope } = JSON.parse(encrypted);
  if (kdf?.iterations !== 600000) {
    throw new Error('Expected a 600k fixture');
  }
  return JSON.stringify({
    ...envelope,
    keyMetadata: {
      algorithm: 'PBKDF2',
      params: { iterations: 600000 },
    },
  });
}

async function createFixture({
  vaultEncryptor = legacyEncryptor,
  bootedEncryptor = legacyEncryptor,
} = {}) {
  const keyring = new SimpleKeyring([privateKey]);
  const [address] = await keyring.getAccounts();
  const rawVault = [
    {
      type: KEYRING_TYPE.SimpleKeyring,
      data: await keyring.serialize(),
      // Runtime serialize() does not retain unknown serialized fields.
      // Encryption upgrades must preserve them, including during lazy restore.
      futureMetadata: { retained: 'raw vault extension' },
    },
  ];
  const state: PersistedState = {
    vault: await vaultEncryptor.encrypt(password, rawVault),
    booted: await bootedEncryptor.encrypt(password, 'true'),
    unencryptedKeyringData: [],
    hasEncryptedKeyringData: true,
    publicAccountSnapshot: {
      version: 4,
      updatedAt: 123,
      accounts: [
        {
          address,
          type: KEYRING_TYPE.SimpleKeyring,
          brandName: KEYRING_TYPE.SimpleKeyring,
        },
      ],
    },
    passwordState: { version: 1, origin: 'user' },
  };
  return { state, rawVault, address };
}

function openService(
  state: PersistedState,
  {
    encryptor,
    persist = true,
    keyringStorage = memoryStorage(state),
    checkpointStorage = memoryStorage(state),
    backupStorage = memoryStorage(),
    recovery = { recoverySource: 'keyring-primary' },
  }: {
    encryptor?: RNEncryptor;
    persist?: boolean;
    keyringStorage?: KeyringStateStorage;
    checkpointStorage?: KeyringStateStorage;
    backupStorage?: KeyringKdfBackupStorage;
    recovery?: Parameters<typeof createStartupKeyringVaultOptions>[0];
  } = {},
) {
  const persistence = createKeyringStatePersistence({
    key: 'keyring',
    keyringStorage,
    checkpointStorage,
    getBackupStorage: () => backupStorage,
    initialBlocked: recovery.persistenceBlocked,
  });
  const commits: PersistedState[] = [];
  const persistState: NonNullable<
    KeyringServiceOptions['onPersistVaultUpgrade']
  > = (nextState, context) => {
    const result = persistence.persistVaultUpgrade(nextState, context);
    if (result.status === 'committed') commits.push(copy(result.state));
    return result;
  };
  const service = new KeyringService({
    ...createStartupKeyringVaultOptions(recovery),
    ...(encryptor ? { encryptor } : {}),
    keyringClasses: [SimpleKeyring],
    onCreateKeyring: () => new SimpleKeyring(),
    ...(persist
      ? {
          onPersistVaultUpgrade: persistState,
          onPersistWalletMutation: persistence.persistWalletMutation,
          readVaultPersistenceSource: persistence.readVaultPersistenceSource,
          getResumableVaultUpgrade: persistence.getResumableVaultUpgrade,
          confirmVaultBackup: persistence.confirmVaultBackup,
          assertPersistenceWritable: persistence.assertPersistenceWritable,
        }
      : {}),
  });
  service.loadStore(copy(state));
  persistence.trackRuntimeState(service.store.getState());
  const subscribedStore = service.store;
  subscribedStore.subscribe(persistence.onStoreUpdate);
  subscriptions.push(() =>
    subscribedStore.unsubscribe(persistence.onStoreUpdate),
  );
  return {
    service,
    commits,
    keyringStorage,
    checkpointStorage,
    backupStorage,
    readBackup: () => readKdfBackupSnapshots(backupStorage),
    readDurable: (): PersistedState =>
      JSON.parse(keyringStorage.getString('keyring')!),
    readCheckpoint: (): PersistedState =>
      JSON.parse(checkpointStorage.getString('keyring')!),
  };
}

function expectIterations(encrypted: string | undefined, count: number) {
  expect(encrypted).toBeDefined();
  expect(JSON.parse(encrypted!).kdf?.iterations ?? 5000).toBe(count);
}

function pauseFirstUpgradedDerivation() {
  let release!: () => void;
  let started!: () => void;
  const released = new Promise<void>(resolve => {
    release = resolve;
  });
  const pending = new Promise<void>(resolve => {
    started = resolve;
  });
  let paused = false;
  jest.mocked(Aes.pbkdf2).mockImplementation(async (...args) => {
    if (!paused && args[2] === 600000) {
      paused = true;
      started();
      await released;
    }
    return nativePbkdf2(...args);
  });
  return { pending, release };
}

describe('keyring KDF policy and vault upgrade integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(Aes.pbkdf2).mockReset().mockImplementation(nativePbkdf2);
    jest.mocked(Aes.encrypt).mockReset().mockImplementation(nativeEncrypt);
    jest.mocked(Aes.decrypt).mockReset().mockImplementation(nativeDecrypt);
  });

  afterEach(() => {
    subscriptions.splice(0).forEach(unsubscribe => unsubscribe());
  });

  it('keeps default-disabled unlocks at 5k without rewriting either credential', async () => {
    const { state } = await createFixture();
    const { service, commits, readDurable } = openService(state, {
      encryptor: legacyEncryptor,
    });
    const before = copy(service.store.getState());

    await service.submitPassword(password);

    expect(service.store).toBeInstanceOf(ObservableStore);
    expect(service.isUnlocked()).toBe(true);
    expect(copy(service.store.getState())).toEqual(before);
    expect(readDurable()).toEqual(state);
    expect(commits).toEqual([]);
  });

  it('uses 600k for a new wallet and preserves it when adding accounts and changing password', async () => {
    const { service } = openService({}, { encryptor: legacyEncryptor });
    const nextPassword = 'new-wallet-password';

    await service.boot(password);
    expectIterations(service.store.getState().booted, 600000);

    await service.importPrivateKey(privateKey);
    expectIterations(service.store.getState().vault, 600000);
    expectIterations(service.store.getState().booted, 600000);

    await service.updatePassword(password, nextPassword);

    expectIterations(service.store.getState().vault, 600000);
    expectIterations(service.store.getState().booted, 600000);
    await expect(service.verifyPassword(nextPassword)).resolves.toBeUndefined();
    await expect(service.verifyPassword(password)).rejects.toThrow();
  });

  it('preserves a 600k wallet across restart and subsequent persistence', async () => {
    const { state } = await createFixture({
      vaultEncryptor: upgradedEncryptor,
      bootedEncryptor: upgradedEncryptor,
    });
    const { service, commits } = openService(state, {
      encryptor: legacyEncryptor,
    });

    await service.submitPassword(password);
    await service.persistAllKeyrings();

    expectIterations(service.store.getState().vault, 600000);
    expectIterations(service.store.getState().booted, 600000);
    expect(commits).toEqual([]);
  });

  it('keeps a legacy wallet at 5k when adding accounts and changing password', async () => {
    const { state } = await createFixture();
    const { service } = openService(state, { encryptor: legacyEncryptor });
    const nextPassword = 'legacy-wallet-password';

    await service.submitPassword(password);
    await service.importPrivateKey('22'.repeat(32));
    await service.updatePassword(password, nextPassword);

    expectIterations(service.store.getState().vault, 5000);
    expectIterations(service.store.getState().booted, 5000);
    expect(
      jest.mocked(Aes.pbkdf2).mock.calls.every(call => call[2] === 5000),
    ).toBe(true);
    await expect(service.verifyPassword(nextPassword)).resolves.toBeUndefined();
  });

  it('preserves each credential parameter independently during a password change', async () => {
    const { state } = await createFixture({
      bootedEncryptor: upgradedEncryptor,
    });
    const { service } = openService(state, { encryptor: legacyEncryptor });
    const nextPassword = 'mixed-wallet-password';

    await service.updatePassword(password, nextPassword);

    expectIterations(service.store.getState().vault, 5000);
    expectIterations(service.store.getState().booted, 600000);
    await expect(service.verifyPassword(nextPassword)).resolves.toBeUndefined();
  });

  it('skips KDF upgrade for an auto-generated wallet password', async () => {
    const { state } = await createFixture();
    state.passwordState = { version: 1, origin: 'auto-generated' };
    state.vault = stripKdfMetadata(state.vault!);
    state.booted = stripKdfMetadata(state.booted!);
    const { service, readBackup, readDurable } = openService(state);
    jest.mocked(Aes.pbkdf2).mockClear();

    await service.submitPassword(password, {
      trustedPassword: true,
      passwordFromSystemAuth: true,
    });

    expect(service.isUnlocked()).toBe(true);
    const persisted = readDurable();
    expectIterations(persisted.vault, 5000);
    expectIterations(persisted.booted, 5000);
    expect(stripKdfMetadata(persisted.vault!)).toBe(state.vault);
    expect(stripKdfMetadata(persisted.booted!)).toBe(state.booted);
    expect(readBackup().snapshots).toHaveLength(0);
    expect(jest.mocked(Aes.pbkdf2).mock.calls.map(call => call[2])).toEqual([
      5000,
    ]);
  });

  it('upgrades a booted-only wallet after successful password verification', async () => {
    const booted = stripKdfMetadata(
      await legacyEncryptor.encrypt(password, 'true'),
    );
    const { service, readDurable, readBackup } = openService({
      booted,
      hasEncryptedKeyringData: false,
    });

    await expect(
      service.submitPassword('incorrect password'),
    ).rejects.toThrow();
    expect(readBackup().snapshots).toEqual([]);
    await service.submitPassword(password);

    expect(readDurable().vault).toBeUndefined();
    expectIterations(readDurable().booted, 600000);
    expect(JSON.parse(readBackup().snapshots[0].rawState).booted).toBe(booted);
  });

  it('adds original version metadata to an unversioned legacy vault', async () => {
    const { state } = await createFixture();
    const before = copy(state);
    before.vault = state.vault ? stripKdfMetadata(state.vault) : undefined;
    before.booted = state.booted ? stripKdfMetadata(state.booted) : undefined;
    const { service, commits, readDurable, readCheckpoint } = openService(
      before,
      { encryptor: legacyEncryptor },
    );

    await service.submitPassword(password);

    const persisted = readDurable();
    expect(commits).toHaveLength(1);
    expect(readCheckpoint()).toEqual(before);
    for (const field of ['vault', 'booted'] as const) {
      const originalEnvelope = JSON.parse(before[field]!);
      const persistedEnvelope = JSON.parse(persisted[field]!);
      expect(persistedEnvelope.kdf).toEqual({
        version: 'original',
        algorithm: 'PBKDF2',
        hash: 'sha256',
        iterations: 5000,
      });
      expect(persistedEnvelope.cipher).toBe(originalEnvelope.cipher);
      expect(persistedEnvelope.iv).toBe(originalEnvelope.iv);
      expect(persistedEnvelope.salt).toBe(originalEnvelope.salt);
    }
  });

  it('does not probe 600k or rewrite credentials when legacy password checks fail', async () => {
    const { state } = await createFixture();
    state.booted = stripKdfMetadata(state.booted!);
    const { service, commits, readDurable } = openService(state, {
      encryptor: legacyEncryptor,
    });
    jest.mocked(Aes.pbkdf2).mockClear();

    // Both startup classification reads use this password-check boundary.
    for (let index = 0; index < 2; index += 1) {
      await expect(
        service.verifyPassword('incorrect built-in probe'),
      ).rejects.toThrow();
    }

    expect(jest.mocked(Aes.pbkdf2).mock.calls.map(call => call[2])).toEqual([
      5000, 5000,
    ]);
    expect(service.isUnlocked()).toBe(false);
    expect(commits).toEqual([]);
    expect(readDurable()).toEqual(state);
  });

  it('rejects unversioned 600k credentials without guessing or rewriting them', async () => {
    const { state } = await createFixture({
      vaultEncryptor: upgradedEncryptor,
      bootedEncryptor: upgradedEncryptor,
    });
    const before = copy(state);
    before.vault = state.vault ? stripKdfMetadata(state.vault) : undefined;
    before.booted = state.booted ? stripKdfMetadata(state.booted) : undefined;
    const { service, commits, readDurable, readCheckpoint } = openService(
      before,
      { encryptor: legacyEncryptor },
    );

    jest.mocked(Aes.pbkdf2).mockClear();
    await expect(service.submitPassword(password)).rejects.toThrow();
    expect(jest.mocked(Aes.pbkdf2).mock.calls.map(call => call[2])).toEqual([
      5000,
    ]);
    expect(service.isUnlocked()).toBe(false);
    expect(commits).toEqual([]);
    expect(readCheckpoint()).toEqual(before);
    expect(readDurable()).toEqual(before);
  });

  it('upgrades previous keyMetadata to the registered version without re-encrypting', async () => {
    const { state } = await createFixture({
      vaultEncryptor: upgradedEncryptor,
      bootedEncryptor: upgradedEncryptor,
    });
    const before = copy(state);
    before.vault = state.vault
      ? toPreviousDraftMetadata(state.vault)
      : undefined;
    before.booted = state.booted
      ? toPreviousDraftMetadata(state.booted)
      : undefined;
    const { service, commits, readDurable, readCheckpoint } = openService(
      before,
      { encryptor: legacyEncryptor },
    );

    await service.submitPassword(password);

    const persisted = readDurable();
    expect(commits).toHaveLength(1);
    expect(readCheckpoint()).toEqual(before);
    for (const field of ['vault', 'booted'] as const) {
      const originalEnvelope = JSON.parse(before[field]!);
      const persistedEnvelope = JSON.parse(persisted[field]!);
      expect(persistedEnvelope.kdf?.version).toBe('20261022');
      expect(persistedEnvelope.keyMetadata).toBeUndefined();
      expect(persistedEnvelope.cipher).toBe(originalEnvelope.cipher);
      expect(persistedEnvelope.iv).toBe(originalEnvelope.iv);
      expect(persistedEnvelope.salt).toBe(originalEnvelope.salt);
    }
  });

  it('commits both 600k credentials once and publishes a cached key valid after restart', async () => {
    const { state, rawVault, address } = await createFixture();
    const {
      service,
      commits,
      readDurable,
      readCheckpoint,
      readBackup,
      keyringStorage,
    } = openService(state);
    const original = keyringStorage.getString('keyring');
    const cachedKeys: string[] = [];

    await service.submitPassword(password, {
      onTrustedVaultKeyString: value => {
        cachedKeys.push(value);
      },
    });

    expect(service.isUnlocked()).toBe(true);
    expect(commits).toHaveLength(1);
    expect(readCheckpoint()).toEqual(state);
    const persisted = readDurable();
    expectIterations(persisted.vault, 600000);
    expectIterations(persisted.booted, 600000);
    expect(persisted.vault).not.toBe(state.vault);
    expect(persisted.booted).not.toBe(state.booted);
    expect(persisted.kdfBackupId).toBeTruthy();
    expect(readBackup()).toMatchObject({
      confirmedBackupId: persisted.kdfBackupId,
      snapshots: [
        {
          id: persisted.kdfBackupId,
          rawState: original,
          passwordOrigin: 'user',
        },
      ],
    });
    expect(copy(service.store.getState())).toEqual(persisted);
    expect(persisted.passwordState).toEqual(state.passwordState);
    expect(persisted.publicAccountSnapshot).toEqual(
      state.publicAccountSnapshot,
    );
    expect(cachedKeys).toHaveLength(1);
    await expect(
      legacyEncryptor.decrypt(password, persisted.vault!),
    ).resolves.toEqual(rawVault);
    await expect(
      legacyEncryptor.decryptWithExportedKey(persisted.vault!, cachedKeys[0]),
    ).resolves.toEqual(rawVault);

    const restart = openService(persisted);
    await expect(
      restart.service.verifyPassword(password),
    ).resolves.toBeUndefined();
    await expect(
      restart.service.verifyPassword('wrong password'),
    ).rejects.toThrow();
    jest.mocked(Aes.pbkdf2).mockClear();
    await restart.service.submitPassword(password, {
      trustedPassword: true,
      trustedVaultKeyString: cachedKeys[0],
    });
    expect(restart.service.isUnlocked()).toBe(true);
    expect(await restart.service.keyrings[0].getAccounts()).toEqual([address]);
    expect(Aes.pbkdf2).not.toHaveBeenCalled();
    expect(restart.commits).toEqual([]);
  });

  it('waits for a cold load from the primary after moving a wallet from mmkv.default', async () => {
    const { state } = await createFixture();
    state.vault = stripKdfMetadata(state.vault!);
    state.booted = stripKdfMetadata(state.booted!);
    const keyringStorage = memoryStorage();
    const checkpointStorage = memoryStorage();
    const backupStorage = memoryStorage();
    const legacyStorage = memoryStorage(state);
    const storage = {
      key: 'keyring',
      keyringStorage,
      checkpointStorage,
      legacyStorage,
    };
    const migrated = normalizePersistedKeyringState(storage);
    expect(migrated.recoverySource).toBe('legacy-default-mmkv');
    const first = openService(state, {
      ...storage,
      backupStorage,
      recovery: migrated,
    });
    const raw = keyringStorage.getString('keyring');

    await first.service.submitPassword(password);
    await first.service.setLocked();
    await first.service.submitPassword(password);
    expect(keyringStorage.getString('keyring')).toBe(raw);
    expect(backupStorage.getAllKeys()).toEqual([]);

    const recovered = normalizePersistedKeyringState(storage);
    expect(recovered.recoverySource).toBe('keyring-primary');
    const second = openService(state, {
      ...storage,
      backupStorage,
      recovery: recovered,
    });
    await second.service.submitPassword(password);
    expectIterations(second.readDurable().vault, 600000);
    expect(second.readBackup().snapshots[0].rawState).toBe(raw);
  });

  it('keeps the complete original record and preserves extensions on an ordinary write', async () => {
    const { state, rawVault } = await createFixture();
    const extended = {
      ...state,
      futureState: { keep: true },
      publicAccountSnapshot: {
        ...state.publicAccountSnapshot!,
        futureSnapshot: { keep: true },
        accounts: [
          {
            ...state.publicAccountSnapshot!.accounts[0],
            futureAccount: 'keep',
          },
        ],
      },
    };
    const keyringStorage = memoryStorage(state);
    const raw = JSON.stringify(extended, null, 2);
    keyringStorage.set('keyring', raw);
    const { service, readBackup, readDurable } = openService(extended, {
      keyringStorage,
    });
    await service.submitPassword(password);
    const upgraded = readDurable();
    expect(upgraded).toMatchObject({
      futureState: extended.futureState,
      publicAccountSnapshot: extended.publicAccountSnapshot,
    });
    expect(readBackup().snapshots[0].rawState).toBe(raw);
    await expect(
      legacyEncryptor.decrypt(password, upgraded.vault!),
    ).resolves.toEqual(rawVault);

    await service.importPrivateKey('22'.repeat(32));
    expect(readDurable()).toMatchObject({
      kdfBackupId: upgraded.kdfBackupId,
      futureState: extended.futureState,
      publicAccountSnapshot: {
        futureSnapshot: extended.publicAccountSnapshot.futureSnapshot,
        accounts: expect.arrayContaining([
          expect.objectContaining({ futureAccount: 'keep' }),
        ]),
      },
    });
    await expect(
      legacyEncryptor.decrypt(password, readDurable().vault!),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ futureMetadata: rawVault[0].futureMetadata }),
      ]),
    );
    expect(readBackup().snapshots[0].rawState).toBe(raw);
  });

  it('backs up the latest 5k state after an aborted upgrade, import and password change', async () => {
    const { state } = await createFixture();
    const keyringStorage = memoryStorage(state);
    const storage = {
      keyringStorage,
      checkpointStorage: memoryStorage(state),
      backupStorage: memoryStorage(),
    };
    const persist = keyringStorage.set;
    keyringStorage.set = (key, value) => {
      if (key === 'keyring' && JSON.parse(value).kdfBackupId) {
        throw new Error('Primary write interrupted before commit');
      }
      persist(key, value);
    };
    const first = openService(state, storage);
    await first.service.submitPassword(password);

    expect(first.readDurable()).toEqual(state);
    expect(first.readBackup().confirmedBackupId).toBeUndefined();
    expect(
      storage.backupStorage
        .getAllKeys()
        .some(key => key.startsWith('aborted:')),
    ).toBe(true);
    await first.service.importPrivateKey('22'.repeat(32));
    const newPassword = 'updated integration password';
    await first.service.updatePassword(password, newPassword);
    const latestState = first.readDurable();
    const latestRaw = keyringStorage.getString('keyring');

    await first.service.setLocked();
    await first.service.submitPassword(newPassword);
    expect(keyringStorage.getString('keyring')).toBe(latestRaw);
    expectIterations(latestState.vault, 5000);

    keyringStorage.set = persist;
    const restart = openService(latestState, storage);
    await restart.service.submitPassword(newPassword);
    const upgraded = restart.readDurable();
    expectIterations(upgraded.vault, 600000);
    expect(restart.readBackup()).toMatchObject({
      confirmedBackupId: upgraded.kdfBackupId,
      snapshots: [{ id: upgraded.kdfBackupId, rawState: latestRaw }],
    });
    expect(await restart.service.getAllVisibleAccountsArray()).toHaveLength(2);
  });

  it('repairs a missing confirmation ID after an ordinary password change and cold unlock', async () => {
    const { state } = await createFixture();
    const keyringStorage = memoryStorage(state);
    const backupStorage = memoryStorage();
    const storage = {
      keyringStorage,
      checkpointStorage: memoryStorage(state),
      backupStorage,
    };
    const originalRaw = keyringStorage.getString('keyring');
    const setBackup = backupStorage.set;
    backupStorage.set = (key, value) => {
      if (key === 'confirmedBackupId')
        throw new Error('Confirmation unavailable');
      setBackup(key, value);
    };
    const first = openService(state, storage);
    await first.service.submitPassword(password);
    const id = first.readDurable().kdfBackupId;
    expect(id).toBeTruthy();
    expect(first.readBackup().confirmedBackupId).toBeUndefined();
    const originalSnapshot = backupStorage.getString(`snapshot:${id}`);
    const newPassword = 'updated integration password';
    await first.service.updatePassword(password, newPassword);
    expect(first.readDurable().kdfBackupId).toBe(id);

    backupStorage.set = setBackup;
    const restart = openService(first.readDurable(), storage);
    await restart.service.submitPassword(newPassword);
    expect(restart.readBackup()).toMatchObject({
      confirmedBackupId: id,
      snapshots: [{ id, rawState: originalRaw }],
    });
    expect(backupStorage.getString(`snapshot:${id}`)).toBe(originalSnapshot);
  });

  it('does not change storage or publish keys when the password is wrong', async () => {
    const { state } = await createFixture();
    const { service, commits, readDurable } = openService(state);
    const cachedKeys: string[] = [];

    await expect(
      service.submitPassword('incorrect password', {
        onTrustedVaultKeyString: key => {
          cachedKeys.push(key);
        },
      }),
    ).rejects.toThrow();

    expect(service.isUnlocked()).toBe(false);
    expect(readDurable()).toEqual(state);
    expect(commits).toEqual([]);
    expect(cachedKeys).toEqual([]);
  });

  it('requires an acknowledged durable callback before upgrading', async () => {
    const { state } = await createFixture();
    const { service } = openService(state, { persist: false });
    const before = copy(service.store.getState());

    await service.submitPassword(password);

    expect(service.isUnlocked()).toBe(true);
    expect(copy(service.store.getState())).toEqual(before);
  });

  it.each(['valid', 'invalid'] as const)(
    'checks the actual authentication path when presented with a %s cached key',
    async cache => {
      const { state } = await createFixture();
      const { service, commits, readDurable } = openService(state);
      const detail = await legacyEncryptor.decryptWithDetail(
        password,
        state.vault!,
      );
      jest.mocked(Aes.pbkdf2).mockClear();
      // The exported key can unlock the vault even when the accompanying
      // password is wrong; that password must never create replacement data.
      await service.submitPassword(
        cache === 'valid' ? 'wrong password' : password,
        {
          trustedPassword: true,
          trustedVaultKeyString:
            cache === 'valid' ? detail.exportedKeyString : 'invalid cache',
        },
      );

      expect(service.isUnlocked()).toBe(true);
      if (cache === 'valid') {
        expect(commits).toEqual([]);
        expect(readDurable()).toEqual(state);
        expect(Aes.pbkdf2).not.toHaveBeenCalled();
      } else {
        expect(commits).toHaveLength(1);
        expectIterations(readDurable().vault, 600000);
      }
    },
  );

  it.each(['vault', 'booted'] as const)(
    'upgrades only the remaining legacy %s without rewriting the other 600k credential',
    async legacyField => {
      const { state } = await createFixture({
        vaultEncryptor:
          legacyField === 'vault' ? legacyEncryptor : upgradedEncryptor,
        bootedEncryptor:
          legacyField === 'booted' ? legacyEncryptor : upgradedEncryptor,
      });
      const { service, commits, readDurable } = openService(state);

      await service.submitPassword(password);

      const persisted = readDurable();
      expect(commits).toHaveLength(1);
      expectIterations(persisted.vault, 600000);
      expectIterations(persisted.booted, 600000);
      const unchangedField = legacyField === 'vault' ? 'booted' : 'vault';
      expect(persisted[unchangedField]).toBe(state[unchangedField]);
      expect(persisted[legacyField]).not.toBe(state[legacyField]);
    },
  );

  it('never downgrades credentials when the configured target returns to 5k', async () => {
    const { state } = await createFixture({
      vaultEncryptor: upgradedEncryptor,
      bootedEncryptor: upgradedEncryptor,
    });
    const { service, commits, readDurable } = openService(state, {
      encryptor: legacyEncryptor,
    });

    await service.submitPassword(password);

    expect(commits).toEqual([]);
    expect(readDurable()).toEqual(state);
  });

  it('preserves the raw vault while secret keyrings are deferred', async () => {
    const { state, rawVault, address } = await createFixture();
    const { service, commits, readDurable } = openService(state);

    await service.submitPassword(password, {
      deferKeyringRuntimeRestore: true,
      deferMemStoreKeyringsUpdate: true,
    });

    expect(commits).toHaveLength(1);
    expect(service.isUnlocked()).toBe(true);
    expect(service.isKeyringRuntimeReady()).toBe(false);
    expect(service.keyrings).toEqual([]);
    await expect(
      legacyEncryptor.decrypt(password, readDurable().vault!),
    ).resolves.toEqual(rawVault);
    await service.startDeferredKeyringRuntimeRestore('integration');
    expect(service.isKeyringRuntimeReady()).toBe(true);
    expect(await service.keyrings[0].getAccounts()).toEqual([address]);
  });

  it.each([false, true])(
    'backfills legacy public metadata without losing raw vault fields when upgrade failure is %s',
    async failUpgrade => {
      const { state, rawVault } = await createFixture();
      delete state.publicAccountSnapshot;
      delete state.unencryptedKeyringData;
      const { service, commits, readDurable } = openService(state);
      if (failUpgrade) {
        jest
          .mocked(Aes.encrypt)
          .mockRejectedValue(new Error('native encryption unavailable'));
      }

      await service.submitPassword(password);

      expect(service.isUnlocked()).toBe(true);
      expect(await service.getAllVisibleAccountsArray()).toHaveLength(1);
      const persisted = readDurable();
      await expect(
        legacyEncryptor.decrypt(password, persisted.vault!),
      ).resolves.toEqual(rawVault);
      if (failUpgrade) {
        expect(commits).toEqual([]);
        expect(persisted.vault).toBe(state.vault);
        expect(persisted.booted).toBe(state.booted);
        expect(persisted.publicAccountSnapshot).toBeUndefined();
        expect(persisted.unencryptedKeyringData).toBeUndefined();
      } else {
        expect(commits).toHaveLength(2);
        expectIterations(persisted.vault, 600000);
        expectIterations(persisted.booted, 600000);
        expect(persisted.publicAccountSnapshot?.accounts).toHaveLength(1);
        expect(persisted.unencryptedKeyringData).toEqual([]);
      }
    },
  );

  it.each(['lock', 'replace store'] as const)(
    'abandons public metadata backfill when an unlock listener schedules %s during serialization',
    async transitionKind => {
      const { state } = await createFixture();
      const replacement = (await createFixture()).state;
      replacement.publicAccountSnapshot!.updatedAt = 456;
      delete state.publicAccountSnapshot;
      delete state.unencryptedKeyringData;
      const { service, commits, readDurable } = openService(state);
      const previousStore = service.store;
      const before = copy(previousStore.getState());
      let transitionedState = before;
      let transition: Promise<unknown> | undefined;
      service.once('unlock', () => {
        transition = Promise.resolve().then(async () => {
          if (transitionKind === 'lock') {
            await service.setLocked();
          } else {
            service.loadStore(copy(replacement));
          }
          transitionedState = copy(service.store.getState());
        });
      });
      await service.submitPassword(password);
      await transition;

      expect(copy(previousStore.getState())).toEqual(before);
      expect(copy(service.store.getState())).toEqual(transitionedState);
      expect(readDurable()).toEqual(state);
      expect(commits).toEqual([]);
      if (transitionKind === 'lock') {
        expect(service.isUnlocked()).toBe(false);
        expect(service.store.getState().publicAccountSnapshot).toBeUndefined();
        expect(service.store.getState().unencryptedKeyringData).toBeUndefined();
      } else {
        expect(service.store).not.toBe(previousStore);
        expect(service.store.getState().publicAccountSnapshot?.updatedAt).toBe(
          456,
        );
      }
    },
  );

  it('retains both old credentials if creating the booted replacement fails', async () => {
    const { state } = await createFixture();
    const { service, commits, readDurable } = openService(state);
    const before = copy(service.store.getState());
    const cachedKeys: string[] = [];
    jest.mocked(Aes.encrypt).mockImplementation(async (...args) => {
      if (args[0] === JSON.stringify('true')) {
        throw new Error('native encryption unavailable');
      }
      return nativeEncrypt(...args);
    });

    await service.submitPassword(password, {
      onTrustedVaultKeyString: key => {
        cachedKeys.push(key);
      },
    });

    expect(service.isUnlocked()).toBe(true);
    expect(commits).toEqual([]);
    expect(readDurable()).toEqual(state);
    expect(copy(service.store.getState())).toEqual(before);
    expect(cachedKeys).toEqual([]);
  });

  it('does not commit ciphertext when native encryption fails its roundtrip check', async () => {
    const { state } = await createFixture();
    const { service, commits, readDurable } = openService(state);
    jest
      .mocked(Aes.encrypt)
      .mockImplementation(async (...args) =>
        nativeEncrypt(
          args[0] === JSON.stringify('true') ? 'null' : '[]',
          ...(args.slice(1) as [string, string, string]),
        ),
      );

    await service.submitPassword(password);

    expect(service.isUnlocked()).toBe(true);
    expect(commits).toEqual([]);
    expect(readDurable()).toEqual(state);
  });

  it.each(['throw', 'reject'] as const)(
    'keeps the old state and a successful unlock when durable storage reports %s',
    async failure => {
      const { state } = await createFixture();
      const service = new KeyringService({
        encryptor: upgradedEncryptor,
        keyringClasses: [SimpleKeyring],
        onCreateKeyring: () => new SimpleKeyring(),
        allowVaultMaintenance: true,
        readVaultPersistenceSource: () => JSON.stringify(state),
        onPersistVaultUpgrade: () => {
          if (failure === 'throw') {
            throw new Error('storage unavailable');
          }
          return { status: 'not-committed' };
        },
      });
      service.loadStore(copy(state));
      const before = copy(service.store.getState());

      await service.submitPassword(password);

      expect(service.isUnlocked()).toBe(true);
      expect(copy(service.store.getState())).toEqual(before);
      await expect(service.verifyPassword(password)).resolves.toBeUndefined();
    },
  );

  it('tolerates a rejected cached-key write after a committed upgrade', async () => {
    const { state } = await createFixture();
    const { service, commits, readDurable } = openService(state);

    await service.submitPassword(password, {
      onTrustedVaultKeyString: async () => {
        throw new Error('keychain unavailable');
      },
    });
    await Promise.resolve();

    expect(service.isUnlocked()).toBe(true);
    expect(commits).toHaveLength(1);
    expectIterations(readDurable().vault, 600000);
    await expect(service.verifyPassword(password)).resolves.toBeUndefined();
  });

  it('abandons an in-flight upgrade when the wallet locks', async () => {
    const { state } = await createFixture();
    const { service, commits, readDurable } = openService(state);
    const gate = pauseFirstUpgradedDerivation();
    const cachedKeys: string[] = [];
    const unlocking = service.submitPassword(password, {
      onTrustedVaultKeyString: key => {
        cachedKeys.push(key);
      },
    });
    await gate.pending;
    await service.setLocked();
    gate.release();
    await unlocking;

    expect(service.isUnlocked()).toBe(false);
    expect(service.keyrings).toEqual([]);
    expect(commits).toEqual([]);
    expect(readDurable()).toEqual(state);
    expect(cachedKeys).toEqual([]);
  });

  it('does not overwrite a newer vault written during derivation', async () => {
    const { state, rawVault } = await createFixture();
    const replacement = await legacyEncryptor.encrypt(password, rawVault);
    const { service, commits } = openService(state);
    const gate = pauseFirstUpgradedDerivation();
    const unlocking = service.submitPassword(password);
    await gate.pending;
    service.store.updateState({ vault: replacement });
    gate.release();
    await unlocking;

    expect(service.store.getState().vault).toBe(replacement);
    expect(service.store.getState().booted).toBe(state.booted);
    expect(commits).toEqual([]);
  });

  it('does not stamp the earlier resolved version onto a replaced unversioned vault', async () => {
    const { state, rawVault } = await createFixture();
    const replacement = stripKdfMetadata(
      await legacyEncryptor.encrypt(password, rawVault),
    );
    const { service, commits } = openService(state, {
      encryptor: upgradedEncryptor,
    });
    const gate = pauseFirstUpgradedDerivation();
    const unlocking = service.submitPassword(password);
    await gate.pending;
    service.store.updateState({ vault: replacement });
    gate.release();
    await unlocking;

    const persisted = service.store.getState().vault!;
    expect(persisted).toBe(replacement);
    // The replacement belongs to another writer. Even with the same KDF, its
    // metadata must not be repaired using an earlier envelope's result.
    expect(JSON.parse(persisted).kdf).toBeUndefined();
    await expect(
      upgradedEncryptor.decrypt(password, persisted),
    ).resolves.toEqual(rawVault);
    expect(commits).toEqual([]);
  });

  it('does not overwrite credentials from a concurrent password change', async () => {
    const { state } = await createFixture();
    const { service, commits } = openService(state);
    const gate = pauseFirstUpgradedDerivation();
    const unlocking = service.submitPassword(password);
    await gate.pending;
    const nextPassword = 'replacement integration-only password';
    await service.updatePassword(password, nextPassword);
    const afterChange = copy(service.store.getState());
    gate.release();
    await unlocking;

    expect(copy(service.store.getState())).toEqual(afterChange);
    expect(commits).toEqual([]);
    await expect(service.verifyPassword(nextPassword)).resolves.toBeUndefined();
    await expect(service.verifyPassword(password)).rejects.toThrow();
  });

  it('serializes cache writes so a previous unlock cannot overwrite the latest key', async () => {
    const { state, rawVault } = await createFixture();
    const { service } = openService(state, { encryptor: legacyEncryptor });
    const newerLegacyVault = await legacyEncryptor.encrypt(password, rawVault);
    let cache = '';
    let releaseFirst!: () => void;
    let reportStarted!: () => void;
    let reportFinished!: () => void;
    const started = new Promise<void>(resolve => {
      reportStarted = resolve;
    });
    const firstWrite = new Promise<void>(resolve => {
      releaseFirst = resolve;
    });
    const finished = new Promise<void>(resolve => {
      reportFinished = resolve;
    });
    const writeOrder: string[] = [];

    await service.submitPassword(password, {
      onTrustedVaultKeyString: async key => {
        writeOrder.push('first-start');
        reportStarted();
        await firstWrite;
        cache = key;
        writeOrder.push('first-finish');
      },
    });
    await started;
    await service.setLocked();
    service.store.updateState({ vault: newerLegacyVault });
    await service.submitPassword(password, {
      onTrustedVaultKeyString: key => {
        cache = key;
        writeOrder.push('second');
        reportFinished();
      },
    });
    expect(writeOrder).toEqual(['first-start']);
    releaseFirst();
    await finished;

    expect(writeOrder).toEqual(['first-start', 'first-finish', 'second']);
    await expect(
      legacyEncryptor.decryptWithExportedKey(
        service.store.getState().vault!,
        cache,
      ),
    ).resolves.toEqual(rawVault);
  });
});
