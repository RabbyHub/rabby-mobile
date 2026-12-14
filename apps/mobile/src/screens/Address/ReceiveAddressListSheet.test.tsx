import React from 'react';
import { render } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import type { Account } from '@/types/account';
import { ReceiveAddressListSheet } from './ReceiveAddressListSheet';

const normalAccount: Account = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_CLASS.PRIVATE_KEY,
  brandName: 'Private Key',
  aliasName: 'Main Wallet',
};
const safeAccount: Account = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_CLASS.GNOSIS,
  brandName: 'Gnosis',
  aliasName: 'Safe Vault',
};
const watchAccount: Account = {
  address: '0x3333333333333333333333333333333333333333',
  type: KEYRING_CLASS.WATCH,
  brandName: 'Watch Address',
  aliasName: 'Watch Addr',
};

let mockSortedAccounts: {
  myAddresses: Account[];
  safeAddresses: Account[];
  watchAddresses: Account[];
} = {
  myAddresses: [normalAccount],
  safeAddresses: [],
  watchAddresses: [],
};

const mockEnsurePinnedAddressesHydrated = jest.fn(() => Promise.resolve([]));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: Function } = {}) => {
    const colors2024 = {
      'neutral-bg-0': '#f6f7f9',
      'neutral-bg-1': '#ffffff',
      'neutral-bg-2': '#f2f4f7',
      'neutral-title-1': '#192945',
      'neutral-secondary': '#6a7587',
      'neutral-foot': '#6a7587',
      'neutral-body': '#3e495e',
      'neutral-info': '#9a9ca9',
      'brand-default': '#4c65ff',
      'brand-light-1': '#eef1ff',
      'brand-light-2': '#c7d2fe',
      'green-default': '#2abb7f',
    };
    return {
      colors2024,
      isLight: true,
      styles: getStyle ? getStyle({ colors2024, isLight: true }) : {},
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: (props: Record<string, unknown>) =>
    require('react').createElement(require('react-native').FlatList, props),
}));
jest.mock('@/hooks/accountsSelector', () => ({
  useSortAccountOnSelector: () => ({
    isPinnedAccount: () => false,
    ...mockSortedAccounts,
  }),
}));
jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    ensurePinnedAddressesHydrated: () => mockEnsurePinnedAddressesHydrated(),
  },
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useSafeSizes: () => ({ safeOffBottom: 0 }),
}));
jest.mock('@/core/native/utils', () => ({
  IS_ANDROID: false,
  IS_IOS: true,
}));
jest.mock('@/components2024/AddressItem/AddressItem', () => {
  const ReactMod = require('react');
  const { Text, View } = require('react-native');
  return {
    AddressItem: ({ account, children }: any) =>
      children({
        WalletIcon: () => ReactMod.createElement(View),
        WalletAddress: () =>
          ReactMod.createElement(Text, null, account.address),
        WalletBalance: () => ReactMod.createElement(Text, null, '$0'),
        WalletName: () =>
          ReactMod.createElement(
            Text,
            null,
            account.aliasName || account.address,
          ),
        walletName: account.aliasName || account.address,
      }),
    WalletPin: () => null,
  };
});
jest.mock('@/screens/Address/components/AddressItemShadowView', () => ({
  AddressItemShadowView: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock('@/screens/Address/components/AddressItemContextMenu', () => ({
  AddressItemContextMenu: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock(
  '@/components/AccountSwitcher/icons/correct-cc.svg',
  () => () =>
    require('react').createElement(require('react-native').View, {
      testID: 'correct-check-svg',
    }),
);
jest.mock('@/assets2024/icons/address', () => ({
  QrCircleCC: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'qr-circle-svg',
    }),
}));
jest.mock(
  '@/components/AccountSelector/icons/caret-down-cc.svg',
  () => () => null,
);
jest.mock('@/components/AccountSelector/icons', () => ({
  RcIconCopy: () => null,
  RcIconQR: () => null,
}));
jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));
jest.mock('@/components2024/Toast', () => ({ toast: { success: jest.fn() } }));

describe('ReceiveAddressListSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSortedAccounts = {
      myAddresses: [normalAccount],
      safeAddresses: [safeAccount],
      watchAddresses: [watchAccount],
    };
  });

  it('renders entry mode with subtitle, QR icon, and no All Wallets row', () => {
    const view = render(
      <ReceiveAddressListSheet onSelectAccount={jest.fn()} />,
    );

    expect(mockEnsurePinnedAddressesHydrated).toHaveBeenCalledTimes(1);

    expect(view.getByText('page.receiveAddressList.title')).toBeTruthy();
    expect(view.getByText('page.receiveAddressList.subtitle')).toBeTruthy();
    expect(view.getAllByTestId('receive-sheet-qr-action')).toHaveLength(1);
    expect(view.queryByTestId('receive-sheet-selected-check')).toBeNull();
    expect(view.queryByTestId('account-select-all-row')).toBeNull();
  });

  it('renders switch mode with green check on selected account and hides QR icon/subtitle', () => {
    const view = render(
      <ReceiveAddressListSheet
        interaction="switch"
        selectedAccount={normalAccount}
        onSelectAccount={jest.fn()}
      />,
    );

    expect(
      view.getByText('component.AccountSelector.selectWalletToReceive'),
    ).toBeTruthy();
    expect(view.queryByText('page.receiveAddressList.subtitle')).toBeNull();
    expect(view.queryByTestId('receive-sheet-qr-action')).toBeNull();
    expect(view.getAllByTestId('receive-sheet-selected-check')).toHaveLength(1);
    expect(view.queryByTestId('account-select-all-row')).toBeNull();
  });

  it('auto-expands Safe/Watch section in switch mode when selectedAccount belongs to it', () => {
    const view = render(
      <ReceiveAddressListSheet
        interaction="switch"
        selectedAccount={safeAccount}
        onSelectAccount={jest.fn()}
      />,
    );

    expect(
      view.getByTestId(
        `receive-account-item-${safeAccount.address.toLowerCase()}`,
      ),
    ).toBeTruthy();
    expect(view.getAllByTestId('receive-sheet-selected-check')).toHaveLength(1);
  });
});
