import type { ColorValue } from 'react-native';
import { AppColorsOldVariants, ThemeColorsOld } from '@/constant/theme';

export type ColorOrVariant = keyof AppColorsOldVariants | ColorValue;
export function isColorVariant(
  colorVariants: ColorOrVariant,
): colorVariants is keyof AppColorsOldVariants {
  return (
    colorVariants in ThemeColorsOld.light &&
    colorVariants in ThemeColorsOld.dark
  );
}

export function pickColorVariants(
  input:
    | ColorOrVariant
    | {
        onLight: ColorOrVariant;
        onDark?: ColorOrVariant;
      },
  isOnLight: boolean,
) {
  const options =
    typeof input === 'string'
      ? { onLight: input }
      : (input as typeof input & object);
  const { onLight, onDark = onLight } = options;

  if (isOnLight) {
    if (isColorVariant(onLight)) {
      return ThemeColorsOld.light[input as keyof AppColorsOldVariants];
    }

    return onLight;
  } else {
    if (isColorVariant(onDark)) {
      return ThemeColorsOld.dark[input as keyof AppColorsOldVariants];
    }

    return onDark;
  }
}
