import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Account } from '@/core/startupServices/preference';
import { DirectSignBtn, type DirectSignBtnMethods } from './index';

let mockIsHardwareWallet = false;

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/utils/account', () => ({
  isHardWareAccountAccountSupportMiniApproval: () => mockIsHardwareWallet,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/screens/Bridge/components/BridgeSwitchBtn', () => ({
  Loading: () => null,
}));
jest.mock('@/assets/icons/wallet/ledger.svg', () => () => null);
jest.mock('@/assets/icons/wallet/onekey.svg', () => () => null);
jest.mock('../CheckBox', () => ({ CheckBoxRect: () => null }));
jest.mock('../MiniSignV2/state/useSignatureStore', () => ({
  useSignatureStore: () => ({ status: 'idle' }),
}));
jest.mock('../Button', () => {
  const { Pressable } = require('react-native');
  return {
    Button: ({ onPress }: { onPress?: () => void }) => (
      <Pressable testID="hardware-button" onPress={onPress} />
    ),
  };
});
// Keeps only the AuthButton contract DirectSignBtn relies on: `onBeforeAuth`
// returning false skips the auth attempt.
jest.mock('../AuthButton', () => {
  const { Pressable } = require('react-native');
  return {
    __esModule: true,
    default: ({
      onBeforeAuth,
      onFinished,
    }: {
      onBeforeAuth?: () => void | boolean;
      onFinished?: () => void;
    }) => (
      <Pressable
        testID="auth-button"
        onPress={() => {
          if (onBeforeAuth?.() === false) {
            return;
          }
          onFinished?.();
        }}
      />
    ),
  };
});

const account = { address: '0x123', type: 'test' } as Account;

describe.each([
  ['software wallet', false, 'auth-button'],
  ['hardware wallet', true, 'hardware-button'],
] as const)('DirectSignBtn (%s)', (_name, isHardwareWallet, buttonTestID) => {
  beforeEach(() => {
    mockIsHardwareWallet = isHardwareWallet;
  });

  it('does not sign when onBeforeAuth returns false', () => {
    const ref = React.createRef<DirectSignBtnMethods>();
    const onFinished = jest.fn();

    render(
      <DirectSignBtn
        ref={ref}
        account={account}
        onBeforeAuth={() => false}
        onFinished={onFinished}
      />,
    );
    fireEvent.press(screen.getByTestId(buttonTestID));

    expect(onFinished).not.toHaveBeenCalled();
    expect(ref.current?.isAuthInProgress()).toBe(false);
  });

  it('signs when onBeforeAuth does not veto', () => {
    const onBeforeAuth = jest.fn();
    const onFinished = jest.fn();

    render(
      <DirectSignBtn
        account={account}
        onBeforeAuth={onBeforeAuth}
        onFinished={onFinished}
      />,
    );
    fireEvent.press(screen.getByTestId(buttonTestID));

    expect(onBeforeAuth).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});
