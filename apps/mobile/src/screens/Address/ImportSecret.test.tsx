import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { ImportSecret } from './ImportSecret';
import { FooterButtonScreenContainer } from '@/components2024/ScreenContainer/FooterButtonScreenContainer';
import { E2E_ID } from '@/constant/e2e';

const mockNavigation = { navigate: jest.fn() };
const mockT = (key: string) => key;
const mockScanner = { text: '', clear: jest.fn() };
const mockValidateMnemonic = jest.fn();
const mockValidatePrivateKey = jest.fn();
const mockVaultStore = jest.fn();

const combinedPlaceholder = 'page.newUserOnboarding.importSecret.placeholder';
const seedPhrasePlaceholder =
  'page.newUserOnboarding.importSecret.seedPhrasePlaceholder';
const privateKeyPlaceholder =
  'page.newUserOnboarding.importSecret.privateKeyPlaceholder';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));
jest.mock('@/hooks/theme', () => {
  const colors = new Proxy({}, { get: () => '#000000' });
  return {
    useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => ({
      styles: getStyle({ colors2024: colors, colors }),
      colors2024: colors,
    }),
  };
});
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mockT }),
  Trans: () => null,
  initReactI18next: { type: '3rdParty', init: () => undefined },
}));
jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: jest.fn(),
  replaceToFirst: jest.fn(),
}));
jest.mock('@/constant/layout', () => ({
  RootNames: { SetupWallet: 'SetupWallet', Scanner: 'Scanner' },
}));
jest.mock('../Scanner/ScannerScreen', () => ({
  useScanner: () => mockScanner,
}));
// Isolate the paste affordance so the screen's own composition (borderless
// paste placed left of the scanner) stays under test.
jest.mock('@/components2024/PasteButton', () => {
  const react = require('react');
  const { View: NativeView } = require('react-native');
  return ({
    onPaste,
    style,
  }: {
    onPaste: (text: string) => void;
    style: object;
  }) =>
    react.createElement(NativeView, {
      testID: 'paste-button',
      style,
      onPaste,
    });
});
// Keep the shell thin but preserve the parts the screen composes: input props,
// the custom-icon row and the tip text.
jest.mock('@/components2024/Form/Input', () => {
  const react = require('react');
  const { Text, TextInput, View: NativeView } = require('react-native');
  return {
    NextInput: {
      TextArea: ({
        inputProps,
        tipText,
        fieldErrorContainerStyle,
        customIcon,
      }: {
        inputProps: object;
        tipText?: string;
        fieldErrorContainerStyle?: object;
        customIcon?: ((ctx: object) => unknown) | unknown;
      }) => {
        const ctx = { wrapperStyle: { position: 'absolute' }, iconStyle: {} };
        return react.createElement(
          NativeView,
          null,
          react.createElement(TextInput, inputProps),
          typeof customIcon === 'function' ? customIcon(ctx) : customIcon,
          tipText
            ? react.createElement(
                NativeView,
                { testID: 'error-tip', style: fieldErrorContainerStyle },
                react.createElement(Text, null, tipText),
              )
            : null,
        );
      },
    },
  };
});
jest.mock('@/core/apis/privateKey', () => ({
  validateAndCleanPrivateKey: (...args: unknown[]) =>
    mockValidatePrivateKey(...args),
}));
jest.mock('@/core/apis/mnemonic', () => ({
  validateAndCleanMnemonic: (...args: unknown[]) =>
    mockValidateMnemonic(...args),
}));
jest.mock('@/core/apis', () => ({ apiPrivateKey: {}, apiMnemonic: {} }));
jest.mock('@/core/apis/keyring', () => ({ requestKeyring: jest.fn() }));
jest.mock('@/core/serviceApi/keyring', () => ({
  isKeyringPersistenceError: jest.fn(),
  keyringServiceApi: { assertPersistenceWritable: jest.fn() },
}));
jest.mock('@/components2024/Toast', () => ({ toast: { show: jest.fn() } }));
jest.mock('@rabby-wallet/keyring-utils', () => ({
  KEYRING_CLASS: {},
  KEYRING_TYPE: {},
}));
jest.mock('@/assets/icons/address', () => ({ RcIconScannerCC: () => null }));
jest.mock(
  '@/components2024/ScreenContainer/FooterButtonScreenContainer',
  () => ({
    FooterButtonScreenContainer: ({ children }: React.PropsWithChildren) => (
      <>{children}</>
    ),
  }),
);
jest.mock('@/utils/clipboard', () => ({ onPastedSensitiveData: jest.fn() }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('./components/DuplicateAddressModal', () => ({
  useDuplicateAddressModal: () => ({ show: jest.fn() }),
}));
jest.mock('@/hooks/useShowImportMoreAddressPopup', () => ({
  useShowImportMoreAddressPopup: () => ({ showImportMorePopup: jest.fn() }),
}));
jest.mock('@/core/utils/secretVault', () => ({
  store: (...args: unknown[]) => mockVaultStore(...args),
}));
jest.mock('@/utils/walletUnlock', () => ({
  ensureWalletUnlockedForAction: jest.fn(),
}));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true }));
jest.mock('@/constant/env', () => ({ APP_RUNTIME_ENV: 'regression' }));

function renderImport(params?: {
  flow?: 'in_app';
  entryType?: 'seedPhrase' | 'privateKey';
}) {
  const view = render(
    <ImportSecret
      route={{ key: 'import-secret', name: 'ImportSecret', params } as never}
      navigation={mockNavigation as never}
    />,
  );
  const getConfirm = () =>
    view.UNSAFE_getByType(FooterButtonScreenContainer).props.buttonProps;
  const getInput = (placeholder = combinedPlaceholder) =>
    view.getByPlaceholderText(placeholder);
  const confirm = () =>
    act(async () => {
      await getConfirm().onPress();
    });

  return { view, getConfirm, getInput, confirm };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScanner.text = '';
  mockVaultStore.mockReturnValue('vault-id');
});

it('imports with a single secret input instead of two tabs', () => {
  const { view, getConfirm, getInput } = renderImport();

  expect(getInput().props.value).toBe('');
  expect(view.queryByText('page.manageAddress.seed-phrase')).toBeNull();
  expect(view.queryByText('page.manageAddress.private-key')).toBeNull();
  expect(getConfirm().disabled).toBe(true);
  expect(getConfirm().testID).toBe(E2E_ID.onboarding.privateKeySubmit);
});

it.each([
  [undefined, combinedPlaceholder],
  ['seedPhrase' as const, seedPhrasePlaceholder],
  ['privateKey' as const, privateKeyPlaceholder],
])(
  'uses the copy promised by the entry card (entryType=%s)',
  (entryType, placeholder) => {
    const { view } = renderImport({ flow: 'in_app', entryType });

    expect(view.getByPlaceholderText(placeholder)).toBeTruthy();
  },
);

it('places the borderless paste action left of the scanner', () => {
  const { view } = renderImport();
  // The custom-icon row is absolutely positioned in the input's bottom corner.
  const wrapper = view
    .UNSAFE_getAllByType(View)
    .find(
      node => StyleSheet.flatten(node.props.style)?.position === 'absolute',
    );
  const rowStyle = StyleSheet.flatten(wrapper!.props.style);
  const [paste, scan] = wrapper!.children[0].children as {
    props: { style?: object; onPaste?: unknown; onPress?: unknown };
  }[];

  expect(rowStyle.flexDirection).toBe('row');
  // Paste comes first (left), the scanner second.
  expect(typeof paste.props.onPaste).toBe('function');
  expect(typeof scan.props.onPress).toBe('function');
  // The paste pill loses its border so it reads as an inline action.
  expect(StyleSheet.flatten(paste.props.style).borderWidth).toBe(0);
  expect(StyleSheet.flatten(paste.props.style).minWidth).toBe(0);
});

it('falls back to a seed phrase when the private-key validator rejects it', async () => {
  mockValidateMnemonic.mockReturnValue('cleaned mnemonic');
  const { getConfirm, getInput, confirm } = renderImport();
  mockVaultStore.mockReturnValue('mnemonic-vault');

  fireEvent.changeText(getInput(), 'draft words here');
  expect(getConfirm().disabled).toBe(false);
  await confirm();

  expect(mockValidatePrivateKey).toHaveBeenCalledWith('draft words here');
  expect(mockValidateMnemonic).toHaveBeenCalledWith('draft words here');
  expect(mockVaultStore).toHaveBeenCalledWith('cleaned mnemonic');
  expect(mockNavigation.navigate).toHaveBeenCalledWith('SetupWallet', {
    seedPhraseVaultId: 'mnemonic-vault',
  });
});

it('imports a contiguous secret as a private key', async () => {
  mockValidatePrivateKey.mockReturnValue('cleaned-private-key');
  const { getInput, confirm } = renderImport();
  mockVaultStore.mockReturnValue('private-key-vault');

  fireEvent.changeText(getInput(), ' 0xprivatekey ');
  await confirm();

  expect(mockValidatePrivateKey).toHaveBeenCalledWith('0xprivatekey');
  expect(mockValidateMnemonic).not.toHaveBeenCalled();
  expect(mockVaultStore).toHaveBeenCalledWith('cleaned-private-key');
  expect(mockNavigation.navigate).toHaveBeenCalledWith('SetupWallet', {
    privateKeyVaultId: 'private-key-vault',
  });
});

it('keeps a private key wrapped across lines on the private-key path', async () => {
  // The validator strips CR/LF, so this is a supported paste. Detection must
  // not see the line break and claim it as a mnemonic.
  const wrappedKey = `0x${'a'.repeat(32)}\r\n${'a'.repeat(32)}`;
  mockValidatePrivateKey.mockReturnValue('cleaned-wrapped-key');
  const { getInput, confirm } = renderImport();
  mockVaultStore.mockReturnValue('private-key-vault');

  fireEvent.changeText(getInput(), wrappedKey);
  await confirm();

  expect(mockValidatePrivateKey).toHaveBeenCalledWith(wrappedKey);
  expect(mockValidateMnemonic).not.toHaveBeenCalled();
  expect(mockVaultStore).toHaveBeenCalledWith('cleaned-wrapped-key');
  expect(mockNavigation.navigate).toHaveBeenCalledWith('SetupWallet', {
    privateKeyVaultId: 'private-key-vault',
  });
});

it('only accepts a mnemonic on the dedicated seed-phrase page', async () => {
  mockValidateMnemonic.mockImplementation(() => {
    throw new Error('invalid mnemonic');
  });
  const { view, getInput, confirm } = renderImport({
    flow: 'in_app',
    entryType: 'seedPhrase',
  });

  // A private key is not accepted here, even though the merged page would.
  fireEvent.changeText(getInput(seedPhrasePlaceholder), '0xprivatekey');
  await confirm();

  expect(mockValidateMnemonic).toHaveBeenCalledWith('0xprivatekey');
  expect(mockValidatePrivateKey).not.toHaveBeenCalled();
  expect(view.getByText('invalid mnemonic')).toBeTruthy();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

it('only accepts a private key on the dedicated private-key page', async () => {
  mockValidatePrivateKey.mockImplementation(() => {
    throw new Error('invalid private key');
  });
  const { view, getInput, confirm } = renderImport({
    flow: 'in_app',
    entryType: 'privateKey',
  });

  // A mnemonic is not accepted here, even though the merged page would.
  fireEvent.changeText(getInput(privateKeyPlaceholder), 'draft words here');
  await confirm();

  expect(mockValidatePrivateKey).toHaveBeenCalledWith('draft words here');
  expect(mockValidateMnemonic).not.toHaveBeenCalled();
  expect(view.getByText('background.error.invalidPrivateKey')).toBeTruthy();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

it('surfaces the mnemonic error flush with the input and blocks confirm', async () => {
  mockValidateMnemonic.mockImplementation(() => {
    throw new Error('invalid mnemonic');
  });
  const { view, getConfirm, getInput, confirm } = renderImport();

  fireEvent.changeText(getInput(), 'draft words here');
  await confirm();

  expect(view.getByText('invalid mnemonic')).toBeTruthy();
  expect(
    StyleSheet.flatten(view.getByTestId('error-tip').props.style).paddingLeft,
  ).toBe(0);
  expect(getConfirm().disabled).toBe(true);
  expect(mockNavigation.navigate).not.toHaveBeenCalled();

  // Typing again clears the error.
  fireEvent.changeText(getInput(), 'another draft');
  expect(view.queryByTestId('error-tip')).toBeNull();
});

it('surfaces the private-key error for a secret that is neither kind', async () => {
  mockValidatePrivateKey.mockImplementation(() => {
    throw new Error('invalid private key');
  });
  const { view, getInput, confirm } = renderImport();

  fireEvent.changeText(getInput(), '0xnotakey');
  await confirm();

  expect(view.getByText('background.error.invalidPrivateKey')).toBeTruthy();
  expect(mockValidateMnemonic).toHaveBeenCalledWith('0xnotakey');
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

it('fills the single input from the scanner and clears the scanner state', () => {
  mockScanner.text = 'scanned secret';
  const { getInput } = renderImport();

  expect(getInput().props.value).toBe('scanned secret');
  expect(mockScanner.clear).toHaveBeenCalled();
});
