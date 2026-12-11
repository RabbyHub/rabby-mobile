import { Image, View, TextStyle, ImageSourcePropType } from 'react-native';
import React, { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useThemeColorsOld } from '@/hooks/theme';
import { AppColorsOldVariants } from '@/constant/theme';
import IconUnknown from '@/assets/icons/token/default.svg';
import { Text } from '@/components/Typography';

const getStyle = (colors: AppColorsOldVariants) =>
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
  const colors = useThemeColorsOld();
  const styles = getStyle(colors);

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
