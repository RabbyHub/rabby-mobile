# Sign-only packages

The weekly regression package is built, signed, published and optionally
announced by the private CI repository. Its
default `build_mode=ci` checks this repository out, runs the unsigned build
(`apps/mobile/scripts/unsigned/build-unsigned-ios.sh` for iOS), signs it on the
selected macOS runner and publishes the result.

This directory only keeps `build-unsigned-android.sh` for local unsigned
builds. The public repository never signs, uploads or triggers a release: the
request CLI, signing, publishing and notification all live in the private
packaging repository.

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

## Signing and publishing

Uploading and triggering the private sign-only workflow is owned by the private
packaging repository. Build the unsigned artifact here, then use that
repository's `scripts/sign-only/request.mjs` with the developer's own `gh`
identity. Nothing in this public repository can dispatch a signing or release
workflow.
