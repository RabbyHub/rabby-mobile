import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import { GasAccountLoginPopup } from './GasAccountLoginPopup';

let mockAccounts: any[] = [];
let mockSession: { sig?: string; account?: any } = {};
let mockSnapshot: any;
let mockCachedAccountsWithBalance: any[] = [];
const mockLogin = jest.fn();
const mockSwitchScene = jest.fn();
const mockSetAccountsWithBalance = jest.fn();
const mockGetGasAccountInfoV2 = jest.fn();
const mockToast = { success: jest.fn(), error: jest.fn() };

jest.mock('ahooks', () => {
  const actual = jest.requireActual('ahooks');
  return {
    ...actual,
    // The real cache is module-wide and would leak balances between tests.
    useRequest: (service: any, options: any) =>
      actual.useRequest(service, { ...options, cacheKey: undefined }),
  };
});
jest.mock('@/core/request', () => ({
  openapi: {
    getGasAccountInfoV2: (args: any) => mockGetGasAccountInfoV2(args),
  },
}));
jest.mock('../hooks', () => ({
  useGasAccountInfo: () => ({ value: mockSnapshot }),
  useGasAccountMethods: () => ({ login: mockLogin }),
}));
jest.mock('../hooks/atom', () => ({
  storeApiGasAccount: {
    setAccountsWithGasAccountBalance: (accounts: any) =>
      mockSetAccountsWithBalance(accounts),
  },
  useAccountsWithGasAccountBalance: () => mockCachedAccountsWithBalance,
  useGasAccountSign: () => mockSession,
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: mockAccounts }),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSwitchSceneCurrentAccount: () => ({
    switchSceneCurrentAccount: mockSwitchScene,
  }),
}));
jest.mock('@/utils/account', () => {
  const { KEYRING_CLASS: CLASS } = jest.requireActual(
    '@rabby-wallet/keyring-utils',
  );
  return {
    filterMyAccounts: (accounts: any[]) =>
      accounts.filter(item => ![CLASS.WATCH, CLASS.GNOSIS].includes(item.type)),
  };
});
jest.mock('@/screens/Address/useSortAddressList', () => ({
  useSortAddressList: (accounts: any[]) => accounts,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {}, isLight: true }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/Toast', () => ({
  toast: {
    success: (message: string) => mockToast.success(message),
    error: (message: string) => mockToast.error(message),
  },
}));
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactModule = require('react');
  return {
    AppBottomSheetModal: ReactModule.forwardRef(
      ({ children }: any, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          present: jest.fn(),
          close: jest.fn(),
        }));
        return children;
      },
    ),
  };
});
jest.mock('@/components2024/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: require('react-native').FlatList,
}));
jest.mock('react-native-linear-gradient', () => require('react-native').View);
jest.mock('@/screens/Address/components/AddressItemShadowView', () => ({
  AddressItemShadowView: require('react-native').View,
}));
jest.mock('@/components2024/AddressItem/AddressItem', () => ({
  AddressItem: ({ account, children }: any) => {
    const { Text } = require('react-native');
    return children({
      WalletIcon: () => null,
      WalletName: () => <Text testID="wallet-name">{account.aliasName}</Text>,
      WalletBalance: () => null,
    });
  },
}));
jest.mock('@/assets/icons/select-chain/icon-checked.svg', () => () => {
  const { View } = require('react-native');
  return <View testID="current-mark" />;
});
jest.mock('@/assets/icons/gnosis', () => ({ RcIconEmptyCC: () => null }));
jest.mock('@rabby-wallet/biz-utils/dist/isomorphic/biz-number', () => ({
  formatUsdValue: (value: number) => `$${value}`,
}));

const account = (aliasName: string, address: string, type: string) => ({
  aliasName,
  address,
  type,
  brandName: type,
});
const alice = account('alice', '0xAa', KEYRING_CLASS.MNEMONIC);
const aliceLedger = account(
  'alice ledger',
  '0xaA',
  KEYRING_CLASS.HARDWARE.LEDGER,
);
const bob = account('bob', '0xBb', KEYRING_CLASS.MNEMONIC);
const carol = account('carol', '0xCc', KEYRING_CLASS.PRIVATE_KEY);

const names = () =>
  screen.queryAllByTestId('wallet-name').map(node => node.props.children);
const setBalances = (balances: Record<string, number>) =>
  mockGetGasAccountInfoV2.mockImplementation(async ({ id }) => {
    const balance = balances[id.toLowerCase()];
    return {
      account:
        balance === undefined
          ? { id, balance: 0, no_register: true }
          : { id, balance },
    };
  });

describe('GasAccountLoginPopup', () => {
  const onClose = jest.fn();
  const onLogin = jest.fn();

  const open = async () => {
    render(
      <GasAccountLoginPopup visible onClose={onClose} onLogin={onLogin} />,
    );
    await act(async () => {});
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockAccounts = [alice, bob, carol];
    mockSession = {};
    mockSnapshot = undefined;
    mockCachedAccountsWithBalance = [];
    mockLogin.mockResolvedValue('0xsig');
    onLogin.mockResolvedValue(undefined);
    setBalances({});
  });

  afterEach(() => jest.restoreAllMocks());

  it('lists every usable address, GasAccount balances first', async () => {
    mockAccounts = [
      account('watch', '0x01', KEYRING_CLASS.WATCH),
      account('safe', '0x02', KEYRING_CLASS.GNOSIS),
      alice,
      bob,
      carol,
      account('dave', '0xdd', KEYRING_CLASS.MNEMONIC),
    ];
    setBalances({ '0xbb': 2, '0xdd': 9, '0xcc': 0 });

    await open();

    expect(names()).toEqual(['dave', 'bob', 'alice', 'carol']);
    expect(screen.getByText('$9')).toBeOnTheScreen();
    expect(screen.getByText('$2')).toBeOnTheScreen();
    // carol has an empty GasAccount, alice never registered one
    expect(screen.getAllByText('$0')).toHaveLength(1);
    expect(mockSetAccountsWithBalance).toHaveBeenCalledWith([
      expect.objectContaining({ address: bob.address }),
      expect.objectContaining({ address: '0xdd' }),
    ]);
  });

  it('puts known balances first and keeps every address while loading', async () => {
    mockCachedAccountsWithBalance = [{ ...carol, address: '0xcC' }];
    mockGetGasAccountInfoV2.mockReturnValue(new Promise(() => {}));

    await open();

    expect(names()).toEqual(['carol', 'alice', 'bob']);
  });

  it('shows an empty state when no address can be used', async () => {
    mockAccounts = [account('watch', '0x01', KEYRING_CLASS.WATCH)];

    await open();

    expect(names()).toEqual([]);
    expect(
      screen.getByText('component.AccountSelectPopup.noAvailableAddress'),
    ).toBeOnTheScreen();
  });

  it('marks only the current account and closes without signing in again', async () => {
    mockAccounts = [alice, aliceLedger, bob];
    mockSession = { sig: '0xsig', account: aliceLedger };
    // still describes the account used before the last switch
    mockSnapshot = { account: { id: bob.address } };

    await open();

    expect(screen.getAllByTestId('current-mark')).toHaveLength(1);
    expect(screen.getByRole('button', { selected: true })).toContainElement(
      screen.getByText('alice ledger'),
    );

    await act(async () => fireEvent.press(screen.getByText('alice ledger')));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockSwitchScene).not.toHaveBeenCalled();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('signs in to an address without a GasAccount balance', async () => {
    mockSession = { sig: '0xsig', account: alice };

    await open();
    await act(async () => fireEvent.press(screen.getByText('carol')));

    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(mockLogin).toHaveBeenCalledWith(carol);
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalledTimes(1);
  });

  it('stays open without reporting a login when the unlock is cancelled', async () => {
    mockSession = { sig: '0xsig', account: alice };
    mockLogin.mockResolvedValue('');

    await open();
    await act(async () => fireEvent.press(screen.getByText('bob')));

    expect(mockLogin).toHaveBeenCalledWith(bob);
    // onLogin is what closes the popup
    expect(onLogin).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { selected: true })).toContainElement(
      screen.getByText('alice'),
    );

    // and another account can be picked right away
    await act(async () => fireEvent.press(screen.getByText('carol')));
    expect(mockLogin).toHaveBeenLastCalledWith(carol);
  });

  it('moves the mark while signing in and restores it on failure', async () => {
    mockSession = { sig: '0xsig', account: alice };
    let rejectLogin: (error: Error) => void = () => {};
    mockLogin.mockReturnValue(
      new Promise((_, reject) => {
        rejectLogin = reject;
      }),
    );

    await open();
    await act(async () => fireEvent.press(screen.getByText('bob')));
    expect(screen.getByRole('button', { selected: true })).toContainElement(
      screen.getByText('bob'),
    );

    // a second pick is ignored until the first settles
    await act(async () => fireEvent.press(screen.getByText('carol')));
    expect(mockLogin).toHaveBeenCalledTimes(1);

    await act(async () => rejectLogin(new Error('rejected')));
    expect(screen.getByRole('button', { selected: true })).toContainElement(
      screen.getByText('alice'),
    );
    expect(mockToast.error).toHaveBeenCalledTimes(1);
    expect(onLogin).not.toHaveBeenCalled();
  });
});
