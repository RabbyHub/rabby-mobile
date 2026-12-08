import {
  getPerpsProDialogFieldUnitStyle,
  getPerpsProDialogStyles,
  PERPS_PRO_DIALOG_FIELD,
  PERPS_PRO_DIALOG_FIELD_RADIUS,
  PERPS_PRO_DIALOG_TOKENS,
  resolvePerpsProDialogCardBackground,
  resolvePerpsProDialogFieldBackground,
} from '../common/perpsProDialogVisual';
import { getPerpsProListRowStyles } from '../common/perpsProListVisual';
import {
  BOTTOM_BUTTON_TOP_OFFSET,
  BOTTOM_BUTTON_BOTTOM_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { IS_ANDROID } from '@/core/native/utils';
import { createGetStylesTurbo } from '@/utils/styles';
import { PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE } from '../common/perpsProSingleLineInput';

import {
  getPerpsProTintedTagContainerStyle,
  getPerpsProTintedTagTextStyle,
} from '../common/perpsProSemanticTagStyles';

// Figma 86609:344522: 46pt order controls, 56pt amount and 30pt summary rows.
export const PERPS_PRO_CLOSE_POSITION_SHEET_HEIGHT = 606;

export const getPerpsProClosePositionSheetStyles = createGetStylesTurbo(
  ({ colorsTurbo, isLight, safeAreaInsets }) => ({
    ...getPerpsProDialogStyles(colorsTurbo, safeAreaInsets.bottom, isLight),
    sheetView: { height: '100%' },
    scrollContent: { flexGrow: 1 },
    container: {
      ...(IS_ANDROID
        ? {
            minHeight:
              PERPS_PRO_CLOSE_POSITION_SHEET_HEIGHT -
              40 +
              getBottomButtonBottomOffset(safeAreaInsets.bottom) -
              BOTTOM_BUTTON_BOTTOM_OFFSET,
            flexGrow: 1,
          }
        : { height: '100%' }),
      paddingHorizontal: 16,
      paddingTop: 8,
    },
    positionHeader: {
      backgroundColor: resolvePerpsProDialogCardBackground(
        colorsTurbo,
        isLight,
      ),
      borderRadius: 12,
      borderCurve: 'continuous',
      marginTop: 24,
      paddingBottom: 12,
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    pairRow: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: 4,
      marginBottom: 10,
    },
    pair: {
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      fontWeight: '700',
      lineHeight: 20,
    },
    longTag: getPerpsProTintedTagContainerStyle(colorsTurbo, 'positive'),
    shortTag: getPerpsProTintedTagContainerStyle(colorsTurbo, 'negative'),
    longTagText: getPerpsProTintedTagTextStyle(colorsTurbo, 'positive'),
    shortTagText: getPerpsProTintedTagTextStyle(colorsTurbo, 'negative'),
    priceSummaryRow: getPerpsProListRowStyles(colorsTurbo).listRow,
    priceSummaryLabel: getPerpsProListRowStyles(colorsTurbo).listLabel,
    priceSummaryValue: getPerpsProListRowStyles(colorsTurbo).listValue,
    form: {
      gap: 0,
      marginTop: 8,
      paddingHorizontal: 12,
      paddingVertical: 16,
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: resolvePerpsProDialogCardBackground(
        colorsTurbo,
        isLight,
      ),
    },
    orderRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
    priceField: {
      backgroundColor: resolvePerpsProDialogFieldBackground(
        colorsTurbo,
        isLight,
      ),
      borderRadius: PERPS_PRO_DIALOG_FIELD_RADIUS,
      borderCurve: 'continuous',
      flex: 1,
      height: PERPS_PRO_DIALOG_FIELD.height,
      justifyContent: 'center',
      minWidth: 0,
      overflow: 'hidden',
      position: 'relative',
    },
    disabledPriceField: {},
    centeredFieldText: {
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 18,
      textAlign: 'center',
    },
    floatingLabel: {
      color: colorsTurbo['neutral-secondary'],
      fontFamily: 'SF Pro Rounded',
      fontWeight: '500',
      fontSize: 10,
      left: 12,
      lineHeight: 12,
      position: 'absolute',
      top: PERPS_PRO_DIALOG_FIELD.labelTop,
      zIndex: 1,
    },
    priceInput: {
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      height: PERPS_PRO_DIALOG_FIELD.height,
      lineHeight: 18,
      paddingLeft: 12,
      paddingRight: 56,
      ...PERPS_PRO_DIALOG_FIELD.inputPadding,
      ...PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE,
    },
    priceUnit: {
      ...getPerpsProDialogFieldUnitStyle(colorsTurbo),
      position: 'absolute',
      right: 12,
    },
    orderTypeField: {
      alignItems: 'center',
      backgroundColor: resolvePerpsProDialogFieldBackground(
        colorsTurbo,
        isLight,
      ),
      borderRadius: PERPS_PRO_DIALOG_FIELD_RADIUS,
      borderCurve: 'continuous',
      flexDirection: 'row',
      height: PERPS_PRO_DIALOG_FIELD.height,
      justifyContent: 'center',
      width: 100,
    },
    // Figma 86609:344546: the order-type toggle uses the Pro action color.
    orderTypeText: {
      color: PERPS_PRO_DIALOG_TOKENS.actionBackground,
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 18,
    },
    orderTypeSwitch: { marginLeft: 4 },
    amountGroup: { gap: 10 },
    amountField: {
      backgroundColor: resolvePerpsProDialogFieldBackground(
        colorsTurbo,
        isLight,
      ),
      borderRadius: PERPS_PRO_DIALOG_FIELD_RADIUS,
      borderCurve: 'continuous',
      height: PERPS_PRO_DIALOG_FIELD.height,
      justifyContent: 'center',
      overflow: 'hidden',
      position: 'relative',
    },
    amountInput: {
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      height: PERPS_PRO_DIALOG_FIELD.height,
      includeFontPadding: false,
      lineHeight: 18,
      paddingLeft: 12,
      paddingRight: 72,
      ...PERPS_PRO_DIALOG_FIELD.inputPadding,
      textAlignVertical: 'center',
      ...PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE,
    },
    amountUnit: {
      ...getPerpsProDialogFieldUnitStyle(colorsTurbo),
      position: 'absolute',
      right: 12,
    },
    // Keeps the 329pt order-dialog rail of Figma 86609:344570.
    slider: { paddingHorizontal: 4 },
    summary: {
      marginTop: 8,
    },
    summaryRow: getPerpsProListRowStyles(colorsTurbo).listRow,
    summaryLabel: getPerpsProListRowStyles(colorsTurbo).listLabel,
    summaryValue: getPerpsProListRowStyles(colorsTurbo).listValue,
    positiveValue: {
      ...getPerpsProListRowStyles(colorsTurbo).listValue,
      color: colorsTurbo['green-default'],
    },
    negativeValue: {
      ...getPerpsProListRowStyles(colorsTurbo).listValue,
      color: colorsTurbo['red-default'],
    },
    footer: {
      paddingHorizontal: 4,
      marginTop: 'auto',
      paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
      paddingTop: BOTTOM_BUTTON_TOP_OFFSET * 2,
    },
  }),
);
