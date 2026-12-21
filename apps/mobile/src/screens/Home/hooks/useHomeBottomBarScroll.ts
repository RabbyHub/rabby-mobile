import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabsContext } from 'react-native-collapsible-tab-view/src/hooks';
import {
  clamp,
  makeMutable,
  type SharedValue,
  useAnimatedReaction,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { getHomeBottomBarTravel } from '@/constant/layout';

const SNAP_DURATION = 140;

// The navigator and the focused scroll view are on opposite sides of the pager.
export const homeBottomBarOffset = makeMutable(0);

export function HomeBottomBarScrollPublisher({
  ongoingScrollY,
}: {
  ongoingScrollY?: SharedValue<number>;
}) {
  const { index, scrollYCurrent } = useTabsContext();
  const scrollY = ongoingScrollY ?? scrollYCurrent;
  const isOngoing = !!ongoingScrollY;
  const travel = getHomeBottomBarTravel(useSafeAreaInsets().bottom);

  // FlatList/SectionList and the custom ScrollView share this position but not
  // their drag/momentum callbacks. A new sample cancels the pending snap.
  useAnimatedReaction(
    () =>
      [
        isOngoing ? -1 : index.value,
        Math.max(0, scrollY.value),
        travel,
      ] as const,
    ([page, y, max], previous) => {
      if (!previous || page !== previous[0] || max !== previous[2] || y === 0) {
        homeBottomBarOffset.value = 0;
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
    [index, isOngoing, scrollY, travel],
  );
  return null;
}
