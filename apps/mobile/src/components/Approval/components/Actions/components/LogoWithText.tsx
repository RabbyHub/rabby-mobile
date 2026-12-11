import {
  Image,
  View,
  TextStyle,
  ImageSourcePropType,
  StyleSheet,
} from 'react-native';
import React, { ReactNode } from 'react';
import { useTheme2024 } from '@/hooks/theme';

import IconUnknown from '@/assets/icons/token/default.svg';
import { Text } from '@/components/Typography';
import type { AppColorsVariants } from '@/utils/styles';

const getStyle = (colors: AppColorsVariants) =>
  StyleSheet.create({
    wrapper: {
      display: 'flex',
      alignItems: 'center',
      flexDirection: 'row',
    },
    logo: {
      width: 16,
      height: 16,
      marginRight: 6,
    },
  });

const LogoWithText = ({
  logo,
  text,
  icon,
  logoRadius,
  logoSize = 16,
  textStyle = {},
  textNode,
}: {
  logo?: string | ImageSourcePropType;
  text?: string | ReactNode;
  icon?: ReactNode;
  logoRadius?: number;
  logoSize?: number;
  textStyle?: TextStyle;
  textNode?: ReactNode;
}) => {
  const { classicalColors: colors } = useTheme2024();
  const styles = React.useMemo(() => getStyle(colors), [colors]);

  return (
    <View style={styles.wrapper}>
      {logo ? (
        <Image
          src={typeof logo === 'string' ? logo : undefined}
          source={
            typeof logo === 'string'
              ? {
                  uri: logo,
                }
              : logo
          }
          style={{
            ...styles.logo,
            borderRadius: logoRadius,
            borderCurve: 'continuous',
            width: logoSize,
            height: logoSize,
          }}
        />
      ) : (
        <IconUnknown
          style={{
            ...styles.logo,
            borderRadius: logoRadius,
            borderCurve: 'continuous',
            width: logoSize,
            height: logoSize,
          }}
        />
      )}
      {textNode}
      {typeof text === 'string' ? (
        <Text style={textStyle}>{text}</Text>
      ) : (
        <View
          style={{
            ...textStyle,
          }}>
          {text}
        </View>
      )}
      {icon || null}
    </View>
  );
};

export default LogoWithText;
