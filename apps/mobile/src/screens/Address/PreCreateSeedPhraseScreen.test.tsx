import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { PreCreateSeedPhraseScreen } from './PreCreateSeedPhraseScreen';

const mockGeneratePreMnemonic = jest.fn();
const mockCreateModal = jest.fn(() => 'seed-backup-modal');
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockUseCreateAddressProc = jest.fn(() => {
  throw new Error('PreCreateSeedPhraseScreen must not use createAddressProc');
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/core/apis', () => ({
  apiMnemonic: {
    generatePreMnemonic: (...args: unknown[]) =>
      mockGeneratePreMnemonic(...args),
  },
}));
jest.mock('@/hooks/address/useNewUser', () => ({
  useCreateAddressProc: () => mockUseCreateAddressProc(),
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
  });

  it('uses the native pre-mnemonic handoff and never copies the seed into global create state', async () => {
    let resolveGeneration!: (seed: string) => void;
    mockGeneratePreMnemonic.mockReturnValueOnce(
      new Promise<string>(resolve => {
        resolveGeneration = resolve;
      }),
    );

    const view = render(<PreCreateSeedPhraseScreen />);
    const cloudItem = view.getByTestId(
      'wallet-item-page.newAddress.seedPhrase.icloudBackup',
    );
    fireEvent.press(cloudItem);
    expect(mockCreateModal).not.toHaveBeenCalled();

    await act(async () => {
      resolveGeneration('fixture seed phrase');
    });

    expect(mockGeneratePreMnemonic).toHaveBeenCalledTimes(1);
    expect(mockUseCreateAddressProc).not.toHaveBeenCalled();
    fireEvent.press(cloudItem);
    expect(mockCreateModal).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'SEED_PHRASE_BACKUP_TO_CLOUD',
        fromPreMnemonic: true,
        onDone: expect.any(Function),
        onUnavailable: expect.any(Function),
      }),
    );
    expect(mockCreateModal.mock.calls[0][0]).not.toHaveProperty(
      'seedPhraseData',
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
