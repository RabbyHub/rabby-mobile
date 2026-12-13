import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useAccounts } from '@/hooks/account';

import { HistoryDetailHeader } from './HistoryDetailHeader';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/hooks/account', () => ({
  useAccounts: jest.fn(),
}));

// `@/utils/account` 会拉起 i18n/keychain 初始化，此处仅需优先级选择函数
jest.mock('@/utils/account', () => ({
  findAccountByPriority: (accounts: KeyringAccountWithAlias[]) => accounts[0],
}));

jest.mock('@/components/NavigationHeaderBack', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    HeaderBackButton: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'history-detail-back',
      }),
  };
});

jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => ({ left: 0, right: 84 }),
}));

jest.mock('@/hooks/useAppLayout', () => ({
  useCustomHeaderTop: () => 48,
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colors2024 = new Proxy({}, { get: (_target, key) => String(key) });
    return { colors2024, styles: getStyle({ colors2024 }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));

jest.mock('@/components/AccountSwitcher/AccountHeaderPill', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    AccountHeaderPill: ({
      account,
      variant,
      maxWidth,
      align,
      onPress,
      testID,
    }: {
      account?: { type?: string; address?: string } | null;
      variant?: string;
      maxWidth?: number;
      align?: string;
      onPress?: () => void;
      testID?: string;
    }) =>
      ReactModule.createElement(
        Text,
        {
          testID: testID || 'account-pill',
          accessibilityHint: `${variant}:${maxWidth}:${align}:${Boolean(
            onPress,
          )}`,
        },
        account ? `${account.type}:${account.address}` : 'no-account',
      ),
  };
});

const ADDRESS = '0x00000000000000000000000000000000000000aa';

const makeAccount = (
  type: string,
  address = ADDRESS,
): KeyringAccountWithAlias =>
  ({ type, brandName: type, address } as KeyringAccountWithAlias);

const mockedUseAccounts = useAccounts as unknown as jest.Mock;

function renderHeader(
  props: React.ComponentProps<typeof HistoryDetailHeader>,
  accounts: KeyringAccountWithAlias[],
) {
  mockedUseAccounts.mockReturnValue({ accounts, fetchAccounts: jest.fn() });
  return render(<HistoryDetailHeader {...props} />);
}

describe('HistoryDetailHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prefers the route account when two account types share the address and renders static right pill', () => {
    const watchOnly = makeAccount('WatchAddressKeyring');
    const local = makeAccount('HDKeyring');

    renderHeader(
      { title: 'Approved', account: local as any, address: ADDRESS },
      [watchOnly, local],
    );

    expect(mockedUseAccounts).toHaveBeenCalledWith({ disableAutoFetch: true });
    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.getByTestId('history-detail-back')).toBeTruthy();

    // 校验静态只读胶囊（不可点击）及 Duo 外屏安全边距
    const pill = screen.getByTestId('history-detail-header-account');
    expect(pill).toHaveTextContent(`HDKeyring:${ADDRESS}`);
    expect(pill.props.accessibilityHint).toBe('static:140:flex-end:false');
    expect(
      StyleSheet.flatten(
        screen.getByTestId('history-detail-header-row').props.style,
      ),
    ).toMatchObject({
      paddingLeft: 16,
      paddingRight: 100,
    });
  });

  it('shows a watch-only account that is not part of the "my accounts" filter', () => {
    const watchOnly = makeAccount('WatchAddressKeyring');

    // `useAccounts` 返回全量账户，详情头不得过滤掉观察地址
    renderHeader(
      { title: 'Approved', account: watchOnly as any, address: ADDRESS },
      [watchOnly],
    );

    expect(
      screen.getByTestId('history-detail-header-account'),
    ).toHaveTextContent(`WatchAddressKeyring:${ADDRESS}`);
  });

  it('falls back to the keyring type carried by the history item', () => {
    const hd = makeAccount('HDKeyring');
    const simple = makeAccount('SimpleKeyring');

    renderHeader(
      { title: 'Approved', address: ADDRESS, keyringType: 'SimpleKeyring' },
      [hd, simple],
    );

    expect(
      screen.getByTestId('history-detail-header-account'),
    ).toHaveTextContent(`SimpleKeyring:${ADDRESS}`);
  });

  it('renders no account pill when nothing matches and falls back to default title', () => {
    renderHeader({ address: '0xdead' }, []);

    expect(
      screen.getByText('page.transactions.itemTitle.Default'),
    ).toBeTruthy();
    expect(screen.queryByTestId('history-detail-header-account')).toBeNull();
  });
});
