/**
 * iOS "tap the status bar to scroll to top" policy, plus the deliberate
 * "tap the header" alternative for pages that draw their own header.
 *
 * `UIScrollView.scrollsToTop` is per scroll view and React Native defaults it
 * to `true`. iOS only honours the gesture when exactly one scroll view on the
 * screen opts in, and the status-bar strip sits above a page-drawn (JS) header
 * where it reads as empty page space - users tap there by accident (QA 1487).
 *
 * The header tap is the deliberate gesture: the page keeps `statusBar` off and
 * the header's middle column calls `scrollSceneToTop`. It is pure JS, so it
 * also works on Android, which has no status-bar gesture at all.
 *
 * See apps/mobile/skills/scroll-and-statusbar.md for the full convention.
 */
import React from 'react';

export type ScrollToTopScene =
  | 'memecoin.home'
  | 'lending.home'
  | 'convertDust.home'
  | 'perps.simple'
  | 'perps.pro.info';

export type HeaderTapPolicy = {
  /** Off unless the scene owner explicitly turns the behaviour on. */
  enabled: boolean;
  /** 1 = single tap, 2 = double tap. Defaults to 2. */
  taps?: 1 | 2;
  /** Animated scroll. Defaults to true. */
  animated?: boolean;
  /** Optional feedback after a trigger. Defaults to 'none'. */
  feedback?: 'none' | 'haptic';
};

export type ScrollToTopPolicyEntry = {
  /** iOS status-bar gesture on the page's main list. */
  statusBar: boolean;
  /** Deliberate tap on the header's middle column (iOS and Android). */
  headerTap: HeaderTapPolicy;
};

const HEADER_TAP_OFF: HeaderTapPolicy = { enabled: false };

/**
 * Every scene states both decisions explicitly; nothing inherits the framework
 * default. The header tap ships off everywhere - a scene owner turns it on for
 * a page where the affordance makes sense.
 */
export const SCROLL_TO_TOP_POLICY: Record<
  ScrollToTopScene,
  ScrollToTopPolicyEntry
> = {
  // JS header: the strip above the header reads as empty page space (QA 1487).
  'memecoin.home': { statusBar: false, headerTap: HEADER_TAP_OFF },
  // Page-drawn header: same accidental status-bar tap as QA 1487.
  'lending.home': { statusBar: false, headerTap: HEADER_TAP_OFF },
  // JS route header: same accidental status-bar tap as QA 1487.
  'convertDust.home': { statusBar: false, headerTap: HEADER_TAP_OFF },
  // Page-drawn header: same accidental status-bar tap as QA 1487.
  'perps.simple': { statusBar: false, headerTap: HEADER_TAP_OFF },
  // The tab lists share one screen; the pager owns scroll restoration.
  'perps.pro.info': { statusBar: false, headerTap: HEADER_TAP_OFF },
};

/** Defaults for the header tap, overridable per scene. */
export const HEADER_TAP_DEFAULTS = {
  taps: 2,
  animated: true,
  feedback: 'none',
} as const;

export function getHeaderTapPolicy(scene: ScrollToTopScene) {
  const policy = SCROLL_TO_TOP_POLICY[scene].headerTap;
  return {
    enabled: policy.enabled,
    taps: policy.taps ?? HEADER_TAP_DEFAULTS.taps,
    animated: policy.animated ?? HEADER_TAP_DEFAULTS.animated,
    feedback: policy.feedback ?? HEADER_TAP_DEFAULTS.feedback,
  };
}

/**
 * Anything the page can use to move its list back to the top. `FlatList` and
 * `SectionList` expose `scrollToOffset`, `ScrollView` exposes `scrollTo`; both
 * are accepted so a page can attach whichever list it already has.
 */
export type ScrollToTopTarget = {
  scrollToOffset?: (params: { offset: number; animated?: boolean }) => void;
  scrollTo?: (params: { y: number; animated?: boolean }) => void;
};

/**
 * Global handles, one per scene. Pages attach their list here, and any header
 * (JS or native, iOS or Android) can trigger the scroll without owning the ref.
 */
export const SCROLL_TO_TOP_TARGETS: Record<
  ScrollToTopScene,
  React.RefObject<ScrollToTopTarget | null>
> = {
  'memecoin.home': React.createRef<ScrollToTopTarget | null>(),
  'lending.home': React.createRef<ScrollToTopTarget | null>(),
  'convertDust.home': React.createRef<ScrollToTopTarget | null>(),
  'perps.simple': React.createRef<ScrollToTopTarget | null>(),
  'perps.pro.info': React.createRef<ScrollToTopTarget | null>(),
};

/**
 * Normalised trigger: any UI (header title tap, a back-to-top button, a
 * deep-link debug command) calls this instead of poking a ref directly.
 * Returns false when the scene has not attached its list yet.
 */
export function scrollSceneToTop(
  scene: ScrollToTopScene,
  options?: { animated?: boolean },
): boolean {
  const target = SCROLL_TO_TOP_TARGETS[scene]?.current;
  if (!target) {
    return false;
  }
  const animated = options?.animated ?? true;
  if (typeof target.scrollToOffset === 'function') {
    target.scrollToOffset({ offset: 0, animated });
    return true;
  }
  if (typeof target.scrollTo === 'function') {
    target.scrollTo({ y: 0, animated });
    return true;
  }
  return false;
}

/**
 * Page side of the bridge: returns a ref to attach to the page's list and
 * registers it under the scene for as long as the page is mounted.
 */
export function useScrollSceneTarget<T extends ScrollToTopTarget>(
  scene: ScrollToTopScene,
) {
  const ref = React.useRef<T>(null);
  React.useEffect(() => {
    SCROLL_TO_TOP_TARGETS[scene] =
      ref as unknown as React.RefObject<ScrollToTopTarget | null>;
    return () => {
      if ((SCROLL_TO_TOP_TARGETS[scene] as unknown) === (ref as unknown)) {
        SCROLL_TO_TOP_TARGETS[scene] =
          React.createRef<ScrollToTopTarget | null>();
      }
    };
  }, [scene, ref]);
  return ref;
}
