import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

const mockDecimalProps = jest.fn();
const mockInputFocus = jest.fn();

jest.mock('@/assets2024/icons/perps/PerpsProTpSlSelectCaret.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) => ReactModule.createElement(View, props);
});
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
  TextInput: require('react-native').TextInput,
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetTextInput: require('react-native').TextInput,
}));
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy({}, { get: (_target, key) => String(key) });
    return { colorsTurbo, styles: getStyle({ colorsTurbo }) };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));
jest.mock('react-native-reanimated', () => ({ runOnUI: jest.fn() }));
jest.mock('../trade/PerpsProDecimalTextInput', () => {
  const ReactModule = require('react');
  const { TextInput } = require('react-native');
  return {
    PerpsProDecimalTextInput: ReactModule.forwardRef(
      (props: object, forwardedRef: React.Ref<unknown>) => {
        mockDecimalProps(props);
        ReactModule.useImperativeHandle(forwardedRef, () => ({
          focus: mockInputFocus,
        }));
        return ReactModule.createElement(TextInput, props);
      },
    ),
  };
});

import { PerpsProPositionTpSlBottomSheetTextInput } from './PerpsProPositionTpSlBottomSheetTextInput';
import { PerpsProPositionTpSlInput } from './PerpsProPositionTpSlInput';

describe('PerpsProPositionTpSlInput', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('matches the filled Figma typography, spacing, thousands formatting, and downward caret', () => {
    render(
      <PerpsProPositionTpSlInput
        accessibilityLabel="ROI"
        disabled={false}
        label="ROI"
        maxDecimals={8}
        onChangeText={jest.fn()}
        onPressMode={jest.fn()}
        testID="field"
        unit="%"
        value="63870.7"
      />,
    );

    expect(
      StyleSheet.flatten(screen.getByTestId('field-field').props.style),
    ).toMatchObject({
      gap: 4,
      height: 56,
      paddingHorizontal: 11,
      paddingRight: 7,
    });
    expect(
      StyleSheet.flatten(screen.getByTestId('field-label').props.style),
    ).toMatchObject({
      fontFamily: 'SF Pro Rounded',
      fontSize: 10,
      fontWeight: '500',
      lineHeight: 12,
      top: 12,
    });
    expect(screen.getByText('63,870.7')).toBeTruthy();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('field-formatted-value').props.style,
      ),
    ).toMatchObject({
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 18,
      top: 26,
    });
    expect(screen.getByTestId('field-caret').props).toMatchObject({
      height: 16,
      width: 16,
      color: 'neutral-secondary',
    });
    expect(mockDecimalProps.mock.lastCall?.[0].inputComponent).toBe(
      PerpsProPositionTpSlBottomSheetTextInput,
    );
    expect(mockDecimalProps.mock.lastCall?.[0]).toMatchObject({
      focusCursorAtEnd: true,
      focusCursorAtEndMode: 'nativeFocus',
      pointerEvents: 'none',
    });
  });

  it('uses the centered empty label and reveals raw editable input only while focused', () => {
    const { rerender } = render(
      <PerpsProPositionTpSlInput
        accessibilityLabel="ROI"
        disabled={false}
        label="ROI"
        maxDecimals={8}
        onChangeText={jest.fn()}
        testID="field"
        value=""
      />,
    );

    expect(
      StyleSheet.flatten(screen.getByTestId('field-placeholder').props.style),
    ).toMatchObject({ fontSize: 14, lineHeight: 18, top: 19 });

    rerender(
      <PerpsProPositionTpSlInput
        accessibilityLabel="ROI"
        disabled={false}
        label="ROI"
        maxDecimals={8}
        onChangeText={jest.fn()}
        testID="field"
        value="1234.5"
      />,
    );
    expect(screen.getByText('1,234.5')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('field').props.style)).toEqual(
      expect.objectContaining({ color: 'transparent' }),
    );
    expect(screen.getByTestId('field').props.pointerEvents).toBe('none');

    fireEvent.press(screen.getByTestId('field-focus-proxy'));
    expect(mockInputFocus).toHaveBeenCalledTimes(1);

    fireEvent(screen.getByTestId('field'), 'focus');
    expect(screen.queryByTestId('field-formatted-value')).toBeNull();
    expect(screen.getByTestId('field').props.pointerEvents).toBe('auto');
    expect(StyleSheet.flatten(screen.getByTestId('field').props.style)).toEqual(
      expect.objectContaining({ color: 'neutral-title-1' }),
    );

    const input = screen.getByTestId('field');
    fireEvent(input, 'blur');
    expect(screen.getByTestId('field')).toBe(input);
    expect(screen.getByText('1,234.5')).toBeTruthy();
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({
      color: 'transparent',
    });
    expect(StyleSheet.flatten(input.props.style).opacity ?? 1).toBe(1);
    expect(input.props.accessibilityLabel).toBe('ROI');
    expect(input.props.pointerEvents).toBe('none');
  });

  it('shows a fixed negative sign for Stop Loss ROI/PnL magnitudes', () => {
    render(
      <PerpsProPositionTpSlInput
        accessibilityLabel="ROI"
        disabled={false}
        label="ROI"
        maxDecimals={8}
        negative
        onChangeText={jest.fn()}
        testID="field"
        value="30"
      />,
    );

    expect(screen.getByText('−30')).toBeTruthy();
  });

  it('keeps integer zero runs only for price editing and canonicalizes them on blur', () => {
    render(
      <PerpsProPositionTpSlInput
        accessibilityLabel="Trigger Price"
        disabled={false}
        label="Trigger Price"
        maxDecimals={3}
        onChangeText={jest.fn()}
        priceSzDecimals={3}
        testID="field"
        value="60000"
      />,
    );

    const decimalProps = mockDecimalProps.mock.lastCall?.[0];
    expect(decimalProps).toMatchObject({ preserveIntegerZeroRun: true });
    expect(decimalProps.normalizeValue('0000')).toBe('0000');
    expect(decimalProps.normalizeValue('50000')).toBe('50000');
    expect(decimalProps.canonicalizeValueOnBlur('0000')).toBe('0');
  });
});
