import {
  View,
  StyleProp,
  TextStyle,
  StyleSheet,
  ColorValue,
} from 'react-native';

import { RcIconNotMatchedCC } from '@/assets/icons/common';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { useMemo } from 'react';
import { Text } from '@/components/Typography';

export function NotFoundHolder({
  style,
  iconSize = 32,
  iconColor: propIconColor,
  textStyle,
  text = 'Not Found',
  colorVariant,
}: RNViewProps & {
  text?: string;
  iconSize?: number;
  iconColor?: ColorValue;
  textStyle?: StyleProp<TextStyle>;
  colorVariant?: 'body' | 'foot';
}) {
  const {
    colors2024,
    classicalColors: colors,
    styles,
  } = useTheme2024({ getStyle: getNotMatchedHolderStyle });

  const { iconColor, textColor } = useMemo(() => {
    const res = (() => {
      switch (colorVariant) {
        default:
        case 'body':
          return {
            textColor: colors2024['neutral-body'] as ColorValue,
            iconColor: colors2024['neutral-body'] as ColorValue,
          };
        case 'foot':
          return {
            textColor: colors2024['neutral-foot'] as ColorValue,
            iconColor: colors2024['neutral-foot'] as ColorValue,
          };
      }
    })();

    if (propIconColor) {
      res.iconColor = propIconColor;
    }

    return res;
  }, [colorVariant, propIconColor, colors2024]);

  return (
    <View style={StyleSheet.flatten([styles.container, style])}>
      <RcIconNotMatchedCC
        width={iconSize}
        height={iconSize}
        color={iconColor}
      />
      <Text
        style={StyleSheet.flatten([
          styles.emptyText,
          !textColor ? {} : { color: textColor },
          textStyle,
        ])}>
        {text}
      </Text>
    </View>
  );
}
const getNotMatchedHolderStyle = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
      },
      emptyText: {
        marginTop: 12,
        fontSize: 15,
        color: colors2024['neutral-body'],
        fontWeight: '500',
      },
    };
  },
);
