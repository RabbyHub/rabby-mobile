import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import { RootNames } from '@/constant/layout';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { resetTokenDetailInfoStoreForTests } from '@/store/tokenDetail';
import type { ITokenItem } from '@/store/tokens';
import { TokenDetailScreen } from './index';

const mockNavigateDeprecated = jest.fn();
const mockSetIsFromBack = jest.fn();
const mockGetToken = jest.fn();
const mockGetCustomTestnetToken = jest.fn();
const mockPatchSingleToken = jest.fn();
const mockSwitchSceneCurrentAccount = jest.fn();
const mockBalanceOverview = jest.fn((props: any) => {
  const { Text, View } = require('react-native');
  return (
    <View testID="balance-overview">
      <Text testID="balance-status">{props.status}</Text>
      <Text testID="balance-amount">{String(props.amount)}</Text>
    </View>
  );
});
const mockHistoryList = jest.fn((props: any) => {
  const { Text, View } = require('react-native');
  const header =
    typeof props.ListHeaderComponent === 'function'
      ? props.ListHeaderComponent()
      : props.ListHeaderComponent;
  return (
    <View testID="token-history-list">
      {header}
      <Text testID="history-account">
        {props.finalAccount?.address || 'none'}
      </Text>
      {props.overWritePlaceholder ? (
        <Text testID="history-placeholder">{props.overWritePlaceholder}</Text>
      ) : null}
    </View>
  );
});
const mockBottomBtns = jest.fn((props: any) => {
  const { Text, View } = require('react-native');
  return (
    <View testID="token-bottom-btns">
      <Text testID="bottom-account">
        {props.finalAccount?.address || 'none'}
      </Text>
      <Text testID="bottom-removed">{String(!!props.isRemoved)}</Text>
      <Text testID="bottom-disable-swap-bridge">
        {String(!!props.disableSwapBridge)}
      </Text>
    </View>
  );
});
const mockAccountSwitcherModal = jest.fn((_props: any) => {
  const { View } = require('react-native');
  return <View testID="account-switcher-modal" />;
});

let mockRouteParams: Record<string, any> = {};
let mockIsRemoved = false;
let mockIsFocused = true;
let mockSceneInfo: {
  isSceneUsingAllAccounts: boolean;
  sceneCurrentAccount: KeyringAccountWithAlias | null;
  finalSceneCurrentAccount: KeyringAccountWithAlias | null;
  sceneCurrentAccountDepKey: string;
} = {
  isSceneUsingAllAccounts: false,
  sceneCurrentAccount: null,
  finalSceneCurrentAccount: null,
  sceneCurrentAccountDepKey: '',
};

jest.mock('@react-navigation/native', () => {
  const ReactModule = require('react');
  return {
    useRoute: () => ({ params: mockRouteParams }),
    useIsFocused: () => mockIsFocused,
    useFocusEffect: (effect: () => void | (() => void)) => {
      ReactModule.useEffect(effect, [effect]);
    },
  };
});
jest.mock('ahooks', () => {
  const ReactModule = require('react');
  const actual = jest.requireActual('ahooks');
  return {
    ...actual,
    useDebounceFn: (fn: (...args: any[]) => any) => {
      const fnRef = ReactModule.useRef(fn);
      fnRef.current = fn;
      return ReactModule.useMemo(
        () => ({
          run: (...args: any[]) => fnRef.current(...args),
          cancel: jest.fn(),
        }),
        [],
      );
    },
  };
});
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('jotai', () => ({
  ...jest.requireActual('jotai'),
  useSetAtom: () => mockSetIsFromBack,
}));
jest.mock('../Swap/hooks/atom', () => ({
  isFromBackAtom: {},
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {},
    colors2024: new Proxy({}, { get: (_t, key) => String(key) }),
    isLight: true,
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => {
  const { View } = require('react-native');
  return ({ children }: { children?: React.ReactNode }) => (
    <View testID="normal-screen-container">{children}</View>
  );
});
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/core/apis', () => ({
  apiCustomTestnet: {
    getCustomTestnetToken: (...args: unknown[]) =>
      mockGetCustomTestnetToken(...args),
  },
}));
jest.mock('@/core/apis/customTestnet', () => ({
  apiCustomTestnet: {
    getCustomTestnetToken: (...args: unknown[]) =>
      mockGetCustomTestnetToken(...args),
  },
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getToken: (...args: unknown[]) => mockGetToken(...args),
  },
}));
jest.mock('@/databases/sync/token', () => ({
  patchSingleToken: (...args: unknown[]) => mockPatchSingleToken(...args),
}));
jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: (...args: unknown[]) => mockNavigateDeprecated(...args),
}));
jest.mock('@/utils/number', () => ({
  formatPrice: (price: number) => `$${price}`,
}));
jest.mock('@/utils/chain', () => ({
  findChainByServerID: (chain: string) => ({ id: 999, serverId: chain }),
}));
jest.mock('@/utils/token', () => ({
  customTestnetTokenToTokenItem: (res: any) => res,
}));
jest.mock('@/utils/tokenSecurityFlags', () => ({
  mergeTokenSecurityFields: () => ({}),
}));
jest.mock('@/hooks/useRemovedTokens', () => ({
  useRemovedTokens: (selector: (state: any) => unknown) =>
    selector({ isTokenRemoved: () => mockIsRemoved }),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  ScreenSceneAccountProvider: ({ children }: { children?: React.ReactNode }) =>
    children,
  isSameAccount: (a: any, b: any) =>
    !!a &&
    !!b &&
    a.address?.toLowerCase() === b.address?.toLowerCase() &&
    a.brandName === b.brandName &&
    a.type === b.type,
  switchSceneCurrentAccount: (...args: unknown[]) =>
    mockSwitchSceneCurrentAccount(...args),
  useSceneAccountInfo: () => mockSceneInfo,
}));
jest.mock('@/components/AccountSwitcher/Modal', () => ({
  AccountSwitcherModal: (props: any) => mockAccountSwitcherModal(props),
}));
jest.mock('./components/BalanceOverview', () => ({
  __esModule: true,
  default: (props: any) => mockBalanceOverview(props),
}));
jest.mock('./components/HistoryList', () => ({
  TokenDetailHistoryList: (props: any) => mockHistoryList(props),
}));
jest.mock('./components/BottomBtns', () => ({
  TokenDetailBottomBtns: (props: any) => mockBottomBtns(props),
}));
jest.mock('./components/RemovedToken', () => ({
  RemovedTokenNotice: () => {
    const { Text } = require('react-native');
    return <Text testID="removed-token-notice">removed</Text>;
  },
}));
jest.mock('./components/IconRightCC', () => ({
  IconRightCC: () => null,
}));
jest.mock('@/assets2024/icons/copyTrading/IconRightCC.svg', () => () => null);

const accountA = {
  address: '0x00000000000000000000000000000000000000aa',
  brandName: 'HD',
  type: 'HD Key Tree',
  aliasName: 'Wallet A',
} as KeyringAccountWithAlias;

const accountB = {
  address: '0x00000000000000000000000000000000000000bb',
  brandName: 'HD',
  type: 'HD Key Tree',
  aliasName: 'Wallet B',
} as KeyringAccountWithAlias;

const accountC = {
  address: '0x00000000000000000000000000000000000000cc',
  brandName: 'HD',
  type: 'HD Key Tree',
  aliasName: 'Wallet C',
} as KeyringAccountWithAlias;

const baseToken = {
  id: 'eth',
  chain: 'eth',
  symbol: 'ETH',
  amount: 12.5,
  price: 2000,
  price_24h_change: 0.05,
  usd_value: 25000,
} as ITokenItem;

describe('TokenDetailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetTokenDetailInfoStoreForTests();
    mockIsRemoved = false;
    mockIsFocused = true;
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountA,
      finalSceneCurrentAccount: accountA,
      sceneCurrentAccountDepKey: 'a',
    };
    mockRouteParams = {
      token: baseToken,
      account: accountB,
      isCustomTestnetToken: false,
      needUseCacheToken: false,
    };
    mockGetToken.mockResolvedValue({
      amount: 12.5,
      price: 2000,
      price_24h_change: 0.05,
      usd_value: 25000,
    });
    mockGetCustomTestnetToken.mockResolvedValue({
      amount: 4,
      price: 0,
    });
  });

  it('removes the in-page wallet card and switcher, syncs initial route account, and keeps AccountSwitcherModal wired', async () => {
    render(<TokenDetailScreen />);

    expect(screen.queryByText('page.tokenDetail.wallet')).toBeNull();
    expect(screen.getByTestId('account-switcher-modal')).toBeTruthy();
    expect(mockAccountSwitcherModal).toHaveBeenCalledWith(
      expect.objectContaining({
        token: baseToken,
        forScene: 'TokenDetail',
        inScreen: true,
      }),
    );

    // 首帧不闪旧场景账户 A，直接消费路由账户 B 并同步一次
    expect(screen.getByTestId('history-account').props.children).toBe(
      accountB.address,
    );
    expect(screen.getByTestId('bottom-account').props.children).toBe(
      accountB.address,
    );
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountB,
      { maybeReEntrant: true },
    );

    await waitFor(() => {
      expect(mockGetToken).toHaveBeenCalledWith(
        accountB.address,
        baseToken.chain,
        baseToken.id,
      );
    });
  });

  it('shows loading instead of stale cached balance when switching accounts and updates history, actions, and market navigation', async () => {
    const accountCResolvers: Array<(value: any) => void> = [];
    mockGetToken.mockImplementation((address: string) => {
      if (address.toLowerCase() === accountC.address.toLowerCase()) {
        return new Promise(resolve => {
          accountCResolvers.push(resolve);
        });
      }
      return Promise.resolve({
        amount: 12.5,
        price: 2000,
        price_24h_change: 0.05,
        usd_value: 25000,
      });
    });

    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
      sceneCurrentAccountDepKey: 'b',
    };

    const view = render(<TokenDetailScreen />);
    await waitFor(() => {
      expect(screen.getByTestId('balance-amount').props.children).toBe('12.5');
    });

    // 通过顶部切换器切换到账户 C
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
      sceneCurrentAccountDepKey: 'c',
    };
    view.rerender(<TokenDetailScreen />);

    // 请求未返回时不得把账户 B 的 12.5 当成账户 C 展示
    expect(screen.getByTestId('balance-status').props.children).toBe('loading');
    expect(screen.getByTestId('balance-amount').props.children).toBe('0');
    expect(screen.getByTestId('history-account').props.children).toBe(
      accountC.address,
    );
    expect(screen.getByTestId('bottom-account').props.children).toBe(
      accountC.address,
    );

    await waitFor(() => {
      expect(accountCResolvers.length).toBeGreaterThan(0);
    });

    await act(async () => {
      accountCResolvers.forEach(resolve =>
        resolve({
          amount: 3,
          price: 2100,
          price_24h_change: 0.1,
          usd_value: 6300,
        }),
      );
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId('balance-status').props.children).toBe('ready');
      expect(screen.getByTestId('balance-amount').props.children).toBe('3');
    });

    // 点击价格入口跳往 TokenMarketInfo 时携带最新账户 C 与最新余额
    fireEvent.press(screen.getByText('page.tokenDetail.price:'));
    expect(mockNavigateDeprecated).toHaveBeenCalledWith(
      RootNames.TokenMarketInfo,
      expect.objectContaining({
        account: accountC,
        token: expect.objectContaining({ amount: 3, price: 2100 }),
      }),
    );
  });

  it('shows unavailable when fetching the switched account balance fails', async () => {
    mockGetToken.mockImplementation((address: string) => {
      if (address.toLowerCase() === accountC.address.toLowerCase()) {
        return Promise.reject(new Error('network error'));
      }
      return Promise.resolve({
        amount: 12.5,
        price: 2000,
        price_24h_change: 0.05,
        usd_value: 25000,
      });
    });

    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
      sceneCurrentAccountDepKey: 'b',
    };

    const view = render(<TokenDetailScreen />);
    await waitFor(() => {
      expect(screen.getByTestId('balance-amount').props.children).toBe('12.5');
    });

    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
      sceneCurrentAccountDepKey: 'c',
    };
    view.rerender(<TokenDetailScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('balance-status').props.children).toBe(
        'unavailable',
      );
    });
  });

  it('handles custom testnet tokens and removed token notice states', async () => {
    mockRouteParams = {
      token: baseToken,
      account: accountB,
      isCustomTestnetToken: true,
      needUseCacheToken: false,
    };
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
      sceneCurrentAccountDepKey: 'b',
    };

    const view = render(<TokenDetailScreen />);
    expect(screen.getByTestId('history-placeholder').props.children).toBe(
      'page.activities.signedTx.empty.testnetNoHistory',
    );
    expect(
      screen.getByTestId('bottom-disable-swap-bridge').props.children,
    ).toBe('true');
    expect(screen.queryByTestId('removed-token-notice')).toBeNull();

    await waitFor(() => {
      expect(mockGetCustomTestnetToken).toHaveBeenCalledWith({
        chainId: 999,
        address: accountB.address,
        tokenId: baseToken.id,
      });
    });

    mockRouteParams = {
      token: baseToken,
      account: accountB,
      isCustomTestnetToken: false,
      needUseCacheToken: false,
    };
    mockIsRemoved = true;
    view.rerender(<TokenDetailScreen />);

    expect(screen.getByTestId('removed-token-notice')).toBeTruthy();
    expect(screen.getByTestId('bottom-removed').props.children).toBe('true');
  });

  it('does not render the price trend background image or pass onReachTopStatusChange', async () => {
    const { ImageBackground } = require('react-native');
    const view = render(<TokenDetailScreen />);

    expect(view.UNSAFE_queryByType(ImageBackground)).toBeNull();
    expect(mockHistoryList).toHaveBeenCalledWith(
      expect.not.objectContaining({
        onReachTopStatusChange: expect.anything(),
      }),
    );

    await waitFor(() => {
      expect(mockGetToken).toHaveBeenCalled();
      expect(screen.getByTestId('balance-status').props.children).toBe('ready');
    });
  });

  it('unmounts AccountSwitcherModal and skips background token fetch while blurred', async () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
      sceneCurrentAccountDepKey: 'b',
    };

    const view = render(<TokenDetailScreen />);
    await waitFor(() => {
      expect(mockGetToken).toHaveBeenCalledWith(
        accountB.address,
        baseToken.chain,
        baseToken.id,
      );
    });
    expect(screen.getByTestId('account-switcher-modal')).toBeTruthy();

    mockIsFocused = false;
    view.rerender(<TokenDetailScreen />);
    expect(screen.queryByTestId('account-switcher-modal')).toBeNull();

    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
      sceneCurrentAccountDepKey: 'c',
    };
    view.rerender(<TokenDetailScreen />);

    expect(mockGetToken).not.toHaveBeenCalledWith(
      accountC.address,
      baseToken.chain,
      baseToken.id,
    );

    mockIsFocused = true;
    view.rerender(<TokenDetailScreen />);
    expect(screen.getByTestId('account-switcher-modal')).toBeTruthy();

    await waitFor(() => {
      expect(mockGetToken).toHaveBeenCalledWith(
        accountC.address,
        baseToken.chain,
        baseToken.id,
      );
    });
  });
});
