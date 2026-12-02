/**
 * iOS "tap the status bar to scroll to top" policy.
 *
 * `UIScrollView.scrollsToTop` is per scroll view and React Native defaults it
 * to `true`. iOS only honours the gesture when exactly one scroll view on the
 * screen opts in, and the status-bar strip sits above a page-drawn (JS) header
 * where it reads as empty page space - users tap there by accident.
 *
 * Keep the decision in one table so every scene states it explicitly instead of
 * inheriting the framework default, and so past investigations (QA 1487) can be
 * traced back to the reason.
 *
 * See apps/mobile/skills/scroll-and-statusbar.md for the full convention.
 *
 * Rules:
 * - one scene per page-level scrollable list;
 * - at most one `true` scroll view per screen;
 * - pages with a page-drawn / JS header default to `false`;
 * - lists inside bottom sheets (`BottomSheetFlatList`) are out of scope.
 */
export type ScrollToTopScene =
  | 'memecoin.home'
  | 'lending.home'
  | 'convertDust.home'
  | 'perps.simple'
  | 'perps.pro.info';

export type ScrollToTopPolicyEntry = {
  /** Pass this to the list's `scrollsToTop` prop. */
  scrollsToTop: boolean;
  /** Why this scene chose that value. Required, keep it to one line. */
  note: string;
};

export const SCROLL_TO_TOP_POLICY = {
  'memecoin.home': {
    scrollsToTop: false,
    note: 'JS header: the strip above the header reads as empty page space (QA 1487)',
  },
  'lending.home': {
    scrollsToTop: false,
    note: 'Page-drawn header: same accidental status-bar tap as QA 1487',
  },
  'convertDust.home': {
    scrollsToTop: false,
    note: 'JS route header: same accidental status-bar tap as QA 1487',
  },
  'perps.simple': {
    scrollsToTop: false,
    note: 'Page-drawn header: same accidental status-bar tap as QA 1487',
  },
  'perps.pro.info': {
    scrollsToTop: false,
    note: 'Multiple tab lists share the screen; the pager owns scroll restoration',
  },
} as const satisfies Record<ScrollToTopScene, ScrollToTopPolicyEntry>;
