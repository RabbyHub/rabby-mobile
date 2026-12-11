import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AppColorsVariants } from '@/utils/styles';

const getStyle = (colors: AppColorsVariants) =>
  StyleSheet.create({
    div: {
      height: 0.5,
      backgroundColor: colors['neutral-card-2'],
      width: '100%',
    },
  });

export const Divide: React.FC<any> = ({ style, ...props }) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyle(colors), [colors]);

  return <View style={StyleSheet.flatten([styles.div, style])} {...props} />;
};
