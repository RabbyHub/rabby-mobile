import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import {
  AccountHeaderPill,
  type AccountHeaderPillAccount,
} from './AccountHeaderPill';
import { resolveAccountPillLabel } from './accountSelectHelpers';

const mockGetAliasName = jest.fn((..._a: unknown[]) => '');
let mockHasGlass = false;

const COLORS = {
  'neutral-bg-1': '#ffffff',
  'neutral-bg-4': '#ebedf0',
  'neutral-bg-5': 'rgba(224,229,236,0.5)',
  'neutral-line': '#e5e9ef',
  'neutral-body': '#3e495e',
  'neutral-foot': '#6a7587',
  'neutral-title-1': '#192945',
};

jest.mock('@/components2024/GlassSurface', () => ({
  get hasGlass() {
    return mockHasGlass;
  },
  GlassSurface: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => {
    const { View } = require('react-native');
    return (
      <View testID="glass-surface" {...props}>
        {children}
      </View>
    );
  },
}));
jest.mock('@/core/apis/contact', () => ({
  getAliasName: (...a: unknown[]) => mockGetAliasName(...a),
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
    mockHasGlass = false;
    mockGetAliasName.mockReturnValue('');
  });

  it('resolves custom aliases with tail truncation and falls back default addresses to middle-ellipsized raw address', () => {
    expect(resolveAccountPillLabel({ ...acc2, aliasName: '  A  ' })).toEqual({
      label: 'A',
      isAddressFallback: false,
    });
    mockGetAliasName.mockReturnValue('  Contact  ');
    expect(resolveAccountPillLabel({ ...acc2, aliasName: '   ' })).toEqual({
      label: 'Contact',
      isAddressFallback: false,
    });
    mockGetAliasName.mockReturnValue('0x5853ed...6deb85');
    expect(resolveAccountPillLabel(acc2)).toEqual({
      label: ADDR_2,
      isAddressFallback: true,
    });
    mockGetAliasName.mockReturnValue('');
    expect(resolveAccountPillLabel(acc2)).toEqual({
      label: ADDR_2,
      isAddressFallback: true,
    });
    expect(
      resolveAccountPillLabel({ ...acc2, aliasName: ADDR_2.toUpperCase() }),
    ).toEqual({
      label: ADDR_2,
      isAddressFallback: true,
    });
    expect(resolveAccountPillLabel(null)).toEqual({
      label: '',
      isAddressFallback: false,
    });
  });

  it('renders navigate and compact variants with variant align, 3-avatar cap, and opaque border', () => {
    const onPress = jest.fn();
    const { rerender } = render(
      <AccountHeaderPill
        testID="pill"
        variant="navigate"
        isAllAccounts
        allAccounts={[acc1, acc2, safeAcc, watchAcc]}
        onPress={onPress}
      />,
    );
    expect(screen.getByText('All Wallets')).toBeTruthy();
    const navigateCaret = screen.getByTestId('caret-down-icon');
    expect(navigateCaret.props.dir).toBe('right');
    expect(navigateCaret.props.width).toBe(14);
    expect(navigateCaret.props.height).toBe(14);
    const pillStyle = StyleSheet.flatten(
      screen.getByTestId('pill').props.style,
    );
    expect(pillStyle.height).toBeUndefined();
    expect(pillStyle.borderRadius).toBe(8);
    expect(pillStyle.paddingHorizontal).toBe(8);
    expect(pillStyle.paddingVertical).toBe(6);
    expect(pillStyle.gap).toBe(4);
    expect(pillStyle.backgroundColor).toBe(COLORS['neutral-bg-5']);
    expect(pillStyle.borderColor).toBe(COLORS['neutral-line']);
    const labelStyle = StyleSheet.flatten(
      screen.getByText('All Wallets').props.style,
    );
    expect(labelStyle.fontSize).toBe(14);
    expect(labelStyle.lineHeight).toBe(18);
    expect(labelStyle.fontWeight).toBe('500');
    expect(labelStyle.color).toBe(COLORS['neutral-foot']);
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
        variant="navigate"
        account={acc2}
        onPress={onPress}
      />,
    );
    const fallbackAddrNode = screen.getByText(ADDR_2);
    expect(fallbackAddrNode).toBeTruthy();
    expect(fallbackAddrNode.props.ellipsizeMode).toBe('middle');

    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="navigate"
        account={acc1}
        onPress={onPress}
      />,
    );
    expect(screen.getByText('Hongbo').props.ellipsizeMode).toBe('tail');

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
    expect(compactPillStyle.borderRadius).toBe(9999);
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
  });

  it('respects disabled state and returns null when empty', () => {
    const onPress = jest.fn();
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
    expect(
      StyleSheet.flatten(screen.getByTestId('pill').props.style).opacity,
    ).toBe(0.7);
    expect(screen.getByTestId('caret-down-icon').props.lineColor).toBe(
      COLORS['neutral-foot'],
    );
    fireEvent.press(screen.getByTestId('pill'));
    expect(onPress).not.toHaveBeenCalled();

    rerender(
      <AccountHeaderPill variant="navigate" isAllAccounts allAccounts={[]} />,
    );
    expect(toJSON()).toBeNull();
  });

  it('uses Liquid Glass capsule only when glass prop and hasGlass are both true', () => {
    const onPress = jest.fn();

    // Android / iOS < 26: hasGlass === false 保持原实心底色胶囊
    mockHasGlass = false;
    const { rerender } = render(
      <AccountHeaderPill
        testID="pill"
        variant="navigate"
        glass
        account={acc1}
        onPress={onPress}
      />,
    );
    expect(screen.queryByTestId('glass-surface')).toBeNull();
    expect(
      StyleSheet.flatten(screen.getByTestId('pill').props.style)
        .backgroundColor,
    ).toBe(COLORS['neutral-bg-5']);
    expect(screen.getByTestId('caret-down-icon').props.bgColor).toBe(
      COLORS['neutral-line'],
    );

    // iOS 26+: hasGlass === true 且传入 glass 时切到毛玻璃胶囊
    mockHasGlass = true;
    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="navigate"
        glass
        account={acc1}
        onPress={onPress}
      />,
    );
    const glassSurface = screen.getByTestId('glass-surface');
    expect(glassSurface.props.interactive).toBe(true);
    expect(StyleSheet.flatten(glassSurface.props.style)).toMatchObject({
      height: 44,
      borderRadius: 22,
      paddingHorizontal: 10,
    });
    expect(
      StyleSheet.flatten(screen.getByText('Hongbo').props.style),
    ).toMatchObject({
      fontSize: 14,
      lineHeight: 18,
      color: COLORS['neutral-body'],
    });
    expect(screen.getByTestId('caret-down-icon').props.width).toBe(18);
    expect(screen.getByTestId('caret-down-icon').props.height).toBe(18);
    expect(screen.getByTestId('caret-down-icon').props.bgColor).toBe(
      COLORS['neutral-line'],
    );
    fireEvent.press(screen.getByTestId('pill'));
    expect(onPress).toHaveBeenCalledTimes(1);

    // 未开启 glass 的页面（如 TokenDetail compact）即使在 iOS 26+ 也不使用毛玻璃
    rerender(
      <AccountHeaderPill
        testID="pill"
        variant="compact"
        account={acc1}
        onPress={onPress}
      />,
    );
    expect(screen.queryByTestId('glass-surface')).toBeNull();
    expect(screen.getByTestId('caret-down-icon').props.bgColor).toBe(
      COLORS['neutral-bg-5'],
    );
  });
});
