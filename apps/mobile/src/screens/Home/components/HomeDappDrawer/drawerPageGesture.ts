import { createContext, useContext, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import type { GestureType } from 'react-native-gesture-handler';

/**
 * The Android pager's swipe, which every page's scroll view runs alongside.
 * iOS has none: its pager is a native view.
 */
export const DrawerPagerGestureContext = createContext<GestureType | null>(
  null,
);

/**
 * The gesture a drawer page puts on its scroll view, so that the drawer's
 * pull runs alongside the scroll.
 *
 * Each page must own its object. A gesture object takes a new handler tag each
 * time a GestureDetector attaches it, and is dropped only by its latest tag,
 * so one object shared by the pages kept every earlier page's handler alive.
 * On iOS such a handler stays on the scroll view when Fabric recycles it, and
 * it shadows the handler of the list that gets the view next: the drawer no
 * longer follows a pull down, or the Home can no longer be swiped up into it.
 */
export function useDrawerPageScrollGesture(drawerGesture: GestureType) {
  const pagerGesture = useContext(DrawerPagerGestureContext);

  return useMemo(() => {
    const runsAlongside = pagerGesture
      ? [drawerGesture, pagerGesture]
      : [drawerGesture];

    return Gesture.Native()
      .simultaneousWithExternalGesture(...runsAlongside)
      .shouldCancelWhenOutside(false);
  }, [drawerGesture, pagerGesture]);
}
