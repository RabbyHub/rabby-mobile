---
name: rabby-pbkdf2-kdf
description: Use when adding or changing password-encrypted data in apps/mobile (RNEncryptor, appEncryptorApi, keyring vault/booted, keychain wrapping, cloud backups, pre-generated mnemonics) or KDF iteration counts. New writes default to 600,000 iterations and must not specify it manually; existing ciphertext is read by its own metadata, keeps its original version when overwritten, and is never upgraded implicitly.
---

# Rabby PBKDF2 / KDF Conventions

For the full background see `apps/mobile/src/devdocs/pbkdf2-iterations.md`; the
implementation lives in `apps/mobile/src/core/services/encryptor.ts`.

## Rules

1. **New writes use the default; do not specify 600k manually.** `DEFAULT_KDF_VERSION`
   is 600,000 iterations. Use `appEncryptorApi` or `new RNEncryptor()` directly; do not
   pass `keyDerivationOptions: DERIVATION_OPTIONS_OWASP2023`, and do not write
   `KDF_REGISTRY[KDF_VERSION_PBKDF2_600000]` in business code. When the default is raised
   later, these call sites follow automatically.
2. **Specify 5k explicitly only when it must be pinned.** For example, when old data must
   be written in the old format for compatibility, pass `LEGACY_DERIVATION_OPTIONS` and
   add a comment next to it explaining why.
3. **Leave existing data alone.** When overwriting existing ciphertext, use
   `encryptInheriting(password, value, current)` to keep its own version; for keyring
   `vault` / `booted`, use `encryptKeyringState` (same semantics). Do not rewrite existing
   ciphertext just because the default changed.
4. **Always read by the ciphertext's own metadata.** `decrypt` / `decryptWithDetail` do not
   depend on the instance's write version. Legacy ciphertext without metadata is always
   read as 5k and is never guessed as 600k; 600k ciphertext must carry `kdf` metadata.
5. **Automatic upgrade is off by default.** `isVaultUpdated` only requires an upgrade when
   `upgradeExistingVaults: true`. Production startup does not enable it; migrating old
   vaults goes through the dedicated flow with backup and rescue (see
   RabbyHub/rabby-mobile#2483). Do not simply turn this switch on.
6. **Cross service boundaries through serviceApi.** Business code and tests get encryption
   from `@/core/serviceApi/appEncryptor` (`no-runtime-service-imports`). When a test needs
   5k data, use `appEncryptorApi.encryptInheriting(password, value, '{}')`: an envelope
   without metadata inherits 5k.

## Current State at a Glance

| Data                                         | Write version                               | When overwriting existing data                                                             |
| -------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| keyring `vault` / `booted`                   | New wallets default to 600k                 | Keeps the original version; old wallets are not auto-upgraded                              |
| Cloud backup files                           | New files default to 600k                   | Keeps the original file's version; falls back to 5k when unreadable (`encryptCloudBackup`) |
| Pre-generated mnemonics                      | Default 600k                                | Always new data                                                                            |
| keychain wrapping (biometrics)               | Default 600k                                | No inheritance; every rewrite uses the default                                             |
| Perps (`keyringService.encryptWithPassword`) | `@metamask/browser-passworder` default 900k | Does not go through `RNEncryptor`                                                          |

## Compatibility and Performance

- Apps older than 0.7.2 do not understand `kdf` metadata and cannot read 600k ciphertext:
  restoring a new cloud backup fails, and a 600k keychain wrapping makes biometric unlock
  fail (password unlock is required).
- On Android, `react-native-aes-crypto` implements PBKDF2 in pure Java, so 600k can take
  on the order of seconds. Before putting new data on a hot path (startup, unlock,
  biometrics), evaluate the derivation count and measure on a real device.

## Tests

- `src/core/services/encryptor.test.ts`: default version, explicit 5k,
  `encryptInheriting`, upgrade policy, metadata compatibility.
- `src/core/services/keyringVaultUpgrade.integration.test.ts`: the production default
  encryptor does not upgrade old wallets; verified upgrade behavior with
  `upgradeExistingVaults: true`.
- `src/core/utils/cloudBackup.test.ts`: new backups use 600k, overwrites keep the
  original version, restore does not write back.
