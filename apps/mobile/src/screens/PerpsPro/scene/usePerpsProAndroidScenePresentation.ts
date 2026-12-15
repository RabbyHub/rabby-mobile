import {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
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
  announcementNaturalTop,
  enabled,
  infoTabsAnchorY,
  marketBarHeight,
  marketNaturalAnchorY,
  sceneLeadInHeight,
  scrollOffset,
  warningAlertNaturalTop,
}: {
  announcementNaturalTop: number;
  enabled: boolean;
  infoTabsAnchorY: number;
  marketBarHeight: number;
  marketNaturalAnchorY: number;
  sceneLeadInHeight: number;
  scrollOffset: SharedValue<number>;
  warningAlertNaturalTop: number;
}) => {
  const accumulatedDelta = useSharedValue(0);
  const headerVisible = useSharedValue(true);
  const lastOffset = useSharedValue(0);
  const visibilityProgress = useSharedValue(1);

  useAnimatedReaction(
    () => ({ enabled, offset: scrollOffset.value }),
    state => {
      if (!state.enabled) {
        accumulatedDelta.value = 0;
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
      const next = getNextPerpsProHeaderScrollState(current, state.offset);
      accumulatedDelta.value = next.accumulatedDelta;
      lastOffset.value = next.lastOffset;
      if (next.visible !== current.visible) {
        headerVisible.value = next.visible;
        visibilityProgress.value = withTiming(next.visible ? 1 : 0, {
          duration: PERPS_PRO_HEADER_ANIMATION_MS,
          easing: Easing.out(Easing.cubic),
        });
      }
    },
    [enabled],
  );

  const geometry = useDerivedValue(
    () =>
      getPerpsProAndroidScenePresentationGeometry({
        announcementNaturalTop,
        infoTabsAnchorY,
        marketBarHeight,
        marketNaturalAnchorY,
        rawOffset: scrollOffset.value,
        sceneLeadInHeight,
        visibilityProgress: visibilityProgress.value,
        warningAlertNaturalTop,
      }),
    [
      announcementNaturalTop,
      infoTabsAnchorY,
      marketBarHeight,
      marketNaturalAnchorY,
      sceneLeadInHeight,
      warningAlertNaturalTop,
    ],
  );

  const announcementAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: geometry.value.announcementTranslateY }],
  }));
  const headerAnimatedStyle = useAnimatedStyle(() => {
    const current = geometry.value;
    return {
      opacity: current.headerOpacity,
      transform: [{ translateY: current.headerTranslateY }],
    };
  });
  // The info lists' sticky controls follow the drawn tabs edge.
  const infoTabsTranslateY = useDerivedValue(
    () => geometry.value.infoTabsTranslateY,
  );
  const infoTabsAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: geometry.value.infoTabsTranslateY }],
  }));
  const marketAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: geometry.value.marketTranslateY }],
  }));
  const regionAlertAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: geometry.value.regionAlertTranslateY }],
  }));
  const tradeAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: geometry.value.tradeTranslateY }],
  }));

  return {
    announcementAnimatedStyle,
    headerAnimatedStyle,
    infoTabsAnimatedStyle,
    infoTabsTranslateY,
    marketAnimatedStyle,
    regionAlertAnimatedStyle,
    tradeAnimatedStyle,
  };
};
