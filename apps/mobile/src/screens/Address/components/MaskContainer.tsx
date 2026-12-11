import { AppColorsVariants } from '@/constant/theme';
import { useTheme2024 } from '@/hooks/theme';
import React from 'react';
import {
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
  StyleSheet,
} from 'react-native';
import ShieldSVG from '@/assets/icons/address/shield-cc.svg';
import { createGetStyles2024 } from '@/utils/styles';
import { Text } from '@/components/Typography';

interface Props {
  style?: StyleProp<ViewStyle>;
  isLight?: boolean;
  text?: string;
  logoSize?: number;
  textSize?: number;
  flexDirection?: 'row' | 'column';
  textGap?: number;
  masked?: boolean;
  onPress?: (masked: boolean) => void;
}

export const MaskContainer = ({
  style,
  masked,
  isLight,
  text,
  textSize = 15,
  logoSize = 20,
  flexDirection = 'row',
  textGap = 4,
  onPress,
}: Props) => {
  const {
    colors2024,
    classicalColors: colors,
    styles,
  } = useTheme2024({ getStyle: getStyles, isLight });
  const [innerMasked, setInnertMasked] = React.useState(true);

  const handlePress = React.useCallback(() => {
    setInnertMasked(false);
    onPress?.(false);
  }, [onPress]);

  React.useEffect(() => {
    setInnertMasked(masked ?? true);
  }, [masked]);

  if (!innerMasked) {
    return null;
  }

  return (
    <TouchableOpacity
      onPress={handlePress}
      style={StyleSheet.flatten([
        styles.main,
        style,
        isLight && styles.mainIsLight,
        { flexDirection, gap: textGap },
      ])}>
      <ShieldSVG
        fontSize={15}
        width={logoSize}
        height={logoSize}
        color={
          isLight ? colors2024['neutral-body'] : colors2024['neutral-title-2']
        }
      />
      <Text
        style={StyleSheet.flatten([
          styles.text,
          isLight && styles.textIsLight,
          {
            fontSize: textSize,
          },
        ])}>
        {text}
      </Text>
    </TouchableOpacity>
  );
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) =>
    StyleSheet.create({
      main: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors2024['neutral-black'],
        opacity: 0.95,
        zIndex: 1,
        borderRadius: 8,
        borderCurve: 'continuous',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
      },
      mainIsLight: {
        backgroundColor: colors2024['neutral-card-1'],
        opacity: 1,
      },
      text: {
        color: colors2024['neutral-title-2'],
        fontSize: 15,
        textAlign: 'center',
      },
      textIsLight: {
        color: colors2024['neutral-body'],
      },
    }),
);
