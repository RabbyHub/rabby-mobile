# `apps/mobile` Playbooks

This directory holds concrete implementation playbooks for areas inside
`apps/mobile`. It is **not** the whole project skill set: cross-cutting review,
performance, gesture, startup, testing and release policies live under the
repository-root `skills/` directory.

Full map: [`skills/README.md`](../../../skills/README.md).

## Review/performance entry points

Before changing stores, hooks, lists, Home-path logic or inactive Screens:

- performance classification and review routing: [`skills/rabby-mobile-performance-review/SKILL.md`](../../../skills/rabby-mobile-performance-review/SKILL.md)
- implementation playbook: [`apps/mobile/skills/perf-hooks.md`](./perf-hooks.md)
- gesture/shared-value animation: [`skills/rabby-mobile-gesture-animation-perf/SKILL.md`](../../../skills/rabby-mobile-gesture-animation-perf/SKILL.md)
- startup/unlock/account state: [`skills/rabby-mobile-startup-governance/SKILL.md`](../../../skills/rabby-mobile-startup-governance/SKILL.md)
- SQLite/persistence: [`skills/db-sync-write-scheduler/SKILL.md`](../../../skills/db-sync-write-scheduler/SKILL.md)

## Playbooks in this directory

| Area                                     | File                                                   |
| ---------------------------------------- | ------------------------------------------------------ |
| Address handling                         | [`address-handling.md`](./address-handling.md)         |
| Transaction scope                        | [`tx-scope.md`](./tx-scope.md)                         |
| Perf hooks / stores / lists              | [`perf-hooks.md`](./perf-hooks.md)                     |
| Scroll / status bar                      | [`scroll-and-statusbar.md`](./scroll-and-statusbar.md) |
| Bottom buttons                           | [`bottom-buttons.md`](./bottom-buttons.md)             |
| i18n                                     | [`i18n-translation.md`](./i18n-translation.md)         |
| Import cycles                            | [`import-cycles.md`](./import-cycles.md)               |
| DB sync writes (canonical skill pointer) | [`db-sync-writes.md`](./db-sync-writes.md)             |
| Debug pages                              | [`debug-pages.md`](./debug-pages.md)                   |
| Google Play release                      | [`google-play-release.md`](./google-play-release.md)   |
| Keychain upgrade                         | [`keychain-upgrade.md`](./keychain-upgrade.md)         |
| RNGH gestures                            | [`rngh-gestures.md`](./rngh-gestures.md)               |
| File sharing                             | [`file-share.md`](./file-share.md)                     |
