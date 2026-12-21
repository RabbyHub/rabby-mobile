---
description: Use when adding or changing state, stores, hooks, atoms, or Jotai/Zustand usage in apps/mobile. Defines the Zustand-first rule, the Jotai transitional policy, the atom-to-store mapping, and the review checklist.
---

# State Management: Zustand First, Jotai Transitional

Jotai is deprecated. New state must use Zustand; existing Jotai is kept only
for incremental migration.

## Hard rule

- New global or shared state uses Zustand:
  - app-wide stores: `src/store/*`
  - scene/local stores: `zCreate` from `@/core/utils/reexports`
  - persisted preferences: `zustandByMMKV`
  - React consumption: `useActivityStore(store, selector)` or a store selector
- Do not add new `jotai` imports, `atom`, `useAtom`, `useSetAtom`,
  `useAtomValue`, `jotai/utils`, or `atomWithStorage`.
- Existing Jotai code may stay during migration. When touching a Jotai file,
  migrate that file only when the change is directly related; do not perform a
  repository-wide migration inside an unrelated fix.
- `no-jotai-atom` is a warning, not an error. Do not silence or downgrade it.
  The warning count is a migration budget: it must not increase.

## Allowed exceptions

Use Jotai only when one of these is true, and state the reason in the PR:

- a third-party adapter requires it;
- a test/devtools fixture deliberately mirrors a legacy atom.

Exceptions must not introduce new business state or a new wallet-critical
state path.

## Mapping

| Legacy Jotai                      | Use                                               |
| --------------------------------- | ------------------------------------------------- |
| `atom(initial)`                   | `zCreate` store                                   |
| `useAtom(atom)`                   | `useActivityStore(store, selector)` or `useStore` |
| `useSetAtom(atom)`                | store action/selector                             |
| derived `atom(get => ...)`        | store selector or scene-level derived value       |
| `atomWithStorage` / `jotai/utils` | `zustandByMMKV`                                   |
| `useAtomCallback`                 | store action                                      |
| `selectAtom`                      | selector                                          |
| `getDefaultStore`                 | the owning store API                              |

Follow `apps/mobile/skills/perf-hooks.md` for selector locality, subscription
boundaries, and render fan-out. State-library choice belongs here; performance
shape belongs there.

## Migration checklist

1. Keep the change scoped to the file or scene being fixed.
2. Preserve existing persistence keys and migration behavior.
3. Use selectors that return the smallest stable slice.
4. Never mutate Zustand state directly.
5. Add or update focused tests for selector identity, stale updates, and
   cleanup when the state is shared.

## Review checklist

- New `jotai` import: request the Zustand equivalent or a written exception.
- New atom in a wallet-critical path: blocking unless the exception is
  accepted by the feature owner.
- Existing Jotai change: confirm the warning count did not increase.
- State moved from Screen-local to store: verify there is one owner and no
  duplicate fetch/refresh authority.
  EOF
