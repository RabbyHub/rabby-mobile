import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import { ApprovalAddressListSheet } from './ApprovalAddressListSheet';

const mockGetAllApprovalCount = jest.fn();
let mockAccounts: any[] = [];
let mockAddress2Count: Record<string, number> = {};
let mockAlertAddress2Count: Record<string, number> = {};

jest.mock('@gorhom/bottom-sheet', () => {
  const { FlatList } = require('react-native');
  return {
    BottomSheetFlatList: FlatList,
  };
});
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {
      container: {},
      title: {},
      listContainer: {},
      listContent: {},
      itemGap: {},
    },
  }),
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useSafeSizes: () => ({ safeOffBottom: 16 }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: mockAccounts }),
}));
jest.mock('@/screens/Home/hooks/approvals', () => ({
  FILTER_ACCOUNT_TYPES: ['Watch Address', 'Gnosis'],
  useApprovalsCount: () => ({
    address2Count: mockAddress2Count,
    getAllApprovalCount: mockGetAllApprovalCount,
  }),
  useApprovalAlertCounts: () => ({
    alertInfo: {
      total: 0,
      address2count: mockAlertAddress2Count,
      loading: false,
    },
  }),
}));
jest.mock('./components/AddressEmptyContainer', () => ({
  AddressEmptyContainer: () => null,
}));
jest.mock('./components/AddressItemContextMenu', () => ({
  AddressItemContextMenu: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock('./components/ApprovalAddressItem', () => {
  const ReactModule = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    AddressItemEntry: ({ account, alertCount, approvalCount, onSelect }: any) =>
      ReactModule.createElement(
        Pressable,
        { testID: `approval-item-${account.address}`, onPress: onSelect },
        ReactModule.createElement(
          Text,
          { testID: 'approval-row-label' },
          `${account.aliasName}:${alertCount ?? '-'}:${approvalCount ?? '-'}`,
        ),
      ),
  };
});

describe('ApprovalAddressListSheet', () => {
  beforeEach(() => {
    mockGetAllApprovalCount.mockClear();
    mockAccounts = [
      {
        address: '0x1111000000000000000000000000000000000001',
        type: KEYRING_CLASS.PRIVATE_KEY,
        brandName: 'PK',
        aliasName: 'Wallet 1',
      },
      {
        address: '0x2222000000000000000000000000000000000002',
        type: KEYRING_CLASS.WATCH,
        brandName: KEYRING_CLASS.WATCH,
        aliasName: 'Watch',
      },
      {
        address: '0x3333000000000000000000000000000000000003',
        type: KEYRING_CLASS.GNOSIS,
        brandName: KEYRING_CLASS.GNOSIS,
        aliasName: 'Safe',
      },
      {
        address: '0x4444000000000000000000000000000000000004',
        type: KEYRING_CLASS.MNEMONIC,
        brandName: 'HD',
        aliasName: 'Wallet 4',
      },
    ];
    mockAddress2Count = {
      '0x1111000000000000000000000000000000000001': 8,
      '0x4444000000000000000000000000000000000004': 2,
    };
    mockAlertAddress2Count = {
      '0x4444000000000000000000000000000000000004': 3,
      '0x1111000000000000000000000000000000000001': 0,
    };
  });

  it('filters out Watch/Safe, sorts by approvalCount while alert entry is disabled, and notifies selection', () => {
    const onSelectAccount = jest.fn();
    const { getAllByTestId, getByTestId, getByText, queryByTestId } = render(
      <ApprovalAddressListSheet onSelectAccount={onSelectAccount} />,
    );

    expect(
      getByText('component.AccountSelector.selectWalletToViewApprovals'),
    ).toBeTruthy();

    expect(
      queryByTestId('approval-item-0x2222000000000000000000000000000000000002'),
    ).toBeNull();
    expect(
      queryByTestId('approval-item-0x3333000000000000000000000000000000000003'),
    ).toBeNull();

    const labels = getAllByTestId('approval-row-label').map(
      node => node.props.children,
    );
    expect(labels).toEqual(['Wallet 1:-:8', 'Wallet 4:-:2']);
    expect(mockGetAllApprovalCount).toHaveBeenCalledTimes(1);

    fireEvent.press(
      getByTestId('approval-item-0x1111000000000000000000000000000000000001'),
    );
    expect(onSelectAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        address: '0x1111000000000000000000000000000000000001',
      }),
    );
  });
});
