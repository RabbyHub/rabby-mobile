import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import ArrowRightSVG from '@/assets2024/icons/common/arrow-right-cc.svg';
import React, { ReactNode } from 'react';
import {
  ViewStyle,
  StyleProp,
  StyleSheet,
  View,
  TouchableOpacityProps,
  TouchableOpacity,
} from 'react-native';

interface CardProps extends TouchableOpacityProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  Component?: typeof React.Component;
  hasArrow?: boolean;
  arrowStyle?: StyleProp<ViewStyle>;
}

export const Card = (props: CardProps) => {
  const {
    children,
    style,
    onPress,
    onLongPress,
    Component = onPress || onLongPress ? TouchableOpacity : View,
    hasArrow = false,
    arrowStyle,
    ...rest
  } = props;

  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  return (
    <Component
      {...rest}
      style={StyleSheet.flatten([styles.container, style])}
      onPress={onPress}
      onLongPress={onLongPress}>
      {children}
      {hasArrow && (
        <ArrowRightSVG
          style={StyleSheet.flatten([styles.arrow, arrowStyle])}
          width={18}
          height={18}
          color={colorsTurbo['neutral-title-1']}
        />
      )}
    </Component>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    borderRadius: 30,
    borderCurve: 'continuous',
    backgroundColor: ctx.colorsTurbo['neutral-bg-1'],
    overflow: 'hidden',
    borderColor: ctx.colorsTurbo['neutral-line'],
    borderWidth: 1,
    borderStyle: 'solid',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    position: 'relative',
  },
  arrow: {
    position: 'absolute',
    right: 24,
  },
}));
