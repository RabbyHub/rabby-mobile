import { memo, useMemo } from 'react';
import { Image, ImageSourcePropType, ImageProps } from 'react-native';

import type { ColorValue } from 'react-native';

import type { SvgProps } from 'react-native-svg';
import {
  useGetBinaryMode,
  useThemeTurbo,
  useThemeColorsOld,
} from '@/hooks/theme';
import { ColorOrVariant, pickColorVariants } from '@/core/theme';
import { AppColorsTurboVariants, AppColorsOldVariants } from '@/constant/theme';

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
    | ((colors: AppColorsOldVariants) => ThemeVariants),
  options?: {
    allowColorProp?: boolean;
  },
) {
  const { allowColorProp } = options || {};
  return memo((props: SvgProps) => {
    const isLight = useGetBinaryMode() === 'light';
    const colors = useThemeColorsOld();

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
        colors: AppColorsOldVariants;
        colorsTurbo: AppColorsTurboVariants;
      }) => ThemeVaryVariants),
  options?: {
    allowColorProp?: boolean;
  },
) {
  const { allowColorProp } = options || {};
  return memo((props: SvgProps) => {
    const isLight = useGetBinaryMode() === 'light';
    const { colors, colorsTurbo } = useThemeTurbo();

    const input = useMemo(() => {
      return typeof colorsOrGetColors === 'function'
        ? colorsOrGetColors({ colors, colorsTurbo })
        : colorsOrGetColors;
    }, [colors, colorsTurbo]);

    return (
      <IconCC
        {...props}
        color={pickColorVariants(input, isLight)}
        {...(allowColorProp && props.color && { color: props.color })}
      />
    );
  });
}

type ActiveColors = {
  activeColor: ColorValue;
  inactiveColor: ColorValue;
};
export function makeActiveIconFromCC(
  IconCC: React.FC<SvgProps>,
  colorsOrGetColors:
    | ActiveColors
    | ((colors: AppColorsOldVariants) => ActiveColors),
) {
  return memo((props: SvgProps & { isActive?: boolean }) => {
    const { isActive, ...otherProps } = props;
    const colors = useThemeColorsOld();

    const { activeColor, inactiveColor } = useMemo(() => {
      return typeof colorsOrGetColors === 'function'
        ? colorsOrGetColors(colors)
        : colorsOrGetColors;
    }, [colors]);

    return (
      <IconCC {...otherProps} color={isActive ? activeColor : inactiveColor} />
    );
  });
}
export function makeActiveIcon2024FromCC(
  IconCC: React.FC<SvgProps>,
  colorsOrGetColors:
    | ActiveColors
    | ((ctx: {
        colors: AppColorsOldVariants;
        colorsTurbo: AppColorsTurboVariants;
        isLight?: boolean;
      }) => ActiveColors),
) {
  return memo((props: SvgProps & { isActive?: boolean }) => {
    const { isActive, ...otherProps } = props;
    const isLight = useGetBinaryMode() === 'light';
    const { colors, colorsTurbo } = useThemeTurbo();

    const { activeColor, inactiveColor } = useMemo(() => {
      return typeof colorsOrGetColors === 'function'
        ? colorsOrGetColors({ colors, colorsTurbo, isLight })
        : colorsOrGetColors;
    }, [colors, colorsTurbo, isLight]);

    return (
      <IconCC {...otherProps} color={isActive ? activeColor : inactiveColor} />
    );
  });
}

export const makePngIcon = (
  lightPath: ImageSourcePropType,
  darkPath: ImageSourcePropType,
) =>
  memo((props: any) => {
    const isLight = useGetBinaryMode() === 'light';

    return <Image source={isLight ? lightPath : darkPath} {...props} />;
  });

export const makeUniPngIcon = (path: ImageSourcePropType) =>
  memo((props: Omit<ImageProps, 'source'>) => (
    <Image source={path} {...props} />
  ));
