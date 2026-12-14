import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import {
  AccountHeaderPill,
  resolveAccountHeaderDisplayName,
  type AccountHeaderPillAccount,
} from './AccountHeaderPill';
import { SceneAccountHeaderPill } from './SceneAccountHeaderPill';

const mockGetAliasName = jest.fn((..._a: unknown[]) => '');
const mockUseSceneAccountInfo = jest.fn();
const mockSwitchSceneCurrentAccount = jest.fn();
const mockToggleUseAllAccountsOnScene = jest.fn();
const mockToggleSceneVisible = jest.fn();
const mockPreFetchData = jest.fn();
let mockIsVisible = false;
const mockUseAccountSceneVisible = jest.fn((..._a: unknown[]) => ({
  isVisible: mockIsVisible,
  toggleSceneVisible: mockToggleSceneVisible,
}));
const mockUsePreFetchBeforeEnterScene = jest.fn((..._a: unknown[]) => ({
  preFetchData: mockPreFetchData,
}));

const COLORS = {
  'neutral-bg-1': '#ffffff',
  'neutral-bg-4': '#ebedf0',
  'neutral-bg-5': 'rgba(224,229,236,0.5)',
  'neutral-line': '#e5e9ef',
  'neutral-body': '#3e495e',
  'neutral-foot': '#6a7587',
  'neutral-title-1': '#192945',
};

jest.mock('@/core/apis/contact', () => ({
  getAliasName: (...a: unknown[]) => mockGetAliasName(...a),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: (...a: unknown[]) => mockUseSceneAccountInfo(...a),
  switchSceneCurrentAccount: (...a: unknown[]) =>
    mockSwitchSceneCurrentAccount(...a),
  toggleUseAllAccountsOnScene: (...a: unknown[]) =>
    mockToggleUseAllAccountsOnScene(...a),
  usePreFetchBeforeEnterScene: (...a: unknown[]) =>
    mockUsePreFetchBeforeEnterScene(...a),
}));
jest.mock('./hooks', () => ({
  useAccountSceneVisible: (...a: unknown[]) => mockUseAccountSceneVisible(...a),
}));
jest.mock('@/components2024/WalletIcon/WalletIcon', () => ({
  WalletIcon: ({ address }: { address?: string }) => {
    const { View } = require('react-native');
    return <View testID={`wallet-icon-${address}`} />;
  },
}));
jest.mock('@/components/Icons/CaretArrowIconCC', () => ({
  CaretArrowIconCC: (p: Record<string, unknown>) => {
    const { View } = require('react-native');
    return <View testID="caret-down-icon" {...p} />;
  },
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: (c: any) => any } = {}) => ({
    styles: getStyle ? getStyle({ colors2024: COLORS, isLight: true }) : {},
    colors2024: COLORS,
    isLight: true,
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string) => (k.endsWith('allWallets') ? 'All Wallets' : k),
  }),
}));

const ADDR_1 = '0x341a1fbd51825e5a107db54ccb3166deba145479';
const ADDR_2 = '0x5853ed4f26a3fcea565b3fbc698bb19cdf6deb85';
const ADDR_3 = '0x71c7656ec7ab88b098defb751b7401b5f6d8976f';
const ADDR_4 = '0x9999999999999999999999999999999999999999';
const mk = (
  address: string,
  type: AccountHeaderPillAccount['type'] = KEYRING_CLASS.PRIVATE_KEY,
  aliasName?: string,
): AccountHeaderPillAccount => ({ address, type, brandName: type, aliasName });

const acc1 = mk(ADDR_1, KEYRING_CLASS.PRIVATE_KEY, 'Hongbo');
const acc2 = mk(ADDR_2);
const safeAcc = mk(ADDR_3, KEYRING_CLASS.GNOSIS, 'Safe');
const watchAcc = mk(ADDR_4, KEYRING_CLASS.WATCH, 'Watch');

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

describe('AccountHeaderPill', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAliasName.mockReturnValue('');
  });

  it('resolves aliases with trim, contact fallback, and full-address ellipsizing', () => {
    expect(
      resolveAccountHeaderDisplayName({ ...acc2, aliasName: '  A  ' }),
    ).toBe('A');
    mockGetAliasName.mockReturnValue('  Contact  ');
    expect(resolveAccountHeaderDisplayName({ ...acc2, aliasName: '   ' })).toBe(
      'Contact',
    );
    mockGetAliasName.mockReturnValue('');
    expect(resolveAccountHeaderDisplayName(acc2, true)).toBe('0x5853ed...eb85');
    expect(
      resolveAccountHeaderDisplayName(
        { ...acc2, aliasName: ADDR_2.toUpperCase() },
        true,
      ),
    ).toBe('0x5853ed...eb85');
    expect(resolveAccountHeaderDisplayName(null, true)).toBe('');
  });

  it('renders all 4 variants with variant align, 3-avatar cap, opaque border, and static non-interactivity', () => {
    const onPress = jest.fn();
    const { rerender, UNSAFE_queryAllByType } = render(
      <AccountHeaderPill
        testID="pill"
        variant="navigate"
        isAllAccounts
        allLabel="All 4"
        allAccounts={[acc1, acc2, safeAcc, watchAcc]}
        onPress={onPress}
      />,
    );
    expect(screen.getByText('All 4')).toBeTruthy();
    const navigateCaret = screen.getByTestId('caret-down-icon');
    expect(navigateCaret.props.dir).toBe('right');
    expect(navigateCaret.props.width).toBe(18);
    expect(navigateCaret.props.height).toBe(18);
    const pillStyle = StyleSheet.flatten(
      screen.getByTestId('pill').props.style,
    );
    expect(pillStyle.height).toBe(44);
    expect(pillStyle.paddingHorizontal).toBe(8);
    expect(pillStyle.gap).toBe(4);
    expect(pillStyle.backgroundColor).toBe(COLORS['neutral-bg-5']);
    expect(pillStyle.borderColor).toBe(COLORS['neutral-line']);
    const labelStyle = StyleSheet.flatten(
      screen.getByText('All 4').props.style,
    );
    expect(labelStyle.fontSize).toBe(16);
    expect(labelStyle.lineHeight).toBe(20);
    expect(labelStyle.fontWeight).toBe('500');
    expect(labelStyle.color).toBe(COLORS['neutral-body']);
    expect(screen.queryByTestId(`wallet-icon-${ADDR_4}`)).toBeNull();
    expect(
      ancestorStyle(
        screen.getByTestId(`wallet-icon-${ADDR_1}`),
        s => typeof s.borderWidth === 'number',
      )?.borderColor,
    ).toBe(COLORS['neutral-bg-1']);
    expect(
      ancestorStyle(screen.getByTestId('pill'), s => !!s.alignSelf)?.alignSelf,
    ).toBe('flex-start');
    fireEvent.press(screen.getByTestId('pill'));
    expect(onPress).toHaveBeenCalledTimes(1);

    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="compact"
        account={acc1}
        isOpen
        onPress={onPress}
      />,
    );
    expect(screen.queryByText('Hongbo')).toBeNull();
    const compactPillStyle = StyleSheet.flatten(
      screen.getByTestId('pill').props.style,
    );
    expect(compactPillStyle.minHeight).toBe(32);
    expect(compactPillStyle.height).toBeUndefined();
    expect(compactPillStyle.paddingHorizontal).toBe(8);
    expect(compactPillStyle.paddingVertical).toBe(5);
    const compactCaret = screen.getByTestId('caret-down-icon');
    expect(compactCaret.props.dir).toBe('down');
    expect(compactCaret.props.width).toBe(14);
    expect(compactCaret.props.height).toBe(14);
    expect(
      ancestorStyle(screen.getByTestId('pill'), s => !!s.alignSelf)?.alignSelf,
    ).toBe('flex-end');
    expect(StyleSheet.flatten(compactCaret.props.style)).toEqual({
      transform: [{ rotate: '180deg' }],
    });

    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="labeled"
        account={acc2}
        formatDefaultAliasAsAddress
      />,
    );
    expect(screen.getByText('0x5853ed...eb85')).toBeTruthy();
    const labeledPillStyle = StyleSheet.flatten(
      screen.getByTestId('pill').props.style,
    );
    expect(labeledPillStyle.minHeight).toBe(32);
    expect(labeledPillStyle.height).toBeUndefined();
    expect(labeledPillStyle.paddingHorizontal).toBe(10);
    expect(labeledPillStyle.paddingVertical).toBe(6);
    const labeledTextStyle = StyleSheet.flatten(
      screen.getByText('0x5853ed...eb85').props.style,
    );
    expect(labeledTextStyle.fontSize).toBe(14);
    expect(labeledTextStyle.fontWeight).toBe('700');
    expect(labeledTextStyle.color).toBe(COLORS['neutral-title-1']);
    expect(screen.getByTestId('caret-down-icon').props.width).toBe(14);
    expect(
      ancestorStyle(screen.getByTestId('pill'), s => !!s.alignSelf)?.alignSelf,
    ).toBe('center');

    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="static"
        account={acc1}
        onPress={onPress}
      />,
    );
    expect(
      StyleSheet.flatten(screen.getByText('Hongbo').props.style).color,
    ).toBe(COLORS['neutral-foot']);
    expect(UNSAFE_queryAllByType(TouchableOpacity)).toHaveLength(0);
  });

  it('separates visual disabled styling from onDisabledPress and returns null when empty', () => {
    const onPress = jest.fn();
    const onDisabledPress = jest.fn();
    const { rerender, toJSON } = render(
      <AccountHeaderPill
        testID="pill"
        variant="compact"
        account={acc1}
        disabled
        onPress={onPress}
      />,
    );
    expect(screen.getByTestId('pill').props.accessibilityState?.disabled).toBe(
      true,
    );
    expect(screen.getByTestId('caret-down-icon').props.lineColor).toBe(
      COLORS['neutral-foot'],
    );
    fireEvent.press(screen.getByTestId('pill'));
    expect(onPress).not.toHaveBeenCalled();

    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="compact"
        account={acc1}
        disabled
        onPress={onPress}
        onDisabledPress={onDisabledPress}
      />,
    );
    expect(screen.getByTestId('pill').props.accessibilityState?.disabled).toBe(
      false,
    );
    expect(
      StyleSheet.flatten(screen.getByTestId('pill').props.style).opacity,
    ).toBe(0.7);
    fireEvent.press(screen.getByTestId('pill'));
    expect(onDisabledPress).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();

    rerender(
      <AccountHeaderPill variant="navigate" isAllAccounts allAccounts={[]} />,
    );
    expect(toJSON()).toBeNull();
  });
});

describe('SceneAccountHeaderPill', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsVisible = false;
  });

  it('keeps MultiHistory all-wallets avatars scoped to ordinary wallets, falls back when none exist, and defaults to all wallets once on mount', () => {
    mockUseSceneAccountInfo.mockReturnValue({
      isSceneSupportAllAccounts: true,
      isSceneUsingAllAccounts: true,
      sceneCurrentAccount: null,
      finalSceneCurrentAccount: null,
      sceneCurrentAccountDepKey: 'all',
      myAddresses: [acc1],
      safeAddresses: [safeAcc],
      watchAddresses: [watchAcc, acc2],
    });
    const { rerender } = render(
      <SceneAccountHeaderPill
        testID="p"
        forScene="MultiHistory"
        variant="compact"
      />,
    );
    // MultiHistory 仅查普通钱包 Top 10，有普通钱包时不补入 Safe/Watch 头像
    expect(screen.getByTestId(`wallet-icon-${ADDR_1}`)).toBeTruthy();
    expect(screen.queryByTestId(`wallet-icon-${ADDR_3}`)).toBeNull();
    expect(screen.queryByTestId(`wallet-icon-${ADDR_4}`)).toBeNull();
    expect(mockToggleUseAllAccountsOnScene).toHaveBeenCalledTimes(1);
    expect(mockToggleUseAllAccountsOnScene).toHaveBeenCalledWith(
      'MultiHistory',
      true,
    );

    fireEvent.press(screen.getByTestId('p'));
    expect(mockToggleSceneVisible).toHaveBeenCalledWith('MultiHistory', true);
    expect(mockPreFetchData).toHaveBeenCalledTimes(1);

    mockIsVisible = true;
    rerender(
      <SceneAccountHeaderPill
        testID="p"
        forScene="MultiHistory"
        variant="compact"
      />,
    );
    fireEvent.press(screen.getByTestId('p'));
    expect(mockToggleSceneVisible).toHaveBeenCalledWith('MultiHistory', false);
    expect(mockPreFetchData).toHaveBeenCalledTimes(1);

    // 切到单地址后不得再次自动切回 All Wallets
    mockUseSceneAccountInfo.mockReturnValue({
      isSceneSupportAllAccounts: true,
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: acc1,
      finalSceneCurrentAccount: acc1,
      sceneCurrentAccountDepKey: `${ADDR_1}-single`,
      myAddresses: [acc1],
      safeAddresses: [safeAcc],
      watchAddresses: [watchAcc],
    });
    rerender(
      <SceneAccountHeaderPill
        testID="p"
        forScene="MultiHistory"
        variant="compact"
      />,
    );
    expect(mockToggleUseAllAccountsOnScene).toHaveBeenCalledTimes(1);

    // 全库无普通钱包仅剩 Safe/Watch 时兜底渲染 Safe/Watch 头像，避免胶囊消失
    mockUseSceneAccountInfo.mockReturnValue({
      isSceneSupportAllAccounts: true,
      isSceneUsingAllAccounts: true,
      sceneCurrentAccount: null,
      finalSceneCurrentAccount: null,
      sceneCurrentAccountDepKey: 'all',
      myAddresses: [],
      safeAddresses: [safeAcc],
      watchAddresses: [watchAcc],
    });
    rerender(
      <SceneAccountHeaderPill
        testID="p"
        forScene="MultiHistory"
        variant="compact"
      />,
    );
    expect(screen.getByTestId(`wallet-icon-${ADDR_3}`)).toBeTruthy();
    expect(screen.getByTestId(`wallet-icon-${ADDR_4}`)).toBeTruthy();
  });

  it('syncs sceneCurrentAccount once without balance-churn writes, and respects override/disableSwitch/static isolation', () => {
    const depKey = `${ADDR_1}-${KEYRING_CLASS.PRIVATE_KEY}-${KEYRING_CLASS.PRIVATE_KEY}`;
    const onDisabledPress = jest.fn();
    const onPressOverride = jest.fn();
    const baseScene = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccountDepKey: depKey,
      myAddresses: [acc1],
      safeAddresses: [],
      watchAddresses: [],
    };
    mockUseSceneAccountInfo.mockReturnValue({
      ...baseScene,
      sceneCurrentAccount: null,
      finalSceneCurrentAccount: { ...acc1 },
    });
    const { rerender } = render(
      <SceneAccountHeaderPill
        testID="p"
        forScene="Receive"
        variant="labeled"
        onPressOverride={onPressOverride}
      />,
    );
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);

    // store 已同步后，新对象引用刷新不得再次触发写入
    mockUseSceneAccountInfo.mockReturnValue({
      ...baseScene,
      sceneCurrentAccount: { ...acc1 },
      finalSceneCurrentAccount: { ...acc1 },
    });
    rerender(
      <SceneAccountHeaderPill
        testID="p"
        forScene="Receive"
        variant="labeled"
        onPressOverride={onPressOverride}
      />,
    );
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('p'));
    expect(onPressOverride).toHaveBeenCalledTimes(1);

    rerender(
      <SceneAccountHeaderPill
        testID="p"
        forScene="Receive"
        variant="labeled"
        disableSwitch
        onDisabledPress={onDisabledPress}
        onPressOverride={onPressOverride}
      />,
    );
    fireEvent.press(screen.getByTestId('p'));
    expect(onDisabledPress).toHaveBeenCalledTimes(1);
    expect(onPressOverride).toHaveBeenCalledTimes(1);

    // 静态模式不订阅弹窗显隐与预拉取钩子，且忽略 isSceneUsingAllAccounts
    jest.clearAllMocks();
    mockUseSceneAccountInfo.mockReturnValue({
      ...baseScene,
      isSceneUsingAllAccounts: true,
      sceneCurrentAccount: null,
      finalSceneCurrentAccount: acc1,
    });
    rerender(
      <SceneAccountHeaderPill
        testID="p"
        forScene="HistoryDetail"
        variant="static"
      />,
    );
    expect(screen.getByText('Hongbo')).toBeTruthy();
    expect(mockUseAccountSceneVisible).not.toHaveBeenCalled();
    expect(mockUsePreFetchBeforeEnterScene).not.toHaveBeenCalled();
    expect(mockSwitchSceneCurrentAccount).not.toHaveBeenCalled();
  });
});
