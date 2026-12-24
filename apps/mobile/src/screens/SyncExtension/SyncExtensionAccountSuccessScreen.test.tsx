import React from 'react';
import { act, render } from '@testing-library/react-native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { SyncExtensionAccountSuccessfulScreen } from './SyncExtensionAccountSuccessScreen';

type MockAccount = {
  address: string;
  type: string;
  brandName: string;
  aliasName?: string;
  balance?: number;
  evmBalance?: number;
};

let mockNewAccounts: MockAccount[] = [];
let mockStoreAccounts: MockAccount[] = [];
const mockFetchAccounts = jest.fn();
const mockBatchGetTotalBalance = jest.fn();
const mockSyncMultiAddressesHistory = jest.fn();
const mockAccountEventsEmit = jest.fn();
const mockNavigateToHomeWithAccount = jest.fn();
const mockWalletSuccessCard = jest.fn((_props: any) => null);
const mockButton = jest.fn((_props: any) => null);
const mockNavigation = { reset: jest.fn(), navigate: jest.fn() };

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({
    params: {
      newAccounts: mockNewAccounts,
    },
  }),
}));

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => mockNavigation,
}));

jest.mock('@/hooks/homeNavigation', () => ({
  navigateToHomeWithAccount: (...args: unknown[]) =>
    mockNavigateToHomeWithAccount(...args),
}));

jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({
    accounts: mockStoreAccounts,
    fetchAccounts: mockFetchAccounts,
  }),
}));

jest.mock('../Address/useSortAddressList', () => ({
  useSortAddressList: (accounts: MockAccount[]) => [...accounts],
}));

jest.mock('@/store/balance', () => ({
  __esModule: true,
  default: {
    useAddressesSnapshot: (addresses: string[]) =>
      addresses.map(address => ({ address, value: undefined })),
    batchGetTotalBalance: (...args: unknown[]) =>
      mockBatchGetTotalBalance(...args),
  },
}));

jest.mock('@/databases/hooks/history', () => ({
  syncMultiAddressesHistory: (...args: unknown[]) =>
    mockSyncMultiAddressesHistory(...args),
}));

jest.mock('@/core/apis/account', () => ({
  accountEvents: {
    emit: (...args: unknown[]) => mockAccountEventsEmit(...args),
  },
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));

jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => ({ left: 0, right: 0 }),
}));

jest.mock('@/components2024/WalletSuccessCard', () => ({
  WalletSuccessCard: (props: any) => mockWalletSuccessCard(props),
}));

jest.mock('@/components2024/Button', () => ({
  Button: (props: any) => mockButton(props),
}));

const makeAccount = (index: number): MockAccount => ({
  address: `0x${String(index).padStart(40, '0')}`,
  type: KEYRING_TYPE.HdKeyring,
  brandName: KEYRING_TYPE.HdKeyring,
  aliasName: `Wallet ${index}`,
});

describe('SyncExtensionAccountSuccessfulScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNewAccounts = Array.from({ length: 6 }, (_, i) => makeAccount(i + 1));
    mockStoreAccounts = [];
    mockFetchAccounts.mockResolvedValue([]);
  });

  it('triggers balance, history, and ACCOUNT_ADDED only once across account store refreshes and Done confirm', async () => {
    const view = render(<SyncExtensionAccountSuccessfulScreen />);

    expect(mockWalletSuccessCard).toHaveBeenCalledWith(
      expect.objectContaining({
        disableAutoFetchBalance: true,
      }),
    );
    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);
    expect(mockBatchGetTotalBalance).toHaveBeenCalledWith(
      mockNewAccounts.map(a => a.address),
      true,
      {
        scene: 'SyncExtension',
        requester: 'SyncExtensionAccountSuccessfulScreen',
        endpoint: 'openapi.getTotalBalanceV2',
      },
    );
    expect(mockSyncMultiAddressesHistory).toHaveBeenCalledTimes(1);
    expect(mockSyncMultiAddressesHistory).toHaveBeenCalledWith(
      mockNewAccounts.slice(0, 5).map(a => a.address),
    );
    expect(mockAccountEventsEmit).toHaveBeenCalledTimes(1);
    expect(mockAccountEventsEmit).toHaveBeenCalledWith('ACCOUNT_ADDED', {
      accounts: expect.arrayContaining(
        mockNewAccounts.map(a =>
          expect.objectContaining({ address: a.address, type: a.type }),
        ),
      ),
      scene: 'syncExtension',
    });

    // Simulate useAccounts() finishing async load and populating matchedAccounts
    mockStoreAccounts = mockNewAccounts.map(a => ({
      ...a,
      aliasName: `${a.aliasName} Synced`,
    }));
    view.rerender(<SyncExtensionAccountSuccessfulScreen />);

    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);
    expect(mockSyncMultiAddressesHistory).toHaveBeenCalledTimes(1);
    expect(mockAccountEventsEmit).toHaveBeenCalledTimes(1);

    // Simulate clicking Done, which calls fetchAccounts({ force: true }) before navigating away
    mockFetchAccounts.mockImplementationOnce(async () => {
      mockStoreAccounts = mockStoreAccounts.map(a => ({ ...a }));
      view.rerender(<SyncExtensionAccountSuccessfulScreen />);
      return mockStoreAccounts;
    });

    const latestButtonProps =
      mockButton.mock.calls[mockButton.mock.calls.length - 1][0];
    await act(async () => {
      await latestButtonProps.onPress();
    });

    expect(mockFetchAccounts).toHaveBeenCalledWith({ force: true });
    expect(mockNavigateToHomeWithAccount).toHaveBeenCalledWith(null, {
      navigation: mockNavigation,
    });
    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);
    expect(mockSyncMultiAddressesHistory).toHaveBeenCalledTimes(1);
    expect(mockAccountEventsEmit).toHaveBeenCalledTimes(1);
  });

  it('falls back to all newAccounts when accountStore is only partially hydrated on mount', () => {
    mockStoreAccounts = [mockNewAccounts[0]];

    const view = render(<SyncExtensionAccountSuccessfulScreen />);

    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);
    expect(mockBatchGetTotalBalance.mock.calls[0][0]).toHaveLength(
      mockNewAccounts.length,
    );

    mockStoreAccounts = [...mockNewAccounts];
    view.rerender(<SyncExtensionAccountSuccessfulScreen />);

    expect(mockBatchGetTotalBalance).toHaveBeenCalledTimes(1);
    expect(mockSyncMultiAddressesHistory).toHaveBeenCalledTimes(1);
    expect(mockAccountEventsEmit).toHaveBeenCalledTimes(1);
  });
});
