import { memo, useMemo } from 'react';

import type { SvgProps } from 'react-native-svg';
import { useGetBinaryMode, useTheme2024 } from '@/hooks/theme';
import { ColorOrVariant, pickColorVariants } from '@/core/theme';
import {
  ThemeColors,
  AppColors2024Variants,
  AppColorsVariants,
} from '@/constant/theme';

export const makeThemeIcon = (
  LightIcon: React.FC<SvgProps>,
  DarkIcon: React.FC<SvgProps>,
) =>
  memo((props: SvgProps) => {
    const isLight = useGetBinaryMode() === 'light';

    return isLight ? <LightIcon {...props} /> : <DarkIcon {...props} />;
  });

type ThemeVaryVariants = {
  onLight: ColorOrVariant;
  onDark?: ColorOrVariant;
};
type ThemeVariants = ColorOrVariant | ThemeVaryVariants;
export function makeThemeIconFromCC(
  IconCC: React.FC<SvgProps>,
  colorsOrGetColors:
    | ThemeVariants
    | ((colors: AppColorsVariants) => ThemeVariants),
  options?: {
    allowColorProp?: boolean;
  },
) {
  const { allowColorProp } = options || {};
  return memo((props: SvgProps) => {
    const appThemeMode = useGetBinaryMode();
    const isLight = appThemeMode === 'light';
    // Color-only leaf: avoid useTheme2024's window/inset/language
    // subscriptions so Home header icons do not re-render on those changes.
    const colors = ThemeColors[isLight ? 'light' : 'dark'] as AppColorsVariants;

    const input = useMemo(() => {
      return typeof colorsOrGetColors === 'function'
        ? colorsOrGetColors(colors)
        : colorsOrGetColors;
    }, [colors]);

    return (
      <IconCC
        {...props}
        color={pickColorVariants(input, isLight)}
        {...(allowColorProp && props.color && { color: props.color })}
      />
    );
  });
}

export function makeThemeIcon2024FromCC(
  IconCC: React.FC<SvgProps>,
  colorsOrGetColors:
    | ThemeVaryVariants
    | ((ctx: {
        colors: AppColorsVariants;
        colors2024: AppColors2024Variants;
      }) => ThemeVaryVariants),
  options?: {
    allowColorProp?: boolean;
  },
) {
  const { allowColorProp } = options || {};
  return memo((props: SvgProps) => {
    const isLight = useGetBinaryMode() === 'light';
    const { colors, colors2024 } = useTheme2024();

    const input = useMemo(() => {
      return typeof colorsOrGetColors === 'function'
        ? colorsOrGetColors({ colors, colors2024 })
        : colorsOrGetColors;
    }, [colors, colors2024]);

    return (
      <IconCC
        {...props}
        color={pickColorVariants(input, isLight)}
        {...(allowColorProp && props.color && { color: props.color })}
      />
    );
  });
}
