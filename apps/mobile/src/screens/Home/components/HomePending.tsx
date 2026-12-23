import { RoundedFontStyles } from '@/core/utils/fonts';
/* eslint-disable react-native/no-inline-styles */
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useEffect, useRef } from 'react';
import { useTheme2024 } from '@/hooks/theme';
import RcIconPending from '@/assets2024/icons/history/IconPending.svg';
import { Text } from '@/components/Typography';

export const HomePendingSpinner = ({ size = 18 }: { size?: number }) => {
  const spinValue = useRef(new Animated.Value(0)).current;
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    spinValue.setValue(0);
    const animation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [spinValue]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        transform: [{ rotate: spin }],
      }}>
      <RcIconPending width={size} height={size} />
    </Animated.View>
  );
};

export const HomePendingBadge = ({ number }: { number: number }) => {
  const { colors2024 } = useTheme2024();
  const displayText = number > 99 ? '99+' : String(number);

  return (
    <View
      style={{
        position: 'relative',
        width: 24,
        height: 24,
      }}>
      <HomePendingSpinner size={24} />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { alignItems: 'center', justifyContent: 'center' },
        ]}>
        <Text
          style={{
            color: colors2024['orange-default'],
            ...RoundedFontStyles.bold,
            fontSize: number >= 10 ? 10 : 12,
            lineHeight: number >= 10 ? 12 : 16,
            textAlign: 'center',
          }}>
          {displayText}
        </Text>
      </View>
    </View>
  );
};
