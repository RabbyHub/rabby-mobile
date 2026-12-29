---
name: rabby-mobile-security
description: Rabby Mobile frontend security policy. Use when adding, changing, or reviewing dependencies and native dependencies, yarn patches, encryption and persistence, display or transfer of private keys / seed phrases / passwords, transaction editors, previews, proposal queues, signing and confirmation, dApp WebView and bridge, external input (deeplinks, QR scans, WalletConnect), remote config and API data, logs / analytics / Sentry, debug entry points, or network configuration. Extend the rules by their goal to unlisted cases and refer exceptions to a human.
---

# Rabby Mobile Frontend Security

## Goal

Protect users' private keys, seed phrases, passwords, and assets.

Assume any of these can be malicious: dependencies (including transitive
ones), remote services, dApp pages, and external input.

## How To Use

- The rules are principles, not an exhaustive list. For a case they do not
  cover, reason from the Goal; do not allow something just because it is not
  listed.
- If a rule really has to be broken (for example a dependency that must run an
  install script), do not decide it yourself. State which rule, why, and the
  mitigation, and hand it to a human. Once approved, leave a comment next to the
  code explaining the exception.
- Where a dedicated playbook exists (see Related Guides), it owns the details.
  Do not redefine them here.

Sensitive data means: private keys, seed phrases, passphrases, passwords,
decrypted vaults, and keystores.

## 1. Supply Chain

1. Dependencies outside the `@rabby-wallet` and `@debank` scopes (and the
   `npmPreapprovedPackages` allowlist in `.yarnrc.yml`) must pass the 15-day age
   gate (`npmMinimalAgeGate`). Adding to the allowlist needs human approval.
   - The same applies to CocoaPods, Gradle, and Maven. Where no tool enforces
     it, check the release date by hand.
2. Every dependency change gets a security review:
   - Least privilege: grant only what the code path we use needs, including
     permissions pulled in by Android manifest merge and iOS usage
     descriptions.
   - Scrutinize any dependency that can make network requests.
   - A PR that adds a dependency declares its permissions in the description:
     what it can access (network, storage, native permissions, keys or
     secrets), which of those our code path uses, and how the rest is kept
     unused or blocked. Reviewers treat a missing declaration as a finding.
3. Yarn patches, vendored code, and forks are dependency changes too (maintain
   patches with `yarn-patch-maintainer`).
   - Dependencies come only from the official registry: no git, URL, or tarball
     sources.
   - Do not add third-party mirrors or build-on-demand sources such as JitPack
     for native dependencies.
4. No npm install scripts (`enableScripts: false`).
5. Pin exact versions:
   - JS dependencies are checked by `yarn check:pinned-dependencies`.
   - Native dependencies use no dynamic versions (`+`, `latest`, `SNAPSHOT`).
   - Commit `Podfile.lock` with the dependency change.
6. Dev-only dependencies must not ship in the production bundle. Use them only
   as type imports or behind build-time constants (`__DEV__`, babel-inlined env).

## 2. Encryption And Storage

1. New writes use at least 600,000 PBKDF2 iterations. Existing ciphertext keeps
   its own iteration count and is never upgraded implicitly. See
   `apps/mobile/skills/pbkdf2-kdf.md`.
2. Never persist sensitive data in plaintext: not in MMKV, SQLite, files, log
   files, or caches. Store it only through the encryptor, the keyring vault, or
   the keychain.
3. Cloud backups upload only encrypted content (`encryptCloudBackup`).

## 3. Exposure Of Sensitive Data

1. Sensitive data never leaves the device over the network, including Sentry,
   analytics, and API parameters.
   - `scrubSentryPayload` in `core/sentry.ts` is a backstop, not a guarantee. Do
     not put sensitive values into Error messages, logs, or breadcrumbs, even
     invalid ones.
   - Analytics rules: `apps/mobile/skills/mixpanel-analytics.md`.
2. No sensitive values in logs. `@rabby-wallet/rabby-logger` only redacts values
   wrapped in `mask()`; it detects nothing on its own.
3. No sensitive values left on the clipboard:
   - Copy sensitive data only through `RNHelpers.setSensitiveClipboard`.
   - Clear the clipboard after sensitive data is pasted
     (`onPastedSensitiveData`).
4. No sensitive values in screenshots, screen recordings, or app-switcher
   snapshots:
   - Add screens that show or take sensitive input to `PROTECTED_SCREENS` in
     `hooks/native/sensitiveScene.ts`.
   - Global modals that show it set `preventScreenshotOnModalOpen: true`.
5. Pass sensitive values between screens through `SecretVault`; route params
   carry only the vault ID.
   - Never keep sensitive values in Zustand, Context, or other global state.
   - Drop them right after use. Clear values that were never retrieved when a
     flow is abandoned or the wallet locks.
6. Inputs for sensitive data disable autocorrect, suggestions, and autofill.

## 4. Signing And Transactions

1. Every signature needs user confirmation, and what the user sees is what gets
   signed: the spender, recipient, amount, chain ID, and typed data shown must
   match what is signed.
   - No path may skip confirmation, whether started by an internal feature or
     from outside.
   - Business code that calls `apisKeyring.sign*` without a confirmation UI is
     a violation unless it is an approved exception.
   - For changes to transaction actions, previews, simulation, queues or
     signing, follow each affected flow to its last confirmation and signer.
     Trace new requests separately from existing proposals and replacements.
     Include unchanged callers, single and batch actions, direct inputs,
     balance or maximum shortcuts and their callbacks. Fixed proposals must
     be read-only. An edit on a mutable transaction requires a fresh review.
   - Trace the original request, the final preview and simulation, and the
     bytes passed to each signer. Identify any reused transaction, typed data
     or digest. Compare the reviewed fields and calldata with the signing
     payload. Checking a stored hash against its own source cannot establish
     what the user reviewed.
   - Vary the request, preview and stored payload one at a time, keeping
     the other two fixed. If reviewed data is missing or differs from the
     signing payload, verify zero signer calls and no successful approval.
     Include an unchanged request and a valid edit followed by review as
     positive controls. Use a mock signer or label the evidence as a static
     trace.
2. Built-in transactions declare a scope: `apps/mobile/skills/tx-scope.md`.
3. Compare business addresses with `isSameAddress`:
   `apps/mobile/skills/address-handling.md`.

## 5. External Input

External input is untrusted: dApp pages and WebView messages, deeplinks and
Universal Links, QR scans, WalletConnect, remote APIs and config, and clipboard
content.

1. External input must never directly trigger signing, transfers, exports, or
   security-setting changes. At most it takes the user to a screen that asks for
   confirmation.
2. The dApp origin comes from native navigation events
   (`core/bridges/useBackgroundBridge.ts`), never from what the page reports:
   - iframes do not get the provider;
   - a cross-origin navigation rebuilds the bridge.
3. Parse deeplink parameters against an allowlist. A deeplink cannot open an
   arbitrary screen or pass arbitrary params.
4. WebView:
   - Inject only scripts bundled with the app.
   - Local pages (`LocalWebView`) load no remote resources in production and
     stay isolated from dApps.

## 6. Remote Code And Remote Data

1. No hot updates, `eval`, or `new Function`, and no executing remote code or
   remote rich text. This applies to dependencies, transitive ones included.
2. Remote data is data only. It cannot decide security choices such as the
   recipient, contract or spender address, or the signing flow. Address-like
   data needs a local check, for example `DEX_SPENDER_WHITELIST` for swaps.
3. Remote config (`core/config/online.ts`) controls only switches unrelated to
   security. It cannot turn on debug or logging capabilities or relax a security
   policy.

## 7. Re-authentication

These actions require re-verifying the user first (`AuthenticationModal2024`):

- exporting a private key or seed phrase;
- changing the password;
- turning off security settings such as the whitelist or biometrics;
- deleting an account.

## 8. Debug Capabilities

Debug screens, debug switches, mock entry points, and diagnostic exports must be
unreachable in production builds and cannot be turned on remotely.

- Gate them with build-time constants (`isNonPublicProductionEnv`, `__DEV__`).
- Gates fail closed: a missing build parameter is treated as production.

Page layout: `apps/mobile/skills/debug-pages.md`. Exports:
`apps/mobile/skills/file-share.md`.

## 9. Network

Use HTTPS only. Production builds do not relax ATS or
`network_security_config`: no cleartext traffic and no user-installed
certificates.

## When Changing Or Reviewing

1. Decide which of the areas above the change touches. Route by meaning, not by
   path: shared services, stores, native modules, and dependency upgrades can
   reach them indirectly.
2. Follow sensitive values and external input through the data flow, into
   callers and downstream code. Do not judge from the diff alone.
3. Cite the rule a problem breaks (for example "3.4"). When unsure, state the
   missing evidence instead of reasoning from memory.
4. Hand exceptions to a human as described in How To Use.
5. For PR reviews, output format and dependency-change escalation follow
   `skills/rabby-mobile-code-review/SKILL.md`.

## Related Guides

| Area                                | Guide                                      |
| ----------------------------------- | ------------------------------------------ |
| KDF and encrypted data              | `apps/mobile/skills/pbkdf2-kdf.md`         |
| Keychain upgrades                   | `apps/mobile/skills/keychain-upgrade.md`   |
| Analytics                           | `apps/mobile/skills/mixpanel-analytics.md` |
| Built-in transaction scope          | `apps/mobile/skills/tx-scope.md`           |
| Address comparison                  | `apps/mobile/skills/address-handling.md`   |
| Debug pages                         | `apps/mobile/skills/debug-pages.md`        |
| File export and sharing             | `apps/mobile/skills/file-share.md`         |
| Yarn patches                        | `skills/yarn-patch-maintainer/SKILL.md`    |
| PR review and dependency escalation | `skills/rabby-mobile-code-review/SKILL.md` |
