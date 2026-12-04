import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import {
  Gesture,
  GestureDetector,
  type GestureType,
} from 'react-native-gesture-handler';
import Animated, {
  measure,
  runOnJS,
  runOnUI,
  useAnimatedRef,
  type AnimatedRef,
} from 'react-native-reanimated';

import { LONG_PRESS_MIN_DURATION } from '@/components/Perf/FastTouchable';
import { ITEM_GRID_GAP } from '@/constant/home';
import { triggerImpact } from '@/utils/common';
import {
  homeFeatureLayoutApi,
  useIsHomeFeatureEditing,
} from '../../hooks/homeFeatureLayout';
import { homeDrawerAnimateMutable } from '../../hooks/useHomeDrawerAnimate';
import type { HomeFeaturePlace } from '../../utils/homeFeatureLayout';
import { HOME_FEATURE_CARD_HEIGHT } from './constants';

const { firstFloorClearY } = homeDrawerAnimateMutable;

const ROW_STEP = HOME_FEATURE_CARD_HEIGHT + ITEM_GRID_GAP;

/**
 * The bottom edge of the row of cards at `y` from the top of the grid: the
 * row above for a point between two rows, the last row for a point under
 * them.
 */
function getRowBottom(y: number, gridHeight: number) {
  'worklet';
  const lastRow = Math.max(
    Math.round((gridHeight + ITEM_GRID_GAP) / ROW_STEP) - 1,
    0,
  );
  const row = Math.min(Math.max(Math.floor(y / ROW_STEP), 0), lastRow);
  return row * ROW_STEP + HOME_FEATURE_CARD_HEIGHT;
}

type HomeFeatureLongPressAreaValue = {
  /** The area's long press. A card's own long press goes first. */
  longPress: GestureType;
  /** The grid of cards in the area, to find the row a press was held on. */
  gridRef: AnimatedRef<Animated.View>;
};

const HomeFeatureLongPressAreaContext =
  createContext<HomeFeatureLongPressAreaValue | null>(null);

export function useHomeFeatureLongPressArea() {
  return useContext(HomeFeatureLongPressAreaContext);
}

/**
 * Where a long press starts editing the feature cards: the whole stretch of
 * a floor the cards are laid out on, with the room between and under them,
 * or the empty state that stands in for them. Not only the cards.
 *
 * A press held on a card is the card's: it lifts the card. The area's long
 * press waits for the card's to fail, so it only fires off the cards.
 *
 * It goes as a card's does, in two steps: the press is felt when it fires,
 * and edit mode shows once the finger is up. On the Home, the row of cards
 * the press was held on, or the last one under it, is then brought clear of
 * the edit footer, as the card that was held is.
 */
export function HomeFeatureLongPressArea({
  place,
  style,
  children,
}: {
  place: HomeFeaturePlace;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const editing = useIsHomeFeatureEditing();
  const gridRef = useAnimatedRef<Animated.View>();

  const handleLongPress = useCallback(() => {
    if (!homeFeatureLayoutApi.isEditing()) {
      triggerImpact();
    }
  }, []);
  const handleLongPressEnd = useCallback(
    (pressY: number, released: boolean) => {
      if (homeFeatureLayoutApi.isEditing()) {
        return;
      }
      homeFeatureLayoutApi.startEditing();

      // Not when the finger moved on to scroll the list itself, nor on the
      // second floor, whose list is not the one these requests reach.
      if (!released || place !== 'home') {
        return;
      }
      runOnUI(() => {
        'worklet';
        const gridFrame = measure(gridRef);
        // No card on the floor: nothing to bring clear.
        if (!gridFrame || gridFrame.height <= 0) {
          return;
        }
        firstFloorClearY.value =
          gridFrame.pageY +
          getRowBottom(pressY - gridFrame.pageY, gridFrame.height);
      })();
    },
    [gridRef, place],
  );

  const longPress = useMemo(
    () =>
      Gesture.LongPress()
        // Once editing, a long press has nothing left to start.
        .enabled(!editing)
        .minDuration(LONG_PRESS_MIN_DURATION)
        .onStart(() => {
          'worklet';
          runOnJS(handleLongPress)();
        })
        .onEnd((event, success) => {
          'worklet';
          // Only a long press that fired gets here, however it ended.
          runOnJS(handleLongPressEnd)(event.absoluteY, success);
        }),
    [editing, handleLongPress, handleLongPressEnd],
  );

  const value = useMemo(() => ({ longPress, gridRef }), [gridRef, longPress]);

  return (
    <HomeFeatureLongPressAreaContext.Provider value={value}>
      <GestureDetector gesture={longPress}>
        <View style={style} collapsable={false}>
          {children}
        </View>
      </GestureDetector>
    </HomeFeatureLongPressAreaContext.Provider>
  );
}
