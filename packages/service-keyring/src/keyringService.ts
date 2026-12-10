/* eslint-disable jsdoc/check-tag-names */
/* eslint-disable jsdoc/check-types */
/* eslint-disable jsdoc/no-types */
/* eslint-disable jsdoc/check-param-names */
/* eslint-disable jsdoc/require-param-description */
/* eslint-disable jsdoc/require-returns */
/* eslint-disable jsdoc/require-description */
import { ObservableStore } from '@metamask/obs-store';
import { addressUtils } from '@rabby-wallet/base-utils';
import { DisplayKeyring, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type {
  AccountItemWithBrandQueryResult,
  DisplayedKeyring,
  KeyringAccount,
  KeyringIntf,
  KeyringSerializedData,
  KeyringTypeName,
} from '@rabby-wallet/keyring-utils';
import type { ContactBookService } from '@rabby-wallet/service-address';
import * as ethUtil from 'ethereumjs-util';
import log from 'loglevel';
import * as bip39 from '@scure/bip39';
import * as import_english from '@scure/bip39/wordlists/english';

import type { KeyringClassType, KeyringInstance } from './types';
import { keyringSdks } from './types';
import { normalizeAddress } from './utils/address';
import type {
  EncryptorAdapter,
  EncryptorDecryptDetail,
} from './utils/encryptor';
import { nodeEncryptor } from './utils/encryptor';
import { mergeVault } from './utils/mergeVault';
import { passwordDecrypt, passwordEncrypt } from './utils/password';
import { RNEventEmitter } from './utils/react-native-event';

const UNENCRYPTED_IGNORE_KEYRING = [
  KEYRING_TYPE.SimpleKeyring,
  KEYRING_TYPE.HdKeyring,
];

export type KeyringPasswordOrigin = 'built-in' | 'auto-generated' | 'user';

export type KeyringAuthTransition = 'disable-biometrics';

export type KeyringPasswordState = {
  version: 1;
  origin: KeyringPasswordOrigin;
  pendingAuthTransition?: KeyringAuthTransition;
};

export type KeyringPasswordUpdateOptions = {
  passwordState?: KeyringPasswordState;
};

export type KeyringState = {
  booted?: string;
  vault?: string;
  unencryptedKeyringData?: KeyringSerializedData[];
  publicAccountSnapshot?: PublicAccountSnapshot;
  hasEncryptedKeyringData: boolean;
  passwordState?: KeyringPasswordState;
  kdfBackupId?: string;
};

export type KeyringMaintenanceContext = {
  previousState: string;
  reason:
    | 'kdf-upgrade'
    | 'metadata-normalization'
    | 'public-metadata-backfill'
    | 'wallet-replacement';
  credentialSource?: 'password' | 'trusted-password';
  passwordOrigin?: KeyringPasswordOrigin;
  canCommit: () => boolean;
};

export type KeyringMaintenanceResult =
  | { status: 'committed'; state: KeyringState }
  | { status: 'not-committed' | 'unknown' };

export class KeyringPersistenceError extends Error {
  constructor() {
    super('Keyring persistence requires verification.');
    this.name = 'KeyringPersistenceError';
  }
}

type MemStoreState = {
  isUnlocked: boolean;
  keyringRuntimeReady: boolean;
  keyringRuntimeRestoring: boolean;
  keyringRuntimeRestoreError: string | null;
  keyringTypes: any[];
  keyrings: any[];
  preMnemonics: string;
};

type OnSetAddressAlias = (
  keyring: KeyringInstance | KeyringIntf | undefined,
  account: AccountItemWithBrandQueryResult,
  contactService?: ContactBookService,
) => Promise<void>;

type OnSetAddressAliases = (
  keyring: KeyringInstance | KeyringIntf | undefined,
  accounts: AccountItemWithBrandQueryResult[],
  contactService?: ContactBookService,
) => Promise<void>;

type OnCreateKeyring = (
  Keyring: typeof KeyringIntf,
) => KeyringInstance | KeyringIntf;

type PublicAccountSnapshotItem = {
  address: string;
  type: KeyringTypeName;
  brandName: string;
  byImport?: boolean;
  publicKey?: string;
  hdPathBasePublicKey?: string;
  hdPathType?: string;
  hdPathIndex?: number;
  hasBackup?: boolean;
  needPassphrase?: boolean;
};

type PublicAccountSnapshot = {
  version: 4;
  updatedAt: number;
  accounts: PublicAccountSnapshotItem[];
};

/**
 * Public account snapshot version history:
 * - v3: locked-readable account identity and public keyring metadata.
 * - v4: adds locked-readable HD metadata and backup/import state:
 *   hdPathBasePublicKey, hdPathType, hdPathIndex, hasBackup, needPassphrase,
 *   and mnemonic basePublicKey normalization into hdPathBasePublicKey so locked
 *   address detail can render HD Path, imported mnemonic source, and backup
 *   reminders.
 */
const PUBLIC_ACCOUNT_SNAPSHOT_VERSION = 4;

function normalizeKeyringPasswordState(
  value: KeyringPasswordState | undefined,
): KeyringPasswordState | undefined {
  if (
    value?.version !== 1 ||
    !['built-in', 'auto-generated', 'user'].includes(value.origin) ||
    (value.pendingAuthTransition !== undefined &&
      value.pendingAuthTransition !== 'disable-biometrics')
  ) {
    return undefined;
  }

  return value;
}

const isSensitiveKeyringType = (type: string) =>
  UNENCRYPTED_IGNORE_KEYRING.includes(type as any);

export const WALLET_LOCKED_ERROR_PREFIX = 'background.error.unlock';

/**
 * Every lock guard used to throw the bare sentinel message, so Sentry grouped
 * all of them into one issue and the stack alone could not tell which guard
 * fired — `ensureKeyringRuntimeReady` is reachable from six different call
 * sites that share an identical frame sequence.
 *
 * The sentinel stays as a PREFIX so `isWalletUnlockRequired` and the existing
 * `toThrow('background.error.unlock')` assertions keep matching; the suffix
 * gives each site its own fingerprint. `unlockSource` carries the same value
 * as a property for consumers that would rather read it than parse the message.
 *
 * @param source - identifier of the guard that rejected, e.g. `assert_unlocked`
 */
function walletLockedError(source: string) {
  const error = new Error(
    `${WALLET_LOCKED_ERROR_PREFIX}:${source}`,
  ) as Error & { unlockSource: string };
  error.unlockSource = source;
  return error;
}

export type KeyringServiceOptions = {
  encryptor?: EncryptorAdapter;
  keyringClasses?: (typeof KeyringIntf)[];
  onSetAddressAlias?: OnSetAddressAlias;
  onSetAddressAliases?: OnSetAddressAliases;
  onCreateKeyring?: OnCreateKeyring;
  perfLogger?: KeyringPerfLogger;
  allowVaultMaintenance?: boolean;
  /** Read the exact primary record matching the current loaded state. */
  readVaultPersistenceSource?: (
    expectedState: KeyringState,
  ) => string | undefined;
  getResumableVaultUpgrade?: (
    previousState: string,
  ) => Pick<KeyringState, 'booted' | 'vault'> | undefined;
  /** Commit and verify the primary before returning the state to publish. */
  onPersistVaultUpgrade?: (
    nextState: KeyringState,
    context: KeyringMaintenanceContext,
  ) => KeyringMaintenanceResult;
  /** Persist an ordinary wallet mutation before exposing it to observers. */
  onPersistWalletMutation?: (nextState: KeyringState) => true;
  confirmVaultBackup?: (previousState: string) => void;
  assertPersistenceWritable?: (expectedState: KeyringState) => void;
  isBuiltInPassword?: (password: string) => boolean;
};

export type KeyringPerfLogger = {
  instant?: (event: string, data?: Record<string, unknown>) => void;
};

export type PersistType = 'perps' | 'keyring';

export type KeyringEventAccount = {
  address: string;
  type: KeyringTypeName;
  brandName: string;
};

export type KeyringVaultStorageDebugState = {
  hasVault: boolean;
  vaultBytes: number;
  vaultHash: string | null;
  hasBooted: boolean;
  hasUnencryptedKeyringData: boolean;
  unencryptedKeyringCount: number;
  hasEncryptedKeyringData: boolean;
};

export type KeyringVaultTimingResult = {
  label: string;
  source: 'password' | 'cachedKey';
  success: boolean;
  durationMs: number;
  error?: string;
  keyringCount?: number;
};

export type SubmitPasswordOptions = {
  /**
   * The password came from a trusted OS-protected source, e.g. Android
   * biometric keychain. In this case vault decryption is enough validation.
   */
  trustedPassword?: boolean;
  passwordFromSystemAuth?: boolean;
  /**
   * OS-protected exported encryptor key for the current vault.
   * When valid, this lets biometric unlock skip PBKDF2 derivation.
   */
  trustedVaultKeyString?: string;
  /**
   * Called after password-based vault decrypt so callers can persist the
   * exported key for the next biometric unlock.
   */
  onTrustedVaultKeyString?: (vaultKeyString: string) => void | Promise<void>;
  deferMemStoreKeyringsUpdate?: boolean;
  deferKeyringRuntimeRestore?: boolean;
  /** Silent startup unlocks leave vault maintenance to an interactive unlock. */
  skipVaultMaintenance?: boolean;
};

type DeferredKeyringRuntimeRestore = {
  keyringsToRestore: KeyringSerializedData[];
  unencryptedKeyringData: KeyringSerializedData[];
  hasUnencryptedKeyringData: boolean;
  scheduledAt: number;
};

type VaultKeyCandidate = {
  vault: string;
  exportedKeyString: string;
};

type PasswordProof = {
  ciphertext: string;
  detail: EncryptorDecryptDetail;
};

type WalletOperation = {
  store: ObservableStore<KeyringState>;
  state: KeyringState;
  unlockSessionId: number;
  mutationId: number;
};

type VaultUpgradeResult =
  | { status: 'committed'; key?: VaultKeyCandidate }
  | { status: 'not-needed' | 'deferred' | 'not-committed' | 'unknown' };

function getUtf8ByteLength(value: string) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.byteLength(value, 'utf8');
  }

  return unescape(encodeURIComponent(value)).length;
}

function hashString(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function getErrorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function nowMs() {
  return Date.now();
}

export class KeyringService extends RNEventEmitter {
  //
  // PUBLIC METHODS
  //
  keyrings: KeyringInstance[];
  keyringClasses: (typeof KeyringIntf)[] = [];
  get keyringTypes() {
    return this.keyringClasses;
  }

  set keyringTypes(value) {
    this.keyringClasses = value;
  }
  store!: ObservableStore<KeyringState>;
  memStore: ObservableStore<MemStoreState>;
  #password: string | null = null;
  private passwordRequiresVaultVerification = false;
  private readonly encryptor: EncryptorAdapter;
  private readonly contactService?: ContactBookService;
  private readonly onSetAddressAlias?: OnSetAddressAlias;
  private readonly onSetAddressAliases?: OnSetAddressAliases;
  private readonly onCreateKeyring?: OnCreateKeyring;
  private readonly perfLogger?: KeyringPerfLogger;

  private readonly persistence: Pick<
    KeyringServiceOptions,
    | 'allowVaultMaintenance'
    | 'readVaultPersistenceSource'
    | 'getResumableVaultUpgrade'
    | 'onPersistVaultUpgrade'
    | 'onPersistWalletMutation'
    | 'confirmVaultBackup'
    | 'assertPersistenceWritable'
    | 'isBuiltInPassword'
  >;

  private unlockSessionId = 0;
  private mutationId = 0;
  private pendingWalletWrites = 0;
  private walletWriteQueue = Promise.resolve();
  private upgradeAttempted = false;
  private pendingPublicMetadataBackfill?: WalletOperation;
  private readonly serializedKeyringExtensions = new WeakMap<
    KeyringInstance,
    Record<string, unknown>
  >();

  private trustedVaultKeyWrite: Promise<void> = Promise.resolve();
  private pendingKeyringRuntimeRestore: DeferredKeyringRuntimeRestore | null =
    null;
  private keyringRuntimeRestorePromise: Promise<any[]> | null = null;
  private keyringRuntimeRestoreId = 0;
  constructor(
    options?: KeyringServiceOptions & {
      contactService?: ContactBookService;
    },
  ) {
    super();

    const {
      encryptor: inputEncryptor = nodeEncryptor,
      keyringClasses = keyringSdks,
      onSetAddressAlias,
      onSetAddressAliases,
      onCreateKeyring,
      perfLogger,
      contactService,
      ...persistence
    } = options || {};

    this.contactService = contactService;

    this.encryptor = inputEncryptor;
    this.keyringClasses = Object.values(keyringClasses);
    this.memStore = new ObservableStore({
      isUnlocked: false,
      keyringRuntimeReady: false,
      keyringRuntimeRestoring: false,
      keyringRuntimeRestoreError: null,
      keyringTypes: this.keyringClasses.map(krt => krt.type),
      keyrings: [],
      preMnemonics: '',
    });
    this.onSetAddressAlias = onSetAddressAlias;
    this.onSetAddressAliases = onSetAddressAliases;
    this.onCreateKeyring = onCreateKeyring;
    this.perfLogger = perfLogger;
    this.persistence = persistence;

    this.keyrings = [];
  }

  private traceKeyringPerf(event: string, data: Record<string, unknown> = {}) {
    this.perfLogger?.instant?.(event, data);
  }

  private updateKeyringRuntimeState(
    state: Partial<
      Pick<
        MemStoreState,
        | 'keyringRuntimeReady'
        | 'keyringRuntimeRestoring'
        | 'keyringRuntimeRestoreError'
      >
    >,
  ) {
    this.memStore.updateState(state);
  }

  private resetKeyringRuntimeState() {
    this.keyringRuntimeRestoreId += 1;
    this.pendingKeyringRuntimeRestore = null;
    this.keyringRuntimeRestorePromise = null;
    this.pendingPublicMetadataBackfill = undefined;
    this.updateKeyringRuntimeState({
      keyringRuntimeReady: false,
      keyringRuntimeRestoring: false,
      keyringRuntimeRestoreError: null,
    });
  }

  private markKeyringRuntimeReady() {
    this.pendingKeyringRuntimeRestore = null;
    this.keyringRuntimeRestorePromise = null;
    this.updateKeyringRuntimeState({
      keyringRuntimeReady: true,
      keyringRuntimeRestoring: false,
      keyringRuntimeRestoreError: null,
    });
  }
  loadStore(initState: Partial<KeyringState>) {
    this.unlockSessionId += 1;
    if (this.store) {
      this.setRuntimePassword(null);
      this.keyrings = [];
      this.resetKeyringRuntimeState();
      this.memStore.updateState({
        isUnlocked: false,
        keyrings: [],
        preMnemonics: '',
      });
    }
    this.store = new ObservableStore({
      ...initState,
      booted: initState.booted || undefined,
      vault: initState.vault || undefined,
      unencryptedKeyringData: initState.unencryptedKeyringData || undefined,
      publicAccountSnapshot: this.normalizePublicAccountSnapshot(
        initState.publicAccountSnapshot,
      ),
      hasEncryptedKeyringData: initState.hasEncryptedKeyringData || false,
      passwordState: normalizeKeyringPasswordState(initState.passwordState),
    });
  }

  assertPersistenceWritable() {
    try {
      this.persistence.assertPersistenceWritable?.(this.store.getState());
    } catch {
      throw new KeyringPersistenceError();
    }
  }

  async prepareKeyringMutation() {
    this.beginKeyringMutation();
    if (this.passwordRequiresVaultVerification) {
      await this.verifyCachedUnlockPasswordForWrite();
    }
  }

  private setRuntimePassword(
    password: string | null,
    fromCachedUnlock = false,
  ) {
    this.#password = password;
    this.passwordRequiresVaultVerification = fromCachedUnlock;
  }

  private async verifyCachedUnlockPasswordForWrite() {
    if (!this.passwordRequiresVaultVerification) {
      return;
    }
    const operation = this.captureWalletOperation();
    const { vault } = operation.state;
    const password = this.#password;
    if (!vault || !password) {
      throw new KeyringPersistenceError();
    }
    // Cached-key unlock remains derivation-free; only an operation that will
    // save wallet data proves that the supplied password opens this vault.
    try {
      const detail = await this.encryptor.decryptWithDetail(password, vault);
      if (!Array.isArray(detail.vault)) {
        throw new KeyringPersistenceError();
      }
    } catch {
      throw new KeyringPersistenceError();
    }
    this.assertWalletWriteCurrent(operation);
    if (this.store.getState().vault !== vault || this.#password !== password) {
      throw new KeyringPersistenceError();
    }
    this.passwordRequiresVaultVerification = false;
  }

  private captureWalletOperation(): WalletOperation {
    return {
      store: this.store,
      state: this.store.getState(),
      unlockSessionId: this.unlockSessionId,
      mutationId: this.mutationId,
    };
  }

  private isCurrentWalletOperation(operation: WalletOperation) {
    return (
      this.isCurrentWalletSession(operation) &&
      this.store.getState() === operation.state &&
      this.mutationId === operation.mutationId
    );
  }

  private isCurrentWalletSession(operation: WalletOperation) {
    return (
      this.store === operation.store &&
      this.unlockSessionId === operation.unlockSessionId
    );
  }

  private canMaintainVault(operation: WalletOperation) {
    return (
      this.isCurrentWalletOperation(operation) &&
      this.isUnlocked() &&
      this.pendingWalletWrites === 0
    );
  }

  private beginKeyringMutation() {
    this.assertPersistenceWritable();
    this.mutationId += 1;
  }

  private async writeWallet<T>(write: () => Promise<T>): Promise<T> {
    this.beginKeyringMutation();
    const operation = this.captureWalletOperation();
    this.pendingWalletWrites += 1;
    const queued = this.walletWriteQueue.then(() => {
      this.assertWalletWriteCurrent(operation);
      return write();
    });
    this.walletWriteQueue = queued.then(
      () => undefined,
      () => undefined,
    );
    try {
      return await queued;
    } finally {
      this.pendingWalletWrites -= 1;
    }
  }

  private assertWalletWriteCurrent(operation: WalletOperation) {
    if (!this.isCurrentWalletSession(operation)) {
      throw new KeyringPersistenceError();
    }
    this.assertPersistenceWritable();
  }

  private publishWalletMutation(
    operation: WalletOperation,
    state: KeyringState,
  ) {
    this.assertWalletWriteCurrent(operation);
    const persist = this.persistence.onPersistWalletMutation;
    if (persist) {
      try {
        if (persist(state) !== true) {
          throw new KeyringPersistenceError();
        }
      } catch {
        throw new KeyringPersistenceError();
      }
    }
    operation.store.putState(state);
  }
  private encryptKeyringState(
    password: string,
    object: unknown,
    currentEncryptedString?: string,
  ) {
    return this.encryptor.encryptKeyringState
      ? this.encryptor.encryptKeyringState(
          password,
          object,
          currentEncryptedString,
        )
      : this.encryptor.encrypt(password, object);
  }
  private async _setupBoot(
    password: string,
    passwordState?: KeyringPasswordState,
  ) {
    this.unlockSessionId += 1;
    const operation = this.captureWalletOperation();
    const { vault, booted } = operation.state;
    const initializesWallet =
      !vault &&
      !booted &&
      !operation.state.unencryptedKeyringData?.length &&
      !operation.state.publicAccountSnapshot?.accounts.length;
    const previousState = initializesWallet
      ? this.persistence.readVaultPersistenceSource?.(operation.state)
      : undefined;
    const encryptBooted = await this.encryptKeyringState(
      password,
      'true',
      booted || vault,
    );
    this.assertWalletWriteCurrent(operation);
    const nextState = {
      ...operation.state,
      booted: encryptBooted,
      ...(passwordState ? { passwordState } : null),
    };
    if (initializesWallet) {
      this.publishReplacement(
        operation,
        {
          booted: encryptBooted,
          hasEncryptedKeyringData: false,
          passwordState,
          // An explicit clear already persisted empty wallet metadata. Keep it
          // when startup creates the built-in boot marker for that wallet.
          unencryptedKeyringData: operation.state.unencryptedKeyringData,
          publicAccountSnapshot: operation.state.publicAccountSnapshot,
        },
        previousState,
      );
    } else {
      this.publishWalletMutation(operation, nextState);
    }
    this.setRuntimePassword(password);
  }
  async boot(password: string, options: KeyringPasswordUpdateOptions = {}) {
    await this.writeWallet(async () => {
      await this._setupBoot(password, options.passwordState);
      this.memStore.updateState({
        isUnlocked: true,
        keyringRuntimeReady: true,
        keyringRuntimeRestoring: false,
        keyringRuntimeRestoreError: null,
      });
    });
  }
  // TODO: add strict check for newPassword in logic layer too.
  async updatePassword(
    oldPassword: string,
    newPassword: string,
    options: KeyringPasswordUpdateOptions = {},
  ) {
    await this.writeWallet(async () => {
      const previous = this.captureWalletOperation();
      await this.verifyBooted(oldPassword, previous.state.booted);
      this.assertWalletWriteCurrent(previous);
      this.unlockSessionId += 1;
      const operation = this.captureWalletOperation();
      const wasUnlocked = this.isUnlocked();

      this.emit('beforeUpdatePassword', {
        keyringState: operation.state,
      });

      try {
        const restoredVaultIntoRuntime =
          await this.ensureVaultLoadedForPasswordUpdate(oldPassword);
        await this.persistPasswordAndAllKeyrings(
          operation,
          newPassword,
          options.passwordState,
        );
        if (wasUnlocked && restoredVaultIntoRuntime) {
          await this._updateMemStoreKeyrings(() =>
            this.isCurrentWalletSession(operation),
          );
        }
      } finally {
        if (!wasUnlocked && this.isCurrentWalletSession(operation)) {
          await this.restoreLockedRuntimeAfterPasswordUpdate();
        }
      }
    });
  }
  // #filterAllKeyringsNeedPassword() {
  //   return this.keyrings.filter(
  //     keyring =>
  //       ![
  //         KEYRING_TYPE.WatchAddressKeyring,
  //         KEYRING_TYPE.WalletConnectKeyring,
  //         // some hardware keyrings which will create keyrings right away on bootstrap
  //         KEYRING_TYPE.OneKeyKeyring,
  //         KEYRING_TYPE.LedgerKeyring,
  //       ].includes(keyring.type as any),
  //   );
  // }
  private getPublicAccountSnapshotAccountCount() {
    const snapshot = this.getPublicAccountSnapshotFromStore();
    return this.isPublicAccountSnapshotValid(snapshot)
      ? snapshot?.accounts.length ?? 0
      : 0;
  }
  async getCountOfAccountsInKeyring() {
    const snapshotAccountCount = this.getPublicAccountSnapshotAccountCount();
    if (snapshotAccountCount > 0) {
      return snapshotAccountCount;
    }

    const accounts = await this.getAllTypedVisibleAccounts();
    return accounts.length;
  }
  /**
   * @description on no keyrings stored, force reset password
   * @param newPassword
   */
  async resetPassword(
    newPassword: string,
    options: KeyringPasswordUpdateOptions = {},
  ) {
    await this.writeWallet(async () => {
      const previous = this.captureWalletOperation();
      if (
        previous.state.vault &&
        !this.isKeyringRuntimeReady() &&
        !this.hasPersistedPublicAccountSnapshot()
      ) {
        throw new KeyringPersistenceError();
      }
      if (await this.getCountOfAccountsInKeyring()) {
        throw new Error(
          "You're trying to overwrite password on existing keyrings.",
        );
      }
      this.assertWalletWriteCurrent(previous);
      await this.replaceWalletWithEmptyState(
        newPassword,
        options.passwordState,
      );
    });
  }
  async dangerouslyResetPasswordAndKeyrings(
    oldPassword: string,
    newPassword?: string,
    options: KeyringPasswordUpdateOptions = {},
  ) {
    await this.writeWallet(async () => {
      const previous = this.captureWalletOperation();
      await this.verifyBooted(oldPassword, previous.state.booted);
      this.assertWalletWriteCurrent(previous);
      await this.replaceWalletWithEmptyState(
        newPassword,
        options.passwordState,
      );
    });
  }

  private async replaceWalletWithEmptyState(
    newPassword?: string,
    passwordState?: KeyringPasswordState,
  ) {
    this.unlockSessionId += 1;
    const operation = this.captureWalletOperation();
    const previousState = this.persistence.readVaultPersistenceSource?.(
      operation.state,
    );
    const nextState: KeyringState = {
      hasEncryptedKeyringData: false,
      unencryptedKeyringData: [],
      publicAccountSnapshot: {
        version: PUBLIC_ACCOUNT_SNAPSHOT_VERSION,
        updatedAt: nowMs(),
        accounts: [],
      },
    };
    if (newPassword) {
      const [booted, vault] = await Promise.all([
        this.encryptKeyringState(newPassword, 'true'),
        this.encryptKeyringState(newPassword, []),
      ]);
      nextState.booted = booted;
      nextState.vault = vault;
      nextState.passwordState = passwordState;
    }
    await this.trustedVaultKeyWrite;
    this.publishReplacement(operation, nextState, previousState);
    this.keyrings = [];
    this.setRuntimePassword(newPassword ?? null);
    this.resetKeyringRuntimeState();
    if (newPassword && this.isUnlocked()) {
      this.markKeyringRuntimeReady();
    }
    this.memStore.updateState({
      keyrings: [],
      ...(!newPassword ? { isUnlocked: false, preMnemonics: '' } : null),
    });
  }

  private publishReplacement(
    operation: WalletOperation,
    state: KeyringState,
    previousState: string | undefined,
  ) {
    this.assertWalletWriteCurrent(operation);
    if (previousState !== undefined) {
      if (
        this.persistVerifiedState(operation, state, {
          previousState,
          reason: 'wallet-replacement',
        }) !== 'committed'
      ) {
        throw new KeyringPersistenceError();
      }
    } else if (
      this.persistence.readVaultPersistenceSource &&
      (operation.state.booted ||
        operation.state.vault ||
        operation.state.kdfBackupId)
    ) {
      throw new KeyringPersistenceError();
    } else {
      this.publishWalletMutation(operation, state);
    }
  }
  getPasswordState() {
    return this.store.getState().passwordState;
  }
  setPasswordState(passwordState: KeyringPasswordState) {
    this.beginKeyringMutation();
    const operation = this.captureWalletOperation();
    this.publishWalletMutation(operation, {
      ...operation.state,
      passwordState,
    });
  }
  completeAuthTransition(transition: KeyringAuthTransition) {
    const current = this.getPasswordState();
    if (!current || current.pendingAuthTransition !== transition) {
      return false;
    }

    this.beginKeyringMutation();
    const operation = this.captureWalletOperation();
    this.publishWalletMutation(operation, {
      ...operation.state,
      passwordState: {
        ...current,
        pendingAuthTransition: undefined,
      },
    });
    return true;
  }
  isBooted() {
    return Boolean(this.store.getState().booted);
  }
  isUnlocked() {
    return this.memStore.getState().isUnlocked;
  }
  isKeyringRuntimeReady() {
    return this.memStore.getState().keyringRuntimeReady;
  }
  isKeyringRuntimeRestoring() {
    return this.memStore.getState().keyringRuntimeRestoring;
  }
  private hasRuntimeKeyringForType(type: string | KeyringTypeName) {
    return this.keyrings.some(keyring => keyring.type === type);
  }
  private hasPendingRuntimeKeyringDataForType(type: string | KeyringTypeName) {
    const pending = this.pendingKeyringRuntimeRestore;
    if (pending) {
      return [
        ...pending.keyringsToRestore,
        ...pending.unencryptedKeyringData,
      ].some(serialized => serialized.type === type);
    }

    return Boolean(
      this.store
        .getState()
        .unencryptedKeyringData?.some(serialized => serialized.type === type),
    );
  }
  private shouldWaitForKeyringRuntime(type?: string | KeyringTypeName) {
    if (!this.isUnlocked() || this.isKeyringRuntimeReady()) {
      return false;
    }

    if (type) {
      return (
        isSensitiveKeyringType(type) ||
        (!this.hasRuntimeKeyringForType(type) &&
          this.hasPendingRuntimeKeyringDataForType(type))
      );
    }

    return true;
  }
  private async ensureKeyringRuntimeReadyForType(
    reason: string,
    type?: string | KeyringTypeName,
  ) {
    if (this.shouldWaitForKeyringRuntime(type)) {
      await this.ensureKeyringRuntimeReady(reason);
    }
  }
  hasVault() {
    return Boolean(this.store.getState().vault);
  }
  fullUpdate(): MemStoreState {
    this.emit('update', this.memStore.getState());
    return this.memStore.getState();
  }
  /**
   * Import Keychain using Private key
   *
   * @fires KeyringController#unlock
   * @param privateKey - The privateKey to generate address
   * @returns A Promise that resolves to the state.
   */
  async importPrivateKey(privateKey: string): Promise<any> {
    await this.prepareKeyringMutation();
    const operation = this.captureWalletOperation();
    const keyring = await this.addNewKeyring(KEYRING_TYPE.SimpleKeyring, [
      privateKey,
    ]);
    const [address] = await keyring.getAccounts();
    await this.onSetAddressAlias?.(
      keyring,
      { address, type: keyring.type, brandName: keyring.type },
      this.contactService,
    );
    this.assertWalletWriteCurrent(operation);
    this._setUnlocked({ scene: 'finish:importPrivateKey' });
    this.fullUpdate();
    return keyring;
  }
  /**
   * @param keyringInst
   * @param type
   * @description create keyring instance is type of KeyringTypes
   */
  isKeyringTypeOf(keyringInst: KeyringClassType, type: KeyringTypeName) {
    return type === keyringInst.type;
  }
  /**
   * @param type
   * @description get initialized keyrings in service
   */
  getKeyringByType<T extends KeyringClassType>(type: KeyringTypeName) {
    // eslint-disable-next-line @typescript-eslint/no-shadow
    const keyring = this.keyrings.find(keyring => keyring.type === type);

    return keyring as T | undefined;
  }
  /**
   * Add New Keyring
   *
   * Adds a new Keyring of the given `type` to the vault
   * and the current decrypted Keyrings array.
   *
   * All Keyring classes implement a unique `type` string,
   * and this is used to retrieve them from the keyringTypes array.
   *
   * @param type
   * @param opts
   * @deprecated use addKeyring as possible, it's only meanful for `Private Key & HD Keyring`
   */
  async addNewKeyring(type: KeyringTypeName, opts?: any): Promise<any> {
    const Keyring = this.getKeyringClassForType(type);
    const keyring =
      type === KEYRING_TYPE.SimpleKeyring ? new Keyring() : new Keyring(opts);
    if (type === KEYRING_TYPE.SimpleKeyring) {
      // Its constructor does not await deserialize, so import failures must be
      // observed before the instance can enter the runtime or vault.
      await keyring.deserialize(opts);
      if (Array.isArray(opts) && opts.length > 0) {
        const accounts = await keyring.getAccounts();
        if (
          accounts.length === 0 ||
          accounts.some(
            address =>
              typeof address !== 'string' || !ethUtil.isValidAddress(address),
          )
        ) {
          throw new Error('Failed to derive a valid address from private key');
        }
      }
    }
    // this._updateIndexIfHdKeyring(keyring);
    return this.addKeyring(keyring);
  }
  // private _updateIndexIfHdKeyring(keyring: KeyringInstance) {
  //   if (keyring.type !== KEYRING_TYPE.HdKeyring) {
  //     return;
  //   }
  //   if (this.keyrings.find((item) => item === keyring)) {
  //     return;
  //   }
  //   const keryings = this.keyrings.filter(
  //     (item) => item.type === KEYRING_TYPE.HdKeyring
  //   );
  //   keyring.index =
  //     Math.max(...keryings.map((item) => item.index), keryings.length - 1) + 1;
  // }
  /**
   * Set Locked
   * This method deallocates all secrets, and effectively locks MetaMask.
   *
   * @fires KeyringController#lock
   * @returns A Promise that resolves to the state.
   */
  async setLocked(): Promise<MemStoreState> {
    // Stop in-flight OneKey unlock/signing before the instances are dropped.
    // The version bump is synchronous; the BLE cancel is awaited with restore.
    const oneKeyCleanUps: Promise<unknown>[] = [];
    for (const keyring of this.keyrings) {
      if (keyring?.type !== KEYRING_TYPE.OneKeyKeyring) {
        continue;
      }
      try {
        oneKeyCleanUps.push(
          Promise.resolve(keyring.cancelPendingWork?.()).catch(error => {
            log.error('OneKey cancel on lock failed', error);
          }),
          Promise.resolve(keyring.cleanUp?.()).catch(error => {
            log.error('OneKey cleanUp on lock failed', error);
          }),
        );
      } catch (error) {
        log.error('OneKey cleanUp on lock failed', error);
      }
    }
    // set locked
    this.unlockSessionId += 1;
    const lockSessionId = this.unlockSessionId;
    this.setRuntimePassword(null);
    this.resetKeyringRuntimeState();
    this.memStore.updateState({ isUnlocked: false });
    // remove keyrings
    this.keyrings = [];
    await Promise.all([this.restoreUnencryptedKeyrings(), ...oneKeyCleanUps]);
    if (this.unlockSessionId !== lockSessionId) {
      return this.memStore.getState();
    }
    this.emit('lock');
    return this.fullUpdate();
  }
  /**
   * Unlock Keyrings
   *
   * Unlocks the keyrings.
   *
   * @fires KeyringController#unlock
   */
  private _setUnlocked(options: {
    scene:
      | 'unlock'
      | 'finish:importPrivateKey'
      | 'finish:createKeyringWithMnemonics';
  }): void {
    this.memStore.updateState({ isUnlocked: true });
    this.emit('unlock', { scene: options.scene });
  }
  _isSubmittingPassword = false;
  isUnlockInProgress() {
    return this._isSubmittingPassword;
  }
  /**
   * Submit Password
   *
   * Attempts to decrypt the current vault and load its keyrings
   * into memory.
   *
   * Temporarily also migrates any old-style vaults first, as well.
   * (Pre MetaMask 3.0.0)
   *
   * @fires KeyringController#unlock
   * @param password - The keyring controller password.
   * @returns A Promise that resolves to the state.
   */
  async submitPassword(
    password: string,
    options: SubmitPasswordOptions = {},
  ): Promise<MemStoreState> {
    if (this._isSubmittingPassword) {
      this.traceKeyringPerf('submit_password.already_submitting');
      return this.memStore.getState();
    }

    const startedAt = nowMs();
    const encryptedVault = this.store.getState().vault;
    const hasVault = Boolean(encryptedVault);
    const trustedPassword = Boolean(options.trustedPassword);
    const shouldVerifyBeforeUnlock =
      !hasVault || (!trustedPassword && !options.trustedVaultKeyString);
    const skipVaultMaintenance =
      this.isUnlocked() || options.skipVaultMaintenance;

    this.traceKeyringPerf('submit_password.start', {
      hasVault,
      trustedPassword,
      hasTrustedVaultKeyString:
        typeof options.trustedVaultKeyString === 'string',
      deferMemStoreKeyringsUpdate: Boolean(options.deferMemStoreKeyringsUpdate),
      deferKeyringRuntimeRestore: Boolean(options.deferKeyringRuntimeRestore),
      shouldVerifyBeforeUnlock,
    });

    try {
      this._isSubmittingPassword = true;
      this.unlockSessionId += 1;
      const operation = this.captureWalletOperation();
      let bootedProof: PasswordProof | undefined;
      let vaultProof: PasswordProof | undefined;
      if (shouldVerifyBeforeUnlock) {
        this.traceKeyringPerf('submit_password.verify_password_start', {
          elapsedMs: nowMs() - startedAt,
        });
        bootedProof = await this.verifyBooted(password, operation.state.booted);
        this.traceKeyringPerf('submit_password.verify_password_end', {
          elapsedMs: nowMs() - startedAt,
        });
      }
      if (!this.isCurrentWalletOperation(operation)) {
        throw walletLockedError('submit_password_stale');
      }
      if (hasVault) {
        this.traceKeyringPerf('submit_password.unlock_keyrings_start', {
          elapsedMs: nowMs() - startedAt,
        });
        await this.restoreVaultKeyrings(
          password,
          {
            trustedVaultKeyString: options.trustedVaultKeyString,
            deferMemStoreKeyringsUpdate: options.deferMemStoreKeyringsUpdate,
            deferKeyringRuntimeRestore: options.deferKeyringRuntimeRestore,
          },
          proof => {
            vaultProof = proof;
          },
          () => this.isCurrentWalletOperation(operation),
        );
        this.traceKeyringPerf('submit_password.unlock_keyrings_end', {
          elapsedMs: nowMs() - startedAt,
          keyringCount: this.keyrings.length,
        });
      }
      if (!this.isCurrentWalletOperation(operation)) {
        throw walletLockedError('submit_password_stale');
      }
      this.setRuntimePassword(password, hasVault && !vaultProof);
      this.traceKeyringPerf('submit_password.set_unlocked_start', {
        elapsedMs: nowMs() - startedAt,
      });
      this._setUnlocked({ scene: 'unlock' });
      this.traceKeyringPerf('submit_password.set_unlocked_end', {
        elapsedMs: nowMs() - startedAt,
      });

      const passwordVerified = hasVault ? !!vaultProof : !!bootedProof;
      const exportedKeyString = vaultProof?.detail.exportedKeyString;
      let vaultKeyCandidate =
        exportedKeyString && vaultProof
          ? { exportedKeyString, vault: vaultProof.ciphertext }
          : undefined;
      if (passwordVerified && !skipVaultMaintenance) {
        vaultKeyCandidate = await this.maintainVaultAfterUnlock(
          password,
          operation,
          { vaultProof, bootedProof },
          options.passwordFromSystemAuth || trustedPassword
            ? 'trusted-password'
            : 'password',
          vaultKeyCandidate,
        );
      }
      if (vaultKeyCandidate && options.onTrustedVaultKeyString) {
        this.queueTrustedVaultKeyWrite(
          vaultKeyCandidate,
          operation.unlockSessionId,
          options.onTrustedVaultKeyString,
        );
      }

      this.traceKeyringPerf('submit_password.full_update_start', {
        elapsedMs: nowMs() - startedAt,
      });
      const state = this.fullUpdate();
      this.traceKeyringPerf('submit_password.full_update_end', {
        elapsedMs: nowMs() - startedAt,
      });
      this.traceKeyringPerf('submit_password.end', {
        elapsedMs: nowMs() - startedAt,
        keyringCount: this.keyrings.length,
      });
      return state;
    } catch (error) {
      this.traceKeyringPerf('submit_password.error', {
        elapsedMs: nowMs() - startedAt,
        category: 'authentication-or-runtime-restore',
      });
      throw error;
    } finally {
      this._isSubmittingPassword = false;
    }
  }

  private queueTrustedVaultKeyWrite(
    candidate: VaultKeyCandidate,
    unlockSessionId: number,
    writeKey: NonNullable<SubmitPasswordOptions['onTrustedVaultKeyString']>,
  ) {
    // A previous unlock's native keychain write may still be in flight. Queue
    // the new key behind it so an old write cannot win by finishing last.
    this.trustedVaultKeyWrite = this.trustedVaultKeyWrite
      .then(async () => {
        if (
          this.unlockSessionId !== unlockSessionId ||
          !this.isUnlocked() ||
          this.store.getState().vault !== candidate.vault
        ) {
          return;
        }
        await writeKey(candidate.exportedKeyString);
      })
      .catch(() => {
        // Cached keys are optional; password unlock remains authoritative.
      });
  }

  private async maintainVaultAfterUnlock(
    password: string,
    operation: WalletOperation,
    proofs: { vaultProof?: PasswordProof; bootedProof?: PasswordProof },
    credentialSource: NonNullable<
      KeyringMaintenanceContext['credentialSource']
    >,
    cacheKey?: VaultKeyCandidate,
  ): Promise<VaultKeyCandidate | undefined> {
    const startedAt = nowMs();
    const { allowVaultMaintenance, readVaultPersistenceSource } =
      this.persistence;
    if (
      !allowVaultMaintenance ||
      !readVaultPersistenceSource ||
      !this.canMaintainVault(operation)
    ) {
      return cacheKey;
    }

    try {
      const previousState = readVaultPersistenceSource(operation.state);
      if (previousState === undefined) {
        return cacheKey;
      }
      const upgraded = await this.upgradeVaultAfterUnlock(
        password,
        operation,
        previousState,
        proofs,
        credentialSource,
      );
      this.traceKeyringPerf('vault_maintenance.upgrade', {
        outcome: upgraded.status,
        elapsedMs: nowMs() - startedAt,
      });
      if (upgraded.status !== 'committed' && upgraded.status !== 'not-needed') {
        return undefined;
      }

      if (upgraded.status === 'committed') {
        cacheKey = upgraded.key;
      } else {
        if (!this.canMaintainVault(operation)) {
          return undefined;
        }
        if (operation.state.kdfBackupId) {
          this.persistence.confirmVaultBackup?.(previousState);
        }
        const normalized = this.normalizeVaultMetadataAfterUnlock(
          operation,
          previousState,
          proofs,
        );
        if (normalized === 'unknown' || normalized === 'not-committed') {
          return undefined;
        }
        if (normalized === 'committed' && cacheKey) {
          cacheKey = {
            ...cacheKey,
            vault: this.store.getState().vault || cacheKey.vault,
          };
        }
      }

      if (
        !this.isCurrentWalletSession(operation) ||
        this.mutationId !== operation.mutationId
      ) {
        return undefined;
      }
      const backfill = await this.schedulePublicMetadataBackfill(
        this.captureWalletOperation(),
      );
      return backfill === 'unknown' ? undefined : cacheKey;
    } catch {
      this.traceKeyringPerf('vault_maintenance.error', {
        category: 'preparation-or-storage',
        elapsedMs: nowMs() - startedAt,
      });
      return undefined;
    }
  }

  private async upgradeVaultAfterUnlock(
    password: string,
    operation: WalletOperation,
    previousState: string,
    proofs: { vaultProof?: PasswordProof; bootedProof?: PasswordProof },
    credentialSource: NonNullable<
      KeyringMaintenanceContext['credentialSource']
    >,
  ): Promise<VaultUpgradeResult> {
    if (operation.state.passwordState?.origin === 'auto-generated') {
      return { status: 'not-needed' };
    }

    const { vault, booted } = operation.state;
    const isCurrentKdf = this.encryptor.isVaultUpdated?.bind(this.encryptor);
    const encryptWithDetail = this.encryptor.encryptWithDetail?.bind(
      this.encryptor,
    );
    if (!isCurrentKdf || !encryptWithDetail) {
      return { status: 'deferred' };
    }
    const upgradeVault = !!vault && !isCurrentKdf(vault);
    const upgradeBooted = !!booted && !isCurrentKdf(booted);
    if (!upgradeVault && !upgradeBooted) {
      return { status: 'not-needed' };
    }
    if (this.upgradeAttempted || !this.canMaintainVault(operation)) {
      return { status: 'deferred' };
    }
    this.upgradeAttempted = true;

    const { vaultProof, bootedProof } = proofs;
    if (vault && vaultProof?.ciphertext !== vault) {
      return { status: 'deferred' };
    }
    // Verify booted even when only the vault needs upgrading. A malformed or
    // inconsistent boot marker must never be copied into a verified candidate.
    if (booted && bootedProof?.ciphertext !== booted) {
      await this.verifyBooted(password, booted);
    }
    // Keyring deserializers may mutate their input. Read an independent
    // payload directly from the verified ciphertext for the exact roundtrip.
    const original = vault
      ? await this.encryptor.decryptWithDetail(password, vault)
      : undefined;
    const originalVault = JSON.stringify(original?.vault);
    const resumed = this.persistence.getResumableVaultUpgrade?.(previousState);
    if (
      resumed &&
      ((!upgradeVault && resumed.vault !== vault) ||
        (!upgradeBooted && resumed.booted !== booted))
    ) {
      return { status: 'not-committed' };
    }
    const [encrypted, nextBooted] = await Promise.all([
      upgradeVault
        ? resumed?.vault
          ? { vault: resumed.vault, exportedKeyString: undefined }
          : encryptWithDetail(password, original?.vault)
        : { vault, exportedKeyString: original?.exportedKeyString },
      upgradeBooted
        ? resumed?.booted ?? this.encryptor.encrypt(password, 'true')
        : booted,
    ]);

    let exportedKeyString = encrypted.exportedKeyString;
    if (encrypted.vault) {
      if (upgradeVault) {
        const verified = await this.encryptor.decryptWithDetail(
          password,
          encrypted.vault,
        );
        if (JSON.stringify(verified.vault) !== originalVault) {
          throw new Error('Vault upgrade password verification failed');
        }
        exportedKeyString ??= verified.exportedKeyString;
      }
      if (!exportedKeyString || !isCurrentKdf(encrypted.vault)) {
        throw new Error('Vault upgrade key verification failed');
      }
      const cachedVault = await this.encryptor.decryptWithExportedKey(
        encrypted.vault,
        exportedKeyString,
      );
      if (JSON.stringify(cachedVault) !== originalVault) {
        throw new Error('Vault upgrade cached key verification failed');
      }
    }
    if (nextBooted) {
      if (
        !isCurrentKdf(nextBooted) ||
        (upgradeBooted &&
          (await this.encryptor.decrypt(password, nextBooted)) !== 'true')
      ) {
        throw new Error('Vault upgrade boot marker verification failed');
      }
    }

    const result = this.persistVerifiedState(
      operation,
      { ...operation.state, vault: encrypted.vault, booted: nextBooted },
      {
        previousState,
        reason: 'kdf-upgrade',
        credentialSource,
        passwordOrigin: this.persistence.isBuiltInPassword?.(password)
          ? 'built-in'
          : undefined,
      },
    );
    if (result !== 'committed') {
      return { status: result };
    }
    return {
      status: 'committed',
      key:
        encrypted.vault && exportedKeyString
          ? { vault: encrypted.vault, exportedKeyString }
          : undefined,
    };
  }

  private normalizeVaultMetadataAfterUnlock(
    operation: WalletOperation,
    previousState: string,
    {
      vaultProof,
      bootedProof,
    }: { vaultProof?: PasswordProof; bootedProof?: PasswordProof },
  ) {
    const { vault, booted } = operation.state;
    const nextVault =
      vault && vaultProof?.ciphertext === vault
        ? this.encryptor.normalizeKdfMetadata?.(
            vault,
            vaultProof.detail.kdfVersion,
          )
        : null;
    const nextBooted =
      booted && bootedProof?.ciphertext === booted
        ? this.encryptor.normalizeKdfMetadata?.(
            booted,
            bootedProof.detail.kdfVersion,
          )
        : null;
    if (!nextVault && !nextBooted) {
      return 'not-needed';
    }
    return this.persistVerifiedState(
      operation,
      {
        ...operation.state,
        ...(nextVault ? { vault: nextVault } : null),
        ...(nextBooted ? { booted: nextBooted } : null),
      },
      { previousState, reason: 'metadata-normalization' },
    );
  }

  private persistVerifiedState(
    operation: WalletOperation,
    nextState: KeyringState,
    context: Omit<KeyringMaintenanceContext, 'canCommit'>,
  ) {
    const canCommit = () =>
      context.reason === 'wallet-replacement'
        ? this.isCurrentWalletOperation(operation)
        : this.canMaintainVault(operation);
    if (!canCommit()) {
      return 'not-committed';
    }
    const persisted = this.persistence.onPersistVaultUpgrade?.(nextState, {
      ...context,
      canCommit,
    });
    if (persisted?.status !== 'committed') {
      return persisted?.status ?? 'not-committed';
    }
    if (!canCommit()) {
      return 'unknown';
    }
    operation.store.putState(persisted.state);
    return 'committed';
  }

  private async verifyBooted(
    password: string,
    ciphertext = this.store.getState().booted,
  ): Promise<PasswordProof> {
    if (!ciphertext) {
      throw new Error('Cannot unlock without a previous vault');
    }
    const detail = await this.encryptor.decryptWithDetail(password, ciphertext);
    if (detail.vault !== 'true') {
      throw new Error('Invalid booted payload');
    }
    return { ciphertext, detail };
  }

  async verifyPassword(password: string): Promise<void> {
    await this.verifyBooted(password);
  }
  /**
   * Remove Empty Keyrings
   *
   * Loops through the keyrings and removes the ones with empty accounts
   * (usually after removing the last / only account) from a keyring
   */
  async removeEmptyKeyrings() {
    this.beginKeyringMutation();
    if (this.shouldWaitForKeyringRuntime()) {
      await this.ensureKeyringRuntimeReady('remove_empty_keyrings');
    }
    const validKeyrings: KeyringInstance[] = [];

    // Since getAccounts returns a Promise
    // We need to wait to hear back form each keyring
    // in order to decide which ones are now valid (accounts.length > 0)

    await Promise.all(
      this.keyrings.map(async keyring => {
        const accounts = await keyring.getAccounts();
        if (accounts.length > 0) {
          validKeyrings.push(keyring);
        }
      }),
    );
    this.keyrings = validKeyrings;
  }
  /**
   * Checks for duplicate keypairs, using the the first account in the given
   * array. Rejects if a duplicate is found.
   *
   * Only supports 'Simple Key Pair'.
   * @param type
   * @param newAccountArray
   */
  async checkForDuplicate(
    type: string,
    newAccountArray: string[],
  ): Promise<string[]> {
    await this.ensureKeyringRuntimeReadyForType('check_for_duplicate', type);
    const keyrings = this.getKeyringsByType(type);
    const _accounts = await Promise.all(
      keyrings.map(keyring => keyring.getAccounts()),
    );

    const accounts: string[] = _accounts
      .reduce((m, n) => m.concat(n), [] as string[])
      .map(address => normalizeAddress(address).toLowerCase());

    const isIncluded = newAccountArray.find(account => {
      return accounts.find(
        key =>
          key === account.toLowerCase() ||
          key === ethUtil.stripHexPrefix(account),
      );
    });

    const error = new Error(isIncluded);
    error.name = 'DuplicateAccountError';
    return isIncluded
      ? // ? Promise.reject(new Error(i18n.t('background.error.duplicateAccount')))
        Promise.reject(error)
      : Promise.resolve(newAccountArray);
  }
  // eslint-disable-next-line jsdoc/require-returns
  /**
   * Add New Account
   *
   * Calls the `addAccounts` method on the given keyring,
   * and then saves those changes.
   * @param selectedKeyring
   * @param options.onAddedAddress
   */
  async addNewAccount(
    selectedKeyring: KeyringInstance | KeyringIntf,
  ): Promise<string[] | AccountItemWithBrandQueryResult[]> {
    await this.assertCanPersistKeyringMutation(selectedKeyring);

    let _accounts: string[] | AccountItemWithBrandQueryResult[] = [];

    return selectedKeyring
      .addAccounts(1)
      .then((): Promise<AccountItemWithBrandQueryResult[] | string[]> => {
        const func = (selectedKeyring as KeyringIntf).getAccountsWithBrand;
        if (func) return func.call(selectedKeyring);
        return selectedKeyring.getAccounts();
      })
      .then(accounts => {
        const allAccounts = accounts.map(account => ({
          address: normalizeAddress(
            typeof account === 'string' ? account : account.address,
          ),
          brandName:
            typeof account === 'string'
              ? selectedKeyring.type
              : account?.realBrandName || account.brandName,
          type: (typeof account === 'string'
            ? selectedKeyring.type
            : account?.type || account.type) as KeyringTypeName,
        }));
        _accounts = accounts;

        return Promise.all(
          allAccounts.map(async account => {
            this.emit('newAccount', account as KeyringEventAccount);
            return this.onSetAddressAlias?.(
              selectedKeyring,
              account,
              this.contactService,
            );
          }),
        );
      })
      .then(() => this.persistKeyringsForKeyring(selectedKeyring))
      .then(() => this._updateMemStoreKeyrings())
      .then(this.fullUpdate.bind(this))
      .then(() => _accounts);
  }

  async addNewWatchAccounts(
    selectedKeyring: KeyringInstance | KeyringIntf,
    addresses: string[],
  ): Promise<string[]> {
    await this.ensureKeyringRuntimeReadyForType(
      'add_new_watch_accounts',
      selectedKeyring.type,
    );
    await this.assertCanPersistKeyringMutation(selectedKeyring);

    if (
      selectedKeyring.type !== KEYRING_TYPE.WatchAddressKeyring ||
      typeof selectedKeyring.setAccountToAdd !== 'function'
    ) {
      throw new Error('addNewWatchAccounts requires a Watch Address keyring');
    }

    const existingAccounts = await selectedKeyring.getAccounts();
    const existingAddresses = new Set(
      existingAccounts.map(address => normalizeAddress(address).toLowerCase()),
    );
    const addedAddresses: string[] = [];

    try {
      for (const address of addresses) {
        const normalizedAddress = normalizeAddress(address);
        const normalizedKey = normalizedAddress.toLowerCase();
        if (existingAddresses.has(normalizedKey)) {
          continue;
        }

        selectedKeyring.setAccountToAdd(normalizedAddress);
        const added = await selectedKeyring.addAccounts(1);
        if (!added[0]) {
          throw new Error('Watch Address keyring did not add an account');
        }
        const addedAddress = normalizeAddress(added[0]);
        existingAddresses.add(addedAddress.toLowerCase());
        addedAddresses.push(addedAddress);
      }
    } catch (error) {
      await selectedKeyring.deserialize({ accounts: existingAccounts });
      throw error;
    }

    if (!addedAddresses.length) {
      return [];
    }

    const addedAccounts = addedAddresses.map(address => ({
      address,
      brandName: selectedKeyring.type,
      type: selectedKeyring.type as KeyringTypeName,
    }));

    if (this.onSetAddressAliases) {
      await this.onSetAddressAliases(
        selectedKeyring,
        addedAccounts,
        this.contactService,
      );
    } else {
      await Promise.all(
        addedAccounts.map(account =>
          this.onSetAddressAlias?.(
            selectedKeyring,
            account,
            this.contactService,
          ),
        ),
      );
    }
    await this.persistKeyringsForKeyring(selectedKeyring);
    await this._updateMemStoreKeyrings();
    this.fullUpdate();
    addedAccounts.forEach(account => {
      this.emit('newAccount', account as KeyringEventAccount);
    });

    return addedAddresses;
  }
  /**
   * Export Account
   *
   * Requests the private key from the keyring controlling
   * the specified address.
   *
   * Returns a Promise that may resolve with the private key string.
   * @param address
   */
  async exportAccount(address: string): Promise<string> {
    this.assertUnlocked();
    await this.ensureKeyringRuntimeReady('export_account');

    try {
      return this.getKeyringForAccount(address).then(keyring => {
        return keyring.exportAccount(normalizeAddress(address));
      });
    } catch (e) {
      return Promise.reject(e);
    }
  }

  //
  // SIGNING METHODS
  //
  /**
   * Persist account details after 113 recovery removed a stored passphrase.
   *
   * The write runs only while the wallet is still unlocked. Lock already
   * dropped this keyring, so persisting then would save the restored vault.
   *
   * @param keyring - The keyring that just signed.
   * @param signed - The signing promise.
   * @returns The signing result. Typed as `any` so callers keep the same
   * result type they had when the keyring method was returned directly.
   */
  private async withOneKeyPassphrasePersistence(
    keyring: any,
    signed: Promise<any>,
  ): Promise<any> {
    try {
      return await signed;
    } finally {
      if (keyring?.type === KEYRING_TYPE.OneKeyKeyring) {
        const passphraseCleared = Boolean(
          keyring?.consumePassphraseStateCleared?.(),
        );
        const deviceProtocolsChanged = Boolean(
          keyring?.consumeDeviceProtocolsChanged?.(),
        );
        if (
          (passphraseCleared || deviceProtocolsChanged) &&
          this.isUnlocked()
        ) {
          await this.persistAllKeyrings();
        }
      }
    }
  }
  /**
   * Sign Ethereum Transaction
   *
   * Signs an Ethereum transaction object.
   *
   * @param keyring
   * @param ethTx - The transaction to sign.
   * @param _fromAddress - The transaction 'from' address.
   * @param opts - Signing options.
   * @returns The signed transaction object.
   */
  signTransaction(keyring: any, ethTx: any, _fromAddress: string, opts = {}) {
    const fromAddress = normalizeAddress(_fromAddress);
    return this.withOneKeyPassphrasePersistence(
      keyring,
      keyring.signTransaction(fromAddress, ethTx, opts),
    );
  }
  signEip7702Authorization(
    keyring: any,
    authParams: {
      from: string;
      authorization: [chainId: number, contractAddress: string, nonce: number];
    },
    opts = {},
  ) {
    const address = normalizeAddress(authParams.from);
    if (!keyring.signEip7702Authorization) {
      return Promise.reject(
        new Error(
          `Keyring ${keyring.type} doesn't support signEip7702Authorization operation`,
        ),
      );
    }
    return keyring.signEip7702Authorization(
      address,
      authParams.authorization,
      opts,
    );
  }
  /**
   * Sign Message
   *
   * Attempts to sign the provided message parameters.
   *
   * @param msgParams - The message parameters to sign.
   * @param msgParams.from
   * @param opts
   * @param msgParams.data
   * @returns The raw signature.
   */
  signMessage(msgParams: { from: string; data: any }, opts = {}) {
    const address = normalizeAddress(msgParams.from);
    return this.getKeyringForAccount(address).then(keyring => {
      return this.withOneKeyPassphrasePersistence(
        keyring,
        keyring.signMessage(address, msgParams.data, opts),
      );
    });
  }
  /**
   * Sign Personal Message
   *
   * Attempts to sign the provided message paramaters.
   * Prefixes the hash before signing per the personal sign expectation.
   *
   * @param keyring
   * @param msgParams - The message parameters to sign.
   * @param opts
   * @param msgParams.from
   * @param msgParams.data
   * @returns The raw signature.
   */
  signPersonalMessage(
    keyring: any,
    msgParams: { from: string; data: any },
    opts = {},
  ) {
    const address = normalizeAddress(msgParams.from);
    return this.withOneKeyPassphrasePersistence(
      keyring,
      keyring.signPersonalMessage(address, msgParams.data, opts),
    );
  }
  /**
   * Sign Typed Data
   * (EIP712 https://github.com/ethereum/EIPs/pull/712#issuecomment-329988454)
   *
   * @param keyring
   * @param msgParams - The message parameters to sign.
   * @param opts
   * @param msgParams.from
   * @param msgParams.data
   * @returns The raw signature.
   */
  signTypedMessage(
    keyring: any,
    msgParams: { from: string | number; data: any },
    opts = { version: 'V1' },
  ) {
    const address = normalizeAddress(msgParams.from);
    return this.withOneKeyPassphrasePersistence(
      keyring,
      keyring.signTypedData(address, msgParams.data, opts),
    );
  }
  /**
   *
   * Remove Account
   *
   * Removes a specific account from a keyring
   * If the account is the last/only one then it also removes the keyring.
   *
   * @param address - The address of the account to remove.
   * @param type
   * @param brand
   * @param removeEmptyKeyrings
   * @returns A Promise that resolves if the operation was successful.
   */
  removeAccount(
    address: string,
    type: KeyringTypeName,
    brand?: string,
    removeEmptyKeyrings = true,
  ): Promise<any> {
    return this.getKeyringForAccount(address, type)
      .then(async keyring => {
        await this.assertCanPersistKeyringMutation(keyring);

        // Not all the keyrings support this, so we have to check
        if (typeof keyring.removeAccount === 'function') {
          keyring.removeAccount(address, brand);
          const accountLike: KeyringEventAccount = {
            address,
            type,
            brandName: brand || '',
          };
          this.emit('removedAccount', accountLike);
          const currentKeyring = keyring;
          return [await keyring.getAccounts(), currentKeyring];
        }
        return Promise.reject(
          new Error(
            `Keyring ${keyring.type} doesn't support account removal operations`,
          ),
        );
      })
      .then(([accounts, currentKeyring]) => {
        // Check if this was the last/only account
        if (accounts.length === 0 && removeEmptyKeyrings) {
          currentKeyring.forgetDevice?.();
          this.keyrings = this.keyrings.filter(item => item !== currentKeyring);

          // return this.removeEmptyKeyrings();
        }
        return currentKeyring;
      })
      .then(currentKeyring => this.persistKeyringsForKeyring(currentKeyring))
      .then(() => this._updateMemStoreKeyrings())
      .then(this.fullUpdate.bind(this))
      .catch(e => {
        return Promise.reject(e);
      });
  }
  removeKeyringByPublicKey(publicKey: string) {
    return this.ensureKeyringRuntimeReady('remove_keyring_by_public_key')
      .then(async () => {
        const keyring = (this.keyrings as KeyringIntf[]).find(
          item => item.publicKey === publicKey,
        );
        if (keyring) {
          await this.assertCanPersistKeyringMutation(keyring);
        } else {
          await this.prepareKeyringMutation();
        }

        this.keyrings = (this.keyrings as KeyringIntf[]).filter(item => {
          if (item.publicKey) {
            return item.publicKey !== publicKey;
          }
          return true;
        });
      })
      .then(() => this.persistAllKeyrings())
      .then(() => this._updateMemStoreKeyrings())
      .then(this.fullUpdate.bind(this))
      .catch(e => {
        return Promise.reject(e);
      });
  }
  async addKeyring<T extends KeyringInstance>(
    keyring: KeyringInstance,
  ): Promise<string[] | T | boolean> {
    if (this.shouldWaitForKeyringRuntime(keyring.type)) {
      await this.ensureKeyringRuntimeReady('add_keyring');
    }
    await this.assertCanPersistKeyringMutation(keyring);
    const operation = this.captureWalletOperation();

    const accounts = await keyring.getAccounts();
    await this.checkForDuplicate(keyring.type, accounts);
    this.assertWalletWriteCurrent(operation);
    this.keyrings.push(keyring);
    try {
      await this.persistKeyringsForKeyring(keyring);
    } catch (error) {
      if (this.isCurrentWalletSession(operation)) {
        this.keyrings = this.keyrings.filter(item => item !== keyring);
      }
      throw error;
    }
    await this._updateMemStoreKeyrings(() =>
      this.isCurrentWalletSession(operation),
    );
    this.assertWalletWriteCurrent(operation);
    this.fullUpdate();
    return keyring as T;
  }
  /**
   * Persist All Keyrings
   *
   * Iterates the current `keyrings` array,
   * serializes each one into a serialized array,
   * encrypts that array with the provided `password`,
   * and persists that encrypted string to storage.
   */
  private async serializeKeyrings(keyrings = this.keyrings) {
    return Promise.all(
      keyrings.map(async keyring => {
        return Promise.all([keyring.type, keyring.serialize()]).then(
          serializedKeyringArray => {
            // Label the output values on each serialized Keyring:
            return {
              ...this.serializedKeyringExtensions.get(keyring),
              type: serializedKeyringArray[0],
              data: serializedKeyringArray[1],
            } as KeyringSerializedData;
          },
        );
      }),
    );
  }
  /**
   * Unlock Keyrings
   *
   * Attempts to unlock the persisted encrypted storage,
   * initializing the persisted keyrings to RAM.
   * @param password
   */
  async unlockKeyrings(
    password: string,
    options: SubmitPasswordOptions = {},
  ): Promise<any[]> {
    const operation = this.captureWalletOperation();
    return this.restoreVaultKeyrings(
      password,
      options,
      ({ detail }) => {
        if (detail.exportedKeyString && options.onTrustedVaultKeyString) {
          Promise.resolve()
            .then(() =>
              options.onTrustedVaultKeyString?.(detail.exportedKeyString!),
            )
            .catch(() => undefined);
        }
      },
      () => this.isCurrentWalletOperation(operation),
    );
  }

  private async restoreVaultKeyrings(
    password: string,
    options: SubmitPasswordOptions,
    onPasswordProof: (proof: PasswordProof) => void,
    isCurrent: () => boolean,
  ): Promise<any[]> {
    const startedAt = nowMs();
    const encryptedVault = this.store.getState().vault;
    if (!encryptedVault) {
      // throw new Error(i18n.t('background.error.canNotUnlock'));
      throw new Error('Cannot unlock without a previous vault');
    }

    this.traceKeyringPerf('unlock_keyrings.start', {
      hasTrustedVaultKeyString:
        typeof options.trustedVaultKeyString === 'string',
      deferMemStoreKeyringsUpdate: Boolean(options.deferMemStoreKeyringsUpdate),
      deferKeyringRuntimeRestore: Boolean(options.deferKeyringRuntimeRestore),
    });
    let vault: unknown = null;

    if (options.trustedVaultKeyString) {
      this.traceKeyringPerf('unlock_keyrings.decrypt_cached_key_start', {
        elapsedMs: nowMs() - startedAt,
      });
      try {
        vault = await this.encryptor.decryptWithExportedKey(
          encryptedVault,
          options.trustedVaultKeyString,
        );
        if (!Array.isArray(vault)) {
          throw new Error('Invalid cached vault');
        }
        this.traceKeyringPerf('unlock_keyrings.decrypt_cached_key_end', {
          elapsedMs: nowMs() - startedAt,
          success: true,
        });
      } catch {
        vault = null;
        this.traceKeyringPerf('unlock_keyrings.decrypt_cached_key_end', {
          elapsedMs: nowMs() - startedAt,
          success: false,
        });
      }
    }

    if (!vault) {
      this.traceKeyringPerf('unlock_keyrings.decrypt_password_start', {
        elapsedMs: nowMs() - startedAt,
      });
      const decryptDetail = await this.encryptor.decryptWithDetail(
        password,
        encryptedVault,
      );
      vault = decryptDetail.vault;
      onPasswordProof({ ciphertext: encryptedVault, detail: decryptDetail });
      this.traceKeyringPerf('unlock_keyrings.decrypt_password_end', {
        elapsedMs: nowMs() - startedAt,
        hasExportedKeyString: Boolean(decryptDetail.exportedKeyString),
      });
    }
    if (!Array.isArray(vault)) {
      throw new Error('Invalid vault payload');
    }
    if (!isCurrent()) {
      throw walletLockedError('restore_vault_stale');
    }
    this.traceKeyringPerf('unlock_keyrings.clear_keyrings_start');
    await this.clearKeyrings();
    if (!isCurrent()) {
      throw walletLockedError('restore_vault_stale');
    }
    this.traceKeyringPerf('unlock_keyrings.clear_keyrings_end', {
      elapsedMs: nowMs() - startedAt,
    });

    const unencryptedKeyringData = this.store.getState().unencryptedKeyringData;
    const hasUnencryptedKeyringData = Array.isArray(unencryptedKeyringData);
    const keyringsToRestore = hasUnencryptedKeyringData
      ? (vault as KeyringSerializedData[]).filter(({ type }) =>
          isSensitiveKeyringType(type),
        )
      : (vault as KeyringSerializedData[]);
    const shouldDeferKeyringRuntimeRestore = Boolean(
      options.deferKeyringRuntimeRestore && this.hasPublicAccountSnapshot(),
    );

    if (
      options.deferKeyringRuntimeRestore &&
      !shouldDeferKeyringRuntimeRestore
    ) {
      this.traceKeyringPerf(
        'unlock_keyrings.defer_runtime_restore_unavailable',
        {
          elapsedMs: nowMs() - startedAt,
          hasPublicAccountSnapshot: this.hasPublicAccountSnapshot(),
        },
      );
    }

    if (shouldDeferKeyringRuntimeRestore) {
      this.pendingKeyringRuntimeRestore = {
        keyringsToRestore: Array.from(
          keyringsToRestore as KeyringSerializedData[],
        ),
        unencryptedKeyringData: hasUnencryptedKeyringData
          ? Array.from(unencryptedKeyringData)
          : [],
        hasUnencryptedKeyringData,
        scheduledAt: nowMs(),
      };
      this.updateKeyringRuntimeState({
        keyringRuntimeReady: false,
        keyringRuntimeRestoring: false,
        keyringRuntimeRestoreError: null,
      });
      this.traceKeyringPerf('unlock_keyrings.defer_runtime_restore_scheduled', {
        elapsedMs: nowMs() - startedAt,
        sensitiveKeyringCount: keyringsToRestore.length,
        unencryptedKeyringCount: hasUnencryptedKeyringData
          ? unencryptedKeyringData.length
          : 0,
      });
      return this.keyrings;
    }

    const targetKeyrings: KeyringInstance[] = [];
    this.traceKeyringPerf('unlock_keyrings.restore_sensitive_start', {
      elapsedMs: nowMs() - startedAt,
      keyringCount: keyringsToRestore.length,
      hasUnencryptedKeyringData,
    });
    await Promise.all(
      Array.from(keyringsToRestore as KeyringSerializedData[]).map(serialized =>
        this._restoreKeyring(serialized, { targetKeyrings }),
      ),
    );
    this.traceKeyringPerf('unlock_keyrings.restore_sensitive_end', {
      elapsedMs: nowMs() - startedAt,
      runtimeKeyringCount: targetKeyrings.length,
    });
    if (hasUnencryptedKeyringData) {
      this.traceKeyringPerf('unlock_keyrings.restore_unencrypted_start', {
        elapsedMs: nowMs() - startedAt,
        keyringCount: unencryptedKeyringData.length,
      });
      await Promise.all(
        unencryptedKeyringData.map(serialized =>
          this._restoreKeyring(serialized, { targetKeyrings }),
        ),
      );
      this.traceKeyringPerf('unlock_keyrings.restore_unencrypted_end', {
        elapsedMs: nowMs() - startedAt,
        runtimeKeyringCount: targetKeyrings.length,
      });
    }
    if (!isCurrent()) {
      throw walletLockedError('restore_vault_stale');
    }
    this.keyrings = targetKeyrings;
    if (!options.deferMemStoreKeyringsUpdate) {
      this.traceKeyringPerf('unlock_keyrings.update_memstore_start', {
        elapsedMs: nowMs() - startedAt,
      });
      await this._updateMemStoreKeyrings(isCurrent);
      this.traceKeyringPerf('unlock_keyrings.update_memstore_end', {
        elapsedMs: nowMs() - startedAt,
      });
    } else {
      this.traceKeyringPerf('unlock_keyrings.update_memstore_skipped', {
        elapsedMs: nowMs() - startedAt,
      });
    }
    this.traceKeyringPerf('unlock_keyrings.end', {
      elapsedMs: nowMs() - startedAt,
      keyringCount: this.keyrings.length,
    });
    if (!isCurrent()) {
      throw walletLockedError('restore_vault_stale');
    }
    this.markKeyringRuntimeReady();
    return this.keyrings;
  }
  async startDeferredKeyringRuntimeRestore(reason = 'unknown'): Promise<any[]> {
    if (this.isKeyringRuntimeReady()) {
      this.traceKeyringPerf('keyring_runtime_restore_skip_ready', {
        reason,
        keyringCount: this.keyrings.length,
      });
      return this.keyrings;
    }

    if (this.keyringRuntimeRestorePromise) {
      this.traceKeyringPerf('keyring_runtime_restore_join_existing', {
        reason,
      });
      return this.keyringRuntimeRestorePromise;
    }

    const pending = this.pendingKeyringRuntimeRestore;
    if (!pending) {
      if (
        this.keyrings.length ||
        !this.store.getState().hasEncryptedKeyringData
      ) {
        this.markKeyringRuntimeReady();
        return this.keyrings;
      }

      throw new Error('Keyring runtime is not ready');
    }

    const restoreId = this.keyringRuntimeRestoreId + 1;
    this.keyringRuntimeRestoreId = restoreId;
    const previousKeyrings = this.keyrings.slice();
    const nextKeyrings = previousKeyrings.slice();
    const startedAt = nowMs();
    this.pendingKeyringRuntimeRestore = null;
    this.updateKeyringRuntimeState({
      keyringRuntimeReady: false,
      keyringRuntimeRestoring: true,
      keyringRuntimeRestoreError: null,
    });
    this.traceKeyringPerf('keyring_runtime_restore_start', {
      reason,
      pendingMs: startedAt - pending.scheduledAt,
      sensitiveKeyringCount: pending.keyringsToRestore.length,
      unencryptedKeyringCount: pending.hasUnencryptedKeyringData
        ? pending.unencryptedKeyringData.length
        : 0,
    });

    this.keyringRuntimeRestorePromise = (async () => {
      try {
        await Promise.all(
          pending.keyringsToRestore.map(serialized =>
            this._restoreKeyring(serialized, {
              restoreId,
              targetKeyrings: nextKeyrings,
            }),
          ),
        );
        this.traceKeyringPerf('keyring_runtime_restore_sensitive_end', {
          reason,
          elapsedMs: nowMs() - startedAt,
          runtimeKeyringCount: nextKeyrings.length,
        });

        if (pending.hasUnencryptedKeyringData) {
          this.traceKeyringPerf('keyring_runtime_restore_unencrypted_start', {
            reason,
            elapsedMs: nowMs() - startedAt,
            keyringCount: pending.unencryptedKeyringData.length,
          });
          await Promise.all(
            pending.unencryptedKeyringData.map(serialized =>
              this._restoreKeyring(serialized, {
                restoreId,
                targetKeyrings: nextKeyrings,
              }),
            ),
          );
          this.traceKeyringPerf('keyring_runtime_restore_unencrypted_end', {
            reason,
            elapsedMs: nowMs() - startedAt,
            runtimeKeyringCount: nextKeyrings.length,
          });
        }

        if (restoreId !== this.keyringRuntimeRestoreId) {
          this.traceKeyringPerf('keyring_runtime_restore_stale_end', {
            reason,
            elapsedMs: nowMs() - startedAt,
          });
          return this.keyrings;
        }

        this.keyrings = nextKeyrings;
        this.traceKeyringPerf('keyring_runtime_restore_update_memstore_start', {
          reason,
          elapsedMs: nowMs() - startedAt,
          runtimeKeyringCount: this.keyrings.length,
        });
        await this._updateMemStoreKeyrings(
          () => restoreId === this.keyringRuntimeRestoreId,
        );
        this.traceKeyringPerf('keyring_runtime_restore_update_memstore_end', {
          reason,
          elapsedMs: nowMs() - startedAt,
          runtimeKeyringCount: this.keyrings.length,
        });
        if (restoreId !== this.keyringRuntimeRestoreId) {
          return this.keyrings;
        }
        this.markKeyringRuntimeReady();
        const backfill = this.pendingPublicMetadataBackfill;
        this.pendingPublicMetadataBackfill = undefined;
        if (backfill) {
          await this.schedulePublicMetadataBackfill(backfill);
        }
        this.traceKeyringPerf('keyring_runtime_restore_end', {
          reason,
          elapsedMs: nowMs() - startedAt,
          runtimeKeyringCount: this.keyrings.length,
        });
        return this.keyrings;
      } catch (error) {
        if (restoreId === this.keyringRuntimeRestoreId) {
          this.keyrings = previousKeyrings;
          this.pendingKeyringRuntimeRestore = pending;
          this.keyringRuntimeRestorePromise = null;
          this.updateKeyringRuntimeState({
            keyringRuntimeReady: false,
            keyringRuntimeRestoring: false,
            keyringRuntimeRestoreError: getErrorText(error),
          });
        }

        this.traceKeyringPerf('keyring_runtime_restore_error', {
          reason,
          elapsedMs: nowMs() - startedAt,
          category: 'keyring-restore-failed',
        });
        throw error;
      }
    })();

    return this.keyringRuntimeRestorePromise;
  }

  async ensureKeyringRuntimeReady(reason = 'unknown') {
    if (!this.isUnlocked()) {
      this.traceKeyringPerf('ensure_keyring_runtime_ready_locked', { reason });
      throw walletLockedError(`ensure_keyring_runtime_ready.${reason}`);
    }

    if (this.isKeyringRuntimeReady()) {
      return;
    }

    const startedAt = nowMs();
    this.traceKeyringPerf('ensure_keyring_runtime_ready_wait_start', {
      reason,
      isRestoring: this.isKeyringRuntimeRestoring(),
    });
    await this.startDeferredKeyringRuntimeRestore(reason);
    this.traceKeyringPerf('ensure_keyring_runtime_ready_wait_end', {
      reason,
      elapsedMs: nowMs() - startedAt,
      keyringCount: this.keyrings.length,
    });
  }

  async refreshMemStoreKeyrings(): Promise<MemStoreState> {
    const startedAt = nowMs();
    const wasRuntimeReady = this.isKeyringRuntimeReady();
    const hadDeferredRuntimeRestore =
      !!this.pendingKeyringRuntimeRestore ||
      !!this.keyringRuntimeRestorePromise;
    this.traceKeyringPerf('refresh_memstore_keyrings.start', {
      keyringCount: this.keyrings.length,
      wasRuntimeReady,
      hadDeferredRuntimeRestore,
    });
    await this.ensureKeyringRuntimeReady('refresh_memstore_keyrings');
    if (wasRuntimeReady || !hadDeferredRuntimeRestore) {
      await this._updateMemStoreKeyrings();
      this.traceKeyringPerf('refresh_memstore_keyrings.update_memstore_end', {
        elapsedMs: nowMs() - startedAt,
      });
    } else {
      this.traceKeyringPerf(
        'refresh_memstore_keyrings.update_memstore_skipped',
        {
          elapsedMs: nowMs() - startedAt,
        },
      );
    }
    const state = this.fullUpdate();
    this.traceKeyringPerf('refresh_memstore_keyrings.end', {
      elapsedMs: nowMs() - startedAt,
    });
    return state;
  }
  getVaultStorageDebugState(): KeyringVaultStorageDebugState {
    const state = this.store.getState();
    const vault = state.vault;

    return {
      hasVault: !!vault,
      vaultBytes: vault ? getUtf8ByteLength(vault) : 0,
      vaultHash: vault ? hashString(vault) : null,
      hasBooted: !!state.booted,
      hasUnencryptedKeyringData: !!state.unencryptedKeyringData,
      unencryptedKeyringCount: state.unencryptedKeyringData?.length || 0,
      hasEncryptedKeyringData: state.hasEncryptedKeyringData,
    };
  }
  async debugExportTrustedVaultKeyString(password: string): Promise<string> {
    const encryptedVault = this.store.getState().vault;

    if (!encryptedVault) {
      throw new Error('Missing vault');
    }

    const detail = await this.encryptor.decryptWithDetail(
      password,
      encryptedVault,
    );

    if (!detail.exportedKeyString) {
      throw new Error('Missing exported vault key');
    }

    return detail.exportedKeyString;
  }
  private async measureVaultRestorePath(
    label: string,
    source: KeyringVaultTimingResult['source'],
    fn: () => Promise<KeyringSerializedData[]>,
  ): Promise<KeyringVaultTimingResult> {
    const previousKeyrings = this.keyrings;
    const startedAt = nowMs();

    try {
      this.keyrings = [];
      const vault = await fn();
      await Promise.all(
        Array.from(vault).map(serialized => this._restoreKeyring(serialized)),
      );

      return {
        label,
        source,
        success: true,
        durationMs: nowMs() - startedAt,
        keyringCount: this.keyrings.length,
      };
    } catch (error) {
      return {
        label,
        source,
        success: false,
        durationMs: nowMs() - startedAt,
        error: getErrorText(error),
      };
    } finally {
      this.keyrings = previousKeyrings;
    }
  }
  async debugMeasureUnlockPaths(options: {
    password?: string;
    trustedVaultKeyString?: string;
    measurePassword?: boolean;
    measureCachedKey?: boolean;
  }): Promise<KeyringVaultTimingResult[]> {
    const encryptedVault = this.store.getState().vault;
    const results: KeyringVaultTimingResult[] = [];
    const measurePassword =
      options.measurePassword ?? typeof options.password === 'string';
    const measureCachedKey =
      options.measureCachedKey ??
      typeof options.trustedVaultKeyString === 'string';

    if (measurePassword && encryptedVault && options.password) {
      results.push(
        await this.measureVaultRestorePath(
          'password: PBKDF2 + full restore',
          'password',
          async () => {
            const detail = await this.encryptor.decryptWithDetail(
              options.password!,
              encryptedVault,
            );
            return detail.vault as KeyringSerializedData[];
          },
        ),
      );
    } else if (measurePassword) {
      results.push({
        label: 'password: PBKDF2 + full restore',
        source: 'password',
        success: false,
        durationMs: 0,
        error: encryptedVault ? 'Missing password' : 'Missing vault',
      });
    }

    if (measureCachedKey && encryptedVault && options.trustedVaultKeyString) {
      results.push(
        await this.measureVaultRestorePath(
          'cached key: full restore',
          'cachedKey',
          async () =>
            (await this.encryptor.decryptWithExportedKey(
              encryptedVault,
              options.trustedVaultKeyString!,
            )) as KeyringSerializedData[],
        ),
      );
    } else if (measureCachedKey) {
      results.push({
        label: 'cached key: full restore',
        source: 'cachedKey',
        success: false,
        durationMs: 0,
        error: encryptedVault ? 'Missing cached key' : 'Missing vault',
      });
    }

    return results;
  }
  /**
   * Restore Keyring
   *
   * Attempts to initialize a new keyring from the provided serialized payload.
   * On success, updates the memStore keyrings and returns the resulting
   * keyring instance.
   *
   * @param serialized
   */
  async restoreKeyring(serialized: KeyringSerializedData) {
    const keyring = await this._restoreKeyring(serialized);
    await this._updateMemStoreKeyrings();
    return keyring;
  }
  /**
   * Restore Keyring Helper
   *
   * Attempts to initialize a new keyring from the provided serialized payload.
   * On success, returns the resulting keyring instance.
   *
   * @param serialized
   */
  private async _restoreKeyring(
    serialized: KeyringSerializedData,
    options: {
      restoreId?: number;
      targetKeyrings?: any[];
    } = {},
  ): Promise<any> {
    const startedAt = nowMs();
    const { type, data, ...extensions } = serialized;
    this.traceKeyringPerf('restore_keyring.start', {
      type,
    });
    const Keyring = this.getKeyringClassForType(type);
    const keyring =
      typeof this.onCreateKeyring === 'function'
        ? this.onCreateKeyring(Keyring)
        : new Keyring({});
    this.traceKeyringPerf('restore_keyring.deserialize_start', {
      type,
      elapsedMs: nowMs() - startedAt,
    });
    await keyring.deserialize(data);
    this.traceKeyringPerf('restore_keyring.deserialize_end', {
      type,
      elapsedMs: nowMs() - startedAt,
    });

    // getAccounts also validates the accounts for some keyrings
    this.traceKeyringPerf('restore_keyring.get_accounts_start', {
      type,
      elapsedMs: nowMs() - startedAt,
    });
    await keyring.getAccounts();
    this.traceKeyringPerf('restore_keyring.get_accounts_end', {
      type,
      elapsedMs: nowMs() - startedAt,
    });
    if (
      typeof options.restoreId === 'number' &&
      options.restoreId !== this.keyringRuntimeRestoreId
    ) {
      this.traceKeyringPerf('restore_keyring.stale_skip', {
        type,
        elapsedMs: nowMs() - startedAt,
      });
      return keyring;
    }

    const targetKeyrings = options.targetKeyrings ?? this.keyrings;
    if (Object.keys(extensions).length > 0) {
      this.serializedKeyringExtensions.set(
        keyring as KeyringInstance,
        extensions,
      );
    }
    targetKeyrings.push(keyring);
    this.traceKeyringPerf('restore_keyring.end', {
      type,
      elapsedMs: nowMs() - startedAt,
    });
    return keyring;
  }
  /**
   * Get Keyring Class For Type
   *
   * Searches the current `keyringTypes` array
   * for a Keyring class whose unique `type` property
   * matches the provided `type`,
   * returning it if it exists.
   * @param type
   */
  getKeyringClassForType(type: KeyringTypeName): typeof KeyringIntf {
    return this.keyringTypes.find(kr => kr.type === type)!;
  }
  /**
   * Get Keyrings by Type
   *
   * Gets all keyrings of the given type.
   * @param type
   */
  getKeyringsByType(type: string) {
    return this.keyrings.filter(keyring => keyring.type === type);
  }
  /**
   * Clear Keyrings
   *
   * Deallocates all currently managed keyrings and accounts.
   * Used before initializing a new vault.
   */
  /* eslint-disable require-await */
  //
  // PUBLIC METHODS
  //
  private normalizePublicAccountSnapshot(
    raw: any,
  ): PublicAccountSnapshot | undefined {
    if (
      !raw ||
      raw.version !== PUBLIC_ACCOUNT_SNAPSHOT_VERSION ||
      !Array.isArray(raw.accounts)
    ) {
      return undefined;
    }

    const accounts = raw.accounts
      .map((item: any) => {
        if (!item?.address || !item?.type) {
          return undefined;
        }

        const brandName =
          typeof item.brandName === 'string' && item.brandName
            ? item.brandName
            : item.type;

        return {
          address: normalizeAddress(item.address),
          type: item.type as KeyringTypeName,
          brandName,
          byImport:
            typeof item.byImport === 'boolean' ? item.byImport : undefined,
          publicKey:
            typeof item.publicKey === 'string' && item.publicKey
              ? item.publicKey
              : undefined,
          hdPathBasePublicKey:
            typeof item.hdPathBasePublicKey === 'string' &&
            item.hdPathBasePublicKey
              ? item.hdPathBasePublicKey
              : undefined,
          hdPathType:
            typeof item.hdPathType === 'string' && item.hdPathType
              ? item.hdPathType
              : undefined,
          hdPathIndex:
            typeof item.hdPathIndex === 'number' ? item.hdPathIndex : undefined,
          hasBackup:
            typeof item.hasBackup === 'boolean' ? item.hasBackup : undefined,
          needPassphrase:
            typeof item.needPassphrase === 'boolean'
              ? item.needPassphrase
              : undefined,
        } as PublicAccountSnapshotItem;
      })
      .filter(Boolean) as PublicAccountSnapshotItem[];

    if (raw.accounts.length > 0 && !accounts.length) {
      return undefined;
    }

    return {
      version: PUBLIC_ACCOUNT_SNAPSHOT_VERSION,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
      accounts,
    };
  }
  private isPublicAccountSnapshotValid(snapshot?: PublicAccountSnapshot) {
    return (
      !!snapshot &&
      snapshot.version === PUBLIC_ACCOUNT_SNAPSHOT_VERSION &&
      Array.isArray(snapshot.accounts) &&
      snapshot.accounts.length > 0 &&
      snapshot.accounts.every(item => !!item.address && !!item.type)
    );
  }
  hasPublicAccountSnapshot() {
    return this.isPublicAccountSnapshotValid(
      this.getPublicAccountSnapshotFromStore(),
    );
  }
  hasPersistedPublicAccountSnapshot() {
    const snapshot = this.getPublicAccountSnapshotFromStore();
    return (
      !!snapshot &&
      snapshot.version === PUBLIC_ACCOUNT_SNAPSHOT_VERSION &&
      Array.isArray(snapshot.accounts)
    );
  }
  getPublicAccountSnapshotAccounts() {
    const snapshotAccounts = this.getAccountsFromSnapshot();
    if (snapshotAccounts.length) {
      this.traceKeyringPerf('public_snapshot_used', {
        method: 'getPublicAccountSnapshotAccounts',
        accountCount: snapshotAccounts.length,
      });
    }
    return snapshotAccounts;
  }
  private async getPublicAccountSnapshotAccountInfo(
    keyring: KeyringInstance,
    address: string,
  ) {
    if (typeof (keyring as any)?.getAccountInfo === 'function') {
      try {
        const accountInfo = await (keyring as any).getAccountInfo(address);
        if (accountInfo) {
          return accountInfo;
        }
      } catch {
        // Fall through to getInfoByAddress when a keyring exposes both APIs.
      }
    }

    if (typeof (keyring as any)?.getInfoByAddress === 'function') {
      try {
        return await (keyring as any).getInfoByAddress(address);
      } catch {
        return undefined;
      }
    }

    return undefined;
  }
  private async buildPublicAccountSnapshotFromRuntime(): Promise<PublicAccountSnapshot> {
    const typedAccounts = await Promise.all(
      this.keyrings.map(async keyring => ({
        keyring,
        display: await this.displayForKeyring(keyring),
      })),
    );

    const accounts = (
      await Promise.all(
        typedAccounts
          .filter(({ display }) => display.accounts.length > 0)
          .map(({ keyring, display }) =>
            Promise.all(
              display.accounts.map(async account => {
                const address = normalizeAddress(account.address);
                const type = display.type as KeyringTypeName;
                const accountInfo =
                  await this.getPublicAccountSnapshotAccountInfo(
                    keyring,
                    address,
                  );
                const hdPathBasePublicKey =
                  typeof accountInfo?.hdPathBasePublicKey === 'string' &&
                  accountInfo.hdPathBasePublicKey
                    ? accountInfo.hdPathBasePublicKey
                    : typeof accountInfo?.basePublicKey === 'string' &&
                      accountInfo.basePublicKey
                    ? accountInfo.basePublicKey
                    : undefined;

                return {
                  address,
                  type,
                  brandName: account.brandName || type,
                  byImport:
                    typeof display.byImport === 'boolean'
                      ? display.byImport
                      : undefined,
                  publicKey:
                    typeof display.publicKey === 'string' && display.publicKey
                      ? display.publicKey
                      : undefined,
                  hdPathBasePublicKey,
                  hdPathType:
                    typeof accountInfo?.hdPathType === 'string' &&
                    accountInfo.hdPathType
                      ? accountInfo.hdPathType
                      : undefined,
                  hdPathIndex:
                    typeof accountInfo?.index === 'number'
                      ? accountInfo.index
                      : undefined,
                  hasBackup:
                    typeof (keyring as any).hasBackup === 'boolean'
                      ? (keyring as any).hasBackup
                      : undefined,
                  needPassphrase:
                    typeof (keyring as any).needPassphrase === 'boolean'
                      ? (keyring as any).needPassphrase
                      : undefined,
                } as PublicAccountSnapshotItem;
              }),
            ),
          ),
      )
    ).flat();

    return {
      version: PUBLIC_ACCOUNT_SNAPSHOT_VERSION,
      updatedAt: Date.now(),
      accounts,
    };
  }
  private getPublicAccountSnapshotFromStore() {
    return this.normalizePublicAccountSnapshot(
      this.store.getState().publicAccountSnapshot,
    );
  }
  private async buildMergedPublicAccountSnapshotFromRuntime(
    changedTypes: string[] = [],
  ) {
    const runtimeSnapshot = await this.buildPublicAccountSnapshotFromRuntime();
    const runtimeTypes = new Set<string>(
      runtimeSnapshot.accounts.map(item => item.type),
    );
    changedTypes.forEach(type => runtimeTypes.add(type));

    const existingSnapshot = this.getPublicAccountSnapshotFromStore();
    const existingAccounts = existingSnapshot?.accounts || [];
    const snapshot: PublicAccountSnapshot = {
      version: PUBLIC_ACCOUNT_SNAPSHOT_VERSION,
      updatedAt: Date.now(),
      accounts: [
        ...existingAccounts.filter(item => !runtimeTypes.has(item.type)),
        ...runtimeSnapshot.accounts,
      ],
    };

    return snapshot;
  }
  private getAccountsFromSnapshot() {
    const snapshot = this.getPublicAccountSnapshotFromStore();
    const accounts = snapshot?.accounts;
    if (!this.isPublicAccountSnapshotValid(snapshot) || !accounts) {
      return [];
    }

    return accounts.map(item => ({
      address: normalizeAddress(item.address),
      type: item.type,
      brandName: item.brandName || item.type,
      byImport: item.byImport,
      publicKey: item.publicKey,
      hdPathBasePublicKey: item.hdPathBasePublicKey,
      hdPathType: item.hdPathType,
      hdPathIndex: item.hdPathIndex,
      hasBackup: item.hasBackup,
      needPassphrase: item.needPassphrase,
    }));
  }
  private getTypedAccountsFromSnapshot() {
    const snapshot = this.getPublicAccountSnapshotFromStore();
    const accounts = snapshot?.accounts;
    if (!this.isPublicAccountSnapshotValid(snapshot) || !accounts) {
      return [];
    }

    const grouped = accounts.reduce(
      (acc, item) => {
        const groupId = [
          item.type,
          item.brandName,
          item.publicKey || '',
          item.hdPathBasePublicKey || '',
          item.hdPathType || '',
          String(item.hasBackup ?? ''),
          String(item.needPassphrase ?? ''),
          String(item.byImport ?? ''),
        ].join('|');
        if (!acc[groupId]) {
          acc[groupId] = {
            type: item.type,
            byImport: item.byImport,
            publicKey: item.publicKey,
            hasBackup: item.hasBackup,
            needPassphrase: item.needPassphrase,
            accounts: [] as PublicAccountSnapshotItem[],
          };
        }

        acc[groupId].accounts.push(item);
        return acc;
      },
      {} as Record<
        string,
        {
          type: KeyringTypeName;
          byImport?: boolean;
          publicKey?: string;
          hasBackup?: boolean;
          needPassphrase?: boolean;
          accounts: PublicAccountSnapshotItem[];
        }
      >,
    );

    return Object.values(grouped).map(group => ({
      type: group.type,
      accounts: group.accounts,
      keyring: new DisplayKeyring({
        type: group.type,
      }),
      byImport: group.byImport,
      publicKey: group.publicKey,
      hasBackup: group.hasBackup,
      needPassphrase: group.needPassphrase,
    })) as DisplayedKeyring[];
  }
  // TODO: add strict check for newPassword in logic layer too.
  // #filterAllKeyringsNeedPassword() {
  //   return this.keyrings.filter(
  //     keyring =>
  //       ![
  //         KEYRING_TYPE.WatchAddressKeyring,
  //         KEYRING_TYPE.WalletConnectKeyring,
  //         // some hardware keyrings which will create keyrings right away on bootstrap
  //         KEYRING_TYPE.OneKeyKeyring,
  //         KEYRING_TYPE.LedgerKeyring,
  //       ].includes(keyring.type as any),
  //   );
  // }
  assertUnlocked() {
    if (!this.isUnlocked()) {
      throw walletLockedError('assert_unlocked');
    }
  }
  private async assertCanPersistKeyringMutation(keyring: { type: string }) {
    await this.prepareKeyringMutation();
    if (!isSensitiveKeyringType(keyring.type)) {
      return;
    }

    if (!this.#password || typeof this.#password !== 'string') {
      throw walletLockedError('persist_keyring_mutation');
    }
  }
  // private _updateIndexIfHdKeyring(keyring: KeyringInstance) {
  //   if (keyring.type !== KEYRING_TYPE.HdKeyring) {
  //     return;
  //   }
  //   if (this.keyrings.find((item) => item === keyring)) {
  //     return;
  //   }
  //   const keryings = this.keyrings.filter(
  //     (item) => item.type === KEYRING_TYPE.HdKeyring
  //   );
  //   keyring.index =
  //     Math.max(...keryings.map((item) => item.index), keryings.length - 1) + 1;
  // }
  // eslint-disable-next-line jsdoc/require-returns
  //
  // SIGNING METHODS
  //
  private getUnencryptedKeyringData(
    serializedKeyrings: KeyringSerializedData[],
  ) {
    return serializedKeyrings
      .map(serialized => {
        const { type, data } = serialized;
        if (!isSensitiveKeyringType(type)) {
          return serialized;
        }

        // maybe empty keyring
        // TODO: maybe need remove simple keyring if empty
        if (type === KEYRING_TYPE.SimpleKeyring && !data.length) {
          return undefined;
        }

        return undefined;
      })
      .filter(Boolean) as KeyringSerializedData[];
  }
  private hasEncryptedKeyrings(serializedKeyrings: KeyringSerializedData[]) {
    return serializedKeyrings.some(({ type, data }) => {
      if (!isSensitiveKeyringType(type)) {
        return false;
      }

      return !(type === KEYRING_TYPE.SimpleKeyring && !data.length);
    });
  }
  private async shouldRestoreVaultForPasswordUpdate() {
    const state = this.store.getState();
    if (!state.vault) {
      return false;
    }

    if (!this.isUnlocked() || !this.keyrings.length) {
      return true;
    }

    const serializedKeyrings = await this.serializeKeyrings();
    if (
      state.hasEncryptedKeyringData &&
      !this.hasEncryptedKeyrings(serializedKeyrings)
    ) {
      return true;
    }

    const persistedUnencryptedCount = state.unencryptedKeyringData?.length || 0;
    const runtimeUnencryptedCount =
      this.getUnencryptedKeyringData(serializedKeyrings).length;

    return persistedUnencryptedCount > 0 && runtimeUnencryptedCount === 0;
  }
  private async ensureVaultLoadedForPasswordUpdate(password: string) {
    if (!(await this.shouldRestoreVaultForPasswordUpdate())) {
      return false;
    }

    await this.unlockKeyrings(password, {
      deferMemStoreKeyringsUpdate: true,
    });
    return true;
  }
  private async restoreLockedRuntimeAfterPasswordUpdate() {
    this.setRuntimePassword(null);
    this.resetKeyringRuntimeState();
    this.memStore.updateState({ isUnlocked: false });
    this.keyrings = [];
    await this.restoreUnencryptedKeyrings();
  }
  private async persistPasswordAndAllKeyrings(
    operation: WalletOperation,
    password: string,
    passwordState?: KeyringPasswordState,
  ) {
    if (this.isUnlocked() && !this.isKeyringRuntimeReady()) {
      await this.ensureKeyringRuntimeReady('persist_password_and_keyrings');
    }

    const serializedKeyrings = await this.serializeKeyrings();
    const hasEncryptedKeyringData =
      this.hasEncryptedKeyrings(serializedKeyrings);
    const unencryptedKeyringData =
      this.getUnencryptedKeyringData(serializedKeyrings);
    const publicAccountSnapshot =
      await this.buildPublicAccountSnapshotFromRuntime();
    const state = operation.state;
    const [booted, vault] = await Promise.all([
      this.encryptKeyringState(password, 'true', state.booted || state.vault),
      this.encryptKeyringState(
        password,
        serializedKeyrings,
        state.vault || state.booted,
      ),
    ]);

    this.publishWalletMutation(operation, {
      ...this.store.getState(),
      booted,
      vault,
      unencryptedKeyringData,
      publicAccountSnapshot,
      hasEncryptedKeyringData,
      ...(passwordState ? { passwordState } : null),
    });
    this.setRuntimePassword(password);
  }

  private async schedulePublicMetadataBackfill(operation: WalletOperation) {
    const { state } = operation;
    const missingUnencrypted = !Array.isArray(state.unencryptedKeyringData);
    const missingSnapshot = !state.publicAccountSnapshot;
    if (
      (!missingUnencrypted && !missingSnapshot) ||
      !this.canMaintainVault(operation)
    ) {
      return 'not-needed';
    }

    const startedAt = nowMs();
    try {
      const previousState =
        this.persistence.readVaultPersistenceSource?.(state);
      if (previousState === undefined) {
        return 'not-committed';
      }
      const raw = JSON.parse(previousState) as KeyringState;
      // A future snapshot version may be unreadable to this build but should
      // survive a downgrade and remain readable by the version that wrote it.
      const snapshotVersion = raw.publicAccountSnapshot?.version;
      const rebuildSnapshot =
        missingSnapshot &&
        (typeof snapshotVersion !== 'number' ||
          snapshotVersion <= PUBLIC_ACCOUNT_SNAPSHOT_VERSION);
      if (!rebuildSnapshot && !missingUnencrypted) {
        return 'not-needed';
      }
      if (!this.isKeyringRuntimeReady()) {
        if (
          this.pendingKeyringRuntimeRestore ||
          this.keyringRuntimeRestorePromise
        ) {
          this.pendingPublicMetadataBackfill = operation;
          return 'deferred';
        }
        if (state.vault || state.hasEncryptedKeyringData) {
          return 'deferred';
        }
        // A booted-only record has no encrypted keyrings. Locked startup and
        // setLocked restore its public keyrings before this route is exposed.
        if (state.unencryptedKeyringData?.length && !this.keyrings.length) {
          return 'deferred';
        }
      }
      const serialized = await this.serializeKeyrings();
      const publicAccountSnapshot = rebuildSnapshot
        ? await this.buildPublicAccountSnapshotFromRuntime()
        : state.publicAccountSnapshot;
      this.traceKeyringPerf('vault_maintenance.public_metadata_built', {
        elapsedMs: nowMs() - startedAt,
      });
      const commitStartedAt = nowMs();
      const outcome = this.persistVerifiedState(
        operation,
        {
          ...state,
          hasEncryptedKeyringData: this.hasEncryptedKeyrings(serialized),
          ...(rebuildSnapshot ? { publicAccountSnapshot } : null),
          ...(missingUnencrypted
            ? {
                unencryptedKeyringData:
                  this.getUnencryptedKeyringData(serialized),
              }
            : null),
        },
        { previousState, reason: 'public-metadata-backfill' },
      );
      this.traceKeyringPerf('vault_maintenance.public_metadata_commit', {
        elapsedMs: nowMs() - commitStartedAt,
        outcome,
      });
      return outcome;
    } catch {
      this.traceKeyringPerf('vault_maintenance.public_metadata_error', {
        elapsedMs: nowMs() - startedAt,
        category: 'construction-or-storage',
      });
      return 'not-committed';
    }
  }
  async persistUnencryptedKeyrings(
    changedTypes: string[] = [],
  ): Promise<boolean> {
    return this.writeWallet(async () => {
      const operation = this.captureWalletOperation();
      const serializedKeyrings = await this.serializeKeyrings();
      const publicAccountSnapshot =
        await this.buildMergedPublicAccountSnapshotFromRuntime(changedTypes);
      this.publishWalletMutation(operation, {
        ...this.store.getState(),
        unencryptedKeyringData:
          this.getUnencryptedKeyringData(serializedKeyrings),
        publicAccountSnapshot,
      });
      return true;
    });
  }
  async persistKeyringsForKeyring(keyring: any): Promise<boolean> {
    if (isSensitiveKeyringType(keyring.type)) {
      return this.persistAllKeyrings();
    }

    if (this.isUnlocked()) {
      return this.persistAllKeyrings();
    }

    return this.persistUnencryptedKeyrings([keyring.type]);
  }
  async persistAllKeyrings(): Promise<boolean> {
    return this.writeWallet(async () => {
      const operation = this.captureWalletOperation();
      if (this.isUnlocked() && !this.isKeyringRuntimeReady()) {
        await this.ensureKeyringRuntimeReady('persist_all_keyrings');
      }

      const password = this.#password;
      if (!password) {
        throw new Error('KeyringService - password is not a string');
      }
      await this.verifyCachedUnlockPasswordForWrite();

      const serializedKeyrings = await this.serializeKeyrings();
      const hasEncryptedKeyringData =
        this.hasEncryptedKeyrings(serializedKeyrings);
      const unencryptedKeyringData =
        this.getUnencryptedKeyringData(serializedKeyrings);
      const publicAccountSnapshot =
        await this.buildPublicAccountSnapshotFromRuntime();

      const { vault, booted } = operation.state;
      const encryptedString = await this.encryptKeyringState(
        password,
        serializedKeyrings,
        vault || booted,
      );

      this.publishWalletMutation(operation, {
        ...this.store.getState(),
        vault: encryptedString,
        unencryptedKeyringData,
        publicAccountSnapshot,
        hasEncryptedKeyringData,
      });
      return true;
    });
  }
  async restoreUnencryptedKeyrings(): Promise<any[]> {
    const operation = this.captureWalletOperation();
    const { unencryptedKeyringData } = operation.state;
    const isCurrent = () => this.isCurrentWalletOperation(operation);
    const targetKeyrings = this.keyrings.filter(keyring =>
      isSensitiveKeyringType(keyring.type),
    );
    if (Array.isArray(unencryptedKeyringData)) {
      await Promise.all(
        unencryptedKeyringData.map(serialized =>
          this._restoreKeyring(serialized, { targetKeyrings }),
        ),
      );
      if (!isCurrent()) {
        return this.keyrings;
      }
      this.keyrings = targetKeyrings;
    }
    await this._updateMemStoreKeyrings(isCurrent);
    return this.keyrings;
  }
  /* eslint-disable require-await */
  async clearKeyrings(): Promise<void> {
    this.resetKeyringRuntimeState();
    // clear keyrings from memory
    this.keyrings = [];
    this.memStore.updateState({
      keyrings: [],
    });
  }

  /**
   * Get Accounts
   *
   * Returns the public addresses of all current accounts
   * managed by all currently unlocked keyrings.
   *
   * @returns The array of accounts.
   */
  async getAccounts(): Promise<string[]> {
    if (!this.isKeyringRuntimeReady()) {
      const snapshotAccounts = this.getAccountsFromSnapshot();
      if (snapshotAccounts.length) {
        this.traceKeyringPerf('public_snapshot_fallback_used', {
          method: 'getAccounts',
          accountCount: snapshotAccounts.length,
        });
        return snapshotAccounts.map(item => normalizeAddress(item.address));
      }

      await this.ensureKeyringRuntimeReady('get_accounts');
    }

    const keyrings = this.keyrings || [];
    const addrs = await Promise.all(keyrings.map(kr => kr.getAccounts())).then(
      keyringArrays => {
        return keyringArrays.reduce((res, arr) => {
          return res.concat(arr);
        }, []);
      },
    );
    return addrs.map(normalizeAddress);
  }

  /**
   * Get Keyring For Account
   *
   * Returns the currently initialized keyring that manages
   * the specified `address` if one exists.
   * @param address
   * @param type
   * @param includeWatchKeyring
   */
  async getKeyringForAccount(
    address: string,
    type?: string | KeyringTypeName,
    includeWatchKeyring = true,
  ): Promise<any> {
    await this.ensureKeyringRuntimeReadyForType(
      'get_keyring_for_account',
      type,
    );
    const hexed = normalizeAddress(address).toLowerCase();
    log.debug(`KeyringService - getKeyringForAccount: ${hexed}`);
    let keyrings = type
      ? this.keyrings.filter(keyring => keyring.type === type)
      : this.keyrings;
    if (!includeWatchKeyring) {
      keyrings = keyrings.filter(
        keyring => keyring.type !== KEYRING_TYPE.WatchAddressKeyring,
      );
    }
    return Promise.all(
      keyrings.map(keyring => {
        return Promise.all([keyring, keyring.getAccounts()]);
      }),
    ).then(candidates => {
      const winners = candidates.filter(candidate => {
        const accounts = candidate[1].map(addr => {
          return normalizeAddress(addr).toLowerCase();
        });
        return accounts.includes(hexed);
      });
      if (winners && winners.length > 0) {
        return winners[0]![0];
      }
      throw new Error('No keyring found for the requested account.');
    });
  }

  /**
   * Display For Keyring
   *
   * Is used for adding the current keyrings to the state object.
   * @param keyring
   * @param includeHidden
   */
  async displayForKeyring(
    keyring: KeyringInstance,
    includeHidden = true,
  ): Promise<DisplayedKeyring> {
    // const hiddenAddresses = preference.getHiddenAddresses();
    const hiddenAddresses = [] as KeyringAccount[];

    const accounts: Promise<
      ({ address: string; brandName: string } | string)[]
    > = (keyring as KeyringIntf).getAccountsWithBrand
      ? // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        (keyring as KeyringIntf).getAccountsWithBrand!()
      : keyring.getAccounts();

    // eslint-disable-next-line @typescript-eslint/no-shadow
    return accounts.then(accounts => {
      const allAccounts = accounts.map(account => ({
        address: normalizeAddress(
          typeof account === 'string' ? account : account.address,
        ),
        brandName:
          typeof account === 'string' ? keyring.type : account.brandName,
      }));

      return {
        type: keyring.type,
        accounts: includeHidden
          ? allAccounts
          : allAccounts.filter(
              account =>
                !hiddenAddresses.find(
                  item =>
                    item.type === keyring.type &&
                    item.address.toLowerCase() ===
                      account.address.toLowerCase(),
                ),
            ),
        keyring: new DisplayKeyring(keyring),
        byImport: (keyring as KeyringIntf).byImport,
        publicKey: (keyring as KeyringIntf).publicKey,
        hasBackup:
          typeof (keyring as any).hasBackup === 'boolean'
            ? (keyring as any).hasBackup
            : undefined,
        needPassphrase:
          typeof (keyring as any).needPassphrase === 'boolean'
            ? (keyring as any).needPassphrase
            : undefined,
      } as DisplayedKeyring;
    });
  }

  getAllTypedAccounts(): Promise<DisplayedKeyring[]> {
    if (!this.isKeyringRuntimeReady()) {
      const snapshotAccounts = this.getTypedAccountsFromSnapshot();
      if (snapshotAccounts.length) {
        this.traceKeyringPerf('public_snapshot_fallback_used', {
          method: 'getAllTypedAccounts',
          accountGroupCount: snapshotAccounts.length,
        });
        return Promise.resolve(snapshotAccounts);
      }
    }

    return Promise.all(
      this.keyrings.map(keyring => this.displayForKeyring(keyring)),
    );
  }

  async getAllTypedVisibleAccounts(): Promise<DisplayedKeyring[]> {
    if (!this.isKeyringRuntimeReady()) {
      const snapshotAccounts = this.getTypedAccountsFromSnapshot();
      if (snapshotAccounts.length) {
        this.traceKeyringPerf('public_snapshot_fallback_used', {
          method: 'getAllTypedVisibleAccounts',
          accountGroupCount: snapshotAccounts.length,
        });
        return snapshotAccounts;
      }
    }

    const keyrings = await Promise.all(
      this.keyrings.map(keyring => this.displayForKeyring(keyring, false)),
    );
    return keyrings.filter(keyring => keyring.accounts.length > 0);
  }

  async getAllVisibleAccountsArray() {
    if (!this.isKeyringRuntimeReady()) {
      const snapshotAccounts = this.getAccountsFromSnapshot();
      if (snapshotAccounts.length) {
        this.traceKeyringPerf('public_snapshot_fallback_used', {
          method: 'getAllVisibleAccountsArray',
          accountCount: snapshotAccounts.length,
        });
        return snapshotAccounts;
      }
    }

    const typedAccounts = await this.getAllTypedVisibleAccounts();
    const result: KeyringAccount[] = [];
    typedAccounts.forEach(accountGroup => {
      result.push(
        ...accountGroup.accounts.map(account => ({
          ...account,
          address: account.address,
          brandName: account.brandName,
          type: accountGroup.type,
          byImport: accountGroup.byImport,
          publicKey: accountGroup.publicKey,
          hasBackup: accountGroup.hasBackup,
          needPassphrase: accountGroup.needPassphrase,
        })),
      );
    });

    return result;
  }

  async getAllAddresses() {
    if (!this.isKeyringRuntimeReady()) {
      const snapshotAccounts = this.getAccountsFromSnapshot();
      if (snapshotAccounts.length) {
        this.traceKeyringPerf('public_snapshot_fallback_used', {
          method: 'getAllAddresses',
          accountCount: snapshotAccounts.length,
        });
        return snapshotAccounts;
      }
    }

    const keyrings = await this.getAllTypedAccounts();
    const result: { address: string; type: string; brandName: string }[] = [];
    keyrings.forEach(accountGroup => {
      result.push(
        ...accountGroup.accounts.map(account => ({
          address: account.address,
          brandName: account.brandName,
          type: accountGroup.type,
          byImport: accountGroup.byImport,
        })),
      );
    });

    return result;
  }

  async hasAddress(address: string) {
    const addresses = await this.getAllAddresses();
    return Boolean(
      addresses.find(item => addressUtils.isSameAddress(item.address, address)),
    );
  }

  /**
   * Update Memstore Keyrings
   *
   * Updates the in-memory keyrings, without persisting.
   */
  private async _updateMemStoreKeyrings(
    isCurrent: () => boolean = () => true,
  ): Promise<void> {
    const startedAt = nowMs();
    this.traceKeyringPerf('update_memstore_keyrings.start', {
      keyringCount: this.keyrings.length,
    });
    const keyrings = await Promise.all(
      this.keyrings.map(keyring => this.displayForKeyring(keyring)),
    );
    this.traceKeyringPerf('update_memstore_keyrings.display_end', {
      elapsedMs: nowMs() - startedAt,
      displayedKeyringCount: keyrings.length,
    });
    if (!isCurrent()) {
      return;
    }
    const result = this.memStore.updateState({ keyrings });
    this.traceKeyringPerf('update_memstore_keyrings.end', {
      elapsedMs: nowMs() - startedAt,
      displayedKeyringCount: keyrings.length,
    });
    return result;
  }

  /**
   * Mnemonic Phrase
   */
  generateMnemonic(): string {
    return bip39.generateMnemonic(import_english.wordlist);
  }

  async generatePreMnemonic(): Promise<string> {
    const password = this.#password;
    if (!password) {
      throw walletLockedError('generate_pre_mnemonic');
    }
    if (this.passwordRequiresVaultVerification) {
      await this.verifyCachedUnlockPasswordForWrite();
    }
    const mnemonic = this.generateMnemonic();
    const preMnemonics = await this.encryptor.encrypt(password, mnemonic);
    if (this.#password !== password) {
      throw walletLockedError('generate_pre_mnemonic_stale');
    }
    this.memStore.updateState({ preMnemonics });

    return mnemonic;
  }

  removePreMnemonics() {
    this.memStore.updateState({ preMnemonics: '' });
  }

  async getPreMnemonics(): Promise<any> {
    if (!this.memStore.getState().preMnemonics) {
      return '';
    }

    if (!this.#password) {
      throw walletLockedError('get_pre_mnemonics');
    }

    return await this.encryptor.decrypt(
      this.#password,
      this.memStore.getState().preMnemonics,
    );
  }

  /**
   * CreateNewVaultAndRestore Mnenoic
   *
   * Destroys any old encrypted storage,
   * creates a new HD wallet from the given seed with 1 account.
   *
   * @emits KeyringController#unlock
   * @param {string} seed - The BIP44-compliant seed phrase.
   * @returns {Promise<Object>} A Promise that resolves to the state.
   */
  createKeyringWithMnemonics(seed: string): Promise<any> {
    if (!bip39.validateMnemonic(seed, import_english.wordlist)) {
      return Promise.reject(new Error('background.error.invalidMnemonic'));
    }

    let keyring: any;
    return (
      this.persistAllKeyrings()
        .then(() => {
          return this.addNewKeyring(KEYRING_TYPE.HdKeyring, {
            mnemonic: seed,
            activeIndexes: [],
          });
        })
        .then(firstKeyring => {
          keyring = firstKeyring;
          return firstKeyring.getAccounts();
        })
        // .then(([firstAccount]) => {
        //   if (!firstAccount) {
        //     throw new Error('KeyringController - First Account not found.');
        //   }
        //   return null;
        // })
        .then(this.persistAllKeyrings.bind(this))
        .then(() =>
          this._setUnlocked({ scene: 'finish:createKeyringWithMnemonics' }),
        )
        .then(this.fullUpdate.bind(this))
        .then(() => keyring)
    );
  }

  updateHdKeyringIndex(keyring: KeyringInstance) {
    if (keyring.type !== KEYRING_TYPE.HdKeyring) {
      return;
    }
    if (this.keyrings.find(item => item === keyring)) {
      return;
    }
    const keryings = this.keyrings.filter(
      item => item.type === KEYRING_TYPE.HdKeyring,
    );
    keyring.index =
      Math.max(
        ...keryings.map(item => (item as any).index),
        keryings.length - 1,
      ) + 1;
  }

  DEV_GET_UNENCRYPTED_KEYRING_DATA() {
    const { unencryptedKeyringData, hasEncryptedKeyringData } =
      this.store.getState();
    return {
      unencryptedKeyringData,
      hasEncryptedKeyringData,
    };
  }

  /**
   * unencryptedKeyringData is saved in the store
   */
  savedUnencryptedKeyringData(): boolean {
    return 'unencryptedKeyringData' in this.store.getState();
  }

  /**
   * has seed phrase or private key in the store
   */
  hasEncryptedKeyringData(): boolean {
    return this.store.getState().hasEncryptedKeyringData;
  }

  /**
   * has unencrypted keyring data (not seed phrase or private key) in the store
   */
  hasUnencryptedKeyringData(): boolean {
    return (this.store.getState().unencryptedKeyringData?.length ?? 0) > 0;
  }

  async resetBooted() {
    this.beginKeyringMutation();
    const operation = this.captureWalletOperation();
    this.publishWalletMutation(operation, {
      ...operation.state,
      booted: undefined,
    });
  }

  async getUnencryptedKeyringTypes() {
    return (this.store
      .getState()
      .unencryptedKeyringData?.map(item => item.type) ?? []) as string[];
  }

  /**
   * Restore Keyring Helper
   *
   * Attempts to initialize a new keyring from the provided serialized payload.
   * On success, returns the resulting keyring instance.
   *
   * @param serialized
   * @param push
   */
  private async _restoreKeyringByKeyringSerializedData(
    serialized: KeyringSerializedData,
  ): Promise<any> {
    const { type, data } = serialized;
    const Keyring = this.getKeyringClassForType(type);
    const keyring =
      typeof this.onCreateKeyring === 'function'
        ? this.onCreateKeyring(Keyring)
        : new Keyring({});
    await keyring.deserialize(data);

    // getAccounts also validates the accounts for some keyrings
    await keyring.getAccounts();

    return keyring;
  }

  async syncExtensionData(vault: KeyringSerializedData[]) {
    await this.prepareKeyringMutation();
    const operation = this.captureWalletOperation();
    if (!this.#password || typeof this.#password !== 'string') {
      throw walletLockedError('sync_extension_data');
    }

    // restore mnemonic keyring
    const newVault = vault.map(item => {
      if (item.type === KEYRING_TYPE.HdKeyring) {
        return {
          ...item,
          data: {
            ...item.data,
            accounts: Object.keys(item.data.accountDetails),
          },
        };
      }
      // extension vault may carry repeated addresses; keep the first of each.
      // WalletConnect keyring stores account objects, leave those untouched.
      if (Array.isArray(item.data?.accounts)) {
        return {
          ...item,
          data: {
            ...item.data,
            accounts: item.data.accounts.filter(
              (account: unknown, idx: number, arr: unknown[]) =>
                typeof account !== 'string' ||
                arr.findIndex(
                  e =>
                    typeof e === 'string' &&
                    addressUtils.isSameAddress(e, account),
                ) === idx,
            ),
          },
        };
      }
      return item;
    });

    let oldKeyringSerializedData: KeyringSerializedData[] = [];

    const encryptedVault = this.store.getState().vault;
    if (!encryptedVault) {
      throw new Error('Cannot unlock without a previous vault');
    }

    oldKeyringSerializedData = (await this.encryptor.decrypt(
      this.#password,
      encryptedVault,
    )) as KeyringSerializedData[];

    const allAccounts = await this.getAllVisibleAccountsArray();

    const addedAccounts: KeyringEventAccount[] = [];

    const newKeyrings: KeyringInstance[] = await Promise.all(
      Array.from(newVault as any).map(
        this._restoreKeyringByKeyringSerializedData.bind(this) as any,
      ),
    );

    await Promise.all(
      newKeyrings.map(keyring =>
        this.displayForKeyring(keyring).then(newDisplayKeyring => {
          const newAccounts = newDisplayKeyring.accounts;

          newAccounts?.forEach(newAccount => {
            const newAccountExist = [
              ...(allAccounts ?? []),
              ...addedAccounts,
            ].some(
              existAddr =>
                addressUtils.isSameAddress(
                  newAccount?.address,
                  existAddr?.address,
                ) && keyring.type === (existAddr.type || existAddr.brandName),
            );

            if (!newAccountExist && newAccounts.length) {
              addedAccounts.push({
                ...newAccount,
                type: keyring.type as KEYRING_TYPE,
              });
            }
          });
        }),
      ),
    );

    this.assertWalletWriteCurrent(operation);
    await this.clearKeyrings();

    const mergeKeyringSerializedData = mergeVault(
      oldKeyringSerializedData,
      newVault,
    );

    await Promise.all(
      Array.from(mergeKeyringSerializedData).map(serialized =>
        this._restoreKeyring(serialized),
      ),
    );
    await this.persistAllKeyrings();

    await this._updateMemStoreKeyrings();

    addedAccounts.forEach(account => {
      this.emit('newAccount', account);
    });

    return addedAccounts;
  }

  async encryptWithPassword(content: any) {
    const password = this.#password;
    if (!password) {
      throw new Error('password can not be null');
    }
    if (this.passwordRequiresVaultVerification) {
      await this.verifyCachedUnlockPasswordForWrite();
    }
    const encrypted = await passwordEncrypt({
      data: content,
      password,
    });
    return encrypted;
  }

  async decryptWithPassword(str: string) {
    if (!this.#password) {
      throw new Error('password can not be null');
    }
    const decrypted = await passwordDecrypt({
      encryptedData: str,
      password: this.#password,
    });
    return decrypted;
  }
}

/* eslint-enable jsdoc/check-tag-names */
/* eslint-enable jsdoc/check-types */
/* eslint-enable jsdoc/no-types */
/* eslint-enable jsdoc/check-param-names */
/* eslint-enable jsdoc/require-param-description */
/* eslint-enable jsdoc/require-returns */
/* eslint-enable jsdoc/require-description */
