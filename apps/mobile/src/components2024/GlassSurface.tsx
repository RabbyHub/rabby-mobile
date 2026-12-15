import React from 'react';
import {
  Platform,
  TurboModuleRegistry,
  View,
  type ColorValue,
  type ViewProps,
} from 'react-native';
import { useGetBinaryMode } from '@/hooks/theme';

// The library calls getEnforcing on import. Older binaries may not have the pod.
// Do not touch it on older iOS: its native compatibility constants crash
// during scene setup on iOS 17 regression builds.
function getGlassSurface() {
  if (
    Platform.OS !== 'ios' ||
    Number(Platform.Version) < 26 ||
    !TurboModuleRegistry.get('NativeLiquidGlassModule')
  ) {
    return View;
  }
  const { LiquidGlassView, isLiquidGlassSupported } =
    require('@callstack/liquid-glass') as typeof import('@callstack/liquid-glass');
  return isLiquidGlassSupported ? LiquidGlassView : View;
}

const NativeGlassSurface = getGlassSurface();
export const hasGlass = NativeGlassSurface !== View;

type GlassSurfaceProps = ViewProps & {
  interactive?: boolean;
  tintColor?: ColorValue;
  /** Replaces style when native glass is unavailable. */
  fallbackStyle?: ViewProps['style'];
};

export function GlassSurface({
  fallbackStyle,
  interactive = true,
  tintColor,
  ...props
}: GlassSurfaceProps) {
  if (!hasGlass) {
    return <View {...props} style={fallbackStyle ?? props.style} />;
  }
  return (
    <GlassSurfaceInner
      {...props}
      interactive={interactive}
      tintColor={tintColor}
    />
  );
}

function GlassSurfaceInner(props: Omit<GlassSurfaceProps, 'fallbackStyle'>) {
  const colorScheme = useGetBinaryMode();
  return (
    <NativeGlassSurface {...props} effect="regular" colorScheme={colorScheme} />
  );
}
