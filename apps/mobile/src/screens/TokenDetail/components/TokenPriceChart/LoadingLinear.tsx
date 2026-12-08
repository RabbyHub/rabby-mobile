import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import LinearGradient from 'react-native-linear-gradient';

export const LoadingLinear = () => {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });

  return (
    <LinearGradient
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.linear}
      colors={[colorsTurbo['neutral-bg-2'], colorsTurbo['neutral-bg-1']]}
    />
  );
};

const getStyle = createGetStylesTurbo(() => ({
  linear: {
    height: '100%',
  },
}));
