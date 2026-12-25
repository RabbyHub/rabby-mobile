import React from 'react';
import { StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeColors } from '@/constant/theme';
import { BottomSheetInput } from './Input';

jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetTextInput: require('react-native').TextInput,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    classicalColors: require('@/constant/theme').ThemeColors.dark,
  }),
}));

const dark = ThemeColors.dark;

describe('BottomSheetInput', () => {
  // A TextInput without a color draws black text, unreadable in dark mode.
  it.each([
    ['plain', undefined],
    ['with an addon', <View key="addon" />],
  ])('uses the theme text colors (%s)', (_name, addonBefore) => {
    render(<BottomSheetInput testID="input" addonBefore={addonBefore} />);

    const input = screen.getByTestId('input');
    expect(StyleSheet.flatten(input.props.style).color).toBe(
      dark['neutral-title-1'],
    );
    expect(input.props.placeholderTextColor).toBe(dark['neutral-foot']);
  });

  it('lets the caller override both colors', () => {
    render(
      <BottomSheetInput
        testID="input"
        customStyle={{ color: 'red' }}
        placeholderTextColor="blue"
      />,
    );

    const input = screen.getByTestId('input');
    expect(StyleSheet.flatten(input.props.style).color).toBe('red');
    expect(input.props.placeholderTextColor).toBe('blue');
  });
});
