---
name: mobile-scroll-and-statusbar
description: When adding or reviewing a page-level list (FlatList / ScrollView / SectionList) in apps/mobile, or when a page unexpectedly scrolls to the top after a tap near the header, take the decision from src/constant/scrollToTopPolicy.ts instead of the React Native default.
---

# Mobile Lists And The iOS Status-Bar Gesture

## The behaviour

On iOS, a tap on the **status-bar strip** is forwarded to the single scroll
view that opted into `UIScrollView.scrollsToTop`. React Native enables it on
`ScrollView` / `FlatList` / `SectionList` by default, and iOS ignores the
gesture when more than one scroll view on the same screen opts in.

Pages whose header is drawn in JS (route-level `header: () => <X />`,
`headerShown: false`, or a page-drawn header) have no native bar in that strip,
so it reads as empty page space. The account-selector chip sits at the end of
the same strip, which is why the jump can look like "opening the account
selector scrolls the page to the top".

This is a system behaviour: no JS handler is involved.

## The policy table

`src/constant/scrollToTopPolicy.ts`

```ts
export const SCROLL_TO_TOP_POLICY: Record<ScrollToTopScene, boolean> = {
  // JS header: the strip above the header reads as empty page space (QA 1487).
  'memecoin.home': false,
};
```

Every page-level list passes the decision explicitly:

```tsx
<FlatList
  scrollsToTop={SCROLL_TO_TOP_POLICY['memecoin.home'].scrollsToTop}
  // …
/>
```

## Rules

1. One scene per page-level scrollable list, named `<page>.<list>`.
2. Register the scene before using it: the `Record<ScrollToTopScene, boolean>`
   type fails the build for an unregistered scene, and a comment above the entry
   explains the decision.
3. Do not leave `scrollsToTop` implicit.
4. At most one `scrollsToTop=true` scroll view per screen. Paged or nested
   lists stay `false` and the pager owns scroll restoration (Perps Pro).
5. Pages with a page-drawn / JS header default to `false`.
6. Lists inside bottom sheets (`BottomSheetFlatList`) are out of scope.

## Adding a page

1. Pick the value: `false` unless the page really wants the iOS gesture and has
   exactly one candidate list.
2. Add the scene (with a one-line comment) to `SCROLL_TO_TOP_POLICY`.
3. Pass it to the page's list.
4. Verify on an iPhone: scroll to the middle, then
   - tap the status-bar strip → must do nothing;
   - tap the header itself → must do nothing;
   - open the account selector → the list must stay where it was.

## Diagnosing "the page jumped to the top"

1. **Where was the tap?** The strip between the status bar and the header is the
   system area; a tap there scrolls to top unless the page's scene is `false`.
2. **Is the scene registered?** Check `scrollToTopPolicy.ts`; missing or `true`
   explains the behaviour.
3. **Two or more opting-in scroll views?** iOS then ignores the gesture
   entirely - the symptom is "tapping does nothing", not "jumps".
4. **No JS handler does this.** The repository has no "double-tap header to go
   top" implementation; `Gesture.Tap().numberOfTaps(2)` only exists in the
   screenshot media preview.

Known cases:

- QA 1487 (2026-12): Perps / Memecoin / Lending / Convert Dust jumped when the
  strip above the header was tapped, looking like the account selector opened
  the page at the top. Fixed by this policy table; it was the system gesture,
  not a regression from the packaging branch.
- Perps Pro managed the same behaviour by hand before the table existed:
  `scrollsToTop={false}` on its horizontal pager, `{active}` on its tab lists.

## Boundaries

- Do not add a global lint rule yet: 70+ `FlatList` and 180+ `ScrollView` files
  still import from `react-native` directly. Start with the table; introduce an
  allowlist-based lint rule once coverage grows.
- Do not disable the gesture app-wide: it is a standard iOS affordance. Only
  pages whose top strip is fake empty space opt out.
