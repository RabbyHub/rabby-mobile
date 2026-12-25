import React from 'react';
import { StyleSheet, TextInput as RNTextInput } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { NextInput } from './Input';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colors = new Proxy({}, { get: (_target, key) => String(key) });
    const colors2024 = new Proxy({}, { get: (_target, key) => String(key) });
    return { styles: getStyle({ colors, colors2024 }), colors, colors2024 };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/assets/icons/common', () => ({
  RcIconCloseCircleCC: () => null,
  RcIconEyeCC: () => null,
  RcIconEyeCloseCC: () => null,
}));
jest.mock('@/hooks/makeThemeIcon', () => ({
  makeThemeIconFromCC: (component: unknown) => component,
}));
jest.mock('@/components/Touchable/TouchableView', () => {
  return {
    __esModule: true,
    default: require('react-native').TouchableOpacity,
  };
});
jest.mock('react-native-gesture-handler', () => ({
  Text: require('react-native').Text,
  TextInput: require('react-native').TextInput,
  Pressable: require('react-native').Pressable,
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetTextInput: require('react-native').TextInput,
}));
jest.mock('react-native-animateable-text', () => require('react-native').Text);
jest.mock('@rneui/base', () => ({ Text: require('react-native').Text }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component: unknown) => component },
}));

describe('NextInput floating label', () => {
  it('keeps a long fieldName on one line and clamps the caret to the text line', () => {
    const longLabel = 'Enter the Password to Unlock your wallet on this device';
    render(<NextInput fieldName={longLabel} inputProps={{}} />);

    const label = screen.getByText(longLabel);
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.ellipsizeMode).toBe('tail');

    const input = screen.UNSAFE_getByType(RNTextInput);
    const inputStyle = StyleSheet.flatten(input.props.style);
    expect(inputStyle.includeFontPadding).toBe(false);
    expect(inputStyle.textAlignVertical).toBe('center');
    expect(inputStyle.lineHeight).toBe(18);
  });

  it('does not clamp the caret when there is no floating label', () => {
    render(<NextInput inputProps={{}} />);

    const input = screen.UNSAFE_getByType(RNTextInput);
    const inputStyle = StyleSheet.flatten(input.props.style);
    expect(inputStyle.includeFontPadding).toBeUndefined();
    expect(inputStyle.textAlignVertical).toBeUndefined();
    expect(inputStyle.lineHeight).toBeUndefined();
  });
});
