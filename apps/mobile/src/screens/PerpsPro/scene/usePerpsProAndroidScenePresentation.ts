import { isNonPublicProductionEnv } from '@/constant';
import {
  Easing,
  useAnimatedReaction,
  runOnJS,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import {
  getNextPerpsProHeaderScrollState,
  PERPS_PRO_HEADER_ANIMATION_MS,
} from '../components/header/usePerpsProHeaderCollapse';
import { getPerpsProAndroidScenePresentationGeometry } from './perpsProAndroidScenePresentation';

export const usePerpsProAndroidScenePresentation = ({
  infoTabsAnchorY,
  marketBarHeight,
  marketNaturalAnchorY,
  regionAlertExtent,
  restricted,
  sceneLeadInHeight,
  scrollOffset,
  setHeaderVisible,
}: {
  infoTabsAnchorY: number;
  marketBarHeight: number;
  marketNaturalAnchorY: number;
  regionAlertExtent: number;
  restricted: boolean;
  sceneLeadInHeight: number;
  scrollOffset?: SharedValue<number>;
  setHeaderVisible: (visible: boolean) => void;
}) => {
  const accumulatedDelta = useSharedValue(0);
  const headerVisible = useSharedValue(true);
  const lastOffset = useSharedValue(0);
  const visibilityProgress = useSharedValue(1);

  useAnimatedReaction(
    () => scrollOffset?.value ?? null,
    offset => {
      if (offset == null) {
        accumulatedDelta.value = 0;
        if (!headerVisible.value) runOnJS(setHeaderVisible)(true);
        headerVisible.value = true;
        lastOffset.value = 0;
        visibilityProgress.value = 1;
        return;
      }

      const current = {
        accumulatedDelta: accumulatedDelta.value,
        lastOffset: lastOffset.value,
        visible: headerVisible.value,
      };
      const next = getNextPerpsProHeaderScrollState(current, offset);
      accumulatedDelta.value = next.accumulatedDelta;
      lastOffset.value = next.lastOffset;
      if (next.visible !== current.visible) {
        headerVisible.value = next.visible;
        runOnJS(setHeaderVisible)(next.visible);
        if (isNonPublicProductionEnv) {
          visibilityProgress.value = withTiming(next.visible ? 1 : 0, {
            duration: PERPS_PRO_HEADER_ANIMATION_MS,
            easing: Easing.out(Easing.cubic),
          });
        }
      }
    },
    [scrollOffset, setHeaderVisible],
  );

  // Expected geometry for the debug recorder. The views consume native Animated events.
  const diagnosticsOffset = isNonPublicProductionEnv ? scrollOffset : undefined;
  const geometry = useDerivedValue(
    () =>
      getPerpsProAndroidScenePresentationGeometry({
        infoTabsAnchorY,
        marketBarHeight,
        marketNaturalAnchorY,
        rawOffset: diagnosticsOffset?.value ?? 0,
        regionAlertExtent,
        restricted,
        sceneLeadInHeight,
        visibilityProgress: visibilityProgress.value,
      }),
    [
      diagnosticsOffset,
      infoTabsAnchorY,
      marketBarHeight,
      marketNaturalAnchorY,
      regionAlertExtent,
      restricted,
      sceneLeadInHeight,
    ],
  );

  return { geometry };
};
