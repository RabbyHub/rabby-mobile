import { IS_ANDROID } from '@/core/native/utils';
import { getAppHeight } from '@/core/dimensions';

import { Platform } from 'react-native';
import { triggerImpact } from '@/utils/common';
import {
  cancelAnimation,
  makeMutable,
  runOnJS,
  useAnimatedStyle,
} from 'react-native-reanimated';

export const SCROLLABLE_STATUS = {
  LOCKED: 'LOCKED',
  UNLOCKED: 'UNLOCKED',
} as const;

export type SCROLLABLE_STATUS =
  (typeof SCROLLABLE_STATUS)[keyof typeof SCROLLABLE_STATUS];

export const SCROLLABLE_DECELERATION_RATE_MAPPER = {
  [SCROLLABLE_STATUS.LOCKED]: 0,
  [SCROLLABLE_STATUS.UNLOCKED]: Platform.select({
    ios: 0.998,
    android: 0.985,
    default: 1,
  }),
};

const PULL_THRESHOLD = 100;

// export const THRESHOLD_PERCENT = (PULL_THRESHOLD / scrWinHeight) * 100;
export const THRESHOLD_PERCENT = 8;

export function getPullThreshold(height: number = getAppHeight()) {
  'worklet';
  // return Math.min(height * 0.3, PULL_THRESHOLD);
  return Math.min(height * THRESHOLD_PERCENT * 0.01 + 16, PULL_THRESHOLD);
}

export const homeDrawerAnimateMutable = {
  tabsOpacity: makeMutable(1),
  pullPercent: makeMutable(0),
  isExpanded: makeMutable(false),
  translateY: makeMutable(0),
  scrollViewContentHeight: makeMutable(0),
  scrollViewLayoutHeight: makeMutable(0),
  swipeUpHintHeight: makeMutable(0),
  /**
   * Where the first floor's own content ends inside its scroll view: the
   * bottom edge of the swipe-up hint's box. Whatever the scroll content has
   * below it is padding. Outside edit mode the hint rests at the bottom of
   * the screen when the cards leave room, so this is not where the cards end.
   */
  firstFloorContentEnd: makeMutable(0),

  /**
   * 0 outside the feature-card edit mode. While the cards are edited the two
   * floors read as one page, and this is how far they travel between the
   * Home and the second floor: less than a screen, so that the second floor
   * starts right under the Home's swipe-up hint instead of a screen below
   * the first floor's top. Pass its value to `getHomeFloorTravel`.
   */
  editingFloorTravel: makeMutable(0),

  /**
   * Whether a swipe up on the Home pulls the second floor
   * (`canSwipeToSecondFloor`). Written by the swipe-up hint, which shows
   * under the same rule.
   */
  secondFloorSwipeEnabled: makeMutable(true),

  /**
   * Asks the first floor's list to scroll a point of its content up to the
   * top of its viewport: that point's Y in the window right now, or -1 when
   * nothing is asked. Whoever owns the list consumes the request and resets
   * it.
   */
  firstFloorRevealY: makeMutable(-1),

  /**
   * Asks the first floor's list to lift a point of its content clear of the
   * edit footer: that point's Y in the window right now, or -1 when nothing
   * is asked. The list only scrolls further for it, never back. Whoever owns
   * the list consumes the request and resets it.
   */
  firstFloorClearY: makeMutable(-1),

  /**
   * Asks the two floors to go up to the second floor by themselves, in one
   * move: the first floor's list to its end and the floors on from there.
   * Whoever owns the list consumes the request and resets it.
   */
  secondFloorAutoOpen: makeMutable(false),

  /**
   * Page position of the second floor's own pager: 0 is "More Features",
   * 1 and up are the website categories. Written by the drawer's tab bar,
   * read by whatever sits outside that pager (the open-tab count in the
   * drawer footer).
   */
  drawerTabPosition: makeMutable(0),
};

/**
 * Reset second-floor drawer animation/gesture shared values back to the
 * collapsed first-floor state. Pass `includeLayout: true` only when no Home
 * screen remains mounted so stale measurements do not leak across a full
 * remount (e.g. lock/unlock or Add Wallet reset-to-Home).
 */
export function resetHomeDrawerAnimateState(options?: {
  includeLayout?: boolean;
}) {
  cancelAnimation(homeDrawerAnimateMutable.translateY);
  homeDrawerAnimateMutable.tabsOpacity.value = 1;
  homeDrawerAnimateMutable.pullPercent.value = 0;
  homeDrawerAnimateMutable.isExpanded.value = false;
  homeDrawerAnimateMutable.translateY.value = 0;
  homeDrawerAnimateMutable.editingFloorTravel.value = 0;
  homeDrawerAnimateMutable.firstFloorRevealY.value = -1;
  homeDrawerAnimateMutable.firstFloorClearY.value = -1;
  homeDrawerAnimateMutable.secondFloorAutoOpen.value = false;
  homeDrawerAnimateMutable.drawerTabPosition.value = 0;

  if (options?.includeLayout) {
    homeDrawerAnimateMutable.scrollViewContentHeight.value = 0;
    homeDrawerAnimateMutable.scrollViewLayoutHeight.value = 0;
    homeDrawerAnimateMutable.swipeUpHintHeight.value = 0;
    homeDrawerAnimateMutable.firstFloorContentEnd.value = 0;
    homeDrawerAnimateMutable.secondFloorSwipeEnabled.value = true;
  }
}

/**
 * As a `firstFloorRevealY` request: a point below anything the list holds,
 * which takes the list to its end.
 */
export const FIRST_FLOOR_REVEAL_END = 1_000_000;

const { editingFloorTravel } = homeDrawerAnimateMutable;

/**
 * The tap felt when a swipe switches floors: far enough up from the Home to
 * open the second floor, or far enough down from it to go back. Not while
 * the feature cards are edited: the two floors are then one page, and moving
 * along it does not switch anything.
 */
export function impactOnFloorSwitch() {
  'worklet';
  if (editingFloorTravel.value > 0) {
    return;
  }
  runOnJS(triggerImpact)();
}

/** The two floors never travel less than this share of the screen. */
const MIN_FLOOR_TRAVEL_RATIO = 0.35;

/**
 * How far the two floors move on screen between the Home and the second
 * floor. `translateY` and `pullPercent` always span a full screen; this is
 * the distance that span is drawn over, and the distance a finger has to
 * cover for it.
 *
 * `editingTravel` is `editingFloorTravel.value`. It is a parameter so that
 * an animated style or reaction reads the shared value itself: one read
 * inside this helper would not be tracked, and the style would keep the old
 * distance when the edit mode changes.
 */
export function getHomeFloorTravel(
  screenHeight: number,
  editingTravel: number,
) {
  'worklet';
  if (editingTravel <= 0 || screenHeight <= 0) {
    return screenHeight;
  }

  return Math.min(
    screenHeight,
    Math.max(editingTravel, screenHeight * MIN_FLOOR_TRAVEL_RATIO),
  );
}

/**
 * Whether the second floor rests fully open. Nothing of the first floor shows
 * then: it is off the screen, or in edit mode ends above the screen with its
 * swipe-up hint faded out.
 *
 * The arguments are the shared values' current values, as for
 * `getHomeFloorTravel`.
 */
export function isSecondFloorFullyOpen(
  drawerTranslateY: number,
  screenHeight: number,
) {
  'worklet';
  return screenHeight > 0 && drawerTranslateY <= -screenHeight;
}

/**
 * Whether the first floor's list has to be held at its very end. Whatever
 * shows right above the second floor is that end, and the list's distance to
 * it keeps changing: its content resizes (a card moved up from the second
 * floor adds a row, entering or leaving edit mode resizes the hint) and its
 * viewport resizes with the Home header all along the drawer's travel.
 *
 * - Drawer resting fully open: yes.
 * - Feature-card edit mode: yes, for as long as any of the drawer is on
 *   screen. The two floors read as one page there, and the first floor stays
 *   less than a screen away behind a drawer panel with no background of its
 *   own, so anything short of its end shows through the second floor.
 * - Otherwise no: on the drawer's way down the list is scrolled back to its
 *   top.
 *
 * The arguments are the shared values' current values, as for
 * `getHomeFloorTravel`.
 */
export function shouldHoldFirstFloorAtEnd(
  drawerTranslateY: number,
  screenHeight: number,
  editingTravel: number,
) {
  'worklet';
  if (screenHeight <= 0) {
    return false;
  }
  if (isSecondFloorFullyOpen(drawerTranslateY, screenHeight)) {
    return true;
  }

  return editingTravel > 0 && drawerTranslateY < 0;
}

/**
 * The scroll offset that brings a point of the first floor's list to the top
 * of its viewport. `pointY` and `viewportTop` are window coordinates, both
 * taken at the current `scrollY`. The list may not be able to scroll that
 * far; the native scroll view then stops at its end.
 */
export function getFirstFloorRevealOffset(
  scrollY: number,
  pointY: number,
  viewportTop: number,
) {
  'worklet';
  return Math.max(0, scrollY + pointY - viewportTop);
}

/**
 * The scroll offset that lifts a point of the first floor's list up to a
 * line across the window (the top of the edit footer, less a gap). `pointY`
 * and `lineY` are window coordinates at the current `scrollY`. A point that
 * is already above the line leaves the offset as it is: the list is never
 * scrolled back for this.
 */
export function getFirstFloorClearOffset(
  scrollY: number,
  pointY: number,
  lineY: number,
) {
  'worklet';
  return scrollY + Math.max(0, pointY - lineY);
}

/**
 * One frame of the first floor's list scrolling by itself: the offset to
 * send, given the one sent on the frame before.
 *
 * `progress` runs from 0 to 1 over the scroll, `prevProgress` is its value
 * on the frame before. `target` may change between frames (the end of the
 * list moves while its content is resized): each frame covers its share of
 * what is left to the target known by then. With a target that stays put
 * this is the plain interpolation from where the scroll started; with one
 * that moves, the offset never jumps and still lands on the target as
 * `progress` reaches 1.
 */
export function getAutoScrollOffset(
  offset: number,
  target: number,
  prevProgress: number,
  progress: number,
) {
  'worklet';
  if (progress >= 1) {
    return target;
  }
  if (progress <= prevProgress) {
    return offset;
  }
  return (
    offset +
    ((target - offset) * (progress - prevProgress)) / (1 - prevProgress)
  );
}

/**
 * One frame of the two floors going up to the second floor by themselves:
 * how far the first floor's list scrolls on it and how far the floors travel
 * on the screen, both in points.
 *
 * The page moves as one piece under one progress: the list first, to its
 * end, and the floors from there, with no stop in between. The two only line
 * up with the list at its end, so the floors get nothing while the list has
 * some way to go.
 *
 * `scrollLeft` and `floorLeft` are what is left of each as known on this
 * frame. As for `getAutoScrollOffset`, the frame covers its share of what is
 * left, so the move lands on time when the list's end turns up late.
 */
export function getAutoFloorUpStep(
  scrollLeft: number,
  floorLeft: number,
  prevProgress: number,
  progress: number,
) {
  'worklet';
  const left = scrollLeft + floorLeft;
  let step = 0;
  if (progress >= 1) {
    step = left;
  } else if (progress > prevProgress) {
    step = (left * (progress - prevProgress)) / (1 - prevProgress);
  }
  const scroll = Math.min(step, scrollLeft);
  return { scroll, floor: step - scroll };
}

/** From the swipe-up hint to the end of the first floor, as designed. */
const SWIPE_UP_HINT_BOTTOM_GAP = 30;

/**
 * Bottom padding of the first floor's scroll content: what is left under the
 * swipe-up hint. The iOS home indicator lies lower than the hint, so the gap
 * is the designed one there. Android's navigation bar can be taller than the
 * gap, and the hint then stays clear of it.
 */
export function getScrollContainerPb(bottomInset: number) {
  'worklet';
  return IS_ANDROID
    ? Math.max(bottomInset, SWIPE_UP_HINT_BOTTOM_GAP)
    : SWIPE_UP_HINT_BOTTOM_GAP;
}

/** Re-park the drawer after a height change: open one screen up, closed at 0. */
export function getDrawerTranslateYForHeight({
  height,
  isExpanded,
}: {
  height: number;
  isExpanded: boolean;
}) {
  'worklet';
  if (!height || height < 0) {
    return 0;
  }
  return isExpanded ? -height : 0;
}

export function useHomeDrawerOpacityStyle(options?: {
  preserveOpacity?: boolean;
}) {
  const preserveOpacity = options?.preserveOpacity ?? false;
  const tabsOpacity = homeDrawerAnimateMutable.tabsOpacity;
  const pullPercent = homeDrawerAnimateMutable.pullPercent;
  // 二楼展开或卡片编辑时禁用顶栏点击；iOS 26 液态玻璃场景需保持 opacity 为 1，避免毛玻璃重建失效。
  const opacityStyle = useAnimatedStyle(
    () => ({
      opacity: preserveOpacity ? 1 : tabsOpacity.value,
      pointerEvents:
        tabsOpacity.value < 0.1 || editingFloorTravel.value > 0
          ? 'none'
          : 'auto',
    }),
    [preserveOpacity],
  );

  return { pullPercent, tabsOpacity, opacityStyle };
}
