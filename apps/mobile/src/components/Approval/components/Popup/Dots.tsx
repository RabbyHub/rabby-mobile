import React from 'react';
import { StyleProp, TextStyle } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import { AnimatedDots } from '@/components2024/AnimatedDots';
import type { AppColorsVariants } from '@/utils/styles';

export const Dots: React.FC<{
  color?: keyof AppColorsVariants;
  style?: StyleProp<TextStyle>;
}> = ({ color, style }) => {
  const { classicalColors: colors } = useTheme2024();
  return (
    <AnimatedDots color={color ? colors[color] : undefined} dotStyle={style} />
  );
};
