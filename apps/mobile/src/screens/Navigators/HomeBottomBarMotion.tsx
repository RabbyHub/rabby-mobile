import React, { useCallback, useState } from 'react';
import {
  Platform,
  requireNativeComponent,
  UIManager,
  type ViewProps,
} from 'react-native';
import Animated, {
  clamp,
  dispatchCommand,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { hasGlass } from '@/components2024/GlassSurface';
import { homeBottomBarOffset } from '@/screens/Home/hooks/useHomeBottomBarScroll';
import { homeDrawerAnimateMutable } from '@/screens/Home/hooks/useHomeDrawerAnimate';

type Motion = [number, number, 'none' | 'box-none'];
type Props = Pick<ViewProps, 'style' | 'children'> & { travel: number };

function motion(offset: number, drawerPercent: number, travel: number): Motion {
  'worklet';
  const y = clamp(Math.max(offset, (-drawerPercent / 100) * travel), 0, travel);
  return [
    y,
    hasGlass ? 1 : Math.max(0, 1 - y / (travel * 0.85)),
    y > 0.5 ? 'none' : 'box-none',
  ];
}

const NativeMotion =
  Platform.OS === 'android' &&
  UIManager.hasViewManagerConfig('RabbyHomeBottomBarMotionSync')
    ? requireNativeComponent<ViewProps & { initialMotion: Motion }>(
        'RabbyHomeBottomBarMotionSync',
      )
    : null;

function AndroidMotion({ travel, ...props }: Props) {
  const Host = NativeMotion!;
  const ref = useAnimatedRef<React.ElementRef<typeof Host>>();
  const laidOut = useSharedValue(false);
  const onLayout = useCallback(() => {
    laidOut.value = true;
  }, [laidOut]);
  // Seed the first mount (including exit from edit mode). A theme render must
  // not send a stale starting position back over the live native transform.
  const [initialMotion] = useState(() =>
    motion(
      homeBottomBarOffset.value,
      homeDrawerAnimateMutable.pullPercent.value,
      travel,
    ),
  );
  useAnimatedReaction(
    () => ({
      frame: motion(
        homeBottomBarOffset.value,
        homeDrawerAnimateMutable.pullPercent.value,
        travel,
      ),
      ready: laidOut.value,
    }),
    ({ frame, ready }, previous) => {
      // Follow scroll immediately. Retry once after layout in case the first
      // UI frame ran before Fabric created the native host.
      if (
        (ready !== previous?.ready ||
          frame[0] !== previous?.frame[0] ||
          frame[1] !== previous?.frame[1]) &&
        ref()
      ) {
        dispatchCommand(ref, 'rabbySetHomeBottomBarMotion', frame);
      }
    },
    [laidOut, ref, travel],
  );
  return (
    <Host
      {...props}
      ref={ref}
      initialMotion={initialMotion}
      onLayout={onLayout}
    />
  );
}

function AnimatedMotion({ travel, style, children }: Props) {
  const animatedStyle = useAnimatedStyle(() => {
    const [translateY, opacity, pointerEvents] = motion(
      homeBottomBarOffset.value,
      homeDrawerAnimateMutable.pullPercent.value,
      travel,
    );
    return { transform: [{ translateY }], opacity, pointerEvents };
  });
  return (
    <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
  );
}

export const HomeBottomBarMotion = NativeMotion
  ? AndroidMotion
  : AnimatedMotion;
