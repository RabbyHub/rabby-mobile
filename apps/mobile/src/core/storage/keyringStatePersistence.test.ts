import { ObservableStore } from '@metamask/obs-store';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { KeyringState } from '@rabby-wallet/service-keyring';
import {
  KEYRING_MMKV_GUARD_KEY,
  KEYRING_MMKV_GUARD_VALUE,
  normalizePersistedKeyringState,
} from './keyringStateMigration';
import type { KeyringStateStorage } from './keyringStateMigration';
import { createKeyringStatePersistence } from './keyringStatePersistence';
import { readKdfBackupSnapshots } from './keyringKdfBackup';

// Unit contracts for the persistence coordinator, with the real serialization,
// readback verification and ObservableStore. The MMKV boundary is in memory;
// these tests do not prove native disk durability.
const KEY = 'keyringState';
const previousState = {
  booted: 'previous-booted-ciphertext',
  vault: 'previous-vault-ciphertext',
  hasEncryptedKeyringData: true,
};
const originalState = {
  booted: 'original-booted-ciphertext',
  vault: 'original-vault-ciphertext',
  hasEncryptedKeyringData: true,
};
const upgradedState = {
  booted: 'upgraded-booted-ciphertext',
  vault: 'upgraded-vault-ciphertext',
  hasEncryptedKeyringData: true,
};

class MemoryMMKV implements KeyringStateStorage {
  private values = new Map<string, string>();
  failNextStateWrite: 'throw' | 'throw-after' | 'corrupt' | 'ignore' | null =
    null;
  stateWriteCount = 0;
  setFault: (key: string, value: string) => void = () => undefined;
  sync = jest.fn();
  reload = jest.fn();

  constructor(state?: typeof originalState) {
    this.values.set(KEYRING_MMKV_GUARD_KEY, KEYRING_MMKV_GUARD_VALUE);
    if (state) {
      this.values.set(KEY, JSON.stringify(state));
    }
  }

  contains(key: string) {
    return this.values.has(key);
  }

  delete(key: string) {
    this.values.delete(key);
  }

  getString(key: string) {
    return this.values.get(key) ?? null;
  }

  getAllKeys() {
    return Array.from(this.values.keys());
  }

  set(key: string, value: string) {
    this.setFault(key, value);
    if (key === KEY) {
      this.stateWriteCount += 1;
      const failure = this.failNextStateWrite;
      this.failNextStateWrite = null;
      if (failure === 'throw') {
        throw new Error('expected MMKV write failure');
      }
      if (failure === 'ignore') {
        return;
      }
      if (failure === 'corrupt') {
        this.values.set(key, '{truncated');
        return;
      }
      if (failure === 'throw-after') {
        this.values.set(key, value);
        throw new Error('expected MMKV failure after write');
      }
    }
    this.values.set(key, value);
  }
}

function makePersistence(initialBlocked = false) {
  const keyringStorage = new MemoryMMKV(originalState);
  const checkpointStorage = new MemoryMMKV(previousState);
  const onDiagnostic = jest.fn();
  const persistence = createKeyringStatePersistence({
    key: KEY,
    keyringStorage,
    checkpointStorage,
    initialBlocked,
    onDiagnostic,
  });

  return {
    ...persistence,
    keyringStorage,
    checkpointStorage,
    onDiagnostic,
  };
}

describe('keyring state persistence coordinator', () => {
  it('verifies the upgrade before publishing and keeps the original checkpoint', () => {
    const persistence = makePersistence();
    const store = new ObservableStore(originalState);
    const listener = persistence.onStoreUpdate;
    store.subscribe(listener);

    try {
      expect(persistence.persistVaultUpgrade(upgradedState)).toBe(true);
      expect(store.getState()).toBe(originalState);
      expect(persistence.keyringStorage.getString(KEY)).toBe(
        JSON.stringify(upgradedState),
      );
      expect(persistence.checkpointStorage.getString(KEY)).toBe(
        JSON.stringify(originalState),
      );
      expect(persistence.keyringStorage.sync).toHaveBeenCalledTimes(1);
      expect(persistence.keyringStorage.reload).toHaveBeenCalledTimes(1);

      store.putState(upgradedState);

      expect(store.getState()).toBe(upgradedState);
      expect(persistence.keyringStorage.stateWriteCount).toBe(1);
      expect(persistence.checkpointStorage.stateWriteCount).toBe(1);
      expect(persistence.checkpointStorage.getString(KEY)).toBe(
        JSON.stringify(originalState),
      );
      expect(
        persistence.onDiagnostic.mock.calls.map(([event]) => event),
      ).toEqual(['persist.request', 'persist.complete']);
    } finally {
      store.unsubscribe(listener);
    }
  });

  it('keeps ordinary subscriber writes and checkpoint advancement unchanged', () => {
    const persistence = makePersistence();
    const store = new ObservableStore(originalState);
    store.subscribe(persistence.onStoreUpdate);

    try {
      store.updateState({ vault: 'ordinary-vault-update' });
      expect(persistence.keyringStorage.getString(KEY)).toBe(
        JSON.stringify(store.getState()),
      );
      expect(persistence.checkpointStorage.getString(KEY)).toBe(
        JSON.stringify(originalState),
      );
      const previous = store.getState();

      store.updateState({ booted: 'ordinary-booted-update' });
      expect(persistence.keyringStorage.getString(KEY)).toBe(
        JSON.stringify(store.getState()),
      );
      expect(persistence.checkpointStorage.getString(KEY)).toBe(
        JSON.stringify(previous),
      );
      expect(persistence.keyringStorage.stateWriteCount).toBe(2);
      expect(persistence.onDiagnostic.mock.calls[2][1].sequence).toBe(2);
    } finally {
      store.unsubscribe(persistence.onStoreUpdate);
    }
  });

  it('suppresses only one publication of the exact pre-persisted object', () => {
    const persistence = makePersistence();
    persistence.persistVaultUpgrade(upgradedState);
    persistence.onStoreUpdate(upgradedState);
    expect(persistence.keyringStorage.stateWriteCount).toBe(1);

    persistence.onStoreUpdate(upgradedState);
    expect(persistence.keyringStorage.stateWriteCount).toBe(2);

    persistence.persistVaultUpgrade(upgradedState);
    persistence.onStoreUpdate({ ...upgradedState });
    expect(persistence.keyringStorage.stateWriteCount).toBe(4);
    persistence.onStoreUpdate(upgradedState);
    expect(persistence.keyringStorage.stateWriteCount).toBe(5);
  });

  it('rejects upgrades when recovery already blocked persistence', () => {
    const persistence = makePersistence(true);
    expect(() => persistence.onStoreUpdate(upgradedState)).not.toThrow();
    expect(() => persistence.persistVaultUpgrade(upgradedState)).toThrow(
      'Keyring persistence requires recovery or verification.',
    );
    expect(persistence.keyringStorage.stateWriteCount).toBe(0);
    expect(persistence.checkpointStorage.stateWriteCount).toBe(0);
  });

  it.each(['throw', 'corrupt', 'ignore'] as const)(
    'keeps a recoverable original state and blocks further writes after primary %s',
    failure => {
      const persistence = makePersistence();
      const store = new ObservableStore(originalState);
      store.subscribe(persistence.onStoreUpdate);
      persistence.keyringStorage.failNextStateWrite = failure;

      try {
        expect(() => {
          persistence.persistVaultUpgrade(upgradedState);
          store.putState(upgradedState);
        }).toThrow(
          failure === 'throw'
            ? 'expected MMKV write failure'
            : 'Keyring state persistence verification failed.',
        );
        expect(store.getState()).toBe(originalState);
        expect(persistence.checkpointStorage.getString(KEY)).toBe(
          JSON.stringify(originalState),
        );
        expect(
          normalizePersistedKeyringState({
            key: KEY,
            keyringStorage: persistence.keyringStorage,
            checkpointStorage: persistence.checkpointStorage,
            legacyStorage: new MemoryMMKV(),
          }).keyringData,
        ).toEqual(originalState);

        persistence.onStoreUpdate(upgradedState);
        expect(() => persistence.persistVaultUpgrade(upgradedState)).toThrow(
          'Keyring persistence requires recovery or verification.',
        );
        expect(persistence.keyringStorage.stateWriteCount).toBe(1);
        expect(persistence.checkpointStorage.stateWriteCount).toBe(1);
        expect(persistence.onDiagnostic.mock.calls[1][0]).toBe('persist.error');
      } finally {
        store.unsubscribe(persistence.onStoreUpdate);
      }
    },
  );

  it('leaves the primary untouched when the checkpoint write fails', () => {
    const persistence = makePersistence();
    persistence.checkpointStorage.failNextStateWrite = 'throw';

    expect(() => persistence.persistVaultUpgrade(upgradedState)).toThrow(
      'expected MMKV write failure',
    );
    expect(persistence.keyringStorage.getString(KEY)).toBe(
      JSON.stringify(originalState),
    );
    persistence.onStoreUpdate(upgradedState);
    expect(persistence.keyringStorage.stateWriteCount).toBe(0);
    expect(persistence.checkpointStorage.stateWriteCount).toBe(1);
  });

  it('reports state shape and counts without ciphertext or account values', () => {
    const persistence = makePersistence();
    const value = {
      ...upgradedState,
      unencryptedKeyringData: [{ secret: 'private-keyring-data' }],
      publicAccountSnapshot: { accounts: ['private-account-address'] },
      passwordState: { version: 1, origin: 'user' },
    };
    persistence.persistVaultUpgrade(value);

    expect(persistence.onDiagnostic.mock.calls[0][1].state).toEqual({
      valueType: 'record',
      hasBooted: true,
      hasVault: true,
      hasEncryptedKeyringData: true,
      hasPasswordState: true,
      unencryptedKeyringCount: 1,
      publicAccountCount: 1,
    });
    const diagnostics = JSON.stringify(persistence.onDiagnostic.mock.calls);
    for (const secret of [
      value.booted,
      value.vault,
      'private-keyring-data',
      'private-account-address',
    ]) {
      expect(diagnostics).not.toContain(secret);
    }
  });
});

const oldCipher = JSON.stringify({
  cipher: 'YWJj',
  iv: '6f'.repeat(16),
  salt: 'fixture-salt',
});
const strongerCipher = JSON.stringify({
  cipher: 'ZGVm',
  iv: '9a'.repeat(16),
  salt: 'fixture-new-salt',
  kdf: { version: '20261022' },
});
const legacyWallet: KeyringState = {
  booted: oldCipher,
  vault: oldCipher,
  hasEncryptedKeyringData: true,
};
const strongerWallet: KeyringState = {
  ...legacyWallet,
  booted: strongerCipher,
  vault: strongerCipher,
};

function makeKdfPersistence(raw = JSON.stringify(legacyWallet)) {
  const primary = new MemoryMMKV();
  const checkpoint = new MemoryMMKV(previousState);
  const backups = new MemoryMMKV();
  primary.set(KEY, raw);
  const start = (state: KeyringState, onDiagnostic?: () => void) => {
    const persistence = createKeyringStatePersistence({
      key: KEY,
      keyringStorage: primary,
      checkpointStorage: checkpoint,
      getBackupStorage: () => backups,
      getLegacyPasswordIsAutoGenerated: () => true,
      onDiagnostic,
    });
    persistence.trackRuntimeState(state);
    return persistence;
  };
  return { primary, checkpoint, backups, start };
}

function stageKdfUpgrade(
  persistence: ReturnType<typeof createKeyringStatePersistence>,
  previousState: string,
  wallet = strongerWallet,
) {
  return persistence.persistVaultUpgrade(wallet, {
    previousState,
    reason: 'kdf-upgrade',
    credentialSource: 'trusted-password',
    canCommit: () => true,
  });
}

describe('verified KDF commit and independent backup', () => {
  it('preserves raw source bytes and extensions through commit, backfill and ordinary mutations', () => {
    const surviving = {
      address: '0xA12',
      type: KEYRING_TYPE.SimpleKeyring,
      brandName: KEYRING_TYPE.SimpleKeyring,
    };
    const removed = { ...surviving, address: '0xb34' };
    const priorSnapshot = {
      version: 3,
      extendedSnapshot: { source: 'older-version' },
      updatedAt: 100,
      accounts: [{ ...surviving, extendedAccount: 'keep' }, removed],
    };
    const raw = ` ${JSON.stringify(
      {
        ...legacyWallet,
        futureMetadata: { included: true },
        publicAccountSnapshot: priorSnapshot,
      },
      null,
      2,
    )}\n`;
    const { primary, checkpoint, backups, start } = makeKdfPersistence(raw);
    const persistence = start(legacyWallet, () => {
      throw new Error('diagnostics unavailable');
    });
    expect(persistence.readVaultPersistenceSource(legacyWallet)).toBe(raw);
    const result = stageKdfUpgrade(persistence, raw);
    if (result.status !== 'committed') throw new Error('Upgrade failed');
    const id = result.state.kdfBackupId;
    expect(primary.getString(KEY)).toBe(
      JSON.stringify({
        ...JSON.parse(raw),
        booted: strongerCipher,
        vault: strongerCipher,
        kdfBackupId: id,
      }),
    );
    expect(checkpoint.getString(KEY)).toBe(raw);

    persistence.onStoreUpdate(result.state);
    expect(primary.stateWriteCount).toBe(2);
    expect(checkpoint.stateWriteCount).toBe(1);
    const staged = readKdfBackupSnapshots(backups);
    expect(staged).toMatchObject({
      confirmedBackupId: id,
      invalid: false,
      snapshots: [{ rawState: raw, passwordOrigin: 'auto-generated' }],
    });
    expect(backups.getString(`candidate:${id}`)).toBeNull();

    const previousState = primary.getString(KEY)!;
    const backfilled = persistence.persistVaultUpgrade(
      {
        ...result.state,
        publicAccountSnapshot: {
          version: 4,
          updatedAt: 101,
          accounts: [surviving, removed],
        },
        unencryptedKeyringData: [],
      },
      {
        previousState,
        reason: 'public-metadata-backfill',
        canCommit: () => true,
      },
    );
    if (backfilled.status !== 'committed') throw new Error('Backfill failed');
    persistence.onStoreUpdate(backfilled.state);
    persistence.onStoreUpdate({
      ...backfilled.state,
      publicAccountSnapshot: {
        version: 4,
        updatedAt: 102,
        accounts: [{ ...surviving, address: '0xa12' }],
      },
    });
    expect(JSON.parse(primary.getString(KEY)!)).toMatchObject({
      booted: strongerCipher,
      vault: strongerCipher,
      futureMetadata: { included: true },
      kdfBackupId: id,
      unencryptedKeyringData: [],
      publicAccountSnapshot: {
        version: 4,
        updatedAt: 102,
        extendedSnapshot: priorSnapshot.extendedSnapshot,
        accounts: [{ ...surviving, address: '0xa12', extendedAccount: 'keep' }],
      },
    });
    expect(readKdfBackupSnapshots(backups)).toEqual(staged);
  });

  it('marks A0 as never committed and saves the later A1 source after ordinary writes', () => {
    const { primary, backups, start } = makeKdfPersistence();
    const persistence = start(legacyWallet);
    const a0 = primary.getString(KEY)!;
    primary.failNextStateWrite = 'throw';
    expect(stageKdfUpgrade(persistence, a0)).toEqual({
      status: 'not-committed',
    });
    const firstId = backups
      .getAllKeys()
      .find(key => key.startsWith('snapshot:'))!
      .slice('snapshot:'.length);
    expect(backups.contains(`aborted:${firstId}`)).toBe(true);
    expect(readKdfBackupSnapshots(backups).snapshots).toEqual([]);
    // A cold start with the same primary can revalidate and reuse this candidate.
    expect(start(legacyWallet).getResumableVaultUpgrade(a0)).toEqual({
      booted: strongerCipher,
      vault: strongerCipher,
    });

    expect(() =>
      persistence.assertPersistenceWritable(legacyWallet),
    ).not.toThrow();
    const a1Wallet = { ...legacyWallet, unencryptedKeyringData: [] };
    persistence.onStoreUpdate(a1Wallet);
    const a1 = primary.getString(KEY)!;
    const newPersistence = start(a1Wallet);
    const result = stageKdfUpgrade(newPersistence, a1, {
      ...a1Wallet,
      ...strongerWallet,
    });
    expect(result.status).toBe('committed');
    const { confirmedBackupId, snapshots } = readKdfBackupSnapshots(backups);
    expect(confirmedBackupId).not.toBe(firstId);
    expect(snapshots[0].rawState).toBe(a1);
    expect(backups.contains(`snapshot:${firstId}`)).toBe(false);
  });

  it('preserves an unconfirmed prior snapshot when a same-source retry fails', () => {
    const { primary, backups, start } = makeKdfPersistence();
    const original = primary.getString(KEY)!;
    const persistence = start(legacyWallet);
    primary.failNextStateWrite = 'corrupt';
    expect(stageKdfUpgrade(persistence, original)).toEqual({
      status: 'unknown',
    });
    const first = readKdfBackupSnapshots(backups).snapshots[0];

    // A cold start sees the original bytes again, without being able to prove
    // whether the earlier attempt was briefly the live primary.
    primary.set(KEY, original);
    const restarted = start(legacyWallet);
    expect(restarted.getResumableVaultUpgrade(original)).toEqual({
      booted: strongerCipher,
      vault: strongerCipher,
    });
    primary.failNextStateWrite = 'throw';
    expect(stageKdfUpgrade(restarted, original)).toEqual({
      status: 'not-committed',
    });
    expect(backups.contains(`aborted:${first.id}`)).toBe(false);
    expect(readKdfBackupSnapshots(backups).snapshots).toEqual([first]);
  });

  it('retains a rescue snapshot and blocks mutation when primary cannot be verified', () => {
    const { primary, backups, start } = makeKdfPersistence();
    const persistence = start(legacyWallet);
    const original = primary.getString(KEY)!;
    primary.failNextStateWrite = 'corrupt';
    expect(stageKdfUpgrade(persistence, original)).toEqual({
      status: 'unknown',
    });
    expect(() => persistence.assertPersistenceWritable(legacyWallet)).toThrow();
    const staged = readKdfBackupSnapshots(backups);
    expect(staged).toMatchObject({
      confirmedBackupId: undefined,
      invalid: false,
      snapshots: [{ rawState: original }],
    });
    const id = staged.snapshots[0].id;
    expect(backups.contains(`aborted:${id}`)).toBe(false);
    expect(backups.contains(`candidate:${id}`)).toBe(true);

    primary.set(KEY, original);
    expect(() =>
      persistence.assertPersistenceWritable(legacyWallet),
    ).not.toThrow();
    expect(backups.contains(`aborted:${id}`)).toBe(true);
  });

  it.each(['malformed', 'conflicting'] as const)(
    'keeps a complete snapshot available for rescue with a %s abort marker',
    marker => {
      const { primary, backups, start } = makeKdfPersistence();
      const original = primary.getString(KEY)!;
      primary.failNextStateWrite = 'corrupt';
      expect(stageKdfUpgrade(start(legacyWallet), original)).toEqual({
        status: 'unknown',
      });
      const [snapshot] = readKdfBackupSnapshots(backups).snapshots;
      const abortKey = `aborted:${snapshot.id}`;
      const markerRaw =
        marker === 'malformed'
          ? '{truncated'
          : JSON.stringify({
              id: snapshot.id,
              sourceDigest: snapshot.sourceDigest,
              candidateDigest: 'f'.repeat(64),
            });
      backups.set(abortKey, markerRaw);
      const write = jest.spyOn(backups, 'set');
      const remove = jest.spyOn(backups, 'delete');

      expect(readKdfBackupSnapshots(backups)).toEqual({
        confirmedBackupId: undefined,
        snapshots: [snapshot],
        invalid: true,
      });
      expect(
        start(legacyWallet).getResumableVaultUpgrade(original),
      ).toBeUndefined();
      expect(backups.getString(abortKey)).toBe(markerRaw);
      expect(write).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
    },
  );

  it('publishes a verified candidate when native writing throws after applying it', () => {
    const { primary, backups, start } = makeKdfPersistence();
    const persistence = start(legacyWallet);
    const original = primary.getString(KEY)!;
    primary.failNextStateWrite = 'throw-after';
    const result = stageKdfUpgrade(persistence, original);
    if (result.status !== 'committed') throw new Error('Upgrade failed');
    persistence.onStoreUpdate(result.state);
    expect(() =>
      persistence.assertPersistenceWritable(result.state),
    ).not.toThrow();
    expect(readKdfBackupSnapshots(backups)).toMatchObject({
      confirmedBackupId: result.state.kdfBackupId,
      snapshots: [{ rawState: original }],
    });
  });

  it('does not publish an uncommitted ordinary mutation and allows a retry', () => {
    const { primary, checkpoint, start } = makeKdfPersistence();
    const persistence = start(legacyWallet);
    const original = primary.getString(KEY)!;
    const next = { ...legacyWallet, unencryptedKeyringData: [] };
    primary.failNextStateWrite = 'throw';
    expect(() => persistence.persistWalletMutation(next)).toThrow();
    expect(primary.getString(KEY)).toBe(original);
    expect(checkpoint.getString(KEY)).toBe(original);

    primary.failNextStateWrite = 'throw-after';
    expect(persistence.persistWalletMutation(next)).toBe(true);
    const writes = primary.stateWriteCount;
    persistence.onStoreUpdate(next);
    expect(primary.stateWriteCount).toBe(writes);
    expect(JSON.parse(primary.getString(KEY)!)).toEqual(next);
  });

  it('uses the new native readback hook only for protected writes', () => {
    const { primary, checkpoint, backups, start } = makeKdfPersistence();
    const withNativeReadback = (storage: MemoryMMKV) =>
      Object.assign(storage, { syncAndReload: jest.fn() });
    const nativePrimary = withNativeReadback(primary);
    const nativeCheckpoint = withNativeReadback(checkpoint);
    const nativeBackup = withNativeReadback(backups);
    const persistence = start(legacyWallet);
    persistence.onStoreUpdate({ ...legacyWallet, unencryptedKeyringData: [] });
    expect(nativePrimary.syncAndReload).not.toHaveBeenCalled();
    expect(nativeCheckpoint.syncAndReload).not.toHaveBeenCalled();
    expect(nativeBackup.syncAndReload).not.toHaveBeenCalled();

    expect(stageKdfUpgrade(persistence, primary.getString(KEY)!).status).toBe(
      'committed',
    );
    expect(nativePrimary.syncAndReload).toHaveBeenCalledTimes(1);
    expect(nativeCheckpoint.syncAndReload).toHaveBeenCalledTimes(1);
    expect(nativeBackup.syncAndReload).toHaveBeenCalled();
  });

  it('repairs missing confirmation from the verified matching wallet and preserves history during replacement', () => {
    const { primary, backups, start } = makeKdfPersistence();
    backups.setFault = key => {
      if (key === 'confirmedBackupId') throw new Error('confirmation failed');
    };
    const persistence = start(legacyWallet);
    const result = stageKdfUpgrade(persistence, primary.getString(KEY)!);
    if (result.status !== 'committed') throw new Error('Upgrade failed');
    persistence.onStoreUpdate(result.state);
    const id = result.state.kdfBackupId!;
    const originalSnapshot = backups.getString(`snapshot:${id}`);
    expect(backups.getString('confirmedBackupId')).toBeNull();
    const ordinary = { ...result.state, unencryptedKeyringData: [] };
    persistence.onStoreUpdate(ordinary);
    backups.setFault = () => undefined;

    const restarted = start(ordinary);
    restarted.confirmVaultBackup(primary.getString(KEY)!);
    expect(backups.getString('confirmedBackupId')).toBe(id);
    expect(backups.getString(`snapshot:${id}`)).toBe(originalSnapshot);
    expect(backups.getString(`candidate:${id}`)).toBeNull();

    const empty = {
      unencryptedKeyringData: [],
      hasEncryptedKeyringData: false,
    };
    const replaced = restarted.persistVaultUpgrade(empty, {
      previousState: primary.getString(KEY)!,
      reason: 'wallet-replacement',
      canCommit: () => true,
    });
    if (replaced.status !== 'committed') throw new Error('Replacement failed');
    restarted.onStoreUpdate(replaced.state);
    restarted.onStoreUpdate({ ...empty, booted: strongerCipher });
    expect(JSON.parse(primary.getString(KEY)!)).toEqual({
      ...empty,
      booted: strongerCipher,
    });
    expect(backups.getString('confirmedBackupId')).toBe(id);
    expect(backups.getString(`snapshot:${id}`)).toBe(originalSnapshot);
  });
});
