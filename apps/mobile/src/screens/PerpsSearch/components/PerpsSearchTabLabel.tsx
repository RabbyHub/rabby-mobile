import { AnimatedText } from '@/components/Typography';
import {
  getPerpsProTabTextStyle,
  PERPS_MARKET_TAB_LAYOUT,
} from '@/components2024/PerpsTab/visual';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

export const PerpsSearchTabLabel = ({
  index,
  indexDecimal,
  text,
  icon,
}: {
  index: number;
  indexDecimal: SharedValue<number>;
  text: string;
  icon?: React.ReactNode;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const activeColor = colorsTurbo['neutral-title-1'];
  const inactiveColor = colorsTurbo['neutral-secondary'];
  const animatedStyle = useAnimatedStyle(() => {
    const active = Math.abs(index - indexDecimal.value) < 0.5;
    return {
      ...(active ? RoundedFontStyles.bold : RoundedFontStyles.medium),
      color: active ? activeColor : inactiveColor,
    };
  });
  return (
    <View style={styles.container}>
      {text ? (
        <AnimatedText numberOfLines={1} style={[styles.label, animatedStyle]}>
          {text}
        </AnimatedText>
      ) : null}
      {icon}
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    height: PERPS_MARKET_TAB_LAYOUT.height,
    paddingTop: PERPS_MARKET_TAB_LAYOUT.paddingTop,
    alignItems: 'center',
  },
  label: getPerpsProTabTextStyle(colorsTurbo),
}));
