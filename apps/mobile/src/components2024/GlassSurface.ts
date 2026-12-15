import { Platform, TurboModuleRegistry, View } from 'react-native';

// The library calls getEnforcing on import. Older binaries may not have the pod.
function getGlassSurface() {
  if (
    Platform.OS !== 'ios' ||
    !TurboModuleRegistry.get('NativeLiquidGlassModule')
  ) {
    return View;
  }
  const { LiquidGlassView, isLiquidGlassSupported } =
    require('@callstack/liquid-glass') as typeof import('@callstack/liquid-glass');
  return isLiquidGlassSupported ? LiquidGlassView : View;
}

export const GlassSurface = getGlassSurface();
export const hasGlass = GlassSurface !== View;

export function glassProps(isLight: boolean, tintColor?: string) {
  return hasGlass
    ? ({
        effect: 'regular',
        interactive: true,
        colorScheme: isLight ? 'light' : 'dark',
        tintColor,
      } as const)
    : {};
}
