import React, { useCallback } from 'react';
import {
  GestureDetector,
  Gesture,
  type GestureType,
} from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';

export const LONG_PRESS_MIN_DURATION = 400;
/**
 * How far the finger may move, in dp, and still end as a tap: Android's touch
 * slop, the distance at which a list starts to scroll. A tap has no limit by
 * default, and on an Android phone a swipe on the second floor's list could
 * end as a tap where the finger came up, opening the card it started on.
 */
const TAP_MAX_DIST = 8;
/** For a long press that must not fire: a duration no touch reaches. */
const LONG_PRESS_NEVER = 24 * 60 * 60 * 1000;
/** A quick pop with a slight overshoot, up and back down. */
const LIFT_SPRING = { mass: 1, damping: 18, stiffness: 320 };

export const FastTouchable = ({
  style,
  children = null,
  activeOpacity = 0.2,
  disabled = false,
  longPressDisabled = false,
  longPressScale,
  longPressBlocks,
  testID,
  onPress: prop_onPress,
  onLongPress: prop_onLongPress,
  onLongPressEnd: prop_onLongPressEnd,
}: RNViewProps & {
  children?: React.ReactNode;
  activeOpacity?: number;
  /** Ignore touches without unmounting the gesture, e.g. while editing. */
  disabled?: boolean;
  /**
   * Keep the long press from firing while the tap still works, e.g. a card
   * that is tapped to move it while the cards are edited.
   */
  longPressDisabled?: boolean;
  /**
   * Lifts the view when a long press fires: it grows to this scale and stays
   * there until the finger is up, like an icon picked up on the iOS home
   * screen. Needs `onLongPress`.
   */
  longPressScale?: number;
  /**
   * A gesture that may only start once this view's long press has failed,
   * e.g. a long press on the area around the view: a press held on the view
   * is the view's own. Needs `onLongPress`.
   */
  longPressBlocks?: GestureType;
  onPress?: () => void;
  /** The long press fires: the finger has been down long enough. */
  onLongPress?: () => void;
  /**
   * A long press that fired is over. `released` says how: true when the
   * finger came up, false when it moved on (to scroll, say) and the press was
   * called off. Needs `onLongPress`.
   */
  onLongPressEnd?: (released: boolean) => void;
}) => {
  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);

  const onPress = useCallback(() => {
    prop_onPress?.();
  }, [prop_onPress]);

  const onLongPress = useCallback(() => {
    prop_onLongPress?.();
  }, [prop_onLongPress]);

  const onLongPressEnd = useCallback(
    (released: boolean) => {
      prop_onLongPressEnd?.(released);
    },
    [prop_onLongPressEnd],
  );

  const tapGesture = Gesture.Tap()
    .enabled(!disabled)
    .maxDistance(TAP_MAX_DIST)
    .onBegin(() => {
      opacity.value = withTiming(activeOpacity, { duration: 50 });
      console.debug('[FastTouchable] onBegin');
    })
    .onEnd(() => {
      console.debug('[FastTouchable] onEnd');
      runOnJS(onPress)?.();
    })
    .onFinalize(() => {
      opacity.value = withTiming(1, { duration: 100 });
    });

  // The long press outranks the tap: holding fires only the long press, a
  // quick touch still ends as a tap once the long press has failed.
  //
  // A disabled long press is kept from firing, not switched off: switching a
  // gesture off cancels a press that is being held, and a duration no touch
  // reaches needs no such care.
  const gesture = prop_onLongPress
    ? Gesture.Exclusive(
        Gesture.LongPress()
          .minDuration(
            disabled || longPressDisabled
              ? LONG_PRESS_NEVER
              : LONG_PRESS_MIN_DURATION,
          )
          .onStart(() => {
            // The tap that dimmed the view only ends with the touch, so the
            // press feedback is taken back here: what was held is in full
            // view from now on.
            opacity.value = withTiming(1, { duration: 100 });
            if (longPressScale) {
              scale.value = withSpring(longPressScale, LIFT_SPRING);
            }
            runOnJS(onLongPress)();
          })
          .onEnd((_event, success) => {
            // Only a long press that fired gets here, however it ended.
            runOnJS(onLongPressEnd)(success);
          })
          .onFinalize(() => {
            if (scale.value !== 1) {
              scale.value = withSpring(1, LIFT_SPRING);
            }
          })
          .blocksExternalGesture(...(longPressBlocks ? [longPressBlocks] : [])),
        tapGesture,
      )
    : tapGesture;

  const animatedStyle = useAnimatedStyle(() =>
    longPressScale
      ? { opacity: opacity.value, transform: [{ scale: scale.value }] }
      : { opacity: opacity.value },
  );

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View testID={testID} style={[animatedStyle, style]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
};
