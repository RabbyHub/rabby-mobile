export {
  ThemeColors as ThemeColorsOld,
  type AppColorsVariants as AppColorsOldVariants,
  ThemeColors2024 as ThemeColorsTurbo,
  type AppColors2024Variants as AppColorsTurboVariants,
} from '@rabby-wallet/base-utils';

export const AppColorSchemes = ['light', 'dark', 'system'] as const;
export type AppThemeScheme = (typeof AppColorSchemes)[number];
