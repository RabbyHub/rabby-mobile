# Sign-only packages

The weekly regression package is built, signed, published and optionally
announced by the private CI repository (`rabby-mobile-sign-only.yml`). Its
default `build_mode=ci` checks this repository out, runs the unsigned build
(`apps/mobile/scripts/unsigned/build-unsigned-ios.sh` for iOS), signs it on the
selected macOS runner and publishes the result.

This directory only keeps the signing helpers that the private workflow checks
out (`prepare-signing-keychain.sh`, `cleanup-signing-keychain.sh`,
`sign-android.sh`) plus `publish.mjs`, which prepares a manual broker request
for the legacy "upload a locally built artifact" flow.

## Build an unsigned package locally

Use the unsigned build scripts:

```bash
# Android APK (production identity, unsigned)
bash scripts/unsigned/build-android.sh \
  --channel production --kind apk --out-dir dist/unsigned/production

# Android AAB (production identity, unsigned; the default kind)
bash scripts/unsigned/build-android.sh \
  --channel production --kind aab --out-dir dist/unsigned/production

# iOS archive (macOS only; install Pods first if needed)
yarn ios:installpod
bash scripts/unsigned/build-unsigned-ios.sh dist/unsigned/production
```

The Android script writes `dist/unsigned/production/app-release-unsigned.apk`
or `.aab` depending on `--kind`; the iOS script writes
`dist/unsigned/production/RabbyMobile.xcarchive` (plus a `.zip`).

## Upload and trigger the legacy broker flow

The legacy flow uploads an unsigned artifact to the fe-opcode broker and prints
a `gh workflow run` command for the private sign-only workflow. It needs a
fe-opcode JWT. The dashboard stores one in `localStorage` after login; the JWT
login tab can also produce one. Keep it in an ignored environment variable
rather than command history.

```bash
export OPFE_SIGN_ONLY_SERVICE_URL=https://rabby-fe-opcode-service.dbkops.com
export OPFE_SIGN_ONLY_TOKEN='<fe-opcode JWT>'

node scripts/sign-only/publish.mjs \
  --platform android \
  --file dist/unsigned/production/app-release-unsigned.apk \
  --source-sha "$(git rev-parse HEAD)" \
  --prepare
```

The command prints a `gh workflow run ...` command. Run that command yourself
with your own GitHub identity; fe-opcode does not store a GitHub token or
trigger workflows on your behalf. Add `--notify-lark` to request the CI/CD Lark
notification after signing.

`--workflow-ref` rewrites the `--ref` of the prepared `gh workflow run`
command, i.e. the branch in the workflow's own repository. It does **not**
select the rabby-mobile build branch; the private workflow takes that as a
separate `build_ref` input.

The private workflow only downloads from the broker path for the same sign
request, requires the SHA-256 passed to the workflow to match the downloaded
artifact, and refuses packages marked as built from a dirty source tree. The
dirty flag is best-effort build metadata, not an attestation: `publish.mjs`
always reports the real `git status` result, so only trigger signing from
reviewed commits.

Signing requests can also be prepared from the `仅签名打包` page in the
fe-opcode dashboard, including the Lark notification toggle.

## Signing controls

Who can dispatch the private workflow is governed by the private CI repository
access; restrict it to the trusted release group. The Android
credential must be a dedicated regression keystore that is never shared with
the Play upload or store key.

## Runner keychain

The iOS job does not depend on the operator's login keychain. The private
workflow creates a per-run keychain under `$RUNNER_TEMP`, imports the `match`
certificate into it, sets the key partition list, seeds the WWDR
intermediates and removes stale same-name provisioning profiles from both
`~/Library/MobileDevice/Provisioning Profiles` and Xcode's
`~/Library/Developer/Xcode/UserData/Provisioning Profiles` cache.

## Artifact download proxy

The download step honors the `SIGN_ONLY_DOWNLOAD_PROXY` repository variable or
the ambient `HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY` environment. It forces
HTTP/1.1 and retries transient failures; use this on machines where a direct
connection to `download.rabby.io` is slow or drops HTTP/2 streams.

## Upload through a proxy

`publish.mjs` PUTs the artifact directly to a presigned S3 URL. When the direct
cross-border upload is too slow, route only that upload through an HTTP proxy:

```bash
node scripts/sign-only/publish.mjs \
  --platform android \
  --file dist/unsigned/production/app-release-unsigned.apk \
  --prepare --proxy http://127.0.0.1:7890
```

`OPFE_SIGN_ONLY_PROXY` works as the environment-variable equivalent. The proxy
must accept HTTP `CONNECT`; credentials in the URL are supported.

Run the publisher tests with:

```bash
yarn sign-only:test
```
