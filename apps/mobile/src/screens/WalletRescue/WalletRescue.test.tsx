import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import WalletRescueScreen from './WalletRescue';

const firstKey = '11'.repeat(32);
const secondKey = `0x${'22'.repeat(32)}`;
const firstPhrase = 'fixture seed words';
const secondPhrase = 'another fixture phrase';

const mockListBackups = jest.fn(async () => ({
  backups: [
    { id: 'fixture', status: 'current', passwordOrigin: 'user', createdAt: 0 },
  ],
  invalid: false,
}));
const mockAuthenticate = jest.fn(async (_id: string, _method: unknown) => ({
  status: 'authenticated',
  credentials: [
    { kind: 'privateKey', value: firstKey },
    { kind: 'mnemonic', value: firstPhrase },
    { kind: 'privateKey', value: secondKey },
    { kind: 'mnemonic', value: secondPhrase },
  ],
}));
const mockGoBack = jest.fn();

jest.mock('@/core/serviceApi/walletRescue', () => ({
  walletRescueApi: {
    listBackups: () => mockListBackups(),
    authenticate: (id: string, method: unknown) => mockAuthenticate(id, method),
  },
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  bindKeyringEventAfterRegistration: () => jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
  useFocusEffect: (callback: () => () => void) => {
    const { useEffect } = require('react');
    useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { index?: number }) =>
      options?.index === undefined ? key : `${key}.${options.index}`,
  }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (factory: unknown) => factory,
}));
jest.mock('@/constant/layout', () => ({
  getBottomButtonBottomOffset: () => 0,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/assets/icons/common/chevron-right-small-cc.svg', () => {
  return function MockChevron() {
    return null;
  };
});
jest.mock('@/components/ScreenContainer/NormalScreenContainer', () => ({
  __esModule: true,
  default: require('react-native').View,
}));
jest.mock('@/components/WordsMatrix', () => ({
  WordsMatrix: ({ words }: { words: string[] }) => {
    const { Text } = require('react-native');
    return <Text>{words.join(' ')}</Text>;
  },
}));
jest.mock('@/components2024/Button', () => ({
  Button: ({ title, onPress }: { title: string; onPress: () => void }) => {
    const { Text } = require('react-native');
    return <Text onPress={onPress}>{title}</Text>;
  },
}));
jest.mock('@/components2024/Form/Input', () => ({
  NextInput: ({ inputProps }: { inputProps: Record<string, unknown> }) => {
    const { TextInput } = require('react-native');
    return <TextInput {...inputProps} />;
  },
}));

describe('WalletRescue screen', () => {
  let appStateChange: ((status: AppStateStatus) => void) | undefined;

  beforeEach(() => {
    mockListBackups.mockClear();
    mockAuthenticate.mockClear();
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_event, listener) => {
        appStateChange = listener;
        return {
          remove: () => {
            appStateChange = undefined;
          },
        };
      });
  });

  afterEach(() => jest.restoreAllMocks());

  it('groups and numbers credentials by kind, displaying one credential at a time', async () => {
    const screen = render(<WalletRescueScreen />);
    const passwordInput = await screen.findByLabelText(
      'page.walletRescue.password',
    );
    fireEvent.changeText(passwordInput, 'fixture password');
    await act(async () => {
      fireEvent.press(screen.getByText('page.walletRescue.verifyPassword'));
    });

    expect(
      await screen.findByRole('header', {
        name: 'page.walletRescue.seedPhrases',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('header', { name: 'page.walletRescue.privateKeys' }),
    ).toBeTruthy();
    expect(
      screen
        .getAllByText(/^page\.walletRescue\.(seedPhrase|privateKey)\./)
        .map(label => label.props.children),
    ).toEqual([
      'page.walletRescue.seedPhrase.1',
      'page.walletRescue.seedPhrase.2',
      'page.walletRescue.privateKey.1',
      'page.walletRescue.privateKey.2',
    ]);
    expect(screen.queryByText(firstPhrase)).toBeNull();
    expect(screen.queryByText(firstKey)).toBeNull();
    const revealLabel = 'page.walletRescue.clickToShow';
    expect(screen.queryByRole('button', { name: revealLabel })).toBeNull();
    const reveal = () =>
      fireEvent.press(screen.getByRole('button', { name: revealLabel }));

    const firstSeedRow = screen.getByRole('button', {
      name: 'page.walletRescue.seedPhrase.1',
    });
    fireEvent.press(firstSeedRow);
    expect(firstSeedRow.props.accessibilityState.expanded).toBe(true);
    expect(screen.queryByText(firstPhrase)).toBeNull();
    reveal();
    expect(screen.getByText(firstPhrase)).toBeTruthy();
    expect(screen.queryByText(secondPhrase)).toBeNull();

    const secondKeyRow = screen.getByRole('button', {
      name: 'page.walletRescue.privateKey.2',
    });
    fireEvent.press(secondKeyRow);
    expect(screen.queryByText(firstPhrase)).toBeNull();
    expect(screen.queryByText(secondKey)).toBeNull();
    reveal();
    expect(screen.getByText(secondKey)).toBeTruthy();
    expect(screen.queryByText(firstKey)).toBeNull();

    fireEvent.press(secondKeyRow);
    expect(screen.queryByText(secondKey)).toBeNull();
    fireEvent.press(secondKeyRow);
    expect(screen.queryByText(secondKey)).toBeNull();
    reveal();
    fireEvent.press(firstSeedRow);
    expect(screen.queryByText(secondKey)).toBeNull();
    expect(screen.queryByText(firstPhrase)).toBeNull();
    reveal();
    expect(screen.getByText(firstPhrase)).toBeTruthy();
  });

  it('selects the backup separately from verification and clears the previous backup password when switching', async () => {
    mockListBackups.mockResolvedValueOnce({
      backups: [
        { id: 'first', status: 'staged', passwordOrigin: 'user', createdAt: 0 },
        {
          id: 'second',
          status: 'staged',
          passwordOrigin: 'user',
          createdAt: 1000,
        },
      ],
      invalid: false,
    });
    const screen = render(<WalletRescueScreen />);
    const [first, second] = await screen.findAllByRole('radio');
    const passwordLabel = 'page.walletRescue.password';
    expect(screen.queryByLabelText(passwordLabel)).toBeNull();

    fireEvent.press(first);
    expect(first.props.accessibilityState.checked).toBe(true);
    fireEvent.changeText(
      screen.getByLabelText(passwordLabel),
      'first password',
    );
    fireEvent.press(first);
    expect(screen.getByLabelText(passwordLabel).props.value).toBe(
      'first password',
    );
    fireEvent.press(second);
    expect(first.props.accessibilityState.checked).toBe(false);
    expect(second.props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText(passwordLabel).props.value).toBe('');
    expect(mockAuthenticate).not.toHaveBeenCalled();

    fireEvent.changeText(
      screen.getByLabelText(passwordLabel),
      'second password',
    );
    await act(async () => {
      fireEvent.press(screen.getByText('page.walletRescue.verifyPassword'));
    });
    await screen.findByText('page.walletRescue.seedPhrases');
    expect(mockAuthenticate).toHaveBeenCalledWith('second', {
      kind: 'password',
      password: 'second password',
    });
  });

  it('hides credentials until authentication and requires reauthentication after background or reopening', async () => {
    const screen = render(<WalletRescueScreen />);
    const passwordInput = await screen.findByLabelText(
      'page.walletRescue.password',
    );
    expect(screen.queryByText('page.walletRescue.seedPhrase.1')).toBeNull();
    expect(screen.queryByText(firstPhrase)).toBeNull();

    fireEvent.changeText(passwordInput, 'fixture password');
    await act(async () => {
      fireEvent.press(screen.getByText('page.walletRescue.verifyPassword'));
    });
    const seedRow = await screen.findByText('page.walletRescue.seedPhrase.1');
    expect(screen.queryByText(firstPhrase)).toBeNull();
    fireEvent.press(seedRow);
    expect(screen.queryByText(firstPhrase)).toBeNull();
    fireEvent.press(
      screen.getByRole('button', { name: 'page.walletRescue.clickToShow' }),
    );
    expect(screen.getByText(firstPhrase)).toBeTruthy();

    act(() => appStateChange?.('background'));
    expect(screen.queryByText(firstPhrase)).toBeNull();
    expect(screen.queryByText('page.walletRescue.seedPhrase.1')).toBeNull();
    act(() => appStateChange?.('active'));
    expect(
      await screen.findByLabelText('page.walletRescue.password'),
    ).toBeTruthy();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);

    screen.unmount();
    const reopened = render(<WalletRescueScreen />);
    expect(
      await reopened.findByLabelText('page.walletRescue.password'),
    ).toBeTruthy();
    expect(reopened.queryByText('page.walletRescue.seedPhrase.1')).toBeNull();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  });
});
