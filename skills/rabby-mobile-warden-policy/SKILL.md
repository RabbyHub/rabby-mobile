---
name: rabby-mobile-warden-policy
description: Diagnose @rabby-wallet/warden-for-js RN failures in Rabby Mobile Metro main and Worker bundles. Use for Global access check failed, Metro dependency check failed, WARDEN_METRO_REQUIRE_DENIED, denied by policy, or edits to Warden-RN/check.json and policy-over.json.
---

# Rabby Mobile Warden policy

Record the first Warden diagnostic, failing command, platform, entry, architecture and build environment. For a diagnosis, explain the cause and smallest justified fix. Only change permissions when the task includes a fix. Apply the [security policy](../rabby-mobile-security/SKILL.md) when reviewing new capabilities.

## Locate the failure

Run commands from `apps/mobile`. Check `yarn why @rabby-wallet/warden-for-js` and [metro.config.js](../../apps/mobile/metro.config.js). The outer `/rn` serializer protects standalone `--dev false` builds. Metro development requests pass through. Main uses `index.js`, Worker uses `worker-src/worker.thread.ts`.

| First diagnostic | Next check |
| --- | --- |
| `Missing required`, invalid JSON or regex | Check the resolved `Warden-RN` directory, tracked inputs and escaping. Restore missing inputs from the correct revision. |
| `Global access check failed` | `not listed` means the global key is absent. `not allowed to use` means no rule matches that exact package. |
| `statically accesses global` with `global.disallow` | Trace the new access and reason for denial. Explicit denials take precedence over both grants and approval. |
| `Metro dependency check failed` or `Unknown Metro target` | Trace the caller, actual target, Babel rewrites and Metro aliases in that graph. Check private Metro loader references separately. |
| `Cannot protect`, missing factory, duplicate ID or standalone bundle required | Inspect transforms, module IDs and serializer options. Leave permissions unchanged. |
| Runtime `WARDEN_METRO_REQUIRE_DENIED` | Capture `callerPackage` and `requestedModuleId` from the same build and resolve the ID with that build's module map. |
| Runtime `denied by policy` or missing functionality | Trace the property, operation and fallback in the resolved dependency. A denied dynamic read may return `undefined`. Reproduce the affected feature with a protected build. |

Save existing reports outside the repo before reproducing. Warden writes local `Warden-RN/policy.<platform>.<entry>.json` **after** checks and successful serialization. Failed builds can leave stale reports. Use the error and installed source first. Only edit the two input files below.

## Decide whether to grant access

Compare dependency versions, lockfile, patches, app imports and transform settings with the last good build. For widespread changes verify `yarn install --immutable` from the repo root. Warden labels nested installations by physical path, e.g. `@ethersproject/hdnode > bn.js`. Use the exact label in the diagnostic.

Check `RCT_NEW_ARCH_ENABLED` and `ORG_GRADLE_PROJECT_newArchEnabled` together. Legacy builds resolve MMKV, QuickCrypto and Base64 under distinct `-legacy` names. Save reports between architecture or channel runs because their filenames contain only the platform and entry. Inspect log arguments before approving `console`. The legacy QuickCrypto transform strips key-bearing logs on every channel.

Find the read or assignment in the installed source and transformed factory. Trace its caller and fallback. Check whether a dependency update or accidental import explains the request. Document the feature, access mode and reason, especially for networking, storage, native APIs or writes. Leave unexplained requests unapproved. Keep the import guards, `requireCheck` and enforcement enabled. Never bulk-approve a generated report.

### Static access and build approval

[check.json](../../apps/mobile/Warden-RN/check.json) maps each global to an array of package regexes shared across the four graphs. A justified static read usually needs only a check entry. Add one anchored, escaped pattern to the existing array, or create the key if missing. This example matches the nested copy that reads `window.Buffer` in `bn.js/lib/bn.js`.

```json
{ "Buffer": ["^@ethersproject/hdnode > bn\\.js$"] }
```

Merge examples into the existing objects. Preserve other reviewed entries. The double backslash in JSON makes the dot literal. Avoid broad wildcards. Test the exact label and a similar unapproved name.

For a missing key, the gesture-handler patch reads the optional diagnostic callback `__RABBY_ON_RNGH_SHARED_GESTURE__`. Its entire check entry is `"__RABBY_ON_RNGH_SHARED_GESTURE__": ["^react-native-gesture-handler$"]`. The app installs the callback only in non-public builds. This static read needs no manual write grant.

### Dynamic access and writes

[policy-over.json](../../apps/mobile/Warden-RN/policy-over.json) uses literal package names. A computed key or alias may require a manual grant. For example, WalletConnect reads `global?.NetInfo` to check connectivity and subscribe to changes. The following excerpts show the matching entries in the two files.

`policy-over.json`

```json
{ "@walletconnect/utils": { "global": { "allow": { "NetInfo": "r" } } } }
```

`check.json`

```json
{ "NetInfo": ["^@walletconnect/react-native-compat$", "^@walletconnect/utils$"] }
```

If these entries already exist, verify the main bundle report shows `rw` for the compat package installing `global.NetInfo` and `r` for the consumer. Check native NetInfo initialization and exercise an offline-to-online transition before changing permissions.

The check alone cannot grant a missing dynamic permission. A manual grant also requires approval. Use `r` for reads and `rw` only for a verified assignment or definition, such as the React Native polyfills. Static permissions merge across a package with writes taking precedence. A manual mode **replaces** that result. Review mode changes in the output even when checks pass because the same regex approves both modes. Preserve the existing Reanimated and Gesture Handler compatibility exceptions. Both still undergo static checks and guarded imports.

### Imports

Fix unintended resolution first. For example, a third-party `require('.')` must stay relative to the package in [babel.config.js](../../apps/mobile/babel.config.js). Never grant access to the app entry to work around a rewrite. For an intentional app adapter, review the exact caller's `metroRequire.allow` path relative to `apps/mobile`, including `./`. See the WalletConnect and Mixpanel storage shims. The target must exist whenever the caller appears in a graph. Global approval cannot authorize imports.

## Verify

Re-run the original failing command and environment. For shared changes verify both platforms and entries. These commands write temporary main bundles and serialize each Worker twice against its original Metro graph.

```sh
(
  set -e
  out=$(mktemp -d)
  node --test scripts/warden-policy.test.cjs
  for platform in android ios; do
    node node_modules/react-native/cli.js bundle --dev false --platform "$platform" \
      --entry-file index.js --bundle-output "$out/$platform.bundle"
  done
  node scripts/check-warden-worker.cjs
  git diff -- Warden-RN
)
```

Compare all four local reports to a known good run, including new writes, removed grants, import edges and exceptions. To test on devices, regenerate the packaged Worker with `yarn buildworker:prod:android` or `yarn buildworker:prod:ios`, rebuild the corresponding release-like app and exercise the affected flow. Report the evidence and any unverified path.
