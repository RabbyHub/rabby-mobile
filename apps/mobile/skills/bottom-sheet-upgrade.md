---
name: mobile-bottom-sheet-upgrade
description: Use when patching or upgrading `@gorhom/bottom-sheet` in `apps/mobile`; records why each hunk of the local Yarn patch exists, which build output each tool resolves, and what to revalidate before changing the patch or the version.
---

# Mobile Bottom Sheet Upgrade

Use this note when working on any of these:

- upgrading `@gorhom/bottom-sheet`
- refreshing `.yarn/patches/@gorhom-bottom-sheet-npm-*.patch`
- debugging a sheet that parks wrong after a rotation, fold, or keyboard
- adding a new hunk to the patch

## Current state

- Version: `5.2.14`, single Yarn patch, **17 sections / ~500 lines**.
- Declared in root `package.json` and `apps/mobile/package.json` as
  `patch:@gorhom/bottom-sheet@npm%3A5.2.14#./.yarn/patches/@gorhom-bottom-sheet-npm-5.2.14-986fb58365.patch`.
- `yarn.lock` stores a `hash=` of the patch content. It changes whenever the
  patch changes; let `yarn install` rewrite it, never edit it by hand.
- Upstream still ships no fix for the rotation/keyboard problems below:
  `master`'s `useAnimatedKeyboard.ts` is byte-identical to 5.2.14, and the
  related issues are open (#2800, #2793, #2221, #1279). Check upstream before
  assuming a version bump can delete a hunk.

## Which output each tool resolves

| Tool                      | Resolves                                                                                                                                                                                 | Consequence                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Metro (dev + release)     | `react-native: src/index.ts`                                                                                                                                                             | **`src/` is the only runtime entry.** A hunk that only exists in `lib/*` changes nothing on device.                           |
| tsc                       | `types: lib/typescript/*.d.ts` for the public API, but app code also deep-imports `@gorhom/bottom-sheet/src/types`, `/src/contexts/internal` and `/src/components/bottomSheetBackdrop/*` | The deep imports make tsc type-check `src/*.ts`, so the `@ts-expect-error`/`@ts-ignore` hunks are **required**, not cosmetic. |
| Jest (unit + integration) | `main: lib/commonjs`                                                                                                                                                                     | The `lib/commonjs` hunks are what the lifecycle integration test actually exercises.                                          |
| nothing                   | `lib/module`                                                                                                                                                                             | Do **not** mirror hunks into `lib/module`; it is dead weight that breaks on every upstream release.                           |

## Patch inventory

### Runtime behaviour (`src/`, shipped to devices)

1. `src/components/bottomSheet/BottomSheet.tsx`
   - **Re-park an idle sheet when the container height changes** (rotation, fold,
     split view). Upstream leaves the sheet at the previous posture's absolute
     position. Guarded by `result !== previous` (the container height actually
     changed), `!isInTemporaryPosition` and "keyboard not shown".
     The first guard is essential: the reaction also re-runs when
     `animatedCurrentIndex` / the detents change, and re-parking then jumps with
     `setToPosition` instead of animating — it silently killed the dynamic-sizing
     growth animation (gas account deposit: 立即充值 → 使用代币充值).
     The target is `detents[currentIndex]` (or `closedDetentPosition` when
     `currentIndex === -1`). An earlier `coveredHeight` variant kept the sheet's
     covered height across a rotation, which is wrong for full-height sheets
     (their snap point is `windowHeight - topOffset`, so the detent equals
     `topOffset` and must not move); it parked the Perps Pro market selector at
     `364` instead of `82` after rotating. The dapp browser drift it was
     introduced for is handled by `ClosedBrowserSheetClamp` instead.
   - **Let a user-initiated snap interrupt a forced close** (backport of
     upstream #2671 / `3cd6b6b`): drop the `isForcedClosing` early exit from
     `handleSnapToIndex` / `handleSnapToPosition` / `handleExpand` /
     `handleCollapse`, keeping it only in `handleClose` / `handleForceClose`.
     `handlePresent` issues its snap from a frame callback, so during an
     in-flight `dismiss()` the snap was swallowed and the modal stayed unmounted
     while the consumer believed it was visible. The cancelled animation
     completes with `isFinished=false`, so no stale `onChange(-1)`/`onClose`
     follows. Delete this hunk once a release above 5.2.14 ships it.
   - **`OnKeyboardStateChange` keys on `status:height:bottomInset`** so a new
     bottom inset re-computes `heightWithinContainer`.
   - **`Math.max(0, …)` instead of `Math.abs(…)`** for `heightWithinContainer`,
     so "keyboard shorter than the space below the sheet" is not read as a lift.
2. `src/hooks/useAnimatedKeyboard.ts`
   - **Subscribe `keyboardWillChangeFrame` on iOS.** An orientation or fold with
     the keyboard up only emits this event; without it the cached keyboard
     height keeps the previous posture's value.
   - **Read the current height when the event fires** (`window` on iOS, `screen`
     on Android) instead of caching `Dimensions.get('screen').height` in the
     effect. On the open iPhone Duo the main screen is 678pt while the window is
     951pt, so the cached value gives a wrong bottom offset.
   - Symptom this fixes: `keyboardBehavior="extend"` subtracts the stale height
     from the content height (`BottomSheetContent`), so the sheet's footer ends
     up behind the keyboard (dapp URL search bar disappeared after rotating).
3. `src/hooks/useAnimatedLayout.ts`
   - Rename the `change` payload to `nextWindow`: reading the `window` worklet
     global throws on Hermes (`Property 'window' doesn't exist`) and freezes that
     UI batch on every rotation.
   - Return the `Dimensions` subscription removal so dismissed sheets stop
     reacting to rotations and folds.
4. `src/components/bottomSheetModal/BottomSheetModal.tsx`
   - Restore "a `dismiss` while the modal holds no sheet is a no-op"
     (`statusRef === INITIAL`). The app mounts sheets hidden and lets their
     `visible` effect dismiss them, **and** sheet callbacks dismiss themselves
     from `onDismiss`, which gorhom fires at the end of `unmount()` — after
     `resetVariables()` has already put the status back to `INITIAL`. 5.2.8
     ignored that call (its guard was `currentIndexRef === -1`); 5.2.14 turns it
     into `statusRef = DISMISSING` + `willUnmountSheet()` + `forceClose()`, and
     the teardown it leaves behind unmounts the _next_ presentation (the
     approvals detail sheet opened blank, then worked on the second tap).
   - **Capture the close token when a close is requested, not only on
     `onAnimate`**: the inner sheet suppresses `handleOnAnimate` when the target
     position already equals `animatedCurrentIndex`, which is exactly the case
     for `dismiss()` during the first opening animation (index still `-1`).
     `handleDismiss` / `handleClose` / `handleForceClose` / `handleMinimize` /
     `handlePortalOnUnmount` therefore record the current presentation too, so a
     close without an animate callback still tears down.
   - **Skip the teardown when a present landed after the close started**
     (`presentTokenRef` / `closeTokenRef`). `present()` is deferred to the next
     animation frame while the teardown runs when the closing animation ends, so
     reopening a sheet during that animation made the old close unmount the new
     presentation — a blank sheet that worked on the second tap (approvals detail
     sheets, same row reopened quickly). 5.2.8 never had it; the tokens restore
     that behaviour for every sheet, so app code must not work around it with
     `enableDismissOnClose` or deferred presents.
   - Preserve the `DISMISSING`/`MINIMIZING` intent in
     `handleBottomSheetOnChange`: the closing sheet fires `onChange(-1)` before
     `onClose`, and the status write there used to overwrite `DISMISSING` with
     `MINIMIZED`, so `onClose` treated a dismiss as a plain close and skipped
     `unmount`/`onDismiss` for retained sheets (`enableDismissOnClose={false}`,
     e.g. `TokenSelectorSheetModal`). Mirrors the existing guard in
     `handleBottomSheetOnAnimate`.
   - `destroy: unmount` plus the `MemoExoticComponent<any>` cast. **App code calls
     `destroy()`** (`TokenSelectorSheetModal`, `BridgeHistory`), so this is not a
     test-only API.

### Types (`src/` + `lib/typescript/`)

5-11. `BottomSheetDraggableView.tsx`, `BottomSheetHandleContainer.tsx`,
`useReactiveSharedValue.ts`, `useScrollable.ts`, `useScrollHandler.ts`,
`useStableCallback.ts`, `isFabricInstalled.ts` — `@ts-expect-error` →
`@ts-ignore` or added directives. Needed because tsc type-checks those files
through the deep imports; removing them reproduces `TS2578`, `TS2554`,
`TS2322` and `TS2345` errors.
12-13. `src/types.d.ts`, `lib/typescript/types.d.ts` — `destroy` declaration. 14. `lib/typescript/components/bottomSheetModal/BottomSheetModal.d.ts` —
`T = never` → `any`; without it `AppBottomSheetModal` refs are not assignable to
`BottomSheetModal`.

### Jest mirrors (`lib/commonjs/`)

15. `lib/commonjs/components/bottomSheetModal/BottomSheetModal.js` — the
    never-presented guard + `destroy` mirror.
16. `lib/commonjs/components/bottomSheet/BottomSheet.js` — the idle re-park
    mirror (the keyboard reaction/`Math.max` hunks are intentionally `src`-only).
17. `lib/commonjs/hooks/useAnimatedLayout.js` — the `nextWindow` + listener
    removal mirror.

## Deliberately absent

- The 5.2.8 patch's `index = detents?.indexOf(highestDetentPosition ?? 0)`
  fix: **upstream 5.2.14 already contains an equivalent**. Do not re-add it.
- The 4.x frame-callback guard lives in
  `.yarn/patches/react-native-reanimated-npm-3.19.5-*.patch`, not here.

## Upgrade checklist

1. Bump the version in root `package.json` and `apps/mobile/package.json`, and
   rename/extend the patch. Expect hunk failures; work file by file down the
   inventory above and re-derive each hunk against the new upstream source.
2. `yarn install` and confirm the patch applies and `yarn.lock`'s `hash=`
   changed.
3. `NODE_OPTIONS=--max-old-space-size=8000 yarn workspace rabby-mobile typecheck`
   (plain `tsc` runs out of memory; the app needs the larger heap).
4. `yarn workspace rabby-mobile test:integration:ci src/components/customized/bottomSheetModalLifecycle.integration.test.tsx`
   — covers the never-presented guard and the `useAnimatedLayout` listener
   removal, and runs the real `lib/commonjs` build.
5. `yarn workspace rabby-mobile test --runInBand` for the affected unit suites.
6. Device pass (the patched keyboard path has no Jest coverage):
   - iPhone Duo inner screen: open the dapp URL search in landscape, rotate to
     portrait with the keyboard up; the search bar must sit above the keyboard.
   - Fold/unfold or rotate while a full-height sheet is open: it must stay
     parked to its detent.
   - One keyboard-driven sheet per family: gas account deposit, Perps deposit,
     Swap/Bridge/Send amount inputs, Home dapp drawer.

## Editing the patch safely

1. Work on the installed copy for iteration
   (`apps/mobile/node_modules/@gorhom/bottom-sheet/src/...`), then move the
   change into the patch; `node_modules` is regenerated from the patch.
2. To regenerate a section, diff the pristine 5.2.14 sources (available in
   `.yarn/cache/@gorhom-bottom-sheet-npm-5.2.14-*.zip`) against the edited copy
   with `git diff --no-index`, then rewrite the hunk header paths to
   `a/<path>` / `b/<path>` and drop the `index` line.
3. `yarn install` does **not** re-apply the patch if only `node_modules` was
   mutated. Delete the package directory first:
   `rm -rf apps/mobile/node_modules/@gorhom/bottom-sheet && yarn install`.
4. Re-run steps 3-5 of the upgrade checklist.

## Traps

- Never mirror a hunk into `lib/module`; nothing resolves it.
- Keep `lib/commonjs` in sync only for behaviour a Jest test asserts — today that
  is the never-presented guard, the idle re-park and the layout listener.
- `destroy` is part of the app's API surface. Removing it breaks
  `TokenSelectorSheetModal` and `BridgeHistory` (typecheck and runtime).
- The `statusRef === INITIAL` guard has **no Jest coverage**: the reanimated
  mock has no close animation, so `forceClose()` on an unmounted sheet is a
  no-op and the regression only shows on a device. Verify it by opening a sheet
  whose `onDismiss` dismisses itself (the approvals detail sheets), closing it,
  and reopening immediately.
- The `DISMISSING`-preserving guard also cannot be exercised in the JS
  integration lane: there `present()`'s snap animation never fires
  `animateToPositionCompleted`, so the status stays `INITIAL` and a hot
  `dismiss()` hits the cold no-op instead of the animation path. Verify on a
  device/Hermes run: present a retained sheet (`enableDismissOnClose={false}`),
  `dismiss()` it, and assert it unmounts and fires `onDismiss`.
- On every gorhom bump, re-read the app's sheet callbacks (`onDismiss`,
  `onClose`, `onChange`) against the new modal state machine. 5.2.8 → 5.2.14
  rewrote `BottomSheetModal` (482 → 592 lines) and silently changed what a
  `dismiss` after `unmount` does.
- A `@ts-expect-error` that becomes unused is a **hard error** under this
  repo's config, so those hunks cannot simply be dropped while the deep imports
  remain.

## Retained-closed sheet drift (dapp browser)

`BottomSheetBrowser` keeps its sheet mounted while the browser is closed
(`enableDismissOnClose={false}`) so warm tabs survive. Rotating while a close
animation is in flight exposes a gorhom/reanimated race: `stopAnimation` uses
reanimated's `cancelAnimation` (a self-assignment) which does **not** fully stop
the running `withTiming`; the leftover frames keep driving `animatedPosition`
back toward the open detent even though `animatedAnimationState` already reads
`STOPPED`. The closed sheet then peeks back in and swallows the Home page's
lower-half touches.

Evidence from the device probe: position drifted `669 → 190 → 82` with
`status=STOPPED source=NONE` the whole way — no `animateToPosition`/`setToPosition`
call logged, so it was a bare reanimated animation, invisible to the state
machine. Declarative guards (no backdrop, `pointerEvents:'none'`, disabled
handle/content gestures) cannot stop it, because the position is mutated below
them.

Fix, in `BottomSheetBrowser`:

- `ClosedBrowserSheetClamp`: a `useAnimatedReaction` on `animatedIndex` that, when
  the browser should be closed and the index drifts above `-1`, calls `close()`
  once (`clampingValue` shared flag prevents a loop, and resets when the index
  settles at `-1`). This is a defence, not a root-cause fix.
- `isBrowserVisible = isShowBrowser || isShowSearch` drives the declarative side:
  no backdrop, `pointerEvents:'none'` on the content, and
  `enablePanDownToClose`/`enableHandlePanningGesture` disabled while closed.

If a future gorhom/reanimated bump advertises a fix for cancelled-timing
residuals, re-test the rotation scenario and consider removing the clamp.
