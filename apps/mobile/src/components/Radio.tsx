import React from 'react';
import CheckSVG from '@/assets/icons/assets/check.svg';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { CheckBox, CheckBoxProps } from '@rneui/themed';
import { useThemeStylesOld } from '@/hooks/theme';
import { createGetStylesOld } from '@/utils/styles';

const getStyles = createGetStylesOld(colors => {
  return StyleSheet.create({
    icon: {
      backgroundColor: colors['blue-default'],
      width: 16,
      height: 16,
      borderRadius: 12,
      borderCurve: 'continuous',
      justifyContent: 'center',
      alignItems: 'center',
    },
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
  });
});

export const Radio: React.FC<
  CheckBoxProps & {
    iconStyle?: StyleProp<ViewStyle>;
  }
> = ({ children, iconStyle, ...props }) => {
  const { colors, styles } = useThemeStylesOld(getStyles);

  const getIcon = React.useCallback(
    (bgColor: string) => {
      return (
        <View
          style={StyleSheet.flatten([
            styles.icon,
            iconStyle,
            {
              backgroundColor: bgColor,
            },
          ])}>
          <CheckSVG />
        </View>
      );
    },
    [iconStyle, styles.icon],
  );

  return (
    <CheckBox
      checkedIcon={getIcon(colors['blue-default'])}
      uncheckedIcon={getIcon(colors['neutral-line'])}
      {...props}
      containerStyle={StyleSheet.flatten([
        styles.container,
        props.containerStyle,
      ])}
    />
  );
};
