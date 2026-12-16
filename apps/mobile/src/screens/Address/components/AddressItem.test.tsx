import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { KeyringAccountWithAlias } from '@/types/account';

const mockNavigateToHomeWithAccount = jest.fn();

const mockMoreIcon = jest.fn((_props: Record<string, unknown>) => null);

jest.mock('@/assets2024/icons/common/more-cc.svg', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => mockMoreIcon(props),
}));
jest.mock(
  '@/components/AccountSwitcher/icons/correct-cc.svg',
  () => () => null,
);

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {},
    colors2024: {},
  }),
}));

jest.mock('@/hooks/homeNavigation', () => ({
  navigateToHomeWithAccount: (...args: unknown[]) =>
    mockNavigateToHomeWithAccount(...args),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));

jest.mock('@rabby-wallet/base-utils', () => ({
  addressUtils: {
    isSameAddress: (a: string, b: string) => a === b,
  },
}));

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

jest.mock('./AddressItemContextMenu', () => ({
  AddressItemContextMenu: ({ children }: { children: React.ReactNode }) =>
    children,
}));

jest.mock('./AddressItemInner2024', () => ({
  AddressItemInner2024: ({ account }: { account: { address: string } }) => {
    const { Text } = require('react-native');
    return <Text>{account.address}</Text>;
  },
}));

jest.mock('./AddressItemShadowView', () => ({
  AddressItemShadowView: ({ children }: { children: React.ReactNode }) =>
    children,
}));

jest.mock('./MultiAssets/hooks', () => ({
  isTabsSwiping: { value: false },
}));

const { AddressItemEntry } =
  require('./AddressItem') as typeof import('./AddressItem');

describe('AddressItemEntry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('keeps wallet selection and address management as separate press targets', () => {
    const account = {
      address: '0x1234',
      type: 'Simple Key Pair',
      brandName: 'Rabby',
    } satisfies KeyringAccountWithAlias;
    const onManage = jest.fn();

    render(
      <AddressItemEntry
        account={account}
        onManage={onManage}
        manageAccessibilityLabel="Manage wallet"
      />,
    );

    fireEvent.press(screen.getByLabelText('Manage wallet'));

    expect(mockMoreIcon).toHaveBeenCalledWith(
      expect.objectContaining({ width: 18, height: 18 }),
    );
    expect(onManage).toHaveBeenCalledTimes(1);
    expect(mockNavigateToHomeWithAccount).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText(account.address));

    expect(mockNavigateToHomeWithAccount).toHaveBeenCalledWith(account);
    expect(onManage).toHaveBeenCalledTimes(1);
  });
});
