import type { normalizePersistedKeyringState } from '../storage/keyringStateMigration';
import RNEncryptor, { DERIVATION_OPTIONS_OWASP2023 } from './encryptor';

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
    encryptor: new RNEncryptor({
      keyDerivationOptions: DERIVATION_OPTIONS_OWASP2023,
      onDerivationDiagnostic,
    }),
  };
}
