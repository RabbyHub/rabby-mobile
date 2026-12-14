import { RoundedFontStyles } from '@/core/utils/fonts';
import type { AppColorsTurboVariants } from '@/constant/theme';
import { colord } from 'colord';
import {
  BOTTOM_BUTTON_TITLE_STYLE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { getPerpsProBottomSheetChromeStyles } from './perpsProVisual';

// The complete platform-specific face works in raw and theme-generated styles.
export const PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE = {
  ...RoundedFontStyles.heavy,
};

/** Exact Figma paints approved for Pro only (cNPc4bz8P8QBjkPk2huEml).
 * Selected card: 83964:183450; button/text: 83973:85097/85098;
 * cursor: 83973:131112; checkbox Gray/3: 83973:85524.
 * Neutral/semantic colors stay on theme tokens.
 */
export const PERPS_PRO_DIALOG_TOKENS = {
  actionBackground: '#23C0B0',
  actionForeground: '#040601',
  inputCursor: '#23C0B0',
  selectedBackground: 'rgba(80, 210, 193, 0.1)',
  selectedBorder: 'rgba(35, 192, 176, 0.4)',
  checkboxBorder: '#DDDFE4',
  // Existing Pro Transfer shadow, also present on the new Figma action.
  actionShadow: 'rgba(112, 132, 255, 0.1)',
} as const;

// Approved disabled/loading treatment: fade only the existing Pro action paint.
const DISABLED_ACTION_BACKGROUND = colord(
  PERPS_PRO_DIALOG_TOKENS.actionBackground,
)
  .alpha(0.4)
  .toRgbString();

// bg-0 and bg-1 resolve to the same Dark color. Preserve the Light design
// binding while Dark cards use bg-3 (Figma 87900:97324).
export const resolvePerpsProDialogCardBackground = (
  colors: AppColorsTurboVariants,
  isLight: boolean | undefined,
) => colors[isLight === false ? 'neutral-bg-3' : 'neutral-bg-1'];

/** September dialog geometry; legacy Pro sheets keep their existing defaults. */
export const getPerpsProDialogStyles = (
  colors: AppColorsTurboVariants,
  bottomInset: number,
  isLight: boolean | undefined,
) =>
  ({
    ...getPerpsProBottomSheetChromeStyles(colors, {
      backgroundColor: colors['neutral-bg-0'],
    }),
    modal: {
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    background: {
      backgroundColor: colors['neutral-bg-0'],
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderCurve: 'continuous',
    },
    handle: {
      backgroundColor: colors['neutral-bg-0'],
      height: 40,
      paddingTop: 10,
      paddingBottom: 24,
    },
    handleIndicator: {
      backgroundColor: colors['neutral-sheet-handle'],
      width: 50,
      height: 6,
      borderRadius: 3,
      borderCurve: 'continuous',
    },
    sheet: {},
    content: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: getBottomButtonBottomOffset(bottomInset),
    },
    title: {
      ...PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE,
      color: colors['neutral-title-1'],
      fontSize: 20,
      lineHeight: 24,
      textAlign: 'center',
    },
    options: { gap: 8, marginTop: 24 },
    option: {
      borderRadius: 12,
      borderCurve: 'continuous',
      borderWidth: 1,
      padding: 15,
      backgroundColor: resolvePerpsProDialogCardBackground(colors, isLight),
    },
    optionActive: {
      backgroundColor: PERPS_PRO_DIALOG_TOKENS.selectedBackground,
      borderColor: PERPS_PRO_DIALOG_TOKENS.selectedBorder,
    },
    optionInactive: { borderColor: 'transparent' },
    copy: { alignSelf: 'stretch', gap: 8, minWidth: 0 },
    label: {
      color: colors['neutral-title-1'],
      ...RoundedFontStyles.bold,
      fontSize: 16,
      lineHeight: 20,
    },
    description: {
      color: colors['neutral-foot'],
      ...RoundedFontStyles.regular,
      fontSize: 14,
      lineHeight: 18,
    },
    ...getPerpsProDialogActionStyles(colors),
  } as const);

/** Input dialogs (Figma 86313:146099, 86609:303153) sit on a bg-1 sheet. */
export const getPerpsProInputDialogStyles = (
  colors: AppColorsTurboVariants,
  bottomInset: number,
  isLight: boolean | undefined,
) => {
  const dialog = getPerpsProDialogStyles(colors, bottomInset, isLight);
  return {
    ...dialog,
    background: {
      ...dialog.background,
      backgroundColor: colors['neutral-bg-1'],
    },
    handle: { ...dialog.handle, backgroundColor: colors['neutral-bg-1'] },
  } as const;
};

/** Shared primary action, opted in only by approved Pro dialogs. */
export const getPerpsProDialogActionStyles = (
  _colors: AppColorsTurboVariants,
) =>
  ({
    button: {
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: PERPS_PRO_DIALOG_TOKENS.actionBackground,
      shadowColor: PERPS_PRO_DIALOG_TOKENS.actionShadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 1,
      shadowRadius: 12,
      elevation: 4,
    },
    buttonDisabled: { backgroundColor: DISABLED_ACTION_BACKGROUND },
    buttonDisabledTitle: { color: PERPS_PRO_DIALOG_TOKENS.actionForeground },
    buttonTitle: {
      ...BOTTOM_BUTTON_TITLE_STYLE,
      ...RoundedFontStyles.bold,
      color: PERPS_PRO_DIALOG_TOKENS.actionForeground,
    },
  } as const);

/** Recessed fields inside the raised cards of the approved order dialogs. */
export const resolvePerpsProDialogFieldBackground = (
  colors: AppColorsTurboVariants,
  isLight: boolean | undefined,
) => colors[isLight === false ? 'neutral-bg-5' : 'neutral-bg-0'];

// A floating label (10/12) sits 2pt above the 14/18 value; the stack is
// vertically centered in the field.
const DIALOG_FIELD_LABEL_STACK_HEIGHT = 32;
const DIALOG_FIELD_VALUE_LINE_HEIGHT = 18;
const getDialogFieldLayout = (height: number) => {
  const labelTop = (height - DIALOG_FIELD_LABEL_STACK_HEIGHT) / 2;
  const valueTop = labelTop + 14;
  return {
    height,
    labelTop,
    valueTop,
    // Paddings that place a single-line TextInput's value at valueTop.
    inputPadding: {
      paddingBottom: height - valueTop - DIALOG_FIELD_VALUE_LINE_HEIGHT,
      paddingTop: valueTop,
    },
  } as const;
};

/** Dialog input fields are 56pt with 8pt corners and a 14pt Bold unit
 * (Figma 87936:196095).
 */
export const PERPS_PRO_DIALOG_FIELD = getDialogFieldLayout(56);
export const PERPS_PRO_DIALOG_FIELD_RADIUS = 8;

export const getPerpsProDialogFieldUnitStyle = (
  colors: AppColorsTurboVariants,
) =>
  ({
    color: colors['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  } as const);

export const getPerpsProDialogCheckboxStyles = (
  colors: AppColorsTurboVariants,
) =>
  ({
    checkboxRow: {
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 4,
      marginTop: 24,
      minHeight: 20,
    },
    checkboxText: {
      color: colors['neutral-foot'],
      flexShrink: 1,
      ...RoundedFontStyles.regular,
      fontSize: 12,
      lineHeight: 16,
    },
  } as const);

export const getPerpsProConfirmationFooterStyle = (safeAreaBottom: number) =>
  ({
    paddingHorizontal: 4,
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
    paddingBottom: getBottomButtonBottomOffset(safeAreaBottom),
  } as const);
