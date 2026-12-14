import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabsContext } from 'react-native-collapsible-tab-view/src/hooks';
import {
  clamp,
  makeMutable,
  useAnimatedReaction,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { HomeTabName } from '@/hooks/navigation';
import {
  HOME_BOTTOM_BAR_BOTTOM_OFFSET,
  HOME_BOTTOM_BAR_HEIGHT,
} from '@/constant/layout';

const { topHeaderHeight, scrollableListTopOffset } = HOME_TOP_HEADER_SIZES;
const BOTTOM_TOLERANCE = 2;
const SNAP_DURATION = 140;

// The navigator and the focused scroll view are on opposite sides of the pager.
export const homeBottomBarOffset = makeMutable(0);

export function getBarTravel(bottom: number) {
  return HOME_BOTTOM_BAR_HEIGHT + HOME_BOTTOM_BAR_BOTTOM_OFFSET + bottom;
}

export function useHomeBottomBarScrollPublisher() {
  const { index, tabNames, scrollYCurrent, containerHeight, contentHeights } =
    useTabsContext();
  const travel = getBarTravel(useSafeAreaInsets().bottom);

  // FlatList/SectionList and the custom ScrollView share this position but not
  // their drag/momentum callbacks. A new sample cancels the pending snap.
  useAnimatedReaction(
    () => {
      const page = index.value;
      const name = tabNames.value[page];
      const y = Math.max(0, scrollYCurrent.value);
      // Pager height includes the fixed header and asset row; list height doesn't.
      const top =
        name === HomeTabName.ongoing
          ? 0
          : name === HomeTabName.overview
          ? topHeaderHeight
          : topHeaderHeight + scrollableListTopOffset;
      const viewport = (containerHeight.value ?? 0) - top;
      const content = contentHeights.value[page];
      const end = content - viewport;
      const keepVisible =
        viewport > 0 &&
        content > 0 &&
        (end <= travel || end - y <= BOTTOM_TOLERANCE);
      return [page, y, travel, keepVisible] as const;
    },
    ([page, y, max, keepVisible], previous) => {
      if (!previous || page !== previous[0] || max !== previous[2] || y === 0) {
        homeBottomBarOffset.value = 0;
        return;
      }
      if (keepVisible) {
        if (!previous[3]) {
          homeBottomBarOffset.value = withTiming(0, {
            duration: SNAP_DURATION,
          });
        }
        return;
      }
      const delta = y - previous[1];
      if (!delta) {
        return;
      }
      const offset = clamp(homeBottomBarOffset.value + delta, 0, max);
      homeBottomBarOffset.value = offset;
      if (offset > 0 && offset < max) {
        homeBottomBarOffset.value = withDelay(
          120,
          withTiming(delta > 0 ? max : 0, { duration: SNAP_DURATION }),
        );
      }
    },
    [index, tabNames, scrollYCurrent, containerHeight, contentHeights, travel],
  );
}
