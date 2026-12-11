import type { AppColorsTurboVariants } from '@/constant/theme';
import { BOTTOM_BUTTON_COMPACT_TITLE_STYLE } from '@/constant/layout';
import { getRoundedFontStyle } from '@/core/utils/fonts';
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const PERPS_PRO_FONT_FAMILY = 'SF Pro Rounded';

export const PERPS_PRO_SHEET_CORNER_RADIUS = 32;

export const PERPS_PRO_LIGHT_FIELD_BACKGROUND = '#F4F5F5';

export const resolvePerpsProFieldBackground = ({
  darkBackground,
  isLight,
}: {
  darkBackground: string;
  isLight?: boolean;
}) => (isLight !== false ? PERPS_PRO_LIGHT_FIELD_BACKGROUND : darkBackground);

/**
 * Use for styles that bypass createGetStylesTurbo/mutateStyles, such as
 * third-party TextInput and Button titleStyle props.
 */
export const getPerpsProFontStyle = (
  platform: typeof Platform.OS,
  fontWeight: TextStyle['fontWeight'] = '400',
): TextStyle =>
  getRoundedFontStyle(fontWeight, platform === 'android' ? 'android' : 'ios');

export const PERPS_PRO_REGULAR_TEXT_STYLE = getPerpsProFontStyle(Platform.OS);

export const PERPS_PRO_COMPACT_BUTTON_TITLE_STYLE: TextStyle = {
  ...BOTTOM_BUTTON_COMPACT_TITLE_STYLE,
  ...getPerpsProFontStyle(
    Platform.OS,
    BOTTOM_BUTTON_COMPACT_TITLE_STYLE.fontWeight,
  ),
};

export const PERPS_PRO_CONFIRM_BUTTON_STYLE: ViewStyle = {
  borderRadius: 8,
  borderCurve: 'continuous',
};

export const getPerpsProTradeControlMediumTextStyle = (
  platform: typeof Platform.OS,
): TextStyle => getPerpsProFontStyle(platform, '500');

/**
 * Compatibility export retained for the isolated-label API name.
 */
export const getPerpsProIsolatedTextStyle = (
  platform: typeof Platform.OS,
): TextStyle => getPerpsProFontStyle(platform, '500');

export const PERPS_PRO_ISOLATED_TEXT_STYLE = getPerpsProIsolatedTextStyle(
  Platform.OS,
);

export const PERPS_PRO_ORDER_CONFIRMATION_FOOTER_TOP_OFFSET = 24;

export const getPerpsProBottomSheetChromeStyles = (
  colorsTurbo: AppColorsTurboVariants,
  {
    backgroundColor = colorsTurbo['neutral-bg-1'],
  }: {
    backgroundColor?: string;
  } = {},
): Record<'modal' | 'background' | 'handle' | 'handleIndicator', ViewStyle> => {
  return {
    modal: {
      borderTopLeftRadius: PERPS_PRO_SHEET_CORNER_RADIUS,
      borderTopRightRadius: PERPS_PRO_SHEET_CORNER_RADIUS,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    background: {
      backgroundColor,
      borderTopLeftRadius: PERPS_PRO_SHEET_CORNER_RADIUS,
      borderTopRightRadius: PERPS_PRO_SHEET_CORNER_RADIUS,
      borderCurve: 'continuous',
    },
    handle: {
      backgroundColor,
      height: 40,
      paddingBottom: 27,
      paddingTop: 9,
    },
    handleIndicator: {
      backgroundColor: colorsTurbo['neutral-sheet-handle'],
      borderRadius: 2,
      borderCurve: 'continuous',
      height: 4,
      width: 40,
    },
  };
};
