import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';
import { Text, TextInput } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import React from 'react';
import { View } from 'react-native';

import {
  sanitizePerpsProPriceEditingInput,
  sanitizePerpsProPriceInput,
} from '../../model/trade';
import {
  getPerpsProDialogFieldUnitStyle,
  PERPS_PRO_DIALOG_FIELD,
  PERPS_PRO_DIALOG_FIELD_RADIUS,
  resolvePerpsProDialogFieldBackground,
} from '../common/perpsProDialogVisual';
import { PerpsProDecimalTextInput } from '../trade/PerpsProDecimalTextInput';
import { PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE } from '../common/perpsProSingleLineInput';

const OpenOrderBottomSheetTextInput = React.forwardRef<
  TextInput,
  React.ComponentProps<typeof TextInput>
>((props, forwardedRef) => (
  <BottomSheetTextInput
    {...props}
    ref={
      forwardedRef as React.Ref<React.ElementRef<typeof BottomSheetTextInput>>
    }
  />
));

OpenOrderBottomSheetTextInput.displayName = 'OpenOrderBottomSheetTextInput';

export const PerpsProOpenOrderEditInput: React.FC<{
  accessibilityLabel: string;
  currentValue?: string | null;
  disabled?: boolean;
  label?: string;
  maxDecimals: number;
  onChangeText: (value: string) => void;
  onFocus?: () => void;
  priceSzDecimals?: number;
  testID?: string;
  unit?: string;
  value: string;
}> = React.memo(
  ({
    accessibilityLabel,
    currentValue,
    disabled = false,
    label,
    maxDecimals,
    onChangeText,
    onFocus,
    priceSzDecimals,
    testID,
    unit,
    value,
  }) => {
    const { styles } = useThemeTurbo({ getStyle });
    const normalizePriceValue = React.useCallback(
      (nextValue: string) =>
        sanitizePerpsProPriceEditingInput(nextValue, priceSzDecimals ?? 0),
      [priceSzDecimals],
    );
    const canonicalizePriceValue = React.useCallback(
      (nextValue: string) =>
        sanitizePerpsProPriceInput(nextValue, priceSzDecimals ?? 0),
      [priceSzDecimals],
    );
    if (disabled) {
      return (
        <View style={[styles.field, styles.disabled]} testID={testID}>
          <Text style={styles.disabledText}>{value}</Text>
        </View>
      );
    }
    return (
      <View style={styles.field} testID={testID}>
        {label ? (
          <Text numberOfLines={1} style={styles.label}>
            <Text style={styles.labelTitle}>{label} </Text>
            {currentValue ? `(${currentValue})` : null}
          </Text>
        ) : null}
        <PerpsProDecimalTextInput
          accessibilityLabel={accessibilityLabel}
          inputComponent={OpenOrderBottomSheetTextInput}
          maxDecimals={maxDecimals}
          normalizeValue={
            priceSzDecimals == null ? undefined : normalizePriceValue
          }
          onChangeText={onChangeText}
          onFocus={onFocus}
          canonicalizeValueOnBlur={
            priceSzDecimals == null ? undefined : canonicalizePriceValue
          }
          preserveIntegerZeroRun={priceSzDecimals != null}
          style={[styles.input, unit ? styles.inputWithUnit : null]}
          value={value}
        />
        {unit ? (
          <Text pointerEvents="none" style={styles.unit}>
            {unit}
          </Text>
        ) : null}
      </View>
    );
  },
);

PerpsProOpenOrderEditInput.displayName = 'PerpsProOpenOrderEditInput';

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  field: {
    backgroundColor: resolvePerpsProDialogFieldBackground(colorsTurbo, isLight),
    borderRadius: PERPS_PRO_DIALOG_FIELD_RADIUS,
    borderCurve: 'continuous',
    height: PERPS_PRO_DIALOG_FIELD.height,
    justifyContent: 'center',
    paddingHorizontal: 12,
    position: 'relative',
  },
  disabled: { alignItems: 'center' },
  label: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 10,
    lineHeight: 12,
    position: 'absolute',
    top: PERPS_PRO_DIALOG_FIELD.labelTop,
    left: 12,
    right: 12,
  },
  labelTitle: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
  },
  input: {
    ...PERPS_PRO_NUMBER_STYLE,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    height: PERPS_PRO_DIALOG_FIELD.height,
    lineHeight: 18,
    padding: 0,
    ...PERPS_PRO_DIALOG_FIELD.inputPadding,
    ...PERPS_PRO_ANDROID_SINGLE_LINE_INPUT_STYLE,
  },
  inputWithUnit: { paddingRight: 72 },
  unit: {
    ...getPerpsProDialogFieldUnitStyle(colorsTurbo),
    position: 'absolute',
    right: 12,
  },
  disabledText: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
}));
