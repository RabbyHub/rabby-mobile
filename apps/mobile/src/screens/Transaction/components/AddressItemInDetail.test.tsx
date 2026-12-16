import React from 'react';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, TouchableOpacity } from 'react-native';

import type { KeyringAccountWithAlias } from '@/hooks/account';
import { AddressItemInDetail } from './AddressItemInDetail';

const mockGetAliasName = jest.fn();
const mockGetCexInfoByAddress = jest.fn();

jest.mock('@/core/apis/account', () => ({}));
jest.mock('@/core/serviceApi/contact', () => ({
  getContactAliasSnapshot: jest.fn(),
}));
jest.mock('@/core/apis/contact', () => ({
  getAliasName: (...args: unknown[]) => mockGetAliasName(...args),
}));

jest.mock('../hook', () => ({
  useGetCexList: () => ({
    getCexInfoByAddress: (...args: unknown[]) =>
      mockGetCexInfoByAddress(...args),
  }),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => {
    const colors2024 = new Proxy({}, { get: (_t, key) => String(key) });
    return { colors2024, styles: getStyle({ colors2024 }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components2024/WalletIcon/WalletIcon', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    WalletIcon: (props: object) =>
      ReactModule.createElement(View, { ...props, testID: 'wallet-icon' }),
  };
});

jest.mock('@/components/AddressViewer/CopyAddress', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    CopyAddressIcon: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'copy-address-icon',
      }),
  };
});

jest.mock('./DetailAddressText', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    DetailAddressText: ({ address }: { address?: string }) =>
      ReactModule.createElement(
        Text,
        { testID: 'detail-address-text' },
        address || '',
      ),
  };
});

jest.mock('react-native-fast-image', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, { ...props, testID: 'cex-logo' });
});

const OWNED_ADDRESS = '0x1111111111111111111111111111111111111111';
const EXTERNAL_ADDRESS = '0x2222222222222222222222222222222222222222';

const OWNED_ACCOUNT: KeyringAccountWithAlias = {
  address: OWNED_ADDRESS,
  type: KEYRING_TYPE.HdKeyring,
  brandName: 'HDKeyring',
};

const WATCH_SAME_ADDRESS_ACCOUNT: KeyringAccountWithAlias = {
  address: OWNED_ADDRESS,
  type: KEYRING_TYPE.WatchAddressKeyring,
  brandName: 'WatchAddress',
};

describe('AddressItemInDetail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAliasName.mockReturnValue(undefined);
    mockGetCexInfoByAddress.mockReturnValue(undefined);
  });

  it('以纯静态方式展示自有钱包地址，不可点击且不显示复制按钮', () => {
    mockGetAliasName.mockReturnValue('Main Wallet');

    const { UNSAFE_queryAllByType } = render(
      <AddressItemInDetail
        address={OWNED_ADDRESS.toUpperCase()}
        accounts={[OWNED_ACCOUNT]}
      />,
    );

    expect(screen.getByTestId('wallet-icon')).toBeTruthy();
    const aliasText = screen.getByText('Main Wallet');
    expect(aliasText).toBeTruthy();
    expect(
      StyleSheet.flatten(aliasText.props.style).marginRight,
    ).toBeUndefined();
    expect(screen.getByTestId('detail-address-text')).toHaveTextContent(
      OWNED_ADDRESS.toUpperCase(),
    );
    expect(screen.queryByTestId('copy-address-icon')).toBeNull();
    expect(UNSAFE_queryAllByType(TouchableOpacity)).toHaveLength(0);
  });

  it('外部地址无备注时回退缩写地址、保留 4px 右间距与准确复制地址', () => {
    const { UNSAFE_queryAllByType } = render(
      <AddressItemInDetail
        address={EXTERNAL_ADDRESS}
        accounts={[OWNED_ACCOUNT]}
      />,
    );

    expect(screen.queryByTestId('wallet-icon')).toBeNull();
    const fallbackAlias = screen.getByText('0x222222...222222');
    expect(fallbackAlias).toBeTruthy();
    expect(StyleSheet.flatten(fallbackAlias.props.style).marginRight).toBe(4);
    const copyIcon = screen.getByTestId('copy-address-icon');
    expect(copyIcon).toBeTruthy();
    expect(copyIcon.props.address).toBe(EXTERNAL_ADDRESS);
    expect(UNSAFE_queryAllByType(TouchableOpacity)).toHaveLength(0);
  });

  it('识别为 CEX 地址时即便同时属于自有钱包仍优先展示交易所图标', () => {
    mockGetCexInfoByAddress.mockReturnValue({
      logo_url: 'https://example.com/cex.png',
    });

    render(
      <AddressItemInDetail
        address={OWNED_ADDRESS}
        accounts={[OWNED_ACCOUNT]}
      />,
    );

    expect(screen.getByTestId('cex-logo')).toBeTruthy();
    expect(screen.queryByTestId('wallet-icon')).toBeNull();
    expect(screen.queryByTestId('copy-address-icon')).toBeNull();
    expect(screen.getByText('0x111111...111111')).toBeTruthy();
  });

  it('同地址同时存在观察地址与本地已导入钱包时，按优先级优先展示已导入钱包图标', () => {
    render(
      <AddressItemInDetail
        address={OWNED_ADDRESS}
        accounts={[WATCH_SAME_ADDRESS_ACCOUNT, OWNED_ACCOUNT]}
      />,
    );

    expect(screen.getByTestId('wallet-icon').props.type).toBe(
      OWNED_ACCOUNT.brandName,
    );
  });

  it('同地址仅存在观察地址时正常展示观察地址图标', () => {
    render(
      <AddressItemInDetail
        address={OWNED_ADDRESS}
        accounts={[WATCH_SAME_ADDRESS_ACCOUNT]}
      />,
    );

    expect(screen.getByTestId('wallet-icon').props.type).toBe(
      WATCH_SAME_ADDRESS_ACCOUNT.brandName,
    );
  });
});
