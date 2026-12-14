import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View, ViewProps } from 'react-native';

export const GasAccountWrapperBg = ({
  children,
  style,
  ...others
}: ViewProps) => {
  const { styles } = useThemeTurbo({
    getStyle,
  });
  return (
    <View {...others} style={[styles.container, style]}>
      {children}
    </View>
  );
};

const getStyle = createGetStylesTurbo(() => ({
  container: {
    position: 'relative',
  },
}));
