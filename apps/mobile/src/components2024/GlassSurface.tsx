import React from 'react';
import { View, type ColorValue, type ViewProps } from 'react-native';

// Temporary diagnostic: disable Liquid Glass to isolate the iOS 17 crash.
export const hasGlass = false;

type GlassSurfaceProps = ViewProps & {
  interactive?: boolean;
  tintColor?: ColorValue;
  fallbackStyle?: ViewProps['style'];
};

export function GlassSurface({
  fallbackStyle,
  interactive: _interactive,
  tintColor: _tintColor,
  ...props
}: GlassSurfaceProps) {
  return <View {...props} style={fallbackStyle ?? props.style} />;
}
