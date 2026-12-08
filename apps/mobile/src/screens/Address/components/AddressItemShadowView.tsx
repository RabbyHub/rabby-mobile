import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  viewBase: {
    borderWidth: 1,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderColor: colorsTurbo['neutral-line'],
  },
  shadowView: {
    ...Platform.select({
      ios: {
        shadowColor: colorsTurbo['neutral-black'],
        shadowOffset: {
          width: 0,
          height: 4,
        },
        shadowOpacity: 0.03,
        shadowRadius: 10,
        elevation: 8,
      },
    }),
  },
}));

interface Props {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disableShadow?: boolean;
}

export const AddressItemShadowView = (props: Props) => {
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View
      style={StyleSheet.flatten([
        styles.viewBase,
        !props.disableShadow && styles.shadowView,
        props.style,
      ])}>
      {props.children}
    </View>
  );
};
