import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

import {
  HOME_TOP_HEADER_SIZES,
  SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING,
} from '@/constant/home';
import { RootNames } from '@/constant/layout';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { SafeAssetsQueueHeader } from './SafeAssetsQueueHeader';

const mockNavigationDispatch = jest.fn();

jest.mock('@react-navigation/native', () => ({
  StackActions: {
    push: (name: string, params?: object) => ({
      type: 'PUSH',
      payload: { name, params },
    }),
  },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({
    dispatch: mockNavigationDispatch,
  }),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: any) => any }) => ({
    styles: getStyle({
      colors2024: {
        'neutral-secondary': '#9a9ca9',
        'brand-light-1': '#4c65ff1f',
        'brand-default': '#4c65ff',
      },
      isLight: true,
    }),
  }),
}));

const safeAccount = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_TYPE.GnosisKeyring,
  brandName: 'Gnosis',
  aliasName: 'Safe Wallet',
} as KeyringAccountWithAlias;

const hdAccount = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_TYPE.HdKeyring,
  brandName: 'MetaMask',
  aliasName: 'HD Wallet',
} as KeyringAccountWithAlias;

describe('SafeAssetsQueueHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing in All Wallets mode or non-Safe single-address mode', () => {
    const view = render(
      <SafeAssetsQueueHeader
        label="Token"
        isSingleMode={false}
        singleAccount={safeAccount}
      />,
    );
    expect(screen.queryByTestId('home-safe-queue-header')).toBeNull();
    expect(screen.queryByTestId('home-safe-queue-entry')).toBeNull();

    view.rerender(
      <SafeAssetsQueueHeader
        label="Token"
        isSingleMode={true}
        singleAccount={hdAccount}
      />,
    );
    expect(screen.queryByTestId('home-safe-queue-header')).toBeNull();
    expect(screen.queryByTestId('home-safe-queue-entry')).toBeNull();
  });

  it('renders section label and Queue entry for Safe single-address mode and opens GnosisTransactionQueue', () => {
    render(
      <SafeAssetsQueueHeader
        label="Token"
        isSingleMode={true}
        singleAccount={safeAccount}
      />,
    );

    const header = screen.getByTestId('home-safe-queue-header');
    expect(header).toBeTruthy();
    expect(StyleSheet.flatten(header.props.style)).toMatchObject({
      paddingHorizontal: 18,
      paddingTop: SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING
        ? HOME_TOP_HEADER_SIZES.headerOffsetAfterTabItem -
          HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom
        : 0,
      marginBottom: SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING
        ? 0
        : HOME_TOP_HEADER_SIZES.headerOffsetAfterTabItem,
    });
    expect(screen.getByText('Token')).toBeTruthy();

    const queueBtn = screen.getByTestId('home-safe-queue-entry');
    expect(queueBtn).toBeTruthy();

    fireEvent.press(queueBtn);
    expect(mockNavigationDispatch).toHaveBeenCalledWith({
      type: 'PUSH',
      payload: {
        name: RootNames.StackTransaction,
        params: {
          screen: RootNames.GnosisTransactionQueue,
          params: {
            account: safeAccount,
          },
        },
      },
    });
  });
});
