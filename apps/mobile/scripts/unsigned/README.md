# Unsigned builds (regression / production)

One build per channel, always **unsigned** and always accompanied by an
attestation. Everything downstream consumes that artifact:

- a second machine rebuilds it and compares hashes (cross-check);
- the signer signs it (credentials come from the environment, as today);
- the publish step uploads its Sentry symbols before releasing.

```
yarn unsigned:android [production|regression|<out-dir>]
yarn unsigned:ios     [<out-dir>]
```

Output goes to `dist/unsigned/<channel>/` (ignored by git):

| file                                                 | meaning                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| `app-release-unsigned.aab` / `RabbyMobile.xcarchive` | the artifact to compare and to sign                                      |
| `attest.json`                                        | hashes + toolchain fingerprint + determinism contract/normalization list |
| `report.md`                                          | the same, human readable                                                 |
| `delivery/RabbyMobile.xcarchive.zip`                 | the export-ready archive to hand to the signer                           |

The raw iOS `RabbyMobile.xcarchive.zip` is deliberately unsigned: it is the
reproducibility input and its `.app` tree is what `attest.json` hashes.
`delivery/RabbyMobile.xcarchive.zip` is a copy of `export-prepared`, ad-hoc
signed with `RabbyMobileRelease.entitlements`, so exporting it with Xcode keeps
push, associated domains, iCloud and communication-notification entitlements.
Never hand the raw archive to a signer for a production export.

## Determinism rules

1. **Artifact hashes must match** between builders: the contract list,
   normalization list and artifact/tree hashes are hard failures. The toolchain
   fingerprint (Xcode version+build, NDK/build-tools, Node, Ruby/CocoaPods,
   Gradle wrapper) is recorded for diagnosis; `compare.mjs` reports toolchain
   differences as warnings when the artifact hashes agree. Builders should
   still use the project-pinned toolchain; install paths, host patch versions
   and other installed SDKs are diagnostic only.
2. **Canonical build environment**: ambient `RABBY_MOBILE_*` variables are
   dropped except the business inputs (`RABBY_MOBILE_CODE`, `_KR_PWD`,
   `_SAFE_API_KEY`, `_WALLETCONNECT_PROJECT_ID`, `_MIXPANEL_TOKEN`), and
   debug-only knobs are pinned to production-safe values.
3. **Normalization is a last resort**, and every applied step is listed in
   `attest.json → normalization`.

   Current steps:

   - `plist:semantic` — every `Info.plist` carries Xcode's `BuildMachineOSBuild`;
     the digest ignores that key.
   - `assets.car:semantic` — `actool` writes a wall-clock `Timestamp` and the
     host `DumpToolVersion`; the digest uses `assetutil --info` without them.
     The executable is hashed byte for byte like every other file. ld64's
     non-determinism (duplicate `_objc_msgSend` GOT slots and the order of the
     synthesised objc stubs) is removed **before** hashing by
     `scripts/unsigned/canonicalize-got.mjs`, which rewrites those references to
     one canonical slot and re-derives `LC_UUID`. Both slots bind the same symbol,
     so behaviour is unchanged; two independently linked binaries then agree
     byte for byte. Set `RABBY_MOBILE_IOS_CANONICALIZE_GOT=false` to skip it.

   Because the canonicaliser also rewrites the compiler's escaping-closure path
   lengths, the checkout path no longer shapes the artifact. `build_root` is
   therefore diagnostic only; `RABBY_MOBILE_IOS_BUILD_ROOT` accepts `self`
   (default: build in place), `tmp-channel` (`/tmp/rabby-mobile-ios-<channel>`)
   or an absolute path.

## Determinism measures in the build

- Metro module ids are stable hashes (not traversal-order integers);
- `BUILD_TIME` comes from the commit (`ZERO_AR_DATE`), not the clock;
- native code is compiled with `-ffile-prefix-map` (both `/tmp` and
  `/private/tmp` spellings) so `__FILE__`/debug records are path independent;
- `-Wl,--build-id=none` (lld otherwise hashes toolchain paths into the id);
- the RN Gradle plugin's generated `react_native_dev_server_ip` resource is
  rewritten to `127.0.0.1`;
- Sentry's collect-modules task is disabled (it writes `modules.json` into a
  source directory).

## Comparing two builders

```
node scripts/unsigned/compare.mjs a/attest.json b/attest.json
```

Exit code 0 when the contract list and artifact/tree hashes agree. Toolchain
differences are reported as warnings, and host-only differences (paths, Ruby,
other installed SDKs) as notes; neither fails the comparison by itself.

## Publishing

Signing, upload and notification are owned by the private packaging
repository. The public repository stops at the unsigned artifact (plus its
attestation): it never signs, uploads to S3/Sentry or posts to Lark.

- **Android**: `build-android.sh` writes `app-release-unsigned.aab` / `.apk`
  plus the hash attestation; `compare.mjs` compares two builders.
- **iOS**: `build-unsigned-ios.sh` writes the raw `RabbyMobile.xcarchive`
  (plus a `.zip`) for hash comparison, and
  `delivery/RabbyMobile.xcarchive.zip` for signing; the private pipeline signs
  the delivery archive with fastlane match and exports the IPA.
