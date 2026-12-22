import { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import type { GestureType } from 'react-native-gesture-handler';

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
 *
 * The Android pager's swipe must not be named here. Once it turns the page it
 * has to cancel the scroll, or the list keeps following the finger up and
 * down while the page moves sideways.
 */
export function useDrawerPageScrollGesture(drawerGesture: GestureType) {
  return useMemo(
    () =>
      Gesture.Native()
        .simultaneousWithExternalGesture(drawerGesture)
        .shouldCancelWhenOutside(false),
    [drawerGesture],
  );
}
