import React from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import RcPending from '@/assets2024/icons/swap/loading-cc.svg';
import { useThemeTurbo } from '@/hooks/theme';

export const CircleSpinnerCC: React.FC<{
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}> = ({ size = 16, color: currentColor, style }) => {
  const { colorsTurbo } = useThemeTurbo();
  const spinValue = React.useRef(new Animated.Value(0)).current;
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 2000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={{
        transform: [{ rotate: spin }],
        width: size,
        height: size,
      }}>
      {/* The asset declares 24x24, and SVG props win over style: size it via
          props too, or a smaller spinner orbits its rotation centre. */}
      <RcPending
        width={size}
        height={size}
        style={[
          {
            width: size,
            height: size,
          },
          style,
        ]}
        color={currentColor || colorsTurbo['neutral-InvertHighlight']}
      />
    </Animated.View>
  );
};
