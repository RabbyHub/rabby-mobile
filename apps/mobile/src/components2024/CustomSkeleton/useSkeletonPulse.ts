import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

export const useSkeletonPulse = (speed = 300) => {
  const [opacity] = useState(() => new Animated.Value(0.3));
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: speed,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: speed,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity, speed]);

  return opacity;
};
