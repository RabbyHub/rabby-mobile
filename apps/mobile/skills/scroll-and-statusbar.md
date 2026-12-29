---
name: mobile-scroll-and-statusbar
description: When adding or reviewing a page-level list (FlatList / ScrollView / SectionList) in apps/mobile, or when a page unexpectedly scrolls to the top after a tap near the header, take the decision from src/constant/scrollToTopPolicy.ts instead of the React Native default.
---

# Mobile Lists And The Status-Bar Gesture

## The behaviour

On iOS, a tap on the **status-bar strip** is forwarded to the single scroll
view that opted into `UIScrollView.scrollsToTop`. React Native enables it on
`ScrollView` / `FlatList` / `SectionList` by default, and iOS ignores the
gesture when more than one scroll view on the same screen opts in.

Pages whose header is drawn in JS (route-level `header: () => <X />`,
`headerShown: false`, or a page-drawn header) have no native bar in that strip,
so it reads as empty page space. The account-selector chip sits at the end of
the same strip, which is why the jump can look like "opening the account
selector scrolls the page to the top" (QA 1487).

That is a system behaviour: no JS handler is involved.

## The policy table

`src/constant/scrollToTopPolicy.ts`

```ts
export const SCROLL_TO_TOP_POLICY: Record<
  ScrollToTopScene,
  {
    statusBar: boolean;
    headerTap: {
      enabled: boolean;
      taps?: 1 | 2; // default 2
      animated?: boolean; // default true
      feedback?: 'none' | 'haptic'; // default 'none'
    };
  }
> = {
  'memecoin.home': { statusBar: false, headerTap: { enabled: false } },
  // …
};
```

Page-level lists pass the status-bar decision explicitly:

```tsx
<FlatList
  scrollsToTop={SCROLL_TO_TOP_POLICY['memecoin.home'].statusBar}
  // …
/>
```

## The header tap (iOS and Android)

For pages where the status-bar strip is fake empty space, the deliberate
alternative is a tap on the header's **middle column**. It is pure JS, so it
works on Android as well, which has no status-bar gesture.

1. The page attaches its list:

   ```tsx
   const listRef = useScrollSceneTarget<FlatList<Row>>('memecoin.home');
   <FlatList ref={listRef} scrollsToTop={SCROLL_TO_TOP_POLICY['memecoin.home'].statusBar} … />
   ```

2. The header wraps its middle column:

   ```tsx
   <HeaderScrollToTopTarget scene="memecoin.home">
     <Title />
   </HeaderScrollToTopTarget>
   ```

3. Any other entry point (a back-to-top button, a debug command) calls
   `scrollSceneToTop(scene, { animated })`.

Behaviour knobs, all optional and per scene:

| option     | default  | meaning                                             |
| ---------- | -------- | --------------------------------------------------- |
| `enabled`  | `false`  | the header-tap ships off; a scene owner turns it on |
| `taps`     | `2`      | 1 = single tap, 2 = double tap (300ms window)       |
| `animated` | `true`   | animated scroll back to the top                     |
| `feedback` | `'none'` | optional `haptic` after a trigger                   |

The tap area is the whole middle column of the header.

## Rules

1. One scene per page-level scrollable list, named `<page>.<list>`.
2. Register the scene before using it: the record type fails the build for an
   unregistered scene, and a comment above the entry explains the decision.
3. Do not leave `scrollsToTop` implicit.
4. At most one `scrollsToTop=true` scroll view per screen. Paged or nested
   lists stay `false` and the pager owns scroll restoration (Perps Pro).
5. Pages with a page-drawn / JS header default to `statusBar: false`.
6. Lists inside bottom sheets (`BottomSheetFlatList`) are out of scope.
7. The header tap is **off by default** everywhere; enable it only where the
   scene owner asked for it.

## Adding a page

1. Add the scene to `SCROLL_TO_TOP_POLICY` (both decisions, with a comment).
2. Pass `statusBar` to the page's list and attach `useScrollSceneTarget`.
3. If the header tap is wanted, wrap the header's middle column with
   `HeaderScrollToTopTarget`.
4. Verify on an iPhone and an Android device:
   - tap the status-bar strip → must do nothing when `statusBar: false`;
   - tap the header middle → must scroll to top when `headerTap.enabled`;
   - open the account selector → the list must stay where it was.

## Diagnosing "the page jumped to the top"

1. **Where was the tap?** The strip between the status bar and the header is the
   system area; a tap there scrolls to top unless the scene's `statusBar` is
   `false`.
2. **Is the scene registered?** Check `scrollToTopPolicy.ts`; missing or `true`
   explains the behaviour.
3. **Two or more opting-in scroll views?** iOS then ignores the gesture
   entirely - the symptom is "tapping does nothing", not "jumps".
4. **No JS handler does this by accident.** The only JS path is the explicit
   `HeaderScrollToTopTarget` / `scrollSceneToTop`.

Known cases:

- QA 1487 (2026-12): Perps / Memecoin / Lending / Convert Dust jumped when the
  strip above the header was tapped. Root cause: the system gesture with the
  React Native default. Fixed by the policy table; the header tap is the opt-in
  replacement.
- Perps Pro managed the same behaviour by hand before the table existed:
  `scrollsToTop={false}` on its horizontal pager, `{active}` on its tab lists.

## Boundaries

- Do not add a global lint rule yet: 70+ `FlatList` and 180+ `ScrollView` files
  still import from `react-native` directly. Start with the table; introduce an
  allowlist-based lint rule once coverage grows.
- Do not disable the status-bar gesture app-wide: it is a standard iOS
  affordance. Only pages whose top strip is fake empty space opt out.

## Related: RNGH gestures

When a page-level list is wired to a Pan gesture (list scroll ↔ pan handoff,
`simultaneousHandlers`, `Gesture.Native`), also follow
[`rngh-gestures.md`](./rngh-gestures.md).
