import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useCurrentTabScrollY } from 'react-native-collapsible-tab-view';
import Animated, {
  measure,
  runOnUI,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useWindowDimensions } from '@/core/dimensions';
import { useHasHomePerpsPositions } from '@/screens/Perps/components/PerpsMultiAssetPosition';
import {
  useHasHomeFeatures,
  useIsHomeFeatureEditing,
} from '../../hooks/homeFeatureLayout';
import { homeDrawerAnimateMutable } from '../../hooks/useHomeDrawerAnimate';
import { HOME_FEATURE_AUTO_MOVE_DURATION } from './constants';
import {
  HOME_FEATURE_EMPTY_STATE_HEIGHT,
  HomeFeatureEmptyState,
} from './HomeFeatureEmptyState';

const { translateY } = homeDrawerAnimateMutable;

/**
 * Where the design puts the middle of the drawing and its line: this far
 * below the middle of the screen, a little higher while the cards are edited
 * and the edit footer takes the bottom of the screen.
 */
const CENTER_BELOW_SCREEN_CENTER = 40;
const EDITING_CENTER_BELOW_SCREEN_CENTER = 30;
/** Kept clear above and below the drawing where the screen is short of room. */
const EMPTY_STATE_GAP = 16;
/** The highest the drawing's centre goes, from the top of its box. */
const MIN_CENTER_Y = EMPTY_STATE_GAP + HOME_FEATURE_EMPTY_STATE_HEIGHT / 2;

/**
 * Whether the Home has no feature card and has come to rest that way.
 *
 * When the Home's last card is sent away, the floors go up to "More Features"
 * by themselves. The Home keeps the layout it had until that trip is over:
 * its empty state does not flash by on the way out, and the swipe-up hint,
 * which leads the second floor up, does not jump to where it rests on an
 * empty Home. A Home that is empty from the start is at rest already.
 */
export function useIsHomeEmptyAtRest() {
  const hasFeatures = useHasHomeFeatures();
  const [isAtRest, setIsAtRest] = useState(!hasFeatures);
  useEffect(() => {
    if (hasFeatures) {
      setIsAtRest(false);
      return;
    }
    const timer = setTimeout(
      () => setIsAtRest(true),
      HOME_FEATURE_AUTO_MOVE_DURATION,
    );
    return () => clearTimeout(timer);
  }, [hasFeatures]);

  return isAtRest && !hasFeatures;
}

/**
 * The Home once every feature card lives on "More Features": the drawing and
 * its line, where the cards were, unless open Perps positions are listed
 * there instead. It reads the cards, the positions and the edit state itself,
 * so none of them repaints the overview around it.
 *
 * The design places it from the middle of the screen, not from the room the
 * header leaves. Its box sits in the list right under the header, so where
 * that point falls inside it depends on what is above: it is measured, again
 * each time the box moves or the window changes. Under a tall header (the
 * 24h curve open) that point is on the header itself; the drawing then stays
 * one gap below it, and the box's height keeps the swipe-up hint one gap
 * further down.
 *
 * It is only measured with the Home at rest. Pulling the second floor moves
 * the whole Home, and resizes its header on the way: a measure taken then
 * would put the drawing back in the middle of the screen while everything
 * around it travels. A pull to refresh on iOS pushes the list's content down
 * (`pullDistance`, with the list itself at its start) and holds it there
 * while the Home refreshes: a measure taken then lifted the drawing by the
 * pull. The box's reported height wobbles by a fraction of a point as its
 * content moves, so `onLayout` comes on every frame of such a pull.
 */
export const HomeFeaturesEmpty = React.memo(function HomeFeaturesEmpty({
  pullDistance,
}: {
  /** How far a pull to refresh pushes the list's content down, iOS only. */
  pullDistance: SharedValue<number>;
}) {
  const { t } = useTranslation();
  const isEditing = useIsHomeFeatureEditing();
  const hasPerpsPositions = useHasHomePerpsPositions();
  // Open Perps positions take the cards' place, but not while the cards are
  // edited: they are not on the Home then.
  const isShown = useIsHomeEmptyAtRest() && (isEditing || !hasPerpsPositions);
  const { height: windowHeight } = useWindowDimensions();
  const scrollY = useCurrentTabScrollY();
  const boxRef = useAnimatedRef<Animated.View>();

  // A Home that is empty from the start shows it at once.
  const opacity = useSharedValue(isShown ? 1 : 0);
  useEffect(() => {
    opacity.value = isShown ? withTiming(1, { duration: 200 }) : 0;
  }, [isShown, opacity]);

  /** The drawing's centre, from the top of the box; -1 until measured. */
  const centerY = useSharedValue(-1);
  /** The box moved while the Home was not at rest. */
  const needsPlacing = useSharedValue(false);
  const centerOnScreen =
    windowHeight / 2 +
    (isEditing
      ? EDITING_CENTER_BELOW_SCREEN_CENTER
      : CENTER_BELOW_SCREEN_CENTER);
  const placeOnUI = useCallback(() => {
    'worklet';
    if (translateY.value !== 0 || pullDistance.value !== 0) {
      needsPlacing.value = true;
      return;
    }
    const frame = measure(boxRef);
    if (!frame) {
      needsPlacing.value = true;
      return;
    }
    needsPlacing.value = false;
    // Where the box is with the list at its start.
    const boxTop = frame.pageY + scrollY.value;
    centerY.value = Math.max(centerOnScreen - boxTop, MIN_CENTER_Y);
  }, [boxRef, centerOnScreen, centerY, needsPlacing, pullDistance, scrollY]);
  const place = useCallback(() => {
    if (isShown) {
      runOnUI(placeOnUI)();
    }
  }, [isShown, placeOnUI]);
  // The window or the edit state changed. The box moving or showing comes in
  // through `onLayout`.
  useEffect(place, [place]);
  // Back at rest: the header takes a frame or two to be laid out again.
  useAnimatedReaction(
    () => translateY.value === 0 && pullDistance.value === 0,
    (atRest, wasAtRest) => {
      if (!atRest || wasAtRest !== false || !needsPlacing.value) {
        return;
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          placeOnUI();
        });
      });
    },
    [placeOnUI, pullDistance],
  );

  const groupStyle = useAnimatedStyle(() => ({
    top: centerY.value,
    opacity: centerY.value < 0 ? 0 : opacity.value,
  }));

  return (
    <Animated.View
      ref={boxRef}
      style={isShown ? styles.boxShown : styles.box}
      onLayout={place}>
      {isShown ? (
        <Animated.View style={[styles.group, groupStyle]}>
          <HomeFeatureEmptyState text={t('page.home.featureEdit.homeEmpty')} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  box: {
    width: '100%',
  },
  boxShown: {
    width: '100%',
    minHeight: HOME_FEATURE_EMPTY_STATE_HEIGHT + EMPTY_STATE_GAP * 2,
  },
  // Out of the flow and centred on `centerY`.
  group: {
    position: 'absolute',
    left: 0,
    right: 0,
    transform: [{ translateY: '-50%' }],
  },
});
