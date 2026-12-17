import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { PreCreateSeedPhraseScreen } from './PreCreateSeedPhraseScreen';

const mockGeneratePreMnemonic = jest.fn();
const mockGetKeyringClassForType = jest.fn();
const mockStoreSeedPharse = jest.fn();
const mockStoreAddressList = jest.fn();
const mockCreateModal = jest.fn(() => 'seed-backup-modal');
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/core/apis', () => ({
  apiMnemonic: {
    generatePreMnemonic: (...args: unknown[]) =>
      mockGeneratePreMnemonic(...args),
  },
}));
jest.mock('@/core/serviceApi/keyring', () => ({
  keyringServiceApi: {
    getKeyringClassForType: (...args: unknown[]) =>
      mockGetKeyringClassForType(...args),
  },
}));
jest.mock('@/hooks/address/useNewUser', () => ({
  useCreateAddressProc: () => ({
    storeSeedPharse: mockStoreSeedPharse,
    storeAddressList: mockStoreAddressList,
  }),
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: (...args: unknown[]) =>
    mockCreateModal(...args),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: (...args: unknown[]) => mockNavigate(...args),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ classicalColors: {} }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/assets/icons/address/seed-create-success.svg', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/assets/icons/address/icloud-icon', () => ({
  ICloudIcon: () => null,
}));
jest.mock('@/assets/icons/address/gdrive-icon', () => ({
  GDriveIcon: () => null,
}));
jest.mock('@/assets/icons/address/manual-icon', () => ({
  ManualIcon: () => null,
}));
jest.mock('@/core/native/utils', () => ({ IS_IOS: true }));
jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackAddress: 'StackAddress',
    CreateMnemonic: 'CreateMnemonic',
  },
}));
jest.mock('@/components/ScreenContainer/NormalScreenContainer', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View };
});
jest.mock('./components/WalletItem', () => {
  const { Pressable, Text } = require('react-native');
  return {
    WalletItem: ({
      title,
      onPress,
      disable,
    }: {
      title: string;
      onPress: () => void;
      disable?: boolean;
    }) => (
      <Pressable
        testID={`wallet-item-${title}`}
        disabled={disable}
        onPress={onPress}>
        <Text>{title}</Text>
      </Pressable>
    ),
  };
});

describe('PreCreateSeedPhraseScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGeneratePreMnemonic.mockResolvedValue('fixture seed phrase');
    mockGetKeyringClassForType.mockResolvedValue(
      class {
        getAddresses() {
          return [{ address: '0xfixture', index: 0 }];
        }
      },
    );
  });

  it('initializes the create-address process before opening the 2024 cloud backup', async () => {
    const view = render(<PreCreateSeedPhraseScreen />);
    await act(async () => {});

    expect(mockGeneratePreMnemonic).toHaveBeenCalledTimes(1);
    expect(mockStoreSeedPharse).toHaveBeenCalledWith('fixture seed phrase');
    expect(mockStoreAddressList).toHaveBeenCalledWith([
      { address: '0xfixture', aliasName: '', index: 0 },
    ]);

    const cloudItem = view.getByTestId(
      'wallet-item-page.newAddress.seedPhrase.icloudBackup',
    );
    fireEvent.press(cloudItem);
    expect(mockCreateModal).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'SEED_PHRASE_BACKUP_TO_CLOUD',
        onDone: expect.any(Function),
        onUnavailable: expect.any(Function),
      }),
    );

    const manualItem = view.getByTestId(
      'wallet-item-page.newAddress.seedPhrase.manuallyBackup',
    );
    fireEvent.press(manualItem);
    expect(mockNavigate).toHaveBeenCalledWith('StackAddress', {
      screen: 'CreateMnemonic',
    });
  });
});
