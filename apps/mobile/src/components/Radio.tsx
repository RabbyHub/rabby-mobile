import React from 'react';
import CheckSVG from '@/assets/icons/assets/check.svg';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { CheckBox, CheckBoxProps } from '@rneui/themed';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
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
  },
);

export const Radio: React.FC<
  CheckBoxProps & {
    iconStyle?: StyleProp<ViewStyle>;
  }
> = ({ children, iconStyle, ...props }) => {
  const {
    colors2024,
    classicalColors: colors,
    styles,
  } = useTheme2024({ getStyle: getStyles });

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
