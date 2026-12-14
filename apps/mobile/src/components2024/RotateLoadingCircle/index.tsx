import React, { useEffect, useRef } from 'react';
import { Easing, View } from 'react-native';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import RcIconloading from '@/assets2024/icons/home/Iconloading.svg';
import { Animated } from 'react-native';

export const LoadingCircle = ({ size = 24 }: { size?: number }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const spinValue = useRef(new Animated.Value(0)).current;

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();
    return () => {
      spinValue.resetAnimation();
    };
  }, [spinValue]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={{
          transform: [{ rotate: spin }],
        }}>
        <RcIconloading width={size} height={size} />
      </Animated.View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(() => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
}));

export default LoadingCircle;
