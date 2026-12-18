import { useTheme2024 } from '@/hooks/theme';
import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

export const TestnetTag = ({ style }: { style?: StyleProp<ViewStyle> }) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = useMemo(() => {
    return getStyles(colors);
  }, [colors]);

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.text}>Custom Network</Text>
    </View>
  );
};

export const getStyles = (colors: AppColorsVariants) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 6,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: colors['neutral-title-1'],
      opacity: 0.3,
      transform: [{ rotate: '-23deg' }],
    },
    text: {
      fontSize: 20,
      lineHeight: 24,
      color: colors['neutral-title-1'],
    },
  });
