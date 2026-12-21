import React from 'react';
import { render } from '@testing-library/react-native';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import type { KeyringAccountWithAlias } from '@/hooks/account';

const mockFetchAccounts = jest.fn();

const ACCOUNT_A: KeyringAccountWithAlias = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_TYPE.HdKeyring,
  brandName: KEYRING_CLASS.MNEMONIC,
  aliasName: 'Wallet A',
  balance: 100,
  evmBalance: 100,
};

const WATCH_ACCOUNT: KeyringAccountWithAlias = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_TYPE.WatchAddressKeyring,
  brandName: KEYRING_CLASS.WATCH,
  aliasName: 'Watch B',
  balance: 0,
  evmBalance: 0,
};

let mockAccountInfo: {
  myNotTop10Accounts: KeyringAccountWithAlias[];
  gnosisAccounts: KeyringAccountWithAlias[];
  watchAccounts: KeyringAccountWithAlias[];
  rawAllAccounts: KeyringAccountWithAlias[];
  fetchAccounts: typeof mockFetchAccounts;
};

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: new Proxy(
      {},
      {
        get: () => ({}),
      },
    ),
    colors2024: {
      'neutral-title-1': '#192945',
    },
  }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('@/components/AutoLockView', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => children,
}));

jest.mock('@gorhom/bottom-sheet', () => {
  const { View } = require('react-native');
  return {
    BottomSheetSectionList: ({
      sections,
      keyExtractor,
      renderItem,
    }: {
      sections: Array<{ data: KeyringAccountWithAlias[] }>;
      keyExtractor: (item: KeyringAccountWithAlias) => string;
      renderItem: (info: { item: KeyringAccountWithAlias }) => React.ReactNode;
    }) => (
      <View>
        {sections.flatMap(section =>
          section.data.map(item => (
            <View key={keyExtractor(item)}>{renderItem({ item })}</View>
          )),
        )}
      </View>
    ),
  };
});

jest.mock('@/core/native/utils', () => ({
  IS_IOS: true,
}));

jest.mock(
  '@/components/AccountSelectModalTx/icons/nav-left-cc.svg',
  () => () => null,
);

jest.mock('@/utils/navigation', () => ({
  naviPush: jest.fn(),
}));

jest.mock('@/utils/navigateThenDismiss', () => ({
  navigateThenDismiss: jest.fn(),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/hooks/useEnsurePinnedAddressesHydrated', () => ({
  useEnsurePinnedAddressesHydrated: jest.fn(),
}));

jest.mock('./components/MultiAssets/hooks', () => ({
  useHomeAssetAccountInfo: () => mockAccountInfo,
}));

jest.mock('./components/AddressItem', () => ({
  AddressItemEntry: ({ account }: { account: KeyringAccountWithAlias }) => {
    const { Text } = require('react-native');
    return <Text>{account.address}</Text>;
  },
}));

const { NotMatterAddressDialog } =
  require('./NotMatterAddressDialog') as typeof import('./NotMatterAddressDialog');

describe('NotMatterAddressDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccountInfo = {
      myNotTop10Accounts: [],
      gnosisAccounts: [],
      watchAccounts: [WATCH_ACCOUNT],
      rawAllAccounts: [ACCOUNT_A, WATCH_ACCOUNT],
      fetchAccounts: mockFetchAccounts,
    };
  });

  it('calls onDone only once when the standalone dialog becomes empty', () => {
    const onDone = jest.fn();
    const view = render(
      <NotMatterAddressDialog showBackArrow={false} onDone={onDone} />,
    );
    expect(onDone).not.toHaveBeenCalled();

    mockAccountInfo = {
      ...mockAccountInfo,
      watchAccounts: [],
      rawAllAccounts: [ACCOUNT_A],
    };
    view.rerender(
      <NotMatterAddressDialog showBackArrow={false} onDone={onDone} />,
    );

    expect(onDone).toHaveBeenCalledTimes(1);

    view.rerender(
      <NotMatterAddressDialog showBackArrow={false} onDone={() => onDone()} />,
    );
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onBack in embedded mode when remaining accounts exist, and onDone when all accounts are gone', () => {
    const onBack = jest.fn();
    const onDone = jest.fn();
    const view = render(
      <NotMatterAddressDialog
        showBackArrow={true}
        onBack={onBack}
        onDone={onDone}
      />,
    );

    mockAccountInfo = {
      ...mockAccountInfo,
      watchAccounts: [],
      rawAllAccounts: [ACCOUNT_A],
    };
    view.rerender(
      <NotMatterAddressDialog
        showBackArrow={true}
        onBack={onBack}
        onDone={onDone}
      />,
    );

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();

    // Repopulate then delete all accounts including ACCOUNT_A
    mockAccountInfo = {
      ...mockAccountInfo,
      watchAccounts: [WATCH_ACCOUNT],
      rawAllAccounts: [ACCOUNT_A, WATCH_ACCOUNT],
    };
    view.rerender(
      <NotMatterAddressDialog
        showBackArrow={true}
        onBack={onBack}
        onDone={onDone}
      />,
    );

    mockAccountInfo = {
      ...mockAccountInfo,
      watchAccounts: [],
      rawAllAccounts: [],
    };
    view.rerender(
      <NotMatterAddressDialog
        showBackArrow={true}
        onBack={onBack}
        onDone={onDone}
      />,
    );

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('does not auto-close if mounted initially empty', () => {
    mockAccountInfo = {
      ...mockAccountInfo,
      watchAccounts: [],
      rawAllAccounts: [ACCOUNT_A],
    };
    const onBack = jest.fn();
    const onDone = jest.fn();

    render(
      <NotMatterAddressDialog
        showBackArrow={true}
        onBack={onBack}
        onDone={onDone}
      />,
    );

    expect(onBack).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
