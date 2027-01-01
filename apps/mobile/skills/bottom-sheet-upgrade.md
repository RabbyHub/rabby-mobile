---
name: mobile-bottom-sheet-upgrade
description: Use when patching or upgrading `@gorhom/bottom-sheet` in `apps/mobile`; records why each hunk of the local Yarn patch exists, which build output each tool resolves, why we stay on 5.2.8 instead of 5.2.14, and what to revalidate before changing the patch or the version.
---

# Mobile Bottom Sheet Upgrade

Use this note when working on any of these:

- upgrading `@gorhom/bottom-sheet`
- refreshing `.yarn/patches/@gorhom-bottom-sheet-npm-*.patch`
- debugging a sheet that parks wrong after a rotation, fold, or keyboard
- adding a new hunk to the patch

## Current state

- Version: `5.2.8`, single Yarn patch, **13 sections / ~355 lines / 118 changed**.
- Declared in root `package.json` and `apps/mobile/package.json` as
  `patch:@gorhom/bottom-sheet@npm%3A5.2.8#./.yarn/patches/@gorhom-bottom-sheet-npm-5.2.8-1ad4b8f529.patch`.
- `yarn.lock` stores a `hash=` of the patch content. It changes whenever the
  patch changes; let `yarn install` rewrite it, never edit it by hand.
- `react-native-reanimated@3.19.5` is patched separately for the 4.x
  frame-callback guard; that patch is independent of this one.

## Do not upgrade to 5.2.14 (or later) without reading this

5.2.14 was adopted once, for the Duo pose/keyboard problems, and then reverted.
The upgrade itself did not carry the Duo fixes: they had to be written as patch
hunks, and roughly 500 of those ~620 lines existed **only because 5.2.14
rewrote the internals**:

- `useAnimatedLayout` gained a `Dimensions` subscription whose worklet read the
  `window` global (Hermes throws on every rotation) — the hunk fixing it patches
  code that does not exist in 5.2.8.
- `BottomSheetModal` was rewritten around a `MODAL_STATUS` machine. Retained
  sheets (`enableDismissOnClose={false}`) and repeated `present()` stopped
  working, which needed the never-presented guard, the `DISMISSING` intent
  preservation, the present/close generations, and the portal-render gating —
  ~100 lines that re-create what 5.2.8 already did correctly. Those hunks kept
  producing "the sheet never opens again" bugs in app code (closing the Perps
  Pro token sheet left its modal stuck in `DISMISSING`, and `handlePortalRender`
  then refused to render it forever).
- The re-park-on-container-resize hunk turned out to be unnecessary on 5.2.8:
  with a sheet open, folding/unfolding and rotating keep it parked (verified on
  a Duo outer screen).

Result: `5.2.8` + ~355 lines covers what we need, and the modal lifecycle is the
version that ran in production for months. If a future upgrade looks tempting,
diff the _reason_ for each hunk below against the new source first; most of them
will disappear, and the ones that replace upstream behaviour are the expensive
ones.

## Which output each tool resolves

| Tool                      | Resolves                       | Consequence                                                                                         |
| ------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------- |
| Metro (dev + release)     | `react-native: src/index.ts`   | **`src/` is the only runtime entry.** A hunk that only exists in `lib/*` changes nothing on device. |
| tsc                       | `types: lib/typescript/*.d.ts` | Type/`destroy` hunks must land in `src/types.d.ts` **and** `lib/typescript/`.                       |
| Jest (unit + integration) | `main: lib/commonjs`           | `lib/commonjs` mirrors are what the lifecycle integration test exercises.                           |
| nothing                   | `lib/module`                   | Do not mirror hunks there; it is dead weight.                                                       |

## Patch inventory

### Runtime behaviour (`src/`, shipped to devices)

1. `src/hooks/useAnimatedKeyboard.ts` — **subscribe `keyboardWillChangeFrame` on
   iOS (61 lines)**. An orientation or fold with the keyboard up only emits
   this event; without it the cached keyboard height keeps the previous
   posture's value and `keyboardBehavior="extend"` keeps subtracting it from the
   content height, which leaves the sheet's footer behind the keyboard (dapp URL
   search bar disappeared after rotating on the Duo outer screen). The same hunk
   reads the current height per event (`window` on iOS, `screen` on Android)
   instead of the module-scope `SCREEN_HEIGHT`: on the open Duo that constant is
   the 678pt cover display while the sheet lays out against the 951pt window.
   `screenY < windowHeight` decides shown/hidden, so the tail of a hide does not
   get written back as SHOWN. **`src` only** — Jest never exercises the keyboard.
2. `src/components/bottomSheetModal/BottomSheetModal.tsx` — three small fixes:
   unmount a mounted sheet when its close is requested while it is neither
   animating nor minimized, let `forcedDismissed` unmount a sheet retained by
   `enableDismissOnClose={false}`, and expose `destroy: unmount` (app code calls
   it: `TokenSelectorSheetModal`, `BridgeHistory`).
3. `src/components/bottomSheet/BottomSheet.tsx` — one line: when the keyboard is
   shown, snap to `detents.indexOf(highestDetentPosition)` instead of using the
   position as an index.
4. `src/hooks/useBoundingClientRect.ts` — require `typeof
getBoundingClientRect === 'function'` (upstream added this in 5.2.14). Without
   it, rendering a sheet outside Fabric (Jest, react-test-renderer) throws
   `getBoundingClientRect is not a function`.

5. `src/components/bottomSheet/BottomSheetContent.tsx` — the over-drag safe
   padding uses `highestDetentPosition` instead of
   `Math.max(highestDetentPosition, animatedPosition)`. Reading the live position
   re-targeted the `height`/`paddingBottom` layout animation on every frame of an
   open, close or drag, so each frame of the slide ran a Reanimated commit plus a
   Yoga pass over the whole tree (about 40% of the main thread during a sheet
   animation on Android; on a large tree the slide dropped to ~45 fps). Above the
   highest detent the old expression already equals the detent, which is the
   over-drag this padding covers; below it the larger value only extended the
   container further off-screen, and the content box is `height - paddingBottom`
   either way. Upstream `master` still has the old expression. **`src` only** —
   Jest never runs the layout animation.

### Types (`src/` + `lib/typescript/`)

6-9. `BottomSheetDraggableView.tsx`, `BottomSheetHandleContainer.tsx`,
`useStableCallback.ts`, `useScrollHandler.ts` — `@ts-expect-error` directives
needed because tsc type-checks `src/` through the deep imports in
`components/customized/BottomSheet*.tsx`.
10-11. `src/types.d.ts`, `lib/typescript/types.d.ts` — `destroy` declaration.

### Jest mirrors (`lib/commonjs/`)

12. `lib/commonjs/components/bottomSheetModal/BottomSheetModal.js` — the
    `destroy: unmount` mirror.
13. `lib/commonjs/hooks/useBoundingClientRect.js` — the `typeof` guard mirror.

## Known upstream defects left to app code

- **Dynamic sizing does not follow a large content-height change on Android**
  ([#2605](https://github.com/gorhom/react-native-bottom-sheet/issues/2605),
  reported from 5.1.5 on and still reproducible on 5.2.6 / 5.2.8 / 5.2.9, i.e.
  in production today; `master` has no fix). The sheet keeps its previous
  detent, so a sheet that switches between two content sizes (fold → expand)
  stays short and clips the content. `detached` (the workaround in that issue)
  drops the sheet background/clipping and is not an option for our designs.

  Affected today: the ConvertDust completed sheet (fold → expand). The known
  remedy is to stop relying on the measured height for such a sheet: declare
  both `snapPoints` from layout constants and drive them with `index` instead of
  `enableDynamicSizing`. Sheets with a single content size are unaffected.

## Upgrade checklist

1. Bump the version in root `package.json` and `apps/mobile/package.json`, and
   rename/extend the patch. Expect hunk failures; re-derive each hunk above
   against the new upstream source and delete the ones the release fixed.
2. `yarn install` and confirm the patch applies and `yarn.lock`'s `hash=`
   changed.
3. `NODE_OPTIONS=--max-old-space-size=8000 yarn workspace rabby-mobile typecheck`
   (plain `tsc` runs out of memory; the app needs the larger heap).
4. `yarn workspace rabby-mobile test:integration src/components/customized/bottomSheetModalLifecycle.integration.test.tsx`
   — runs the real `lib/commonjs` build and covers the retained-sheet teardown
   and the `destroy` API.
5. `yarn workspace rabby-mobile test --runInBand` for the affected suites.
6. Device pass (the keyboard path has no Jest coverage):
   - iPhone Duo outer screen: open the dapp URL search, rotate with the keyboard
     up; the search bar must stay above the keyboard.
   - Duo: fold/unfold and rotate with a full-height sheet open; it must stay
     parked to its detent.
   - One keyboard-driven sheet per family: gas account deposit, Perps deposit,
     Swap/Bridge/Send amount inputs, Home dapp drawer.
   - Android: drag a sheet above its highest detent and hold; the sheet's own
     background must still cover the bottom of the screen (hunk 5).

## Editing the patch safely

1. Work on the installed copy for iteration
   (`apps/mobile/node_modules/@gorhom/bottom-sheet`) — Metro picks `src/` up
   immediately.
2. When it works, regenerate the hunk against the pristine tarball and append it
   to `.yarn/patches/@gorhom-bottom-sheet-npm-5.2.8-*.patch`, mirroring `src/`
   hunks that Jest needs into `lib/commonjs/`.
3. Verify the patch still applies to a clean tarball and that applying it
   reproduces `node_modules` byte for byte:
   `git apply --check <patch>` in a fresh extraction, then `diff -rq src`.
4. `yarn install --mode=update-lockfile` to refresh the `hash=`/`checksum`, then
   `yarn install --immutable` to confirm.
5. Keep build outputs (`lib/module`, maps) out of the patch.
