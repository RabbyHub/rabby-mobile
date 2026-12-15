// ((props: TabItemProps<T>) => React.ReactNode);
import React from 'react';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { TextProps, View, ViewProps } from 'react-native';
import { DefaultStyle } from 'react-native-reanimated/lib/typescript/hook/commonTypes';
import { AnimatedText } from '@/components/Typography';

interface CustomLabelProps {
  index: number;
  indexDecimal: SharedValue<number>;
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
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });

  const activeColor = activeColorProp || colors2024['neutral-body'];
  const inactiveColor = inactiveColorProp || colors2024['neutral-secondary'];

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

const getStyles = createGetStyles2024(({ colors2024 }) => ({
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
    color: colors2024['neutral-secondary'],
  },
}));
