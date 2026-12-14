---
name: rabby-mobile-warden-policy
description: Diagnose Warden failures in Rabby Mobile Metro main and Worker bundles. Use for Global access check failed, Metro dependency check failed, WARDEN_METRO_REQUIRE_DENIED, or changes to Warden-RN/check.json and policy-over.json.
---

# Rabby Mobile Warden policy

Keep the first Warden error and the failing command, platform, entry file and build environment. If asked for a diagnosis, explain the cause and smallest justified fix. Edit permissions only when the task includes a fix.

## Identify the failing check

Run commands from `apps/mobile` unless noted. Check the installed version with `yarn why @rabby-wallet/warden-for-js` and inspect [metro.config.js](../../apps/mobile/metro.config.js). The RN serializer runs on standalone `--dev false` bundles. Main uses `index.js` and Worker uses `worker-src/worker.thread.ts`. A development bundle skips Warden. Record the pre-task diff of `Warden-RN/` before rebuilding.

| First diagnostic | What to investigate |
| --- | --- |
| `Global access check failed` | Collect each distinct package and global. `not listed` means the global key is missing. `not allowed to use` means its patterns do not match this package instance. |
| `Missing required`, JSON parse error, invalid regex or override | Check the policy directory, file, JSON shape and escaping. Check for a missing tracked file and preserve the approved scope. |
| `statically accesses global` with `global.disallow` | Investigate the new static access and the reason for the denial. An allowlist entry cannot resolve this conflict. |
| `Metro dependency check failed` or `Unknown Metro target` | Trace the caller and resolved target in this graph. Check aliases, relative imports, first-party paths and references to Metro internals. See [Import boundaries](#import-boundaries). |
| `Cannot protect`, missing factory, duplicate Metro ID or standalone bundle required | Inspect transforms, module IDs and serializer options. Leave global permissions unchanged. |
| Runtime `WARDEN_METRO_REQUIRE_DENIED` or `denied by policy` | For imports, capture `callerPackage` and `requestedModuleId` from the same build. For globals, trace the operation and the feature's fallback. Reproduce in a release-like build before requesting additional access. |

Warden checks imports and globals **before** writing the snapshot for that graph. A failed build can leave an older file. Use the error and installed source as primary evidence. See `src/rn.ts` and `src/plugin/policy-files.ts` in the installed Warden package.

## Trace the access before editing

1. Compare the lockfile, Yarn patches, dependency version, app imports and Metro/Babel resolution with the last working build. If many unrelated packages changed, verify the install with `yarn install --immutable` from the repo root.
2. Use the exact package label in the error. Warden joins nested `node_modules` installations with ` > `. `yarn why bn.js` explains dependency ancestry, which can differ from the bundled name.
3. Find the read or assignment in the resolved file and trace it to the mobile feature. If the diagnostic names an unfamiliar symbol such as `b1`, check the transformed factory and original source before treating it as a global API. Check optional probes, fallbacks and accidental imports. Explain any need for network, storage, native APIs or writes. Leave unexplained pairs unapproved.

## Check a reported pair

This read-only example checks an existing nested installation. Replace both arguments with the reported pair. An empty array means no rule matches. Snapshot values describe the last successful builds.

```sh
node - '@ethersproject/hdnode > bn.js' Buffer <<'NODE'
const fs = require('node:fs');
const [pkg, key] = process.argv.slice(2);
const read = file => JSON.parse(fs.readFileSync('Warden-RN/' + file, 'utf8'));
const rules = read('check.json')[key];
console.log('matching rules', rules?.filter(p => new RegExp(p).test(pkg)) ?? 'global missing');
for (const file of fs.readdirSync('Warden-RN').filter(f => /^policy\..+\.json$/.test(f))) {
  const row = read(file)[pkg];
  console.log(file, row?.global?.[key] ?? 'no recorded grant');
}
NODE
```

## Choose the smallest change

Keep `requireCheck`, import protection and sandbox enforcement intact. Avoid wildcard grants, automatic approval of detected globals and hand edits to `policy.*.json`. The empty-global optimization retains import guards and static checks.

### Static global access

For a justified `is not allowed to use global "Buffer"` failure, add only the reviewed pattern to the existing `Buffer` array in [check.json](../../apps/mobile/Warden-RN/check.json). For `not listed`, create the missing global key with a one-element array. Preserve the sort order and anchor the entire escaped label. This example reconstructs a rule already in the repository.

```diff
     "^@ethersproject/hash > bn\\.js$",
+    "^@ethersproject/hdnode > bn\\.js$",
     "^@ethersproject/providers > bn\\.js$",
```

Here `bn.js/lib/bn.js` reads `window.Buffer`. The double backslash in JSON produces a literal dot match in the regex. This rule excludes a top-level `bn.js` and other nested copies. A static read normally needs only the check entry.

### Dynamic globals and writes

`check.json` approves pairs across all four graphs without distinguishing `r` from `rw`. Within a graph Warden merges uses across the package and a detected write wins. Review mode changes even when the build passes.

For required dynamic access missed by analysis, review the exact package key in [policy-over.json](../../apps/mobile/Warden-RN/policy-over.json) and the corresponding check rule together. A manual `global.allow` mode replaces the detected mode. Use `r` for reads and justify the specific assignment for `rw`. Check `global.disallow` first.

### Import boundaries

Fix unintended resolution first. A third-party `require('.')` resolving to the app entry calls for checking `babel.config.js`. For an intentional app adapter, review the exact caller's `metroRequire.allow` path relative to `apps/mobile`, including `./`. See the existing WalletConnect and Mixpanel shims. The target must exist in the affected graph. Global allowlist changes cannot authorize imports.

## Verify the repair

Re-run the failing command with its original environment. For shared policy changes, verify both platforms and both entries. From `apps/mobile`, these checks write temporary main bundles and refresh the tracked snapshots.

```sh
(
  set -e
  out=$(mktemp -d)
  for platform in android ios; do
    node node_modules/react-native/cli.js bundle --dev false --platform "$platform" \
      --entry-file index.js --bundle-output "$out/$platform.bundle"
  done
  node scripts/check-warden-worker.cjs
  git diff -- Warden-RN
)
```

The Worker check serializes each platform's Worker twice on one graph and compares code, maps and original Metro outputs. Compare the four `policy.<platform>.<entry>.json` snapshots with the pre-task state, including removals, new writes, import edges and exceptions. Exercise the affected feature for runtime issues. Report the package, global or target, access mode, source location, rationale, commands, results and any unverified path.
