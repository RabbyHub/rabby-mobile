import React from 'react';
import { act, render } from '@testing-library/react-native';
import { DeviceEventEmitter, Platform } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { KEYBOARD_ACCESSORY_BAR_HEIGHT } from '@/components/KeyboardAccessory/constants';
import { FormScrollView } from './FormScrollView';

jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: require('react-native').ScrollView,
}));
jest.mock('@/components/KeyboardAccessory/KeyboardAccessoryBar', () => ({
  KeyboardAccessoryBar: () => null,
}));

afterEach(() => {
  jest.restoreAllMocks();
});

it('updates both Android insets without rerendering either mounted form', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const formRender = jest.fn();
  function Form() {
    formRender();
    return null;
  }
  const view = render(
    <>
      <FormScrollView>
        <Form />
      </FormScrollView>
      <FormScrollView paddingTop={0} paddingBottom={24} scrollEnabled={false}>
        <Form />
      </FormScrollView>
    </>,
  );
  const checkInsets = (inset: number) => {
    const [swap, bridge] = view.UNSAFE_getAllByType(KeyboardAwareScrollView);
    expect(swap.props.contentContainerStyle.paddingBottom).toBe(inset);
    expect(bridge.props.contentContainerStyle).toEqual({
      paddingTop: 0,
      paddingBottom: 24 + inset,
    });
    expect(bridge.props.scrollEnabled).toBe(false);
  };
  checkInsets(0);
  formRender.mockClear();
  act(() => {
    DeviceEventEmitter.emit('keyboardDidShow', {
      endCoordinates: { height: 300 },
    });
  });
  checkInsets(KEYBOARD_ACCESSORY_BAR_HEIGHT);
  act(() => {
    DeviceEventEmitter.emit('keyboardDidHide');
  });
  checkInsets(0);
  expect(formRender).not.toHaveBeenCalled();
});
