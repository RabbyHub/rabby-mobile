import React from 'react';
import {
  StyleProp,
  StyleSheet,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '@/components/Typography';

const DEFAULT_BOUNCE_HEIGHT = 5;
const DEFAULT_DOT_DELAY_MS = 100;
const JUMP_DURATION_MS = 350;
const REST_DURATION_MS = 300;
const BOUNCE_EASING = Easing.bezier(0.41, -0.15, 0.56, 1.21);

export type AnimatedDotsProps = {
  count?: number;
  color?: string;
  fontSize?: number;
  lineHeight?: number;
  bounceHeight?: number;
  dotDelayMs?: number;
  dotStyle?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
};

type BouncingDotProps = {
  index: number;
  count: number;
  color?: string;
  fontSize: number;
  lineHeight: number;
  bounceHeight: number;
  dotDelayMs: number;
  dotStyle?: StyleProp<TextStyle>;
};

function BouncingDot({
  index,
  count,
  color,
  fontSize,
  lineHeight,
  bounceHeight,
  dotDelayMs,
  dotStyle,
}: BouncingDotProps) {
  const translateY = useSharedValue(0);

  React.useLayoutEffect(() => {
    // Every dot has the same cycle duration so the wave loops seamlessly.
    const trailingDelay =
      REST_DURATION_MS + Math.max(0, count - 1 - index) * dotDelayMs;
    translateY.value = withRepeat(
      withSequence(
        withDelay(
          index * dotDelayMs,
          withTiming(-bounceHeight, {
            duration: JUMP_DURATION_MS,
            easing: BOUNCE_EASING,
          }),
        ),
        withTiming(0, {
          duration: JUMP_DURATION_MS,
          easing: BOUNCE_EASING,
        }),
        withDelay(trailingDelay, withTiming(0, { duration: 1 })),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(translateY);
    };
  }, [bounceHeight, count, dotDelayMs, index, translateY]);

  const dotAnimatedStyle = useAnimatedStyle(() => {
    'worklet';
    return {
      transform: [{ translateY: translateY.value }],
    };
  });

  return (
    <Animated.View style={dotAnimatedStyle}>
      <Text style={[styles.dot, { fontSize, lineHeight, color }, dotStyle]}>
        .
      </Text>
    </Animated.View>
  );
}

/**
 * Sequential bouncing dots ("..."), extracted from the approval popup status
 * indicator so loading states can reuse the same animation. Uses Reanimated
 * so it keeps moving even while the JS thread is busy.
 */
export const AnimatedDots: React.FC<AnimatedDotsProps> = ({
  count = 3,
  color,
  fontSize = 20,
  lineHeight = 24,
  bounceHeight = DEFAULT_BOUNCE_HEIGHT,
  dotDelayMs = DEFAULT_DOT_DELAY_MS,
  dotStyle,
  containerStyle,
}) => {
  return (
    <View style={[styles.wrapper, containerStyle]}>
      {Array.from({ length: count }, (_, index) => (
        <BouncingDot
          key={`animated-dot-${index}`}
          index={index}
          count={count}
          color={color}
          fontSize={fontSize}
          lineHeight={lineHeight}
          bounceHeight={bounceHeight}
          dotDelayMs={dotDelayMs}
          dotStyle={dotStyle}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
  },
  dot: {
    fontWeight: '500',
  },
});
