import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SignAdvancedSettings } from './SignAdvancedSettings';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  Trans: () => null,
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetTextInput: require('react-native').TextInput,
  BottomSheetView: require('react-native').View,
}));
jest.mock('@/components', () => ({ Tip: require('react-native').View }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    colors2024: {},
    classicalColors: {},
    styles: {},
  }),
}));
jest.mock('./TxComponents/GasSelector/styles', () => ({
  getStyle: () => ({}),
  getStyles: () => ({}),
}));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('@/components/customized/BottomSheet', () => ({
  AppBottomSheetModal: ({
    children,
    onDismiss,
  }: React.PropsWithChildren<{
    onDismiss: () => void;
  }>) => {
    const { Text, View } = require('react-native');
    return (
      <View>
        {children}
        <Text onPress={onDismiss}>Dismiss</Text>
      </View>
    );
  },
  AppBottomSheetModalTitle: () => null,
}));
jest.mock('./Actions/components/Card', () => ({
  Card: ({ onAction }: { onAction: () => void }) => {
    const { Text } = require('react-native');
    return <Text onPress={onAction}>Open</Text>;
  },
}));
jest.mock('@/components/FooterButton/FooterButton', () => ({
  FooterButton: ({ onPress }: { onPress: () => void }) => {
    const { Text } = require('react-native');
    return <Text onPress={onPress}>Confirm</Text>;
  },
}));

const openEditor = (minimumGasLimit?: number) => {
  const onChange = jest.fn();
  const props = {
    gasLimit: '21000',
    minimumGasLimit,
    nonce: '1',
    recommendGasLimit: 21000,
    recommendNonce: 1,
    isReady: true,
    disableNonce: false,
    manuallyChangeGasLimit: false,
    onChange,
  };
  const { rerender } = render(<SignAdvancedSettings {...props} />);
  fireEvent.press(screen.getByText('Open'));
  return {
    onChange,
    refresh: () =>
      rerender(<SignAdvancedSettings {...props} gasLimit="42000" />),
  };
};

const edit = (oldValue: string, text: string) =>
  fireEvent(screen.getByDisplayValue(oldValue), 'change', {
    nativeEvent: { text },
  });

it('keeps the explicitly entered gas limit even when it matches the old estimate', () => {
  const { onChange, refresh } = openEditor();
  edit('21000', '21000');
  refresh();
  expect(screen.getByDisplayValue('21000')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('Confirm'));
  expect(onChange).toHaveBeenCalledWith({
    gasLimit: 21000,
    nonce: 1,
    gasLimitEdited: true,
    nonceEdited: false,
  });
});

it('uses the refreshed gas limit when only the nonce was edited', () => {
  const { onChange, refresh } = openEditor();
  edit('1', '9');
  refresh();
  fireEvent.press(screen.getByText('Confirm'));
  expect(onChange).toHaveBeenCalledWith({
    gasLimit: 42000,
    nonce: 9,
    gasLimitEdited: false,
    nonceEdited: true,
  });
});

it('keeps the chosen multiplier until dismissal and reopens with current values', () => {
  const { onChange, refresh } = openEditor();
  fireEvent.press(screen.getByText('1.5x'));
  refresh();
  expect(screen.getByDisplayValue('31500')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('Dismiss'));
  fireEvent.press(screen.getByText('Open'));
  expect(screen.getByDisplayValue('42000')).toBeOnTheScreen();
  expect(onChange).not.toHaveBeenCalled();
});

it('blocks an underfunded draft and allows the dynamic minimum', () => {
  const { onChange } = openEditor(12000);
  edit('21000', '11999');
  fireEvent.press(screen.getByText('Confirm'));
  expect(onChange).not.toHaveBeenCalled();
  edit('11999', '12000');
  fireEvent.press(screen.getByText('Confirm'));
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ gasLimit: 12000 }),
  );
});
