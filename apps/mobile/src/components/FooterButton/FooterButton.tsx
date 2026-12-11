import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { ButtonProps, Button } from '../Button';

export type FootButtonProps = ButtonProps & {
  width?: number;
  footerStyle?: StyleProp<ViewStyle>;
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => ({
    footer: {
      left: 0,
      right: 0,
      bottom: 0,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors['neutral-line'],
      padding: 20,
      paddingBottom: 35,
      backgroundColor: colors['neutral-bg-1'],
    },
    button: {
      backgroundColor: colors['blue-default'],
      height: 52,
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    buttonText: {
      color: colors2024['neutral-title-2'],
    },
    disabledTitle: {
      color: colors2024['neutral-title-2'],
    },
    buttonShadow: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: -1,
      // box-shadow: 0px 4px 16px 0px rgba(112, 132, 255, 0.30);
      shadowColor: colors['blue-default'],
      shadowOffset: {
        width: 0,
        height: 4,
      },
      shadowOpacity: 0.3,
      shadowRadius: 16,
      elevation: 4,
    },
  }),
);

export const FooterButton: React.FC<FootButtonProps> = props => {
  const { width, footerStyle } = props;
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <View
      style={[
        styles.footer,
        footerStyle,
        width
          ? // eslint-disable-next-line react-native/no-inline-styles
            {
              alignItems: 'center',
            }
          : {},
      ]}>
      <View>
        {!props.disabled && (
          <View style={[styles.buttonShadow, styles.button]} />
        )}
        <Button
          buttonStyle={[styles.button, { width }]}
          titleStyle={styles.buttonText}
          disabledTitleStyle={styles.disabledTitle}
          {...props}
        />
      </View>
      {props.children}
    </View>
  );
};
