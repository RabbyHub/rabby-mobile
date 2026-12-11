import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { GasLessNotEnough } from './GasLessNotEnough';

// Component test: the deposit sheet must not be presented while another input
// still owns the keyboard, otherwise it is drawn under that keyboard.
jest.mock(
  'react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule',
  () => require('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
jest.mock(
  'react-native-gesture-handler/lib/commonjs/specs/RNGestureHandlerButtonNativeComponent',
  () => ({
    __esModule: true,
    default: require('react-native').requireNativeComponent(
      'RNGestureHandlerButton',
    ),
  }),
);
// Typography pulls in native text implementations that the Jest runtime lacks.
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy({}, { get: (_target, key) => String(key) });
    return { styles: getStyle({ colorsTurbo }), colorsTurbo };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));
jest.mock('./usePendingHardwareGasAccountLogin', () => ({
  usePendingHardwareGasAccountLogin: () => ({
    shouldSignWithPendingHardware: false,
    pendingHardwareBrandLabel: undefined,
    isLoggingPendingHardware: false,
    handleSignWithPendingHardware: jest.fn(),
  }),
}));
jest.mock('./useGasAccountBalance', () => ({
  useGasAccountBalance: () => 0,
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { success: jest.fn() },
}));
jest.mock('@/screens/GasAccount/utils/depositFlowRuntime', () => ({
  setGasAccountDepositFlowActive: jest.fn(),
}));
jest.mock('@/screens/GasAccount/components/GasAccountDepositTipPopup', () => {
  const { Text } = require('react-native');
  return {
    GasAccountDepositTipPopup: ({ visible }: { visible?: boolean }) =>
      visible ? <Text testID="gas-account-deposit-popup">open</Text> : null,
  };
});

type HideListener = () => void;
let hideListeners: HideListener[] = [];
const mockIsVisible = jest.fn(() => true);

/** The i18n test mock returns the key itself. */
const DEPOSIT_LABEL = 'page.signFooterBar.gasAccount.deposit';

const renderTip = () =>
  render(
    <GasLessNotEnough
      inShowMore
      canDepositUseGasAccount
      gasAccountAddress="0x0000000000000000000000000000000000000001"
      gasAccountCost={undefined}
    />,
  );

describe('GasLessNotEnough gas deposit entry', () => {
  beforeEach(() => {
    hideListeners = [];
    mockIsVisible.mockReturnValue(true);
    jest.spyOn(Keyboard, 'isVisible').mockImplementation(() => mockIsVisible());
    jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event: string, listener: HideListener) => {
        if (event === 'keyboardDidHide' || event === 'keyboardWillHide') {
          hideListeners.push(listener);
        }
        return {
          remove: () => {
            hideListeners = hideListeners.filter(item => item !== listener);
          },
        } as any;
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('dismisses the keyboard before presenting the deposit sheet', async () => {
    renderTip();

    fireEvent.press(screen.getByText(DEPOSIT_LABEL));

    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
    // Still under the keyboard: nothing may be presented yet.
    expect(screen.queryByTestId('gas-account-deposit-popup')).toBeNull();

    await act(async () => {
      hideListeners.forEach(listener => listener());
    });

    await waitFor(() =>
      expect(screen.getByTestId('gas-account-deposit-popup')).toBeTruthy(),
    );
  });

  it('presents the deposit sheet right away when no keyboard is up', async () => {
    mockIsVisible.mockReturnValue(false);
    renderTip();

    fireEvent.press(screen.getByText(DEPOSIT_LABEL));

    expect(Keyboard.dismiss).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId('gas-account-deposit-popup')).toBeTruthy(),
    );
  });
});
