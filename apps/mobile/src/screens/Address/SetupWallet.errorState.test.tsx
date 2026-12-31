import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

const mockPrepare = jest.fn(() => Promise.resolve(null));
const mockStoreState = {
  status: 'error' as 'idle' | 'preparing' | 'ready' | 'error',
  error: new Error('preparation failed') as Error | null,
  walletData: null as null | { address: string },
  prepare: mockPrepare,
  reset: jest.fn(),
};
const mockUseSetupWalletResult = {
  address: undefined as string | undefined,
  isLoading: false,
  isSubmitting: false,
  handleSubmit: jest.fn(),
  mode: 'create' as const,
};

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: () => undefined,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withTiming: (value: unknown) => value,
    withDelay: (_delay: unknown, value: unknown) => value,
    withSequence: (...values: unknown[]) => values[values.length - 1],
    withRepeat: (value: unknown) => value,
    cancelAnimation: () => undefined,
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    interpolate: () => 0,
    Easing: {
      bezier: () => () => 0,
      linear: () => 0,
      inOut: () => () => 0,
    },
  };
});
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: () => null,
  Circle: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({
    getStyle,
  }: { getStyle?: (ctx: unknown) => unknown } = {}) => {
    const colors2024 = new Proxy({}, { get: (_target, key) => String(key) });
    return {
      styles: getStyle ? getStyle({ colors2024, isLight: true }) : {},
      colors2024,
    };
  },
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { show: jest.fn() },
}));
jest.mock('@/components2024/Button', () => {
  const { Text } = require('react-native');
  return {
    Button: ({
      title,
      onPress,
      disabled,
    }: {
      title?: string;
      onPress?: () => void;
      disabled?: boolean;
    }) =>
      require('react').createElement(
        Text,
        {
          onPress: disabled ? undefined : onPress,
          accessibilityRole: 'button',
        },
        title,
      ),
  };
});
jest.mock('@/components2024/AnimatedDots', () => ({
  AnimatedDots: () => null,
}));
jest.mock('@/components2024/WalletSuccessCard', () => ({
  WalletSuccessCard: () => null,
  DEFAULT_ANIMATION_CONFIG: {
    INITIAL_DELAY: 0,
    DURATION: 0,
    DELAY_AFTER_TEXT: 0,
  },
}));
jest.mock('@/components2024/PasswordForm', () => {
  const { Text } = require('react-native');
  return {
    PasswordForm: ({
      children,
      disabled,
    }: {
      children: (slots: {
        content: React.ReactNode;
        footer: React.ReactNode;
      }) => React.ReactNode;
      disabled?: boolean;
    }) =>
      children({
        content: require('react').createElement(
          Text,
          { testID: `form-content-disabled-${String(disabled)}` },
          'FORM_CONTENT',
        ),
        footer: require('react').createElement(Text, null, 'FORM_FOOTER'),
      }),
  };
});
jest.mock('@/components', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/address/useSetupWallet', () => ({
  useSetupWallet: () => mockUseSetupWalletResult,
  useNewUserWalletCreationStore: (
    selector: (state: typeof mockStoreState) => unknown,
  ) => selector(mockStoreState),
}));

import SetupWallet from './SetupWallet';

const route = { params: undefined } as never;

beforeEach(() => {
  jest.clearAllMocks();
  mockStoreState.status = 'error';
  mockStoreState.error = new Error('preparation failed');
  mockStoreState.walletData = null;
  mockUseSetupWalletResult.address = undefined;
  mockUseSetupWalletResult.mode = 'create';
});

it('renders a retry action instead of the inert setup form after preparation fails', () => {
  const { queryByText, getByText } = render(
    <SetupWallet route={route} navigation={{} as never} />,
  );

  expect(getByText('page.newUserOnboarding.createWalletError')).toBeTruthy();
  expect(queryByText('FORM_CONTENT')).toBeNull();
  expect(queryByText('FORM_FOOTER')).toBeNull();

  fireEvent.press(getByText('page.newUserOnboarding.createWalletRetry'));
  expect(mockPrepare).toHaveBeenCalledTimes(1);
});

it('keeps the setup form disabled until a valid create preview exists', () => {
  mockStoreState.status = 'ready';
  mockStoreState.walletData = {
    address: '0x0000000000000000000000000000000000000001',
  };
  mockUseSetupWalletResult.address =
    '0x0000000000000000000000000000000000000001';

  const { queryByText, rerender, getByTestId } = render(
    <SetupWallet route={route} navigation={{} as never} />,
  );

  expect(queryByText('FORM_CONTENT')).toBeTruthy();
  expect(getByTestId('form-content-disabled-false')).toBeTruthy();

  mockStoreState.status = 'preparing';
  mockStoreState.walletData = null;
  mockUseSetupWalletResult.address = undefined;
  rerender(<SetupWallet route={route} navigation={{} as never} />);

  expect(getByTestId('form-content-disabled-true')).toBeTruthy();
});
