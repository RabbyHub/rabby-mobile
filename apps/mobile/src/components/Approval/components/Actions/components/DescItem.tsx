import React from 'react';
import { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme2024 } from '@/hooks/theme';
import type { AppColorsVariants } from '@/utils/styles';

const getStyle = (colors: AppColorsVariants) =>
  StyleSheet.create({
    descItem: {
      paddingRight: 0,
      paddingLeft: 10,
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
      justifyContent: 'flex-end',
    },
    ball: {
      width: 3,
      height: 3,
      backgroundColor: colors['neutral-body'],
      borderRadius: 3,
      borderCurve: 'continuous',
      marginRight: 6,
      marginTop: 1.5,
    },
  });

const DescItem = ({ children }: { children: ReactNode }) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyle(colors), [colors]);

  return (
    <View style={styles.descItem}>
      <View style={styles.ball} />
      <View>{children}</View>
    </View>
  );
};

export default DescItem;
