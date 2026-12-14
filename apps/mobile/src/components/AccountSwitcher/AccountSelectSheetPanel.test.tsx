import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import {
  buildApprovalSelectableAccounts,
  resolveAccountSelectTitleKey,
  type SelectableAccountBase,
} from './accountSelectHelpers';
import { AccountSelectSheetPanel } from './AccountSelectSheetPanel';

const mockGetAliasName = jest.fn((..._a: unknown[]) => '');
const mockBottomSheetFlatListProps = jest.fn();
const mockWalletIconRender = jest.fn();
let mockIsLight = true;
const mockThemeStyleCache = new WeakMap<
  (...args: any[]) => any,
  Map<string, unknown>
>();

const mockLightColors = {
  'neutral-bg-1': '#ffffff',
  'neutral-bg-2': '#f2f4f7',
  'neutral-bg-4': '#ebedf0',
  'neutral-line': '#e5e9ef',
  'neutral-foot': '#6a7587',
  'neutral-secondary': '#9a9ca9',
  'neutral-title-1': '#192945',
  'brand-light-1': 'rgba(76, 101, 255, 0.12)',
  'brand-light-2': '#c7d2fe',
  'green-default': '#2abb7f',
  'red-default': '#e34935',
};
const mockDarkColors = {
  ...mockLightColors,
  'neutral-bg-1': '#131416',
  'neutral-bg-2': '#232428',
  'neutral-bg-4': '#383b41',
  'neutral-foot': '#babec5',
  'neutral-secondary': '#717380',
  'brand-light-1': 'rgba(112, 132, 255, 0.12)',
};

jest.mock('@/core/apis/contact', () => ({
  getAliasName: (...a: unknown[]) => mockGetAliasName(...a),
}));
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: (props: Record<string, unknown>) => {
    const ReactMod = require('react');
    const { FlatList } = require('react-native');
    mockBottomSheetFlatListProps(props);
    return ReactMod.createElement(FlatList, {
      ...props,
      testID: 'bottom-sheet-flat-list',
    });
  },
}));
jest.mock('@/components2024/WalletIcon/WalletIcon', () => ({
  WalletIcon: ({ address }: { address?: string }) => {
    mockWalletIconRender(address);
    const { View: RNView } = require('react-native');
    return <RNView testID={`wallet-icon-${address}`} />;
  },
}));
jest.mock('./icons/correct-cc.svg', () => () => {
  const { View: RNView } = require('react-native');
  return <RNView testID="selected-check-icon" />;
});
jest.mock('@/assets2024/icons/common/right-cc.svg', () => () => {
  const { View: RNView } = require('react-native');
  return <RNView testID="right-arrow-icon" />;
});
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: (c: any) => any } = {}) => {
    const colors2024 = mockIsLight ? mockLightColors : mockDarkColors;
    const cacheKey = mockIsLight ? 'light' : 'dark';
    let styles: unknown = {};
    if (getStyle) {
      let byMode = mockThemeStyleCache.get(getStyle);
      if (!byMode) {
        byMode = new Map<string, unknown>();
        mockThemeStyleCache.set(getStyle, byMode);
      }
      if (!byMode.has(cacheKey)) {
        byMode.set(cacheKey, getStyle({ colors2024, isLight: mockIsLight }));
      }
      styles = byMode.get(cacheKey);
    }
    return {
      styles,
      colors2024,
      isLight: mockIsLight,
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      key === 'component.AccountSelector.approvalCount'
        ? Number(params?.count) === 1
          ? '1 Approval'
          : `${params?.count} Approvals`
        : {
            'component.AccountSelector.title': 'Select Wallet',
            'component.AccountSelector.allWallets': 'All Wallets',
            'component.AccountSelector.selectWalletToSwap':
              'Select a Wallet to Swap',
            'component.AccountSelector.selectWalletToViewApprovals':
              'Select a Wallet to view Approvals',
            'component.AccountSelectPopup.noAvailableAddress':
              'No available address',
          }[key] ?? key,
  }),
}));

const ADDR_1 = '0xAaAa000000000000000000000000000000000001';
const ADDR_2 = '0xBbBb000000000000000000000000000000000002';
const ADDR_3 = '0xEeEe000000000000000000000000000000000005';
const mk = (
  address: string,
  aliasName: string,
  balance: number,
  type: SelectableAccountBase['type'] = KEYRING_CLASS.PRIVATE_KEY,
): SelectableAccountBase => ({
  address,
  type,
  brandName: type,
  aliasName,
  balance,
});

const acc1 = mk(ADDR_1, 'Hongbo', 2190);
const acc2 = mk(ADDR_2, 'Main', 100);
const acc3 = mk(ADDR_3, 'Seed', 500, KEYRING_CLASS.MNEMONIC);
const watchAcc = mk(
  '0xCcCc000000000000000000000000000000000003',
  'WatchOnly',
  9999,
  KEYRING_CLASS.WATCH,
);
const safeAcc = mk(
  '0xDdDd000000000000000000000000000000000004',
  'SafeWallet',
  8888,
  KEYRING_CLASS.GNOSIS,
);
const itemTestId = (a: SelectableAccountBase) =>
  `account-select-item-${a.type}:${a.brandName}:${a.address.toLowerCase()}`;

const ancestorStyle = (
  node: any,
  pred: (s: Record<string, unknown>) => boolean,
) => {
  for (let cur = node?.parent; cur; cur = cur.parent) {
    const flat = StyleSheet.flatten(cur.props?.style) as
      | Record<string, unknown>
      | undefined;
    if (flat && pred(flat)) {
      return flat;
    }
  }
  return undefined;
};

describe('accountSelectHelpers', () => {
  it('excludes Watch/Safe, preserves checksum over undefined lowercase, and sorts 3 tiers + 0 vs undefined', () => {
    const lowBal = mk('0x1111000000000000000000000000000000000001', 'Low', 25);
    const loading = mk(
      '0x2222000000000000000000000000000000000002',
      'Load',
      99999,
    );
    const res = buildApprovalSelectableAccounts({
      accounts: [loading, lowBal, acc3, acc1, acc2, watchAcc, safeAcc],
      address2Count: {
        [ADDR_2]: 1,
        [ADDR_1.toLowerCase()]: undefined,
        [ADDR_1]: 6,
        [ADDR_3.toLowerCase()]: 0,
        [lowBal.address]: 0,
      },
      address2AlertCount: {
        [ADDR_2.toLowerCase()]: 2,
        [ADDR_1]: 0,
        [ADDR_3]: 0,
        [lowBal.address]: 0,
      },
    });
    expect(res.map(x => x.address)).toEqual([
      ADDR_2,
      ADDR_1,
      ADDR_3,
      lowBal.address,
      loading.address,
    ]);
    expect(res[1]?.approvalCount).toBe(6);
    expect(res[4]?.approvalCount).toBeUndefined();
    expect(resolveAccountSelectTitleKey('swap')).toBe(
      'component.AccountSelector.selectWalletToSwap',
    );
  });
});

describe('AccountSelectSheetPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsLight = true;
    mockGetAliasName.mockReturnValue('');
  });

  it('handles sole-account hiding, switch vs entry icons, multi-keyring testIDs, and NaN/alias fallbacks', () => {
    const watchSameAddr = mk(
      ADDR_1,
      ADDR_1.toLowerCase(),
      Number.NaN,
      KEYRING_CLASS.WATCH,
    );
    const onSelectAll = jest.fn();
    const onSelectAccount = jest.fn();
    const { rerender } = render(
      <AccountSelectSheetPanel
        allowAllAccounts
        onSelectAll={onSelectAll}
        accounts={[acc1]}
        selectedAccount={acc1}
        onSelectAccount={onSelectAccount}
      />,
    );
    expect(screen.queryByTestId('account-select-all-row')).toBeNull();
    expect(screen.getByText('$2,190.00')).toBeTruthy();
    expect(screen.getAllByTestId('selected-check-icon')).toHaveLength(1);
    const selectedItemStyle = StyleSheet.flatten(
      screen.getByTestId(itemTestId(acc1)).props.style,
    );
    expect(selectedItemStyle.backgroundColor).toBe(
      mockLightColors['neutral-bg-1'],
    );
    expect(selectedItemStyle.borderColor).toBe(mockLightColors['neutral-bg-1']);

    // 同地址不同 keyring 独立 testID；全地址别名折叠缩写；NaN 余额兜底 $0.00
    rerender(
      <AccountSelectSheetPanel
        allowAllAccounts
        isAllSelected
        onSelectAll={onSelectAll}
        accounts={[acc1, watchSameAddr]}
        selectedAccount={watchSameAddr}
        onSelectAccount={onSelectAccount}
      />,
    );
    expect(screen.getByTestId(itemTestId(acc1))).toBeTruthy();
    expect(screen.getByTestId(itemTestId(watchSameAddr))).toBeTruthy();
    expect(screen.getByText('0xAaAa00...000001')).toBeTruthy();
    expect(screen.getByText('$0.00')).toBeTruthy();
    expect(screen.getAllByTestId('selected-check-icon')).toHaveLength(1);
    const selectedAllRowStyle = StyleSheet.flatten(
      screen.getByTestId('account-select-all-row').props.style,
    );
    expect(selectedAllRowStyle.backgroundColor).toBe(
      mockLightColors['neutral-bg-1'],
    );
    expect(selectedAllRowStyle.borderColor).toBe(
      mockLightColors['neutral-bg-1'],
    );
    fireEvent.press(screen.getByTestId('account-select-all-row'));
    expect(onSelectAll).toHaveBeenCalledTimes(1);

    // 未传 onSelectAll 隐藏 All Wallets；entry 模式隐藏勾选图标
    rerender(
      <AccountSelectSheetPanel
        interaction="entry"
        allowAllAccounts
        titlePreset="swap"
        accounts={[acc1, acc2]}
        selectedAccount={acc1}
        onSelectAccount={onSelectAccount}
      />,
    );
    expect(screen.getByText('Select a Wallet to Swap')).toBeTruthy();
    expect(screen.queryByTestId('account-select-all-row')).toBeNull();
    expect(screen.queryByTestId('selected-check-icon')).toBeNull();
  });

  it('renders Approvals loading skeleton, 99+ alert badge, switch/entry addons, and empty states', () => {
    const { rerender } = render(
      <AccountSelectSheetPanel
        mode="approvals"
        interaction="entry"
        allowAllAccounts
        onSelectAll={jest.fn()}
        accounts={[acc1, acc2, acc3, watchAcc, safeAcc]}
        address2ApprovalCount={{ [ADDR_1.toLowerCase()]: 6, [ADDR_2]: 1 }}
        address2ApprovalAlertCount={{ [ADDR_1]: 120, [ADDR_2]: 2 }}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('account-select-all-row')).toBeNull();
    expect(screen.getByText('6 Approvals')).toBeTruthy();
    expect(screen.getByText('1 Approval')).toBeTruthy();
    expect(screen.queryByText('0 Approvals')).toBeNull();
    expect(
      screen.getByTestId(
        `account-select-approval-loading-${acc3.type}:${
          acc3.brandName
        }:${ADDR_3.toLowerCase()}`,
      ),
    ).toBeTruthy();
    expect(screen.getByText('99+')).toBeTruthy();
    expect(screen.queryByText('WatchOnly')).toBeNull();
    expect(screen.getAllByTestId('right-arrow-icon')).toHaveLength(3);

    rerender(
      <AccountSelectSheetPanel
        mode="approvals"
        interaction="switch"
        accounts={[acc1, acc2]}
        selectedAccount={acc2}
        address2ApprovalCount={{ [ADDR_1]: 0, [ADDR_2]: 1 }}
        address2ApprovalAlertCount={{ [ADDR_2]: 3 }}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(screen.getByText('0 Approvals')).toBeTruthy();
    expect(screen.getAllByTestId('selected-check-icon')).toHaveLength(1);

    rerender(
      <AccountSelectSheetPanel
        mode="approvals"
        accounts={[watchAcc, safeAcc]}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(screen.getByTestId('account-select-empty')).toBeTruthy();
    rerender(
      <AccountSelectSheetPanel
        mode="approvals"
        accounts={[watchAcc, safeAcc]}
        ListEmptyComponent={<View testID="custom-empty" />}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(screen.getByTestId('custom-empty')).toBeTruthy();
  });

  it('switches to BottomSheetFlatList with bounded container, ReactElement header, and opaque light/dark surfaces', () => {
    const rootStyle = (root: { children: readonly unknown[] }) =>
      StyleSheet.flatten(
        (root.children[0] as { props?: { style?: StyleProp<ViewStyle> } })
          ?.props?.style,
      );
    const { rerender, UNSAFE_root, unmount } = render(
      <AccountSelectSheetPanel accounts={[acc1]} onSelectAccount={jest.fn()} />,
    );
    expect(mockBottomSheetFlatListProps).not.toHaveBeenCalled();
    expect(rootStyle(UNSAFE_root).flex).toBe(1);

    rerender(
      <AccountSelectSheetPanel
        inBottomSheet
        allowAllAccounts
        isAllSelected
        accounts={[acc1, acc2]}
        onSelectAll={jest.fn()}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(rootStyle(UNSAFE_root)).toMatchObject({
      width: '100%',
      maxHeight: '100%',
      flexShrink: 1,
    });
    expect(rootStyle(UNSAFE_root).flex).toBeUndefined();
    const lastProps =
      mockBottomSheetFlatListProps.mock.calls[
        mockBottomSheetFlatListProps.mock.calls.length - 1
      ][0];
    expect(React.isValidElement(lastProps.ListHeaderComponent)).toBe(true);
    expect(
      ancestorStyle(
        screen.getAllByTestId(`wallet-icon-${ADDR_1}`)[0],
        s => typeof s.borderWidth === 'number',
      )?.borderColor,
    ).toBe(mockLightColors['neutral-bg-1']);
    unmount();

    mockIsLight = false;
    render(
      <AccountSelectSheetPanel
        allowAllAccounts
        isAllSelected
        accounts={[acc1, acc2]}
        onSelectAll={jest.fn()}
        onSelectAccount={jest.fn()}
      />,
    );
    expect(
      StyleSheet.flatten(screen.getByTestId(itemTestId(acc1)).props.style)
        .backgroundColor,
    ).toBe(mockDarkColors['neutral-bg-2']);
    expect(
      StyleSheet.flatten(screen.getByText('Hongbo').props.style).color,
    ).toBe(mockDarkColors['neutral-foot']);
    expect(
      ancestorStyle(
        screen.getAllByTestId(`wallet-icon-${ADDR_1}`)[0],
        s => typeof s.borderWidth === 'number',
      )?.borderColor,
    ).toBe(mockDarkColors['neutral-bg-2']);
  });

  it('skips re-rendering unchanged rows when another account approvalCount updates', () => {
    const accounts = [acc1, acc2];
    const onSelectAccount = jest.fn();
    mockWalletIconRender.mockClear();

    const { rerender } = render(
      <AccountSelectSheetPanel
        mode="approvals"
        interaction="entry"
        accounts={accounts}
        address2ApprovalCount={{
          [ADDR_1.toLowerCase()]: 2,
          [ADDR_2.toLowerCase()]: 5,
        }}
        onSelectAccount={onSelectAccount}
      />,
    );

    const addr2RendersBefore = mockWalletIconRender.mock.calls.filter(
      ([addr]) => addr === ADDR_2,
    ).length;
    expect(addr2RendersBefore).toBe(1);

    rerender(
      <AccountSelectSheetPanel
        mode="approvals"
        interaction="entry"
        accounts={accounts}
        address2ApprovalCount={{
          [ADDR_1.toLowerCase()]: 4,
          [ADDR_2.toLowerCase()]: 5,
        }}
        onSelectAccount={onSelectAccount}
      />,
    );

    const addr1RendersAfter = mockWalletIconRender.mock.calls.filter(
      ([addr]) => addr === ADDR_1,
    ).length;
    const addr2RendersAfter = mockWalletIconRender.mock.calls.filter(
      ([addr]) => addr === ADDR_2,
    ).length;
    expect(addr1RendersAfter).toBe(2);
    expect(addr2RendersAfter).toBe(1);
  });
});
