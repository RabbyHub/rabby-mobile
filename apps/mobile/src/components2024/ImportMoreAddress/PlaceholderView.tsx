import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

export const PlaceholderView = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  return (
    <LinearGradient
      style={styles.root}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 0 }}
      colors={[colorsTurbo['neutral-bg-1'], colorsTurbo['neutral-bg-2']]}
    />
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  root: {
    width: '100%',
    height: 70,
    borderRadius: 12,
    borderCurve: 'continuous',
    marginTop: 8,
  },
}));
