# Warden for React Native

The mobile workspace pins `@rabby-wallet/warden-for-js` to `4.1.1` from npm.
Metro uses the package's `@rabby-wallet/warden-for-js/rn` entry for standalone
bundles built with `--dev false`. Development requests use the original serializer.

The RN serializer enables `skipSandboxForEmptyGlobals` for release builds.
Factories that need no global permissions or aliases skip the global wrapper.
Package-level import guards and `check.json` still apply to every dependency.

## Policy review

For blocked builds and permission changes, follow the
[Warden troubleshooting guide](../../../skills/rabby-mobile-warden-policy/SKILL.md).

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
