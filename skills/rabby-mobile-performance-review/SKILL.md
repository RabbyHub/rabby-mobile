---
name: rabby-mobile-performance-review
description: Assess every Rabby Mobile change for runtime performance impact, with deeper review for startup, unlock/account state, Home, stores, hooks, navigation, lists, I/O, native boundaries, or background work. Use during pull-request review and before handing off performance-sensitive code.
---

# Rabby Mobile Performance Review

Consider performance for every change. The required first step is a reasoned
impact classification, not a benchmark for every diff and not a public comment
when no actionable issue exists.

Implementation playbook for Home/stores/hooks/lists/render fan-out: `apps/mobile/skills/perf-hooks.md`.

## Review The Runtime Change

Inspect the diff, surrounding implementation, and affected call sites. Compare
before and after in these dimensions:

- **timing**: startup, first render, route entry, interaction, background, idle;
- **frequency**: once, per focus, per render, per row, per event, per response;
- **thread**: JS, UI, native worker, database, WebView, or network wait;
- **fan-out**: subscribers, rerenders, list items, layouts, bridge calls;
- **lifecycle**: visible, hidden-but-mounted, backgrounded, remounted, restored;
- **correctness**: loading, stale-cache, final convergence, cancellation, retry.

Do not assume that `async` work is off the JS thread, that memoization fixes a
broad subscription, that a hidden Screen is unmounted, or that fewer native
calls are cheaper when each call carries a larger payload.

## Performance Surfaces

Check whether the change introduces or makes newly reachable any of the
following:

- import-time work, IIFEs, constructors, hydration, or eager SDK setup;
- synchronous parsing, normalization, crypto, serialization, or list shaping;
- broad Store/Context subscriptions or unstable selector results;
- parent subscriptions for data consumed only by an independent child/row;
- state passed unchanged through multiple intermediate components (prop
  drilling) when those layers do not consume it;
- per-row theme/style hooks in long lists (memoized style results still mount
  theme, color-scheme, safe-area, window-dimension and language subscriptions);
- hidden Screens that continue publishing React updates;
- repeated network requests, DB work, file I/O, or JS/native round trips;
- route-entry work that delays navigation or the first interactive shell;
- animation state on the JS thread, repeated layout, or unstable list keys;
- third-party animation components that build or present heavy layer trees on
  the main thread at first play (for example Lottie on iOS; see
  `skills/rabby-mobile-gesture-animation-perf/SKILL.md`);
- timers, listeners, polling, websockets, or tasks without cleanup/deduping.

## Prop Drilling Review

Treat deep prop drilling as a review signal, not an automatic defect. Read the
flow and decide what owns the update:

- **Independent leaf/row state** (per-item status, flags, errors): a prop that
  travels through two or more intermediate components that never consume it
  should usually be replaced by a narrow leaf selector keyed by stable ID, or
  a scene-scoped Context/Provider. Check that the replacement is lightweight
  and does not mount a request, effect, or broad store read per row.
- **Shared scene-derived summary** (one balance map, filtered list, shared
  styles): computing once at the scene and passing the final small/stable
  result down is acceptable; do not demand a leaf subscription that would
  rebuild the same summary in every row.
- **Reusable component-library composition**: generic library components may
  legitimately thread props through wrapper layers. When the value is
  cross-cutting rather than API configuration, suggest a boundary
  Context/Provider instead of adding another pass-through prop.

For business screens/components, default to direct consumption at the leaf or
one scene-owner step. Report the concrete layers, whether the intermediate
components consume the prop, and whether the fix belongs at the leaf, the
scene owner, or a library-boundary Provider. Do not recommend moving the
subscription to a broad parent just to remove the prop; that can increase
render fan-out.

## Style Hook Placement

`useTheme2024` / `useThemeTurbo` memoizes the style result per hook instance,
but each instance still sets up theme/layout/language/safe-area subscriptions.
When reviewing a long list:

- Keep list chrome styles and row/item styles in separate style factories;
  never merge them into one factory just to share a theme hook.
- If profiling shows the per-row hook cost is material, call the row's own
  factory once at the list/container level with one theme hook and pass the
  memoized style result to rows. This lifts the hook invocation, not the
  factory ownership.
- Do not ask for this lift by default on small lists or without evidence;
  colocated row hooks are simpler and acceptable when the mount cost is not
  material.

See `apps/mobile/skills/perf-hooks.md` rule 11 for the implementation rule and
the UI platform/style guidance for the canonical style APIs.

## Mandatory Specialist Routing

Read the matching guide whenever a change reaches one of these surfaces:

| Surface                                                                                                                    | Required guide                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Startup stages, lock/unlock, keyring readiness, visible/current account state, first route or first Home readiness         | `skills/rabby-mobile-startup-governance/SKILL.md`                                                                  |
| State, stores, atoms, or Jotai/Zustand usage                                                                               | `apps/mobile/skills/state-management.md` (new Jotai is deprecated; use Zustand/`zCreate` or an explicit exception) |
| Home, stores, hooks, selectors, lists, render fan-out, or inactive Screen subscriptions                                    | `apps/mobile/skills/perf-hooks.md`                                                                                 |
| Gesture- or shared-value-driven animation, swipe-following chrome, tab highlight, pager settle, animated text/strip jitter, or third-party/Lottie animation setup | `skills/rabby-mobile-gesture-animation-perf/SKILL.md`                                                              |
| SQLite writes, resource persistence, batching, reset, or clear cache                                                       | `skills/db-sync-write-scheduler/SKILL.md`                                                                          |
| Deterministic lifecycle or performance evidence inside the real app                                                        | `skills/mobile-testable-component-boundaries/SKILL.md`                                                             |
| Import graph, barrels, service boundaries, or module reachability                                                          | `apps/mobile/skills/import-cycles.md`                                                                              |

The trigger is semantic, not path-only. A shared account selector, service,
storage adapter, or package change still requires the specialist review when it
can affect startup or Home transitively.

This routing is mandatory for automated review as well. If a required guide
cannot be read in the reviewer runtime, report that as a reviewer
configuration error; do not substitute a generic performance checklist.

## Evidence

Use the least expensive evidence that can answer the question:

1. Static call-site and subscription analysis.
2. Focused unit tests for selector identity, deduping, cancellation, or final
   convergence.
3. Dev-mode diagnostics for fast iteration.
4. A release-like Regression package on a real device for user-visible timing.
5. Hermes/native profiling when the responsible thread or work is uncertain.

Separate CPU/JS occupation, native blocking, render/layout work, and network
waiting. A shorter wall-clock duration alone does not prove lower JS-thread
pressure. Preserve the same device, data, route, and build mode when comparing
measurements, and remove a probe when its expected signal does not change.

## Review Output And Escalation

- Report only actionable regressions introduced or made newly reachable by the
  change. Do not publish a performance checklist or clean-pass comment.
- Cite the specialist guide used (or the unresolved invariant/evidence needed)
  in each finding so the author can verify the rule was applied.
- Explain the repeated work or critical-path expansion and the user-visible
  consequence; avoid speculative "might be slower" comments.
- Any change that reaches Home page performance - the Home Screen, its stores,
  hooks, selectors, lists, render fan-out, gesture or shared-value chrome, and
  any shared code that runs while Home is visible - requires `richardo2016x` as
  a reviewer, even when the code and available evidence look safe. Leave one
  concise inline note mentioning `@richardo2016x` on the most relevant changed
  line and state what makes the change reach Home, so the routing does not
  depend on the author's judgement.
- For startup/unlock/account-state changes, if code and available evidence
  cannot establish safety, request `richardo2016x` as the reviewer in the same
  way.
- State the unresolved invariant or measurement needed in that note. Do not
  duplicate the escalation across files.
- Uncertainty alone is not `REQUEST_CHANGES`; use the severity rules in
  `skills/rabby-mobile-code-review/SKILL.md` unless a concrete blocking defect
  is established.
