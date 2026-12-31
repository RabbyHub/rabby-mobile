# Rabby Mobile Skills Index

Start here when you need the project's review, performance or app-specific guidance.
There are two intentionally separate locations:

- `skills/<name>/SKILL.md` — **cross-cutting skills**. Canonical source of truth for
  review policy, performance classification, gesture/animation design, startup
  governance, testing and release workflows.
- `apps/mobile/skills/*.md` — **app-local playbooks**. Concrete implementation
  guidance for areas inside `apps/mobile`.

A tool that only scans `apps/mobile/skills/*` must still follow the root skill
paths below; the two directories are not duplicates of each other.

## Review and performance

| Surface | Read |
| --- | --- |
| Outbound PR review, severity, inline output, dedupe | [`skills/rabby-mobile-code-review/SKILL.md`](./rabby-mobile-code-review/SKILL.md) |
| Security policy: supply chain, secrets, signing, external input, remote data, debug, network | [`skills/rabby-mobile-security/SKILL.md`](./rabby-mobile-security/SKILL.md) |
| Warden for React Native, Metro build failures and package permissions | [`skills/rabby-mobile-warden-policy/SKILL.md`](./rabby-mobile-warden-policy/SKILL.md) |
| Every PR: performance impact classification and specialist routing | [`skills/rabby-mobile-performance-review/SKILL.md`](./rabby-mobile-performance-review/SKILL.md) |
| Home, stores, hooks, selectors, lists, render fan-out, inactive Screens | [`apps/mobile/skills/perf-hooks.md`](../apps/mobile/skills/perf-hooks.md) |
| Gesture / shared-value animation, swipe chrome, tab highlight, pager settle, animated text | [`skills/rabby-mobile-gesture-animation-perf/SKILL.md`](./rabby-mobile-gesture-animation-perf/SKILL.md) |
| Startup, unlock, keyring, visible/current account state, first Home readiness | [`skills/rabby-mobile-startup-governance/SKILL.md`](./rabby-mobile-startup-governance/SKILL.md) |
| SQLite writes, resource persistence, batching, reset, clear cache | [`skills/db-sync-write-scheduler/SKILL.md`](./db-sync-write-scheduler/SKILL.md) |
| Deterministic lifecycle or performance evidence in the real app | [`skills/mobile-testable-component-boundaries/SKILL.md`](./mobile-testable-component-boundaries/SKILL.md) |
| Import graph, barrels, service boundaries, module reachability | [`apps/mobile/skills/import-cycles.md`](../apps/mobile/skills/import-cycles.md) |

The routing trigger is semantic, not path-only: shared services, stores,
storage adapters, native modules and package changes can affect startup or Home
without living under those Screen directories.

## App-local playbooks

| Area | Read |
| --- | --- |
| Address comparison and address-keyed storage | [`apps/mobile/skills/address-handling.md`](../apps/mobile/skills/address-handling.md) |
| Built-in transaction scope (`ga`, `PRE_EXEC_SCOPE`) | [`apps/mobile/skills/tx-scope.md`](../apps/mobile/skills/tx-scope.md) |
| Perf hooks / stores / lists | [`apps/mobile/skills/perf-hooks.md`](../apps/mobile/skills/perf-hooks.md) |
| Scroll and status-bar "scroll to top" policy | [`apps/mobile/skills/scroll-and-statusbar.md`](../apps/mobile/skills/scroll-and-statusbar.md) |
| RNGH gestures (one gesture per detector, `ScrollView`/`FlatList` `simultaneousHandlers`) | [`apps/mobile/skills/rngh-gestures.md`](../apps/mobile/skills/rngh-gestures.md) |
| Bottom buttons and footer spacing | [`apps/mobile/skills/bottom-buttons.md`](../apps/mobile/skills/bottom-buttons.md) |
| i18n locale files | [`apps/mobile/skills/i18n-translation.md`](../apps/mobile/skills/i18n-translation.md) |
| Import cycles | [`apps/mobile/skills/import-cycles.md`](../apps/mobile/skills/import-cycles.md) |
| DB sync writes (pointer to the canonical skill) | [`apps/mobile/skills/db-sync-writes.md`](../apps/mobile/skills/db-sync-writes.md) |
| Debug / probe / migration-diagnostic screens | [`apps/mobile/skills/debug-pages.md`](../apps/mobile/skills/debug-pages.md) |
| Google Play release metadata | [`apps/mobile/skills/google-play-release.md`](../apps/mobile/skills/google-play-release.md) |
| Keychain upgrades | [`apps/mobile/skills/keychain-upgrade.md`](../apps/mobile/skills/keychain-upgrade.md) |
| Local file sharing | [`apps/mobile/skills/file-share.md`](../apps/mobile/skills/file-share.md) |

## Other cross-cutting skills

| Area | Read |
| --- | --- |
| Test taxonomy and selection | [`skills/rabby-mobile-testing/SKILL.md`](./rabby-mobile-testing/SKILL.md) |
| Typography and font compatibility | [`skills/rabby-mobile-typography/SKILL.md`](./rabby-mobile-typography/SKILL.md) |
| Foldable / Duo layout | [`skills/rabby-mobile-foldable-layout/SKILL.md`](./rabby-mobile-foldable-layout/SKILL.md) |
| Responsive layout | [`skills/rabby-mobile-responsive-layout/SKILL.md`](./rabby-mobile-responsive-layout/SKILL.md) |
| iOS header icons | [`skills/rabby-mobile-ios-header-icons/SKILL.md`](./rabby-mobile-ios-header-icons/SKILL.md) |
| PR-ready watch / incoming review handling | [`skills/mobile-pr-ready-watch/SKILL.md`](./mobile-pr-ready-watch/SKILL.md) |
| Pre-publish release flow | [`skills/mobile-prepublish-release/SKILL.md`](./mobile-prepublish-release/SKILL.md) |
| Temporary feature-test release | [`skills/tmp-feature-test-release/SKILL.md`](./tmp-feature-test-release/SKILL.md) |
| Go / universal-link well-known files | [`skills/go-rabby-io-well-known/SKILL.md`](./go-rabby-io-well-known/SKILL.md) |
| Yarn patch maintenance | [`skills/yarn-patch-maintainer/SKILL.md`](./yarn-patch-maintainer/SKILL.md) |
