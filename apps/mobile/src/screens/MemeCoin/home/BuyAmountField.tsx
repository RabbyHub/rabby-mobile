import React from 'react';
import { View } from 'react-native';
import { Text, TextInput } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { sanitizeBuyAmountInput } from '../ui/helpers';

export const BuyAmountField = ({
  amountText,
  onChangeAmount,
}: {
  amountText: string;
  onChangeAmount: (text: string) => void;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  return (
    <View style={styles.inputBox}>
      <TextInput
        cursorColor={colorsTurbo['brand-default']}
        selectionColor={colorsTurbo['brand-default']}
        keyboardType="decimal-pad"
        onChangeText={text => onChangeAmount(sanitizeBuyAmountInput(text))}
        placeholder="0"
        placeholderTextColor={colorsTurbo['neutral-info']}
        style={styles.input}
        value={amountText}
      />
      <View style={styles.usdTag}>
        <Text style={styles.usdText}>USD</Text>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  inputBox: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-bg-5'],
    backgroundColor: colorsTurbo['neutral-bg-2'],
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 34,
    padding: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  usdTag: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderCurve: 'continuous',
    justifyContent: 'center',
    backgroundColor: colorsTurbo['neutral-line'],
  },
  usdText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-secondary'],
  },
}));
