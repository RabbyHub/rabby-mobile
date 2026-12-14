import { RoundedFontStyles } from '@/core/utils/fonts';
/* eslint-disable react-native/no-inline-styles */
import { View } from 'react-native';
import { useEffect, useRef } from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { Animated } from 'react-native';
import RcIconPending from '@/assets2024/icons/history/IconPending.svg';
import { Easing } from 'react-native';
import { Text } from '@/components/Typography';

export const HomePendingBadge = ({ number }: { number: number }) => {
  const { styles, colorsTurbo } = useThemeTurbo();
  const spinValue = useRef(new Animated.Value(0)).current;
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();
  }, [spinValue]);

  return (
    <View
      style={{
        // flexDirection: 'row',
        // alignItems: 'center',
        position: 'relative',
      }}>
      <Animated.View
        style={{
          transform: [{ rotate: spin }],
        }}>
        <RcIconPending width={24} height={24} />
      </Animated.View>
      <Text
        style={{
          color: colorsTurbo['orange-default'],
          position: 'absolute',
          left: 9,
          top: 3,
          ...RoundedFontStyles.bold,
          fontSize: 12,
          lineHeight: 16,
        }}>
        {number}
      </Text>
    </View>
  );
};
