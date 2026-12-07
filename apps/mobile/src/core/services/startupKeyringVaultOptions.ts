import type { normalizePersistedKeyringState } from '../storage/keyringStateMigration';
import RNEncryptor from './encryptor';

type StartupRecovery = Pick<
  ReturnType<typeof normalizePersistedKeyringState>,
  'recoverySource' | 'persistenceBlocked'
>;

export function createStartupKeyringVaultOptions(
  recovery: StartupRecovery,
  onDerivationDiagnostic?: NonNullable<
    ConstructorParameters<typeof RNEncryptor>[0]
  >['onDerivationDiagnostic'],
) {
  return {
    allowVaultMaintenance:
      recovery.recoverySource === 'keyring-primary' &&
      recovery.persistenceBlocked !== true,
    // Default KDF (600k) is the vault upgrade target.
    encryptor: new RNEncryptor({ onDerivationDiagnostic }),
  };
}
