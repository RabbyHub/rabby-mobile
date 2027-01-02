---
name: mobile-perf-hooks
description: When editing stores, hooks, lists, Home-path logic, or mounted-but-inactive Screens in `apps/mobile`, design APIs around minimal state, update locality, reusable derived data, and activity-aware subscriptions instead of exposing broad raw state to React consumers.
---

# Mobile Perf Hooks

> Implementation playbook. For the review taxonomy and specialist routing, read
> [`skills/rabby-mobile-performance-review/SKILL.md`](../../../skills/rabby-mobile-performance-review/SKILL.md).

When changes involve the areas below, design hooks, selectors, and store APIs with this guide in mind:

- `src/store/**`
- `src/hooks/**`
- `src/screens/Home/**`

This guide owns subscription and render shape, not state-library choice.
New state must use Zustand/`zCreate`; Jotai is deprecated. Read
`apps/mobile/skills/state-management.md` before adding or migrating state.

The goal is not to make store state easier to grab. The goal is to keep
subscription boundaries small, place updates at the narrowest stable owner,
pause React publication when a mounted scene is inactive, and keep render
impact predictable.

## Review Routing

Review Home performance whenever a change affects the Home Screen, its stores,
hooks, selectors, lists, render fan-out, or shared code that runs while Home is
visible. For findings and requests for human confirmation, follow
[Review Output and Escalation](../../../skills/rabby-mobile-performance-review/SKILL.md#review-output-and-escalation).

## Core Principle

Do not expose large raw store state directly to React hooks, contexts, or high-level components.

Instead, answer these questions first:

1. What does the scene actually need to render?
2. Can that state be picked at the store or selector layer first?
3. Can the derived result be computed once at scene level and reused?
4. Does this API encourage callers to grab a large object and split it locally?

If a design pushes callers toward taking a big chunk of raw state, then filtering, merging, and recomputing it inside components, the API direction is usually wrong.

## Rules

### 1. Start From Scene Needs, Not Store Shape

- Define what the page, module, or component actually needs first.
- Do not expose a large store slice just because the store already has it.
- A scene should consume only the state it truly needs, not the store's full internal shape.
- If a page only needs:
  - one balance summary
  - one loading summary
  - one 24h summary
    then expose those results instead of the entire backing state.

### 2. Expose Scene-Ready State, Not Raw Store State

- A store's internal structure should not automatically become the hook API.
- Hook APIs should prefer:
  - the smallest state the scene actually needs
  - already-derived values
  - stable, reusable consumption shapes
- Do not push components toward taking a large state object and then locally doing:
  - pick
  - merge
  - compute
  - filter
  - summarize

The more components do this work independently, the easier it is for duplicated computation and rerender fan-out to spread.

### 3. Compute Scene-Level Derived Data Once

- If multiple consumers need the same summary for the same input set, compute that summary once in a scene selector, store selector, or scene container.
- Do not let multiple consumers rebuild the same derived payload independently.
- A scene-level result should:
  - aggregate in one place
  - stay as stable as possible
  - be reused as widely as possible
  - be returned in a shape the next layer can consume directly

Prefer:

```ts
const summary = useSceneSummary(scene);
```

Over:

```ts
const partA = ...
const partB = ...
const partC = ...
const summary = computeSummary(partA, partB, partC);
```

If the second pattern shows up in several components, cost multiplies quickly.

### 4. Put Subscriptions At The Narrowest Stable Owner

Choose the subscriber from the update pattern rather than applying one
container-or-leaf rule everywhere.

- A scene container should subscribe once when several children consume the
  same derived summary and should update together.
- An independently changing row, card, badge, icon, or menu affordance should
  subscribe at that leaf when lifting its state would rerender an unrelated
  parent or list.
- Long lists should keep identity in the list and let rows resolve mutable
  data by stable ID where practical. Do not rebuild the full item payload just
  because one item changed.
- Do not make a parent subscribe to state used only by one child merely to
  avoid another Hook call.
- Do not let several siblings independently recompute the same expensive
  scene summary.

For shared summaries, prefer:

```tsx
const summary = useSceneSummary(scene);

return (
  <>
    <Header total={summary.total} />
    <Chart points={summary.points} />
  </>
);
```

Over letting each child subscribe and aggregate the same inputs independently.

For independent rows, prefer a stable ID plus a narrow row selector over
passing a large mutable object through the parent list.

### 5. Pause React Publication For Inactive Scenes

A React Navigation Screen can remain mounted after it loses focus. Store and
network updates behind it can still consume the JS thread and delay navigation
elsewhere.

- Use the established `ScreenStoreActivityProvider` or `StoreActivityProvider`
  boundary and `useActivityStore` for expensive Screen-owned subscriptions.
- Inactivity pauses Store notifications to React consumers; it must not stop
  source Store updates, required network convergence, persistence, or business
  side effects.
- On reactivation, consumers must catch up once from the latest source
  snapshot. Do not replay every intermediate hidden update.
- Do not substitute route freezing or unmounting when notification gating is
  sufficient; freezing and restoration have their own cost and semantics.
- Hooks used both inside and outside an activity boundary must preserve the
  established always-active fallback outside the boundary.
- Keep critical global state active when correctness depends on observing
  every transition rather than only the latest snapshot.

For Home, audit the overview and all asset tabs. Position cards, balances,
24-hour changes, badges, selectors, and hidden tab content can each retain a
broad subscription even after the main list is optimized.

#### Deactivation Must Not Run Ahead Of The Pushed Screen

The render that deactivates a scene is work too. `useIsFocused()` near the top
of a mounted scene re-renders it in the same JS task as the push, and
`RenderActivityBoundary` lets that one render through. The whole scene then
renders once more before the pushed screen's first render.

- On a scene that stays mounted under the screens it pushes, use
  `useIsFocusedDeferredBlur` (`src/hooks/useIsFocusedDeferredBlur.ts`) for
  render gating and activity-aware Store publication. Focus is reported at
  once; blur is scheduled as a transition after a 500 ms delay, without waiting
  for the pushed screen to finish rendering.
- Defer render gating only. Cleanup that belongs to the real blur (closing a
  sheet hosted outside the navigator) stays on a `blur` listener, and work that
  a refocus must retry stays on `useIsFocused`: a return within the delay is
  never reported as a blur.
- Scheduling the blur as a transition without the delay does not help. The
  transition runs in the idle gaps between the pushed screen's render passes.
- Skipping the deactivating render in the gate does not help either while
  leaves inside the scene subscribe to focus themselves.

Measured on Home (Xiaomi 14 Pro, 2027-01-02), develop `478a7551b` against the
change, builds installed alternately, tap to content, median of 15 screen
recordings each:

- Production-shaped builds (`isNonProductionDiagnosticsEnabled` forced to
  `false`): Swap 512 to 347 ms, Send 430 to 301 ms, Gas Deposit 420 to 291 ms,
  Transactions 605 to 487 ms.
- Test builds before the audit wrapper was memoized (18 recordings each): Swap
  529 to 462 ms, Send 374 to 384 ms, Gas Deposit 444 to 412 ms, Transactions
  622 to 572 ms.

Those test builds hid most of the gain. `withScreenRenderActivityAudit` wraps
Home in non-production builds only and reads `useIsFocused()`. Until it
memoized the screen, it re-rendered Home on every focus change there, whatever
the leaves subscribed to. When a focus or blur change measures differently in a
test build, look for a non-production wrapper first, measure with diagnostics
turned off in both builds, and build the branch itself: numbers from a build
that carries other local changes need the same check before they are quoted.

The deferred render arrives while the scene is already inactive, so after each
push the render audit records it as an inactive subtree commit on
`home-screen`. Open an audit window after a quiet settle, not right after the
push.

#### Bottom Sheet And Render-Gate Boundaries

For a mounted Bottom Sheet or Portal subtree, default to pausing global Store
publication, not freezing the whole component's props.

- Prefer `StoreActivityBoundary` plus `useActivityStore` for expensive Store
  consumers. Well-designed parents and modal hosts should not subscribe to or
  reshape high-frequency Store data merely to pass it into a hidden child.
- Keep control-plane state outside any render gate: controlled `visible`,
  native `onChange`/`onDismiss`, Android back handling, imperative refs,
  navigation focus cleanup, and synchronous Portal destruction must continue
  converging while the sheet is hidden.
- Use `RenderActivityBoundary` only after measurement shows that parent-driven
  props still create meaningful hidden rendering and those props are safe to
  retain as an inactive snapshot. Wrap the expensive render/data region, not
  the Bottom Sheet host or its lifecycle owner.
- If native sheet visibility and controlled React visibility settle at
  different times, do not freeze between those transitions. Keep the render
  gate active until both sources reach the final closed state, or use a
  Store-only boundary.
- A stale BackHandler closure can consume every Android back gesture while iOS
  navigation still appears correct. Validate `native close -> delayed
controlled close -> Android back bubbles`, followed by reopen and close.

The TokenSelector regression in issue 921 is the reference failure mode: a
native close deactivated a whole-subtree render gate before delayed
`visible=false` reached the child, leaving its Android BackHandler permanently
captured with `visible=true`.

### 6. Collapse Derived Computation Into One Pass

- When multiple flags, counters, and totals come from the same input list, derive them in one pass whenever practical.
- Avoid repeatedly scanning the same array in the same render path.
- Values that often belong in one pass include:
  - totals
  - `hasAny...`
  - `isAnyLoading`
  - `isAnyLoadingWithoutValue`
  - `isAnyFetchingRemote`
  - missing keys
  - loading keys

Prefer:

```ts
const derived = items.reduce(
  (acc, item) => {
    if (item.value) {
      acc.total += item.value;
      acc.hasAny = true;
    }
    if (item.loading) {
      acc.isAnyLoading = true;
      acc.loadingKeys.push(item.key);
    }
    return acc;
  },
  {
    total: 0,
    hasAny: false,
    isAnyLoading: false,
    loadingKeys: [] as string[],
  },
);
```

The exact syntax matters less than avoiding repeated work over the same inputs.

### 7. Clean Up Residual Wide Subscriptions During Migrations

- A slow scene is rarely caused by only one main hook.
- Small widgets and side helpers can still keep update fan-out alive if they hold overly broad state.
- When refactoring a scene, audit nearby consumers such as:
  - headers
  - list rows
  - chart wrappers
  - summary widgets
  - pinned sections
  - loading or refresh helpers
  - lightweight notification components

Do not optimize the main path while leaving broad side consumers untouched.

### 8. Treat Account-Derived Work As Shared Work

- Account-related logic is not always the main bottleneck, but repeated account shaping is still repeated cost.
- Sorting, filtering, top-N selection, and display-address shaping should not be recomputed independently in many consumers.
- If multiple consumers depend on the same ordering or display set, compute it once at a higher layer and reuse it.

The question is not whether a hook is allowed. The question is whether the same work is being repeated across the page.

### 9. Design APIs To Prevent Misuse

- Do not hand large raw state objects to callers in the name of flexibility.
- If an API encourages this pattern:
  - take a large object
  - pick locally
  - aggregate locally
  - repeat in several consumers
    then the API is not safe enough for this codepath.
- Prefer a few narrow, explicit selectors over one heavy "grab everything" entry point.

Good APIs naturally steer callers toward:

- smaller subscription scope
- more stable derived results
- less repeated computation
- less repeated rendering

### 10. Audit Prop Drilling By Layer

Prop drilling is a review signal, not a blanket ban. Decide by what the value
is and who owns its update:

- **Independent leaf/row state** (per-item RPC status, per-row flags, per-row
  selection/error state): do not pipe it unchanged through two or more
  intermediate components that never read it. Let the leaf subscribe directly
  with a narrow selector keyed by a stable ID, or let the scene owner expose a
  scene-scoped provider/selector. The leaf subscription must stay lightweight
  (no request, effect, or broad store read per row).
- **Shared scene-derived summary** (a balance map computed once, a filtered
  list, shared row styles): passing the already-computed result from the
  scene owner to the list/row is acceptable and preferred over recomputing it
  in every row. Keep the value small/stable; do not pass a large raw store
  object just to let each row split it.
- **Reusable component-library composition**: generic library components that
  compose subcomponents may legitimately thread configuration props through
  wrapper layers. When the prop is a cross-cutting context/value rather than
  part of the public API, suggest a scoped Context/Provider at the library
  boundary instead of deeper drilling.

For business screens/components, default to **direct (直通) consumption**:
select at the leaf that renders the value, or derive once at the scene and
pass the result one level. Flag any prop that travels through two or more
intermediate business layers without being consumed and ask:

1. Is this independent leaf state or a shared scene summary?
2. If independent, can the leaf subscribe narrowly by stable ID?
3. If shared, can the scene compute it once and pass the final value?
4. If a library wrapper is involved, would a boundary Context/Provider keep
   the public API cleaner?

Do not "fix" prop drilling by moving the subscription to a broad parent that
rerenders the whole list. That trades drilling for a larger fan-out.

### 11. Treat Theme/Style Hooks As Subscriptions, And Keep Factories Separate

`useTheme2024` / `useThemeTurbo` memoizes the generated style object per hook
instance, so style recomputation is usually not the main cost. Each hook
instance still sets up subscriptions/reads for theme, color scheme, safe-area
insets, window dimensions and language.

- In a long list, mounting that hook once per row is a subscription/mount
  cost even though every row's style object is individually memoized.
- If measurement shows this cost matters, call the row component's **own**
  style factory once at the list/container level with one theme hook and pass
  the memoized style result to rows.
- Keep style factories separated by layer: list chrome/layout styles and
  row/item styles must remain distinct factories. Do not merge them into one
  giant factory just to share the `useTheme*` call.
- Do not lift theme/style hooks by default for small lists or unmeasured
  cases; colocalizing the hook with the component is fine when the mount and
  subscription cost is not material.

Style factory/API conventions live in the UI platform/style guidance and
cross-reference this performance rule.

## Page-Level Data-Cycle Render Audit

A page can look fast in a static screenshot and still re-render its whole tree on
every background data cycle (quote refresh, price tick, allowance check, history
poll). Use the render audit to make that visible and to prove a fix.

### Target

For one background data cycle (for example one 20s swap quote refresh):

- **page component renders: <= 2** (start and end of the cycle);
- quote/price leaves may render as often as their data changes;
- a page that does not display the data must render **0** times.

Use both signals the audit reports:

- `probes[].renders` — function-level renders of the page component (call
  `useRenderActivityProbe('<page>.render')` at the top of the page). **This is
  the `<= 2` target.**
- `scopes[].updateCommits` — every commit in the boundary subtree, including
  leaves. It is a diagnostic: after the migration the page probe can be 0 while
  this stays non-zero because quote/price leaves update.

Use a small probe taxonomy so a low page number never hides a leaf storm:

- `<page>.render` — acceptance probe; the `<= 2` target;
- `<page>.quoteRows` / `<page>.preview` / `<page>.submit` — leaf health probes
  that should keep counting while their data changes;
- `<page>.<other>` — any other region whose render churn you need to attribute.

If the page probe is low but a leaf probe is unexpectedly high, optimize that
leaf next; do not treat "page 0" as the whole result.

Attribute tooling (render counts, mount counts) is how we find the wrong
owner. Frame timing (`App Deadline Missed`, dropped frames) remains the
user-facing acceptance signal.

### Attribution: why did the page render?

The audit answers "how many"; when the page probe is high but the obvious
values look unchanged, add a temporary render-reason probe:

1. Log a small signature (active provider identity, token price/balance,
   loading/request flags, build-tx length, button state) at the top of the page;
2. Run one cycle and keep only the renders whose signature did not change;
3. For those `<none>` renders, bisect the page-level setters/subscriptions:
   `useRequest` loading/data, atom subscriptions (`useAtomValue`), debounced
   setters, `useSceneActiveAsync`, and store snapshots are the usual sources;
4. Remove the probe once the owner is found; record the finding in the PR or
   the investigation notes.

### Measure without gestures

Never reproduce a data cycle by hand-dragging the UI. The default is the
**idle audit**: open the page, let it sit, and count the commits it produces on
its own.

1. Wrap the page with `RenderActivityAuditBoundary` (or
   `withScreenRenderActivityAudit` for a navigator screen). The audit is
   dev/non-production only and is a no-op elsewhere. The screen wrapper
   memoizes the screen, so its own focus re-render adds nothing to the scope's
   commit counts or render time.
2. Run one idle window. Prefer **quiet settle** over a fixed delay: the window
   opens only after no probe/cycle/scope counter changes for `quietMs`
   (bounded by `maxSettleMs`), so a slow cold-start mount burst cannot leak into
   the measurement. `durationMs` is how long the page stays untouched:

```
rabbygo-debug://go.rabby.io/mobile-debug/?_cmd=debug-render-audit&action=idle&label=swap.page&quietMs=2000&maxSettleMs=30000&requireCycles=1&durationMs=60000
```

On Android, quote the whole remote command so the device shell does not split
the URL at `&`:

```bash
adb shell "am start -a android.intent.action.VIEW -d 'rabbygo-debug://...&quietMs=2000&requireCycles=1'"
```

On iOS, `devicectl --payload-url` only delivers the URL on a (re)launch; attach
the audit link to the launch instead of sending it to an already running app.

`settleMs` remains available as a fixed-delay fallback:

```
...&action=idle&label=swap.page&settleMs=8000&durationMs=60000
```

The result is one log line:

```
[render-audit] idle result: {"label":"swap.page","settleMode":"quiet","settleMs":4200,
  "settleTimedOut":false,"durationMs":60000,
  "scopes":[{"label":"swap.page","updateCommits":6,"activeUpdateCommits":6,
  "updateCommitsPerMinute":6.0,"activeUpdateCommitsPerMinute":6.0,...}],
  "probes":[{"label":"swap.page.render","renders":2,"rendersPerMinute":2.0,
  "rendersPerCycle":2.0}],
  "cycles":[{"label":"swap.quote","cycles":1}],
  "summary":{"pageRenders":2,"subtreeCommits":6,"cycles":1,
  "rendersPerCycle":2.0,"valid":true}}
```

### Cycle health check (required for a valid result)

An idle window is only meaningful when the page actually runs data cycles. A
page can legitimately be at 0 page renders because its production polling
stopped (for example, Swap stops refreshing once the best provider is stable).
That 0 is **not** a pass.

Record a cycle at the start of every real data request, using the same label
from the scenario:

```ts
import { recordRenderActivityAuditCycle } from '@/core/state/renderActivityAudit';

recordRenderActivityAuditCycle('swap.quote');
```

`summary.cycles` / `cycles[]` report the cycles that ran inside the window;
`rendersPerCycle` is the per-cycle number the `<= 2` target refers to. Pass
`requireCycles=1` (or `requireCycles: true` in code) so a window with
`cycles: 0` returns `summary.valid: false, reason: "no-cycles"`. If the
scenario's production polling can stop, drive it through a deterministic
non-production entry point instead of idling forever.

If a scenario needs precise manual boundaries instead, use an explicit window:

```
rabbygo-debug://go.rabby.io/mobile-debug/?_cmd=debug-render-audit&action=window-start&label=swap.page
# ... wait for 2-3 data cycles ...
rabbygo-debug://go.rabby.io/mobile-debug/?_cmd=debug-render-audit&action=window-end
```

`action=dump` prints the current counters, `action=reset` clears them. Logs use
the `[render-audit]` prefix, so `adb logcat -s ReactNativeJS` or the Metro
console both work.

3. For active interaction checks, drive the change with an existing
   non-production entry point instead of idle time. Examples:
   - Swap: seed the amount, then let the 20s quote poll run;
   - Bridge: toggle the amount between two fixed values to force consecutive
     quote cycles;
   - other screens: the scene's own `debug-*` action or a lifecycle-E2E
     scenario parameter.

The lifecycle-E2E status already returns `renderActivityAudit`; use it when the
cycle belongs to a regression scenario.

### Idle baseline

Keep the device awake (`adb shell svc power stayon true`), use the same
debug/newArch build and locale, and never count `settleMs` or the mount commit.
Swap/Bridge are mounted in a pager, so their label must come from the scene
activity (`sceneActive && tabSelected`), not from screen focus.

| Page (visible, no input)        | Reference                                                      |
| ------------------------------- | -------------------------------------------------------------- |
| `swap.page`, 60s                | <= 2 page commits per 20s quote cycle (~6 per minute)          |
| `bridge.page`, 60s              | <= 2 per quote cycle when a cycle is running; 0 when it is not |
| Either page hidden on Home, 60s | `inactiveSubtreeCommitCount` must stay 0                       |

First measured baseline (Pixel 10 Pro debug, develop `c1d1b5914c`, 2026-12-07):

| Window                                                            | Result                                                                      |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `bridge.page` idle 60s, no amount                                 | 0 page commits                                                              |
| `bridge.page` idle 60s, amount set, right after the quote request | **60 page commits/min (the quote-request burst, ~30 per cycle-equivalent)** |
| same page fully settled, quote visible, no refresh running        | 0 page commits                                                              |
| `swap.page` while Bridge is visible                               | 0 commits                                                                   |
| `home-screen` behind the SwapBridge screen                        | 12 inactive commits/min                                                     |

The ~30 commits per quote-request burst is the canonical symptom: quote
batches, allowance results and gas refreshes still publish through page-level
state, so every partial update reconciles the page. Split the quote-driven
regions into leaves before touching the data path itself.

Post-#2455 reference (Pixel 10 Pro debug, 2026-12-08, quiet-settled idle,
one quote refresh per 20s):

| Page                        | Page renders / 65s | Per cycle | Notes                                             |
| --------------------------- | ------------------ | --------- | ------------------------------------------------- |
| Bridge `bridge.page.render` | 2                  | 1         | quote rows/source/best moved to leaves            |
| Swap `swap.page.render`     | 6                  | 2         | both are the selected-token balance/price refresh |
| Hidden page                 | 0                  | 0         | scene activity pauses quote work                  |

These are the expected shape after the leaf migration: a low page count plus
live leaf probes. If a scenario still shows the old burst, do not start with
the data layer; split the page-level subscriptions first.

### Migration recipe

1. Move each high-frequency field out of page state into a scene-scoped store
   (`createStore` from `zustand/vanilla`), including transient flags
   (`loading`, `requestId`, countdown, auto-suggested values).
2. Leave the page with layout/selection fields only. Every render-only consumer
   (to-amount card, quote list, source/best label, action bar, countdown)
   subscribes to the exact selector it displays.
3. Convert quote/build side work into controllers that use
   `store.subscribe(...)` plus refs, instead of re-running through page renders.
4. Delete the temporary "one big snapshot" subscription from the page.
5. Re-run the audit window and compare with the baseline; keep the change only
   when the numbers move and the business flows still pass.

Anti-patterns seen in real migrations:

- one selector returning the whole store object, so every field update
  re-renders the page;
- returning `active ? data : EMPTY` from a selector (two renders, and long
  lists lose their previous rows);
- multiple independent `setState` calls spread across timer/promise callbacks,
  producing one page render per quote batch;
- passing quote state through every ancestor "because a leaf needs it".

Reference implementation: the Swap/Bridge quote store and leaves in PR #2455
(`perf(swap-bridge): keep the Swap/Bridge page out of the quote-refresh render
path`).

## Recommended Decision Order

When adding a hook or changing store exposure, reason in this order:

1. What does the scene need to show?
2. Which values update together, and which update independently?
3. What is the minimum state required by each update owner?
4. Can shared derived state be produced once at scene level?
5. Should independent rows/cards subscribe narrowly by ID?
6. Can this Screen remain mounted while inactive, and should its React
   notifications pause?
7. Does this API encourage callers to grab a large object and split it
   themselves?

If the answer to step 7 is yes, redesign the API before accepting the pattern.

## Self-Review Checklist

Before merging changes in this area, check:

- Am I exposing large raw store state directly to hooks or components?
- Is this scene consuming only the state it actually needs?
- Is the same scene-level derived result being recomputed in several consumers?
- Can that derived result move into a scene selector or container?
- Is a parent subscribed only because one independent child needs the value?
- Should a long-list row resolve mutable data from a stable ID?
- Does a hidden-but-mounted Screen continue receiving Store notifications?
- Does reactivation catch up from the latest snapshot without losing final
  business state?
- Are there residual broad subscribers still sitting in the same path?
- Am I scanning the same inputs multiple times when one pass would do?
- Is independent leaf/row state being drilled through unconsuming layers
  instead of using a narrow leaf selector or scene-scoped context?
- Is a shared scene summary computed once and passed as a small stable result
  instead of being rebuilt in each row?
- Does the API limit misuse, or does it encourage misuse?

## Preference Order

Prefer this direction:

1. define scene needs and update locality first
2. pick minimal state at the selector layer
3. derive shared summaries once at scene level
4. let independent children subscribe narrowly by stable identity
5. pause React publication while an eligible mounted scene is inactive
6. catch up from the latest snapshot when it becomes active

Avoid this direction:

1. expose a large raw state object
2. let hooks or components pick from it locally
3. aggregate again in multiple consumers
4. try to recover later with memoization or extra component splitting

If a new requirement seems to need access to the whole store first, treat that as an API design smell before treating it as a valid default.
