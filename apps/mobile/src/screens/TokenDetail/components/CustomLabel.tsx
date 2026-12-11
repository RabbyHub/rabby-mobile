// ((props: TabItemProps<T>) => React.ReactNode);
import React from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { TextProps, View, ViewProps } from 'react-native';
import { DefaultStyle } from 'react-native-reanimated/lib/typescript/hook/commonTypes';
import { AnimatedText } from '@/components/Typography';

interface CustomLabelProps {
  index: number;
  indexDecimal: Animated.SharedValue<number>;
  icon?: React.ReactNode;
  text: string;
  activeColor?: string;
  inactiveColor?: string;
  activeFontWeight?: string;
  inactiveFontWeight?: string;
  activeFontSize?: number;
  inactiveFontSize?: number;
  style?: TextProps['style'];
  containerStyle?: ViewProps['style'];
}
const CustomLabel = ({
  index,
  indexDecimal,
  icon,
  text,
  activeColor: activeColorProp,
  inactiveColor: inactiveColorProp,
  activeFontWeight = '700',
  inactiveFontWeight = '500',
  activeFontSize = 16,
  inactiveFontSize = 16,
  style,
  containerStyle,
}: CustomLabelProps) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  const activeColor = activeColorProp || colorsTurbo['neutral-body'];
  const inactiveColor = inactiveColorProp || colorsTurbo['neutral-secondary'];

  const stylez = useAnimatedStyle(() => {
    return {
      fontSize:
        Math.abs(index - indexDecimal.value) < 0.5
          ? activeFontSize
          : inactiveFontSize,
      color:
        Math.abs(index - indexDecimal.value) < 0.5
          ? activeColor
          : inactiveColor,
      fontWeight:
        Math.abs(index - indexDecimal.value) < 0.5
          ? activeFontWeight
          : inactiveFontWeight,
    } as DefaultStyle;
  });
  return (
    <View style={[styles.container, containerStyle]}>
      {!!text && (
        <AnimatedText numberOfLines={1} style={[styles.label, stylez, style]}>
          {text}
        </AnimatedText>
      )}
      {icon}
    </View>
  );
};

export default CustomLabel;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    flexShrink: 0,
    gap: 2,
    height: 30,
  },
  label: {
    margin: 4,
    flexShrink: 0,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    textTransform: 'none',
    textAlign: 'center',
    color: colorsTurbo['neutral-secondary'],
  },
}));
