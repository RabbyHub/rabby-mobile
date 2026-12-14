import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useThemeTurbo } from '@/hooks/theme';

export const DashedDivider = ({ style }: { style?: StyleProp<ViewStyle> }) => {
  const { colorsTurbo } = useThemeTurbo();
  return (
    <Svg width="100%" height={1} style={style}>
      <Line
        x1="0"
        y1="0.5"
        x2="100%"
        y2="0.5"
        stroke={colorsTurbo['neutral-line']}
        strokeWidth={1}
        strokeDasharray="2 2"
      />
    </Svg>
  );
};
