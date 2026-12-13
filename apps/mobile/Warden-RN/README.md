# Warden for React Native

Metro uses `@rabby-wallet/warden-for-js/rn` for standalone bundles built with
`--dev false`. Development requests use the original serializer. This branch pins
the integration build through the root Yarn resolution and
`apps/mobile/vendor/warden-for-js.tgz`. The published 4.0.3 package alone does
not contain the RN entry. Once the new package is published, pin that version
in `apps/mobile/package.json` and remove the local resolution, archive and ignore
exception together, then regenerate the lockfile.

The RN serializer enables `skipSandboxForEmptyGlobals` for release builds.
Factories that need no global permissions or aliases skip the global wrapper.
Package-level import guards and `check.json` still apply to every dependency.

## Policy review

- `policy.<platform>.<entry>.json` records the effective permissions for each
  main or Worker graph. Review changes by package. A nested installation has
  its own key, for example `react-use > tslib`.
- `check.json` matches each global to an explicit list of anchored package
  names. The baseline comes from the Android and iOS bundles. Review new
  capabilities before adding an entry. Builds fail if this file is absent,
  malformed or a grant is missing.
- `policy-over.json` contains runtime permissions for computed properties
  and aliases, including React Native polyfills and the local global alias
  in `whatwg-fetch`. Reanimated and Gesture Handler retain their existing
  global sandbox exceptions. Both still undergo static checks and use guarded
  Metro imports.
- WalletConnect and Mixpanel resolve to two app-owned storage adapters in
  `metro.config.js`. Only those exact paths are approved. Babel preserves
  directory-relative imports so third-party dependencies do not load the
  mobile entry point.

## Regression checks

After installing dependencies and building the workspaces, run
`node scripts/check-warden-worker.cjs` from `apps/mobile`. The check serializes
each platform's Worker twice using the same Metro graph, compares code and
source maps and verifies that Metro retained the original modules and outputs.
Rebuild both Worker assets and both main applications when changing permissions.
A debug launch with Metro's development bundle does not test runtime enforcement.
