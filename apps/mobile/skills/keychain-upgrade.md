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

The production v9 fork prefers StrongBox for authenticated AES-GCM writes. The
v10 comparison backend mirrors the same verified-write, TEE fallback and
alternate-slot policy.
On some devices key generation succeeds, the prompt succeeds, and then the
StrongBox rejects the operation:

- Xiaomi and Redmi, Motorola edge 50/60, Honor and OPPO report
  `VERIFICATION_FAILED` (-30), on the write or on every later read.
- Galaxy Z Flip7, Galaxy S26, Pixel and Solana Seeker report
  `KEY_USER_NOT_AUTHENTICATED` (-26) on the write's data step, although
  Keystore accepted the token when the operation began. Missing, mismatched
  or expired authorization at cipher initialization can instead surface as
  `UserNotAuthenticatedException`.

Limit silent write retries to a new auth-bound AES-GCM entry. Check the current
slot under the writer mutex. Existing entries, including legacy and partial
entries, keep their original migration and replacement behavior.
Only a successful system prompt followed
by `UserNotAuthenticatedException` during encryption or verification allows
one silent retry. Keep the same candidate key and the module mutex, suspend
the writer for 200 ms, then use fresh ciphers. Reuse both ciphertexts if
only verification failed. Verify both fields with the reloaded key before
committing. Never prompt, provision a new key or downgrade the security
level as part of this retry. A failed retry rethrows the original failure.
Skip the retry if it would fall outside the five-second window. Only after
a recovered write, the immediate setup verification read must reuse the
session or fail without prompting. Keep its password check and leave
the usual prompt, cancellation and five-second key policies unchanged.

Only the retry path queries Android's last authentication time (API 35+).
Use the authenticator from the prompt and report bounded relative ages at
failure and immediately before the retry. An age of -1 means no matching record and -2
means unavailable. Keep raw timestamps, identifiers and credential data
out of telemetry. Recovered writes use `android-keychain-write-recovered`
after commit. Failures retain the existing error fingerprint.

- Verify both encrypted fields with the reloaded candidate key. A -30 or a
  post-begin -26 on an independent second StrongBox candidate allows a TEE
  attempt with the same authentication requirements. The candidate's
  round-trip decrypt preserves the post-begin rejection. An interactive
  read can still request its initial prompt on `UserNotAuthenticatedException`.
  Each write tries StrongBox
  first.
- Any failure while generating or checking a StrongBox candidate (generation
  error, wrong properties, unexpected key location) allows a one-off TEE
  attempt without a second StrongBox candidate, the same as the original
  library's fallback. The TEE key must pass the same checks.
- A cancelled prompt, transient error, failed persistence or unreadable
  existing ciphertext never moves the write to the TEE.
- API 31+ distinguishes TEE from StrongBox. On older releases check hardware
  backing. Keep the existing no-auth key policy separate.
- A missing slot uses the original service alias. Read and write the alternate
  slot marker with the ciphertext and cipher marker. Keep the active key
  until the replacement commits. Explicit reset clears both aliases.
- Keep reads non-destructive. Offer recovery through user-verified password
  re-enrollment only when the password origin is known to be user-set.
- Preserve the slot format when upgrading the fork or enabling the v10
  comparison backend in production. Older builds that predate the slot
  metadata cannot resolve an alternate alias.
- Test a fresh enrollment, a second interactive unlock after the five-second
  window, a process restart, and a cancelled replacement. Verify the actual
  key location on affected and unaffected hardware.

### 8. Keep Android read recovery inside the original request

Mirror this policy in the v9 fork and the v10 patch. After a failed AES-GCM
decrypt, reload the live key under the existing mutex. Require the same
authentication policy. Never generate a key, switch slots, fall back to
another security level, or delete an entry during a read retry.

- Auth-bound reads require a successful prompt on this request. Retry an
  authorization refusal once after 200 ms. For a verification failure (-30)
  or unsupported operation (-100), retry immediately only if KeyInfo confirms
  StrongBox. Stay inside both the original key validity period and five seconds.
- AES-GCM without Keystore authentication allows only the two StrongBox
  cases. Keep the existing JS device prompt before returning any credential.
- Exclude cancelled prompts, expired operations, permanently invalidated
  keys, session reuse, legacy migration and silent post-write verification.
  Re-decrypt both fields with fresh ciphers. Skip the automatic rewrite on
  a recovered read so migration cannot trigger another prompt.
- Keep the first error for failure grouping. Use the retry outcome and
  second failure kind for diagnosis. Only explicit permanent invalidation
  permits the invalidation flow. Only offer wallet password recovery when
  the password is known to be user-set.
- If both attempts on an auth-bound key report `auth_required`, offer the
  existing optional setup after the user chooses password unlock. Never reset
  the entry or start enrollment without consent and password verification.
- Stop a superseded read before a JS prompt, migration or callback. Never
  renew the session for a cancelled read that did not submit credentials.
  A successful unlock can unmount its screen and already renews the session
  in the lock API.
- In Sentry, `android-keychain-read-recovered` means both fields decrypted.
  Inspect `keychain_request_result` for the subsequent prompt, payload or
  wallet check. A result of `cancelled` includes dismissed or superseded
  requests. `android-keychain-recovered-write-verification` is the
  separate setup check. Use `android-set-password-guide-result` for the
  Home submission outcome. After a confirmed password change, inspect
  `guide_cleanup_failure` for a failed preference update, Perps reset or
  both, even when credential refresh also failed. These events describe
  different stages and must never be added together to count failures.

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

The v10 patch mirrors the v9 auth-bound StrongBox policy and its tests:
`CipherStorageKeystoreAesGcm.encryptVerified` verifies the StrongBox candidate
before publishing it, `VerifiedKeyWrite.kt` owns the slot and fallback policy,
and `DataStorePrefsStorage.kt` commits credentials and slot in one snapshot.
Both lines use `stagedAndroidWrites` so a failed read or write keeps the live
entry.

If you rename Android package classes in either line, also keep:

- [`apps/mobile/react-native.config.js`](../react-native.config.js)

in sync, because this repo already hit autolinking collisions between the local fork and the official package.

## Keeping v9 And v10 In Parity

The two lines share the same business contract. **When you change one line,
check whether the other line needs the same change and port it in the same
branch.** Do not leave a v9-only fix waiting for a later "sync" task: the
facade can switch to v10 in any non-production build, so a missing port shows
up as a regression on the Keychain testkit.

What "port it" means, depending on the change:

- Android Kotlin behavior (cipher storage, `VerifiedKeyWrite`, `KeychainModule`,
  prefs/slot state, result handlers): apply the same edit to the v10 native
  sources inside
  [`.yarn/patches/react-native-keychain-npm-10.0.0-rabby.patch`](../../../.yarn/patches/react-native-keychain-npm-10.0.0-rabby.patch)
  and to the v9 fork under `packages/react-native-keychain-9`.
- Android unit tests: port the matching test files into the v10 patch
  (`android/src/test/java/com/oblador/keychain/...`). The v9 tests use package
  `com.rabbywallet.keychain9`; the v10 patch uses `com.oblador.keychain`, so
  rename the package instead of copying blindly.
- JS adapter changes: mirror `apps/mobile/src/core/apis/keychainV9_0_0.ts` in
  `keychainV10_0_0.ts` (for example both set `stagedAndroidWrites`), and mirror
  the matching test edits in `keychainV10_0_0.test.ts`.
- Policy docs: update this file when the shared policy changes, so the next
  session sees the same description for both lines.

The two lines are not byte-identical: v9 is a fork, v10 is a Yarn patch. Rebuild
the v10 patch from the pristine package instead of hand-editing the patch file:

1. Unpack pristine `react-native-keychain@10.0.0` (from the Yarn cache or the
   published tarball) and keep a working copy of the patched package.
2. Apply the changes to the working copy.
3. Regenerate the patch with `git diff --cached --binary` in a repo whose base
   commit is the pristine package, then replace the patch file under
   `.yarn/patches/`.
4. Verify the patch applies cleanly to a fresh pristine copy with
   `patch -p1`, and diff the result against the working copy.
5. Refresh the patch checksum in `yarn.lock` with
   `yarn install --mode=update-lockfile`, then run a full `yarn install` so the
   linked package matches the new patch.
6. Re-run the Android unit tests (`./gradlew :react-native-keychain:testDebugUnitTest`),
   the keychain/biometrics JS suites, and `tsc -p tsconfig.typecheck.json --noEmit`.

Do not add state that only one line has. The StrongBox retry policy for example
stores nothing between writes on either line (`fd460f4069`): every auth-bound
write tries StrongBox first. If a v9 change introduces new persisted state,
either port it to v10 or explain in the PR why the two lines intentionally
diverge.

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
