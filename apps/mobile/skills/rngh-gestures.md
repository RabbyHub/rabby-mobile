---
name: mobile-rngh-gestures
description: When adding or changing react-native-gesture-handler usage in apps/mobile — GestureDetector, Gesture.Native, Gesture.Pan, simultaneousWithExternalGesture, simultaneousHandlers, ScrollView/FlatList scroll-to-pan handoff, shared gestures or gesture residue — apply the one-gesture-per-detector rule and prefer RNGH ScrollView/FlatList over hand-written GestureDetector(Gesture.Native()).
---

# Mobile RNGH Gestures

Use this note when working on `react-native-gesture-handler` (RNGH) in
`apps/mobile`: adding a `GestureDetector`, wiring a list scroll to a Pan, a
pager swipe handoff, `simultaneousWithExternalGesture` /
`simultaneousHandlers`, or debugging a gesture that stops working.

## Hard rules

### 1. One `Gesture` instance per `GestureDetector`

Never create one `Gesture` object and pass it to several `GestureDetector`s.
RNGH gives a gesture object a new `handlerTag` on every attach, while drop /
update use the object's current tag, and `extractGestureRelations` rewrites
its `config` in place. Sharing therefore leaks the earlier native handler
(on iOS Fabric it leaves stale recognizers on recycled scroll views and
breaks simultaneous relations).

- One detector may contain **many** gestures: compose with
  `Gesture.Simultaneous(...)` / `Gesture.Race(...)` /
  `Gesture.Exclusive(...)`.
- Many detectors may **not** use one gesture instance. Create one per page /
  list (for example `useMemo(() => Gesture.Native(), [])` inside the list
  component, never at a shared parent).

### 2. Do not wrap a list in `GestureDetector(Gesture.Native())` just for simultaneity

`Gesture.Native().simultaneousWithExternalGesture(pan)` used to be passed to
every B1 list as a "relay" object. Prefer the RNGH scroll components:

```tsx
import { FlatList as RNGHFlatList } from 'react-native-gesture-handler';

<RNGHFlatList
  simultaneousHandlers={[panGestureRef]}
  ...
/>
```

- Pass the Pan as a ref (`{ current: gesture }`) in `simultaneousHandlers`;
  keep the ref stable and put the current gesture in `.current`.
- See `HomeOverview` (`HomeTabsScrollView` + `simultaneousHandlers={[panGestureRef]}`)
  and `HomeDappDrawer/DappList`, `DappFavoriteList`, `HomeMoreFeatures`.
- Do not make an Android pager's horizontal Pan simultaneous with the page
  lists: once the pager activates, its Pan must cancel the list's scroll. Keep
  the list's `simultaneousHandlers` to the drawer Pan, give the RNGH list
  `disallowInterruption={false}` so the pager can cancel it, and let the pager
  Pan activate only after the shared horizontal slop (`homeGestureAuthority`),
  so a vertical drag stays with the list.

When a third-party list cannot be replaced, or a specific native view truly
needs the relation, a per-list `Gesture.Native()` + `GestureDetector` is
acceptable — but create it per list instance, never share it.

### 3. Relations

`simultaneousWithExternalGesture(target)` reads `target.handlerTag` (and
`extractGestureRelations` mutates `config.simultaneousWith` to numeric tags),
so it is sensitive to shared / recreated gesture objects. Declare the
relation where the gesture is owned, or use `simultaneousHandlers` with a
stable ref.

## Defensive RNGH patch and guard

`react-native-gesture-handler@2.30.0` is patched via
`.yarn/patches/react-native-gesture-handler-npm-2.30.0-rabby.patch`:

- keeps per-detector handler tags (`AttachedGestureState.attachedHandlerTags`)
  so shared gestures cannot leak native handlers;
- guards against N detectors sharing one gesture: DEBUG throws
  `[RNGH] Gesture object (...) is shared across multiple GestureDetectors`;
  regression builds always log and show a toast (no switch).

The guard is a **safety net** (production backstop) and early surfacing in
DEBUG / regression — do **not** rely on it to make shared gestures work.
Write the correct code instead.

Supporting pieces:

- `apps/mobile/src/devtools/rnghPatchAssert.ts` — non-production runtime
  assert (patch marker + `BaseGesture.initialize`) and toast bridge.
- `apps/mobile/src/devtools/rnghPatchContract.test.ts` — version / marker /
  upstream-anchor contract test.
- `FloatingGestureResiduePanel` + iOS/Android native probes: diagnostics for
  leftover gesture handlers / recycled views (`[RNGestureResidue]`).
- **UI Playground** (Settings → UI Playground → "Shared Gesture Guard"): a
  deliberate shared-gesture case to verify the guard after an RNGH upgrade.

## Upgrading react-native-gesture-handler

1. Re-adapt the Yarn patch to the new `GestureDetector` sources (the upstream
   code changed in 2.33.1 / 3.5.x — check `attachHandlers`, `dropHandlers`,
   `updateHandlers`, `types`).
2. Update `rnghPatchContract.test.ts` version and anchors.
3. Re-check `rnghPatchAssert` and the DEBUG/regression guard behavior, and
   run the UI Playground "Shared Gesture Guard" case in both a DEBUG and a
   regression build.
4. Re-test the Home drawer scenarios (B1 tabs → Lock Wallet → unlock → list
   pull-down / Home swipe-up) and confirm no `[RNGestureResidue]` records.
