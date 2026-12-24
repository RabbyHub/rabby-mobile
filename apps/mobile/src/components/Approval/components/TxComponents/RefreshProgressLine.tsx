import React from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';

const styles = StyleSheet.create({
  track: {
    width: '100%',
    height: 3,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 2,
    borderCurve: 'continuous',
  },
});

/**
 * Thin indeterminate progress line shown at the top edge of the approval sheet
 * while the same approval body is re-explaining in place. It is intentionally
 * not a spinner or a full-screen loading state.
 */
export const RefreshProgressLine = ({ visible }: { visible: boolean }) => {
  const { colors2024 } = useTheme2024();
  const progress = React.useRef(new Animated.Value(0)).current;
  const [trackWidth, setTrackWidth] = React.useState(0);

  React.useEffect(() => {
    if (!visible) {
      progress.stopAnimation();
      progress.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1100,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    );
    animation.start();

    return () => {
      animation.stop();
    };
  }, [progress, visible]);

  if (!visible) {
    return null;
  }

  const barWidth = Math.max(72, trackWidth * 0.32);
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-barWidth, Math.max(trackWidth, barWidth)],
  });

  return (
    <View
      style={[styles.track, { backgroundColor: colors2024['neutral-bg-2'] }]}
      onLayout={event => setTrackWidth(event.nativeEvent.layout.width)}>
      {trackWidth > 0 ? (
        <Animated.View
          style={[
            styles.bar,
            {
              width: barWidth,
              backgroundColor: colors2024['brand-default'],
              transform: [{ translateX }],
            },
          ]}
        />
      ) : null}
    </View>
  );
};
