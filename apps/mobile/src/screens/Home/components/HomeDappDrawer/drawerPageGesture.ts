import { useMemo } from 'react';
import type { GestureType } from 'react-native-gesture-handler';
import { IS_ANDROID } from '@/core/native/utils';

export type DrawerGestureRef = { current: GestureType | null };

/**
 * The gesture props a drawer page puts on its RNGH scroll view, so that the
 * drawer's pull runs alongside the scroll.
 *
 * The Android pager's swipe must not be named here. Once it turns the page it
 * has to cancel the scroll, or the list keeps following the finger up and
 * down while the page moves sideways. RNGH scroll views refuse to be cancelled
 * while they scroll unless `disallowInterruption` is turned off.
 */
export function useDrawerPageScrollGestureProps(
  drawerGestureRef: DrawerGestureRef,
) {
  return useMemo(
    () => ({
      simultaneousHandlers: [drawerGestureRef],
      disallowInterruption: !IS_ANDROID,
    }),
    [drawerGestureRef],
  );
}
