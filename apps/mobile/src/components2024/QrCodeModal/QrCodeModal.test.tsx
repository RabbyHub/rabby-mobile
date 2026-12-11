import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { getDefaultStore } from 'jotai';

import { QrCodeModal } from './QrCodeModal';
import { dataAtom, visibleAtom } from './useQrCodeModal';

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: () => ({ styles: {}, colorsTurbo: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));
// Duo outer screen: 466pt native window letterboxed to a 382pt content column.
jest.mock('@/core/dimensions', () => ({
  useWindowDimensions: () => ({
    width: 382,
    height: 812,
    scale: 3,
    fontScale: 1,
  }),
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => ({ left: 0, right: 84 }),
}));
jest.mock('@/utils/modalGate', () => ({
  MODAL_GATE_IDS: { qrCode: 'qr-code' },
  useRegisterBlockingModal: jest.fn(),
}));
jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('react-native-qrcode-svg', () => () => null);
jest.mock('@/assets2024/icons/common/close-circle.svg', () => () => null);
jest.mock('@/components/Modal/TrackedModal', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    TrackedModal: ({
      children,
      visible,
    }: {
      children?: React.ReactNode;
      visible?: boolean;
    }) =>
      ReactModule.createElement(
        View,
        { testID: 'qr-code-modal', accessibilityValue: { text: `${visible}` } },
        children,
      ),
  };
});

const store = getDefaultStore();

afterEach(() => {
  act(() => {
    store.set(visibleAtom, false);
    store.set(dataAtom, undefined);
  });
});

it('does not fade the QR while the close press is handled', () => {
  store.set(dataAtom, '0x341a1fbd51825e5a107db54ccb3166deba145479');
  store.set(visibleAtom, true);

  const view = render(<QrCodeModal />);
  const overlay = view.UNSAFE_getByType(TouchableOpacity);

  expect(overlay.props.activeOpacity).toBe(1);
  fireEvent.press(overlay);
  expect(store.get(visibleAtom)).toBe(false);
});

it('keeps the QR content mounted after it becomes invisible', () => {
  store.set(dataAtom, '0x341a1fbd51825e5a107db54ccb3166deba145479');
  store.set(visibleAtom, true);

  const view = render(<QrCodeModal />);
  act(() => {
    store.set(visibleAtom, false);
  });

  expect(view.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(1);
});

it('renders nothing before the first open', () => {
  const view = render(<QrCodeModal />);
  expect(view.UNSAFE_queryAllByType(TouchableOpacity)).toHaveLength(0);
});

it('never presents an empty transparent modal', () => {
  const modalVisible = (view: ReturnType<typeof render>) =>
    view.getByTestId('qr-code-modal').props.accessibilityValue.text;
  store.set(visibleAtom, true);

  const view = render(<QrCodeModal />);
  // Visible without data: nothing to draw and nothing to tap.
  expect(modalVisible(view)).toBe('false');

  act(() => {
    store.set(dataAtom, '0x341a1fbd51825e5a107db54ccb3166deba145479');
  });
  expect(modalVisible(view)).toBe('true');
});

it('draws a square QR frame and centres it on the content column', () => {
  store.set(dataAtom, '0x341a1fbd51825e5a107db54ccb3166deba145479');
  store.set(visibleAtom, true);

  const view = render(<QrCodeModal />);
  const overlay = view.UNSAFE_getByType(TouchableOpacity);
  expect(StyleSheet.flatten(overlay.props.style)).toMatchObject({
    paddingRight: 84,
  });

  const frame = view.UNSAFE_getAllByType(View).find(node => {
    const style = StyleSheet.flatten(node.props.style) || {};
    return typeof style.width === 'number' && style.width === style.height;
  });
  expect(frame).toBeTruthy();
  // 382 - 144 = 238 QR + 10pt inset on each side.
  expect(StyleSheet.flatten(frame!.props.style)).toMatchObject({
    width: 258,
    height: 258,
  });
});
