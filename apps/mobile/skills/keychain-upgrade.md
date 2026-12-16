---
name: mobile-keychain-upgrade
description: When patching, forking, or upgrading `react-native-keychain` in `apps/mobile`, review the historical 8.2.0 Android business patch, preserve only the behavior that Rabby still depends on, and revalidate the repo-specific keychain integration points before changing package wiring.
---

# Mobile Keychain Upgrade

Use this note when working on any of these:

- upgrading `react-native-keychain`
- refreshing a Yarn patch for `react-native-keychain`
- rebuilding the local fork under `packages/react-native-keychain`
- debugging Android biometric keychain migration behavior

## Historical Patch Source

The older `8.2.0` Yarn patch and local runtime package were deleted from the
worktree, but the patch is still available in git history.

Use this command to inspect it:

```bash
commit=$(git rev-list --all -- \
  .yarn/patches/react-native-keychain-npm-8.2.0-ff8c16b501.patch | tail -n 1)
git show "$commit":.yarn/patches/react-native-keychain-npm-8.2.0-ff8c16b501.patch
```

Do not rely on memory. Re-read the patch before assuming which behavior came from upstream and which came from Rabby.

## Business-Impacting Changes From The Old 8.2.0 Patch

These are the changes that affected real Android behavior and should be consciously re-evaluated during later upgrades.

### 1. Conceal Was Removed From The Android Path

The patch:

- commented out `com.facebook.conceal:conceal` in `android/build.gradle`
- stopped registering `CipherStorageFacebookConceal`
- deleted `CipherStorageFacebookConceal.java`

Implication:

- Rabby intentionally stopped depending on Facebook Conceal on Android.
- Any future patch or fork should not silently reintroduce Conceal as the default legacy fallback.

### 2. Missing Cipher Marker Defaults Were Changed From Conceal To RSA

The patch changed `PrefsStorage` so that when the stored cipher marker is missing, the entry resolves to `KnownCiphers.RSA` instead of `KnownCiphers.FB`.

Implication:

- This is migration-critical for older Android entries that were stored without the marker.
- If a later upstream version changes fallback behavior, verify that Rabby can still interpret marker-missing legacy RSA entries.

### 3. Android User Authentication Handling Was Customized

The patch changed `KeychainModule.java` to:

- catch `"User not authenticated"` cases
- hold pending read/write state
- launch `KeyguardManager.createConfirmDeviceCredentialIntent(...)`
- resume the original `get` or `set` flow from `onActivityResult`
- support prompt title/description keys

Implication:

- This was not cosmetic. It changed how Android re-prompts for device credentials during keychain operations.
- If upstream changes authentication handling, compare behavior carefully instead of assuming equivalent UX.

### 4. Android Key Generation/Auth Policy Was Modified

The patch changed both AES and RSA cipher storage code paths so that auth-related key generation parameters were no longer left entirely at upstream defaults.

Observed changes included:

- plumbed `accessControl` through encryption calls
- made auth requirements conditional instead of always-on in RSA key generation
- changed RSA auth validity duration from `5` seconds to `1`
- changed AES key-generation behavior in auth-related settings as well

Implication:

- These are behavior changes, not refactors.
- Do not blindly copy them into a newer upstream version; verify whether upstream already fixed the original problem or whether Rabby still needs a subset of these changes.

### 5. RSA Biometrics Read Flow Changed In Upstream 9.0.0

The older Rabby-flavored `8.2.0` RSA path always routed biometrics reads through the interactive auth handler before decrypting. During the `9.0.0` investigation, upstream was found to behave differently:

- it first attempted RSA decrypt non-interactively
- it only fell back to `askAccessPermissions(...)` when Android threw `UserNotAuthenticatedException`
- this produced visibly different UX on some devices even when the configured auth validity window looked similar

Implication:

- Do not assume that matching `keystoreUserAuthenticationValidityDurationSeconds` is enough to preserve behavior.
- During upgrades, verify both the key generation policy and the RSA decrypt control flow.
- If Rabby still requires “every biometrics read should re-prompt” semantics for the RSA path, the upstream decrypt flow may need to be patched back to the interactive-first behavior.

### 6. Android Session-Reuse Testing Should Stay Explicit

This repo now exposes an Android-only experiment option:

- JS option: `androidAuthPromptPolicy`
- Native flag passed to the library: `androidAllowAuthenticatedSessionReuse`

Expected use:

- default business behavior stays `interactive-first`
- `allow-authenticated-session-reuse` is only an explicit Android experiment/probe path
- do not silently flip the default business path to the session-reuse behavior just because upstream does it

Implication:

- when evaluating future upstream releases, test both policies on the same entry
- treat “strict always re-prompt” and “allow time-based authenticated session reuse” as two separate behaviors, not one vague auth setting

### 7. Verify Android auth-bound StrongBox keys before switching credentials

The production v9 fork prefers StrongBox for authenticated AES-GCM writes.
On some devices key generation succeeds, the prompt succeeds, and then the
StrongBox rejects the operation:

- Xiaomi and Redmi, Motorola edge 50/60, Honor and OPPO report
  `VERIFICATION_FAILED` (-30), on the write or on every later read.
- Galaxy Z Flip7, Galaxy S26, Pixel and Solana Seeker report
  `KEY_USER_NOT_AUTHENTICATED` (-26) on the write's data step, although
  Keystore accepted the token when the operation began. An expired token
  fails earlier, as `UserNotAuthenticatedException`, and is not this signal.

- Verify both encrypted fields with the reloaded candidate key. A -30 or a
  post-begin -26 on an independent second StrongBox candidate allows a TEE
  attempt with the same authentication requirements. The candidate's
  round-trip decrypt keeps a post-begin rejection as thrown; the read path
  still reports it as `UserNotAuthenticatedException` so it can prompt
  again. Persist the incompatible build fingerprint per service only with a
  verified replacement. Retry StrongBox on the next write after an OS build
  change.
- Any failure while generating or checking a StrongBox candidate (generation
  error, wrong properties, unexpected key location) allows a one-off TEE
  attempt, the same as the original library's fallback. Generation takes no
  user authentication, so it never establishes device incompatibility. The
  TEE key must pass the same checks.
- A cancelled prompt, transient error, failed persistence or unreadable
  existing ciphertext never establishes device incompatibility.
- API 31+ distinguishes TEE from StrongBox. On older releases check hardware
  backing. Keep the existing no-auth key policy separate.
- A missing slot uses the original service alias. Read and write the alternate
  slot marker with the ciphertext and cipher marker. Keep the active key
  until the replacement commits. Explicit reset clears both aliases.
- Keep reads non-destructive. Offer recovery through user-verified password
  re-enrollment only when the password origin is known to be user-set.
- Preserve the slot format when upgrading the fork or enabling the v10
  comparison backend in production. Older builds cannot resolve an alternate
  alias without this metadata support.
- Test a fresh enrollment, a second interactive unlock after the five-second
  window, a process restart, and a cancelled replacement. Verify the actual
  key location on affected and unaffected hardware.

## Current Repo Integration Notes

Today this repo uses two keychain lines:

1. Default business path:
   [`@rabby-wallet/react-native-keychain-9`](../../../packages/react-native-keychain-9)

2. Future migration and non-production comparison path:
   [`react-native-keychain@10.x`](../src/core/apis/keychain.ts), maintained as
   a Yarn patch in
   [`.yarn/patches`](../../../.yarn/patches/react-native-keychain-npm-10.0.0-rabby.patch)

Production stays on v9. Regression and development builds can switch the
current facade between v9 and v10 from the Keychain testkit. A persisted v8
selection is coerced to v9; v8 is no longer linked into either native app.

If you rename Android package classes in either line, also keep:

- [`apps/mobile/react-native.config.js`](../react-native.config.js)

in sync, because this repo already hit autolinking collisions between the local fork and the official package.

## Upgrade Checklist

When refreshing a patch or rebasing the local fork to a newer upstream version:

1. Re-read the historical `8.2.0` patch from git.
2. Classify each old change as one of:
   - still required business behavior
   - already fixed upstream
   - obsolete workaround
3. Verify Android behavior for these cases:
   - current service metadata read
   - current service official read
   - current service official read plus Rabby app-layer decrypt
   - probe write/read on the official package
   - marker-missing legacy mock entry
   - repeated prompt regression case: after clearing and recreating a biometrics entry, run the same decrypt action twice with a delay and confirm that both reads still prompt
   - explicit Android session-reuse comparison: run the same read once with `interactive-first` and once with `allow-authenticated-session-reuse`, then repeat after delays to confirm the difference is really caused by prompt policy
4. Treat changes to auth validity duration, key aliasing, or fallback cipher selection as migration-sensitive.
5. If you touch package names or ReactPackage class names, re-check autolinking output before assuming Gradle will resolve the right package.

## Reporting

When finishing a keychain upgrade or patch refresh, report:

- which upstream version you evaluated
- which historical 8.2.0 behaviors were intentionally preserved
- which historical behaviors were dropped as obsolete
- whether marker-missing legacy RSA entries were tested
- whether official read and app-layer decrypt both succeeded on Android
- whether the repeated decrypt prompt case matched the expected Rabby behavior
- whether the explicit Android session-reuse probe behaved differently from the strict interactive-first path
