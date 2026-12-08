import { RoundedFontStyles } from '@/core/utils/fonts';
import type { AppColorsTurboVariants } from '@/constant/theme';
import type { TextStyle, ViewStyle } from 'react-native';

export type PerpsProTintedTagTone = 'negative' | 'positive';

const resolveToneColors = (
  colorsTurbo: AppColorsTurboVariants,
  tone: PerpsProTintedTagTone,
) => {
  switch (tone) {
    case 'positive':
      return {
        backgroundColor: colorsTurbo['green-light-1'],
        textColor: colorsTurbo['green-default'],
      };
    case 'negative':
      return {
        backgroundColor: colorsTurbo['red-light-1'],
        textColor: colorsTurbo['red-default'],
      };
  }
};

export const getPerpsProMetadataTagContainerStyle = (
  colorsTurbo: AppColorsTurboVariants,
): ViewStyle => ({
  backgroundColor: colorsTurbo['neutral-bg-5'],
  borderRadius: 4,
  borderCurve: 'continuous',
  paddingHorizontal: 4,
  paddingVertical: 1,
});

export const getPerpsProMetadataTagTextStyle = (
  colorsTurbo: AppColorsTurboVariants,
): TextStyle => ({
  color: colorsTurbo['neutral-foot'],
  ...RoundedFontStyles.medium,
  fontSize: 12,
  lineHeight: 16,
});

export const getPerpsProTintedTagContainerStyle = (
  colorsTurbo: AppColorsTurboVariants,
  tone: PerpsProTintedTagTone,
): ViewStyle => ({
  backgroundColor: resolveToneColors(colorsTurbo, tone).backgroundColor,
  borderRadius: 4,
  borderCurve: 'continuous',
  paddingHorizontal: 4,
  paddingVertical: 1,
});

export const getPerpsProTintedTagTextStyle = (
  colorsTurbo: AppColorsTurboVariants,
  tone: PerpsProTintedTagTone,
): TextStyle => ({
  color: resolveToneColors(colorsTurbo, tone).textColor,
  ...RoundedFontStyles.medium,
  fontSize: 12,
  lineHeight: 16,
});

export const getPerpsProSolidSideTagContainerStyle = (
  colorsTurbo: AppColorsTurboVariants,
  tone: PerpsProTintedTagTone,
): ViewStyle => ({
  alignItems: 'center',
  backgroundColor: resolveToneColors(colorsTurbo, tone).textColor,
  borderRadius: 4,
  borderCurve: 'continuous',
  height: 16,
  justifyContent: 'center',
  paddingHorizontal: 4,
});

export const getPerpsProSolidSideTagTextStyle = (
  colorsTurbo: AppColorsTurboVariants,
): TextStyle => ({
  color: colorsTurbo['neutral-InvertHighlight'],
  ...RoundedFontStyles.bold,
  fontSize: 12,
  lineHeight: 16,
});
