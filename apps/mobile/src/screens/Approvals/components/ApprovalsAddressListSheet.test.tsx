import React from 'react';
import { render } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import type { Account } from '@/types/account';
import { ApprovalsAddressListSheet } from './ApprovalsAddressListSheet';

const hdAccount: Account = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_CLASS.MNEMONIC,
  brandName: 'Seed Phrase',
  aliasName: 'Main',
};
const watchAccount: Account = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_CLASS.WATCH,
  brandName: 'Watch Address',
  aliasName: 'Watch',
};
const safeAccount: Account = {
  address: '0x3333333333333333333333333333333333333333',
  type: KEYRING_CLASS.GNOSIS,
  brandName: 'Gnosis',
  aliasName: 'Safe',
};

let mockAccounts: Account[] = [];
const mockUseApprovalsSelectorCounts = jest.fn(
  (_addresses: readonly string[]) =>
    ({
      [hdAccount.address]: 5,
    } as Record<string, number | undefined>),
);
const mockAlertMap: Record<string, number> = {
  [hdAccount.address]: 2,
};
const mockPanelProps = jest.fn();
const mockFetchAccounts = jest.fn();
const mockTriggerApprovalAlertCounts = jest.fn();

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: Function } = {}) => {
    const colors2024 = {
      'neutral-bg-0': '#f6f7f9',
      'neutral-bg-1': '#ffffff',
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
jest.mock('@/hooks/useAppLayout', () => ({
  useSafeSizes: () => ({ safeOffBottom: 16 }),
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({
    accounts: mockAccounts,
    fetchAccounts: mockFetchAccounts,
  }),
}));
jest.mock('@/screens/Home/hooks/approvals', () => ({
  triggerApprovalAlertCounts: (...args: unknown[]) =>
    mockTriggerApprovalAlertCounts(...args),
  useApprovalAlertAddressMap: () => mockAlertMap,
}));
jest.mock('../approvalCountStore', () => ({
  useApprovalsSelectorCounts: (addresses: readonly string[]) =>
    mockUseApprovalsSelectorCounts(addresses),
}));
jest.mock('@/components/AccountSwitcher/AccountSelectSheetPanel', () => ({
  AccountSelectSheetPanel: (props: Record<string, unknown>) => {
    mockPanelProps(props);
    return require('react').createElement(require('react-native').View, {
      testID: 'approvals-select-panel',
    });
  },
}));

describe('ApprovalsAddressListSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccounts = [hdAccount, watchAccount, safeAccount];
  });

  it('requests approval counts only for non-Watch/non-Safe accounts and wires AccountSelectSheetPanel', () => {
    const onSelectAccount = jest.fn();
    render(
      <ApprovalsAddressListSheet
        interaction="switch"
        selectedAccount={hdAccount}
        onSelectAccount={onSelectAccount}
      />,
    );

    // 严禁把 Watch / Safe 地址传给 Approve 数量查询
    expect(mockUseApprovalsSelectorCounts).toHaveBeenCalledWith([
      hdAccount.address,
    ]);
    expect(mockTriggerApprovalAlertCounts).toHaveBeenCalledWith(10 * 60 * 1000);
    expect(mockFetchAccounts).not.toHaveBeenCalled();

    const panelProps = mockPanelProps.mock.calls[0]?.[0] as any;
    expect(panelProps.mode).toBe('approvals');
    expect(panelProps.interaction).toBe('switch');
    expect(panelProps.inBottomSheet).toBe(true);
    expect(panelProps.style).toEqual({ flex: 1, minHeight: 0 });
    expect(panelProps.selectedAccount).toEqual(hdAccount);
    expect(panelProps.address2ApprovalCount).toEqual({
      [hdAccount.address]: 5,
    });
    expect(panelProps.address2ApprovalAlertCount).toEqual(mockAlertMap);

    panelProps.onSelectAccount(hdAccount);
    expect(onSelectAccount).toHaveBeenCalledWith(hdAccount);
  });

  it('passes empty address list when only Watch/Safe accounts exist', () => {
    mockAccounts = [watchAccount, safeAccount];
    render(<ApprovalsAddressListSheet onSelectAccount={jest.fn()} />);

    expect(mockUseApprovalsSelectorCounts).toHaveBeenCalledWith([]);
    expect(mockTriggerApprovalAlertCounts).not.toHaveBeenCalled();
  });

  it('fetches accounts on demand when accounts store is still empty', () => {
    mockAccounts = [];
    render(<ApprovalsAddressListSheet onSelectAccount={jest.fn()} />);

    expect(mockFetchAccounts).toHaveBeenCalledTimes(1);
    expect(mockTriggerApprovalAlertCounts).not.toHaveBeenCalled();
  });
});
