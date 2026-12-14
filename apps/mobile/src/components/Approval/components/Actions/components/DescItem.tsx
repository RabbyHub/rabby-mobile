import { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { useThemeColorsOld } from '@/hooks/theme';
import { AppColorsOldVariants } from '@/constant/theme';

const getStyle = (colors: AppColorsOldVariants) =>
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
  const colors = useThemeColorsOld();
  const styles = getStyle(colors);

  return (
    <View style={styles.descItem}>
      <View style={styles.ball} />
      <View>{children}</View>
    </View>
  );
};

export default DescItem;
