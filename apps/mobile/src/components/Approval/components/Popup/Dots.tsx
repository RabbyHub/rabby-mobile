import React from 'react';
import { StyleProp, TextStyle } from 'react-native';
import { AppColorsVariants } from '@/constant/theme';
import { useThemeColors } from '@/hooks/theme';
import { AnimatedDots } from '@/components2024/AnimatedDots';

export const Dots: React.FC<{
  color?: keyof AppColorsVariants;
  style?: StyleProp<TextStyle>;
}> = ({ color, style }) => {
  const colors = useThemeColors();
  return (
    <AnimatedDots color={color ? colors[color] : undefined} dotStyle={style} />
  );
};
