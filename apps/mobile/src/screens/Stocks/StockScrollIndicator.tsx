import React, { useCallback, useEffect, useState } from 'react';
import { PixelRatio, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useThemeTurbo } from '@/hooks/theme';

export function useStockScrollIndicator(active: boolean) {
  const { colorsTurbo } = useThemeTurbo();
  const offset = useSharedValue(0);
  const opacity = useSharedValue(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setViewportHeight(event.nativeEvent.layout.height);
  }, []);
  const onContentSizeChange = useCallback((_: number, height: number) => {
    setContentHeight(height);
  }, []);
  const onScroll = useAnimatedScrollHandler({
    onScroll: event => {
      offset.value = event.contentOffset.y;
    },
    onBeginDrag: () => {
      if (active) {
        opacity.value = 0.55;
      }
    },
    onEndDrag: () => {
      if (active) {
        opacity.value = withDelay(600, withTiming(0, { duration: 250 }));
      }
    },
    onMomentumBegin: () => {
      if (active) {
        opacity.value = 0.55;
      }
    },
    onMomentumEnd: () => {
      if (active) {
        opacity.value = withDelay(600, withTiming(0, { duration: 250 }));
      }
    },
  });
  useEffect(() => {
    if (!active) {
      cancelAnimation(opacity);
      opacity.value = 0;
    }
    return () => cancelAnimation(opacity);
  }, [active, opacity]);

  // The viewport excludes the safe area. Keep both ends inside its corners.
  const trackHeight = Math.max(0, viewportHeight - 28);
  const scrollable = viewportHeight > 0 && contentHeight > viewportHeight;
  const thumbHeight = scrollable
    ? Math.min(
        trackHeight,
        Math.max(24, (trackHeight * viewportHeight) / contentHeight),
      )
    : 0;
  const density = PixelRatio.get();
  const animatedStyle = useAnimatedStyle(() => {
    const progress = scrollable
      ? Math.max(
          0,
          Math.min(1, offset.value / (contentHeight - viewportHeight)),
        )
      : 0;
    return {
      opacity: active && scrollable ? opacity.value : 0,
      transform: [
        {
          translateY:
            Math.round(progress * (trackHeight - thumbHeight) * density) /
            density,
        },
      ],
    };
  });

  return {
    onScroll,
    onLayout,
    onContentSizeChange,
    indicator: (
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 14,
            right: 2,
            width: 2,
            height: thumbHeight,
            borderRadius: 1,
            backgroundColor: colorsTurbo['neutral-info'],
          },
          animatedStyle,
        ]}
      />
    ),
  };
}
