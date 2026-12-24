import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SeedPhraseBackupToCloud } from './SeedPhraseBackupToCloud';

const mockGetPreMnemonics = jest.fn();
const mockGetKeyringClassForType = jest.fn();
const mockRemovePreMnemonics = jest.fn();
const mockAddKeyring = jest.fn();
const mockSaveMnemonicToCloud = jest.fn();
const mockGetBackupsFromCloud = jest.fn();
const mockDecryptFiles = jest.fn();
const mockDetectCloudIsAvailable = jest.fn();
const mockReplaceToFirst = jest.fn();
const mockStoreMnemonicsPayload = jest.fn(() => 'mnemonics-vault-id');

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/core/apis', () => ({
  apiMnemonic: {
    getPreMnemonics: (...args: unknown[]) => mockGetPreMnemonics(...args),
  },
}));
jest.mock('@/core/apis/mnemonic', () => ({
  addKeyringAndactiveAndPersistAccounts: (...args: unknown[]) =>
    mockAddKeyring(...args),
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  keyringServiceApi: {
    getKeyringClassForType: (...args: unknown[]) =>
      mockGetKeyringClassForType(...args),
    removePreMnemonics: (...args: unknown[]) => mockRemovePreMnemonics(...args),
  },
}));
jest.mock('@/core/utils/cloudBackup', () => ({
  detectCloudIsAvailable: (...args: unknown[]) =>
    mockDetectCloudIsAvailable(...args),
  saveMnemonicToCloud: (...args: unknown[]) => mockSaveMnemonicToCloud(...args),
  getBackupsFromCloud: (...args: unknown[]) => mockGetBackupsFromCloud(...args),
  decryptFiles: (...args: unknown[]) => mockDecryptFiles(...args),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { show: jest.fn(), success: jest.fn(), error: jest.fn() },
}));
jest.mock('@/utils/navigation', () => ({
  replaceToFirst: (...args: unknown[]) => mockReplaceToFirst(...args),
}));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackAddress: 'StackAddress',
    ImportSuccess2024: 'ImportSuccess2024',
  },
}));
jest.mock('@/core/native/utils', () => ({ IS_IOS: true }));
jest.mock('@/hooks/address/useNewUser', () => ({
  useCreateAddressProc: () => ({
    seedPharseData: '',
    addressList: [],
    confirmPassword: jest.fn(async () => true),
  }),
}));
jest.mock('@/core/utils/secretVault', () => ({
  storeMnemonicsPayload: (...args: unknown[]) =>
    mockStoreMnemonicsPayload(...args),
}));
jest.mock('./BackupUnlockScreen', () => {
  const { Pressable, Text } = require('react-native');
  return {
    BackupUnlockScreen: ({
      onConfirm,
    }: {
      onConfirm: (password: string) => void;
    }) => (
      <Pressable testID="confirm-backup" onPress={() => onConfirm('password')}>
        <Text>confirm</Text>
      </Pressable>
    ),
  };
});

describe('SeedPhraseBackupToCloud fromPreMnemonic', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPreMnemonics.mockResolvedValue('fixture seed phrase');
    mockGetKeyringClassForType.mockResolvedValue(
      class {
        getAddresses() {
          return [{ address: '0xfixture', index: 0 }];
        }
      },
    );
    mockSaveMnemonicToCloud.mockResolvedValue('backup-file');
    mockGetBackupsFromCloud.mockResolvedValue(['backup-file']);
    mockDecryptFiles.mockResolvedValue(undefined);
    mockDetectCloudIsAvailable.mockResolvedValue(true);
  });

  it('reads the native pre-mnemonic and creates the account after cloud backup', async () => {
    const onDone = jest.fn();
    const view = render(
      <SeedPhraseBackupToCloud fromPreMnemonic onDone={onDone} />,
    );

    await act(async () => {});
    expect(mockGetPreMnemonics).not.toHaveBeenCalled();

    fireEvent.press(view.getByTestId('confirm-backup'));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));

    expect(mockGetPreMnemonics).toHaveBeenCalledTimes(1);
    expect(mockSaveMnemonicToCloud).toHaveBeenCalledWith({
      mnemonic: 'fixture seed phrase',
      password: 'password',
    });
    expect(mockAddKeyring).toHaveBeenCalledWith(
      'fixture seed phrase',
      '',
      [{ address: '0xfixture', aliasName: '', index: 0 }],
      true,
    );
    expect(mockRemovePreMnemonics).toHaveBeenCalledTimes(1);
    expect(mockReplaceToFirst).toHaveBeenCalledWith('StackAddress', {
      screen: 'ImportSuccess2024',
      params: expect.objectContaining({
        address: ['0xfixture'],
        mnemonicsVaultId: 'mnemonics-vault-id',
        isFirstCreate: true,
      }),
    });
  });

  it('does not publish a result if the sheet unmounts during the keyring lookup', async () => {
    let resolveKeyring!: (value: unknown) => void;
    mockGetKeyringClassForType.mockReturnValueOnce(
      new Promise(resolve => {
        resolveKeyring = resolve;
      }),
    );
    const onDone = jest.fn();
    const view = render(
      <SeedPhraseBackupToCloud fromPreMnemonic onDone={onDone} />,
    );

    await act(async () => {});
    fireEvent.press(view.getByTestId('confirm-backup'));
    await waitFor(() =>
      expect(mockGetKeyringClassForType).toHaveBeenCalledTimes(1),
    );

    view.unmount();
    await act(async () => {
      resolveKeyring(
        class {
          getAddresses() {
            return [{ address: '0xfixture', index: 0 }];
          }
        },
      );
    });

    expect(mockAddKeyring).not.toHaveBeenCalled();
    expect(mockRemovePreMnemonics).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(mockReplaceToFirst).not.toHaveBeenCalled();
  });
});
