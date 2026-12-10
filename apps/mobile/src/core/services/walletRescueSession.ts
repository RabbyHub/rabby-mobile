import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import {
  is600kKeyringState,
  readKdfBackupSnapshots,
  type KeyringKdfBackupSnapshot,
} from '../storage/keyringKdfBackup';
import type {
  PersistedKeyringState,
  readKeyringStateRecord,
} from '../storage/keyringStateMigration';

type RescueSnapshot = KeyringKdfBackupSnapshot & {
  status: 'current' | 'history' | 'staged';
};

export type WalletRescueBackup = Pick<
  RescueSnapshot,
  'id' | 'createdAt' | 'passwordOrigin' | 'status'
>;

export type WalletRescueCredential = {
  kind: 'mnemonic' | 'privateKey';
  value: string;
};

type SnapshotResult = {
  snapshots: RescueSnapshot[];
  invalid: boolean;
};

export function isEmptyWalletBootstrap(state: PersistedKeyringState) {
  // Cold startup can create a built-in boot marker when the primary file is
  // missing. An explicit reset persists empty account metadata or a new vault.
  return (
    typeof state.booted === 'string' &&
    state.vault === undefined &&
    state.kdfBackupId === undefined &&
    state.publicAccountSnapshot === undefined &&
    state.unencryptedKeyringData === undefined &&
    state.hasEncryptedKeyringData === false &&
    isRecord(state.passwordState) &&
    state.passwordState.origin === 'built-in'
  );
}

export function selectWalletRescueSnapshots(
  primary: ReturnType<typeof readKeyringStateRecord>,
  storage: Parameters<typeof readKdfBackupSnapshots>[0],
): SnapshotResult {
  const { snapshots, confirmedBackupId, invalid } =
    readKdfBackupSnapshots(storage);
  if (primary.status === 'valid') {
    const { kdfBackupId } = primary.value;
    // A readable primary without the association may represent a cleared or
    // independently replaced wallet. Keep the previous backup inaccessible.
    if (typeof kdfBackupId !== 'string' || !kdfBackupId) {
      if (!isEmptyWalletBootstrap(primary.value)) {
        return { snapshots: [], invalid: false };
      }
    } else if (is600kKeyringState(primary.value)) {
      const snapshot = snapshots.find(item => item.id === kdfBackupId);
      if (
        !snapshot ||
        (confirmedBackupId && confirmedBackupId !== kdfBackupId)
      ) {
        return { snapshots: [], invalid: true };
      }
      return {
        snapshots: [{ ...snapshot, status: 'current' }],
        invalid: false,
      };
    }
  }

  const confirmed = snapshots.find(item => item.id === confirmedBackupId);
  if (confirmed) {
    return { snapshots: [{ ...confirmed, status: 'history' }], invalid: false };
  }

  return {
    snapshots: snapshots.map(snapshot => ({ ...snapshot, status: 'staged' })),
    invalid: invalid || !!confirmedBackupId,
  };
}

type SystemAuthentication =
  | { status: 'authenticated'; password?: string }
  | { status: 'cancelled' | 'unavailable' };

type AuthenticationResult =
  | { status: 'authenticated'; credentials: WalletRescueCredential[] }
  | {
      status:
        | 'cancelled'
        | 'unavailable'
        | 'invalid'
        | 'wrongPassword'
        | 'rateLimited';
    };

type AuthenticationMethod =
  | { kind: 'password'; password: string }
  | { kind: 'system' };

type RescueDependencies = {
  readSnapshots: () => Promise<SnapshotResult>;
  canAccess: () => boolean;
  authenticateSystem: (
    readStoredPassword: boolean,
  ) => Promise<SystemAuthentication>;
  decrypt: (password: string, ciphertext: string) => Promise<unknown>;
  builtInPassword: string;
  attempts: {
    isBlocked: () => boolean;
    recordFailure: () => void;
    reset: () => void;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function getCredentials(vault: unknown): WalletRescueCredential[] | null {
  if (!Array.isArray(vault)) return null;

  const result: WalletRescueCredential[] = [];
  for (const keyring of vault) {
    if (!isRecord(keyring) || typeof keyring.type !== 'string') return null;
    if (keyring.type === KEYRING_TYPE.HdKeyring) {
      const mnemonic = isRecord(keyring.data) && keyring.data.mnemonic;
      // Some HD keyrings intentionally contain only public account data.
      if (typeof mnemonic === 'string' && mnemonic.trim()) {
        result.push({ kind: 'mnemonic', value: mnemonic });
      }
    } else if (keyring.type === KEYRING_TYPE.SimpleKeyring) {
      if (!Array.isArray(keyring.data)) return null;

      for (const value of keyring.data) {
        if (
          typeof value !== 'string' ||
          !/^(?:0x)?[0-9a-f]{64}$/i.test(value)
        ) {
          return null;
        }
        result.push({ kind: 'privateKey', value });
      }
    }
  }
  return result;
}

export function createWalletRescueSession({
  readSnapshots,
  canAccess,
  authenticateSystem,
  decrypt,
  builtInPassword,
  attempts,
}: RescueDependencies) {
  let authenticating = false;

  return {
    async listBackups() {
      if (!canAccess()) return { backups: [], invalid: false };
      const { snapshots, invalid } = await readSnapshots();
      if (!canAccess()) return { backups: [], invalid: false };

      const backups: WalletRescueBackup[] = snapshots.map(
        ({ id, createdAt, passwordOrigin, status }) => ({
          id,
          createdAt,
          passwordOrigin,
          status,
        }),
      );
      return { backups, invalid };
    },

    async authenticate(
      id: string,
      method: AuthenticationMethod,
      isSessionActive: () => boolean,
    ): Promise<AuthenticationResult> {
      const canContinue = () => canAccess() && isSessionActive();
      if (authenticating || !canContinue()) return { status: 'unavailable' };
      if (attempts.isBlocked()) return { status: 'rateLimited' };

      authenticating = true;
      try {
        const { snapshots } = await readSnapshots();
        if (!canContinue()) return { status: 'unavailable' };
        const snapshot = snapshots.find(item => item.id === id);
        if (!snapshot) return { status: 'invalid' };

        const { passwordOrigin } = snapshot;
        if (
          (passwordOrigin === 'user' && method.kind !== 'password') ||
          (passwordOrigin === 'auto-generated' && method.kind !== 'system')
        ) {
          return { status: 'unavailable' };
        }

        let password = method.kind === 'password' ? method.password : undefined;
        if (
          method.kind === 'system' ||
          passwordOrigin === 'built-in' ||
          (builtInPassword && password === builtInPassword)
        ) {
          const useStoredPassword =
            method.kind === 'system' && passwordOrigin !== 'built-in';
          const auth = await authenticateSystem(useStoredPassword);
          if (!canContinue()) return { status: 'unavailable' };
          if (auth.status !== 'authenticated') return { status: auth.status };
          if (useStoredPassword) password = auth.password;
          if (passwordOrigin === 'built-in' && method.kind === 'system') {
            password = builtInPassword;
          }
        }
        if (!password) return { status: 'unavailable' };

        const state: unknown = JSON.parse(snapshot.rawState);
        if (!isRecord(state)) return { status: 'invalid' };

        let vault: unknown;
        try {
          if (
            typeof state.booted === 'string' &&
            (await decrypt(password, state.booted)) !== 'true'
          ) {
            throw new Error('Invalid booted payload');
          }
          if (!canContinue()) return { status: 'unavailable' };
          vault =
            typeof state.vault === 'string'
              ? await decrypt(password, state.vault)
              : [];
        } catch {
          if (!canContinue()) return { status: 'unavailable' };
          attempts.recordFailure();
          if (attempts.isBlocked()) return { status: 'rateLimited' };
          return { status: 'wrongPassword' };
        }

        if (!canContinue()) return { status: 'unavailable' };
        const credentials = getCredentials(vault);
        if (!credentials) return { status: 'invalid' };

        // The primary wallet or the independent backup may have changed while
        // system authentication or password derivation was in progress.
        const latest = await readSnapshots();
        if (!canContinue()) return { status: 'unavailable' };
        if (
          !latest.snapshots.some(
            item =>
              item.id === id &&
              item.status === snapshot.status &&
              item.rawState === snapshot.rawState &&
              item.passwordOrigin === snapshot.passwordOrigin,
          )
        ) {
          return { status: 'invalid' };
        }

        attempts.reset();
        return { status: 'authenticated', credentials };
      } catch {
        return { status: 'invalid' };
      } finally {
        authenticating = false;
      }
    },
  };
}
