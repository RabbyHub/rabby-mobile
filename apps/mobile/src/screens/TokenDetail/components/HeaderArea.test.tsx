import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContext } from '@react-navigation/native';
import { TokenDetailHeader, TokenDetailHeaderArea } from './HeaderArea';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import type { ITokenItem } from '@/store/tokens';
import type { KeyringAccountWithAlias } from '@/hooks/account';
jest.mock('@/assets2024/singleHome/copy-cc.svg', () => () => null);
jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));

// Isolate the navigation boundary, including its missing-provider contract.
jest.mock('@react-navigation/native', () => {
  const ReactModule = require('react');
  const NavigationContext = ReactModule.createContext(undefined);
  return {
    NavigationContext,
    useFocusEffect: (effect: () => void) => {
      if (!ReactModule.useContext(NavigationContext)) {
        throw new Error("Couldn't find a navigation object");
      }
      ReactModule.useEffect(effect, [effect]);
    },
  };
});
// The header row renders a back control from the app-wide navigation module,
// which pulls native-only modules (RNVersionCheck, navigation container ref).
// This suite only covers the token row and the copy-confirm blur contract, so
// stub that module the same way the other header suites do.
jest.mock('@/hooks/navigation', () => ({
  HeaderBackButton: () => null,
}));
const mockToggleSceneVisible = jest.fn();
const mockPreFetchData = jest.fn();
const mockSwitchSceneCurrentAccount = jest.fn();
const mockUseAccountSceneVisible = jest.fn();
const mockUseSceneAccountInfo = jest.fn();
const mockRightMore = jest.fn((_props: any) => {
  const { View } = require('react-native');
  return <View testID="token-detail-header-more" />;
});
const mockAccountHeaderPill = jest.fn((props: any) => {
  const { TouchableOpacity, Text } = require('react-native');
  return (
    <TouchableOpacity
      testID={props.testID}
      disabled={props.disabled}
      onPress={props.onPress}>
      <Text>{props.account?.address || 'no-account'}</Text>
    </TouchableOpacity>
  );
});
let mockColumnInset = { left: 0, right: 0 };
let mockHeaderTop = 44;
let mockIsRemoved = false;
let mockChainInfo: { nativeTokenAddress?: string; isTestnet?: boolean } = {
  nativeTokenAddress: 'eth',
  isTestnet: false,
};
let mockSceneState: {
  isSceneUsingAllAccounts: boolean;
  sceneCurrentAccount: KeyringAccountWithAlias | null;
  finalSceneCurrentAccount: KeyringAccountWithAlias | null;
  sceneCurrentAccountDepKey?: string;
} = {
  isSceneUsingAllAccounts: false,
  sceneCurrentAccount: null,
  finalSceneCurrentAccount: null,
};
let mockSceneVisible = false;

// The header-right menu pulls in animated primitives that this RN preset does
// not transform; the suite captures its props to verify default vs compact mode.
jest.mock('./RightMore', () => ({
  RightMore: (props: any) => mockRightMore(props),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {},
    colors2024: new Proxy({}, { get: (_t, key) => String(key) }),
  }),
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useCustomHeaderTop: () => mockHeaderTop,
}));
jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => mockColumnInset,
}));
jest.mock('@/hooks/useRemovedTokens', () => ({
  useRemovedTokens: (selector: (state: any) => unknown) =>
    selector({ isTokenRemoved: () => mockIsRemoved }),
}));
jest.mock('@/screens/Home/hooks/refresh', () => ({
  useTriggerTagAssets: () => ({
    tokenRefresh: jest.fn(),
    singleTokenRefresh: jest.fn(),
  }),
}));
jest.mock('@/components/AccountSwitcher/AccountHeaderPill', () => ({
  AccountHeaderPill: (props: any) => mockAccountHeaderPill(props),
}));
jest.mock('@/components/AccountSwitcher/hooks', () => ({
  useAccountSceneVisible: (...args: unknown[]) => {
    mockUseAccountSceneVisible(...args);
    return {
      isVisible: mockSceneVisible,
      toggleSceneVisible: mockToggleSceneVisible,
    };
  },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  isSameAccount: (a: any, b: any) =>
    !!a &&
    !!b &&
    a.address?.toLowerCase() === b.address?.toLowerCase() &&
    a.brandName === b.brandName &&
    a.type === b.type,
  switchSceneCurrentAccount: (...args: unknown[]) =>
    mockSwitchSceneCurrentAccount(...args),
  usePreFetchBeforeEnterScene: () => ({
    preFetchData: mockPreFetchData,
  }),
  useSceneAccountInfo: (...args: unknown[]) => {
    mockUseSceneAccountInfo(...args);
    return mockSceneState;
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/components', () => ({ AssetAvatar: () => null }));
jest.mock('@/components/CustomTouchableOpacity', () => ({
  CustomTouchableOpacity: require('react-native').TouchableOpacity,
}));
jest.mock('@/utils/token', () => ({ getTokenSymbol: () => 'TEST' }));
jest.mock('@/screens/Search/useAssets', () => ({
  useAssetsRefreshing: () => ({ refreshing: false }),
}));
jest.mock('@/components2024/RotateLoadingCircle', () => () => null);
jest.mock('@/components/AddressViewer/CopyAddress', () => ({
  toastCopyAddressSuccess: jest.fn(),
}));
jest.mock('@/utils/chain', () => ({
  findChain: () => mockChainInfo,
}));
jest.mock('@/utils/lpToken', () => ({ isLpToken: () => false }));
jest.mock('@/screens/Home/components/LpTokenIcon', () => () => null);
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/utils/address', () => ({
  ellipsisAddress: () => 'contract-address',
}));
jest.mock('@/components/Modal/TrackedModal', () => ({
  TrackedModal: () => null,
}));
jest.mock('@/components2024/Button', () => ({ Button: () => null }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const token = {
  id: '0x0000000000000000000000000000000000000001',
  chain: 'eth',
} as ITokenItem;

it('renders the account-picker token row without any NavigationContainer', () => {
  render(<TokenDetailHeaderArea token={token} disableRefresh />);
  expect(screen.getByText('TEST')).toBeVisible();
});

it('still dismisses the contract copy confirmation when its screen blurs', () => {
  let onBlur: () => void = () => undefined;
  const unsubscribe = jest.fn();
  const navigation = {
    addListener: jest.fn((event: string, callback: () => void) => {
      expect(event).toBe('blur');
      onBlur = callback;
      return unsubscribe;
    }),
  } as unknown as React.ContextType<typeof NavigationContext>;
  const view = render(
    <NavigationContext.Provider value={navigation}>
      <TokenDetailHeaderArea token={token} showCopyIcon />
    </NavigationContext.Provider>,
  );
  fireEvent.press(screen.getByText('contract-address'));
  expect(screen.UNSAFE_getByType(TrackedModal).props.visible).toBe(true);
  act(() => onBlur());
  expect(screen.UNSAFE_getByType(TrackedModal).props.visible).toBe(false);
  view.unmount();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});

describe('TokenDetailHeader account switcher integration', () => {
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

  beforeEach(() => {
    jest.clearAllMocks();
    mockColumnInset = { left: 0, right: 0 };
    mockHeaderTop = 44;
    mockIsRemoved = false;
    mockChainInfo = { nativeTokenAddress: 'eth', isTestnet: false };
    mockSceneVisible = false;
    mockSceneState = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountA,
      finalSceneCurrentAccount: accountA,
    };
  });

  const renderHeader = (
    element: React.ReactElement,
    navigation = {
      addListener: jest.fn(() => jest.fn()),
    } as unknown as React.ContextType<typeof NavigationContext>,
  ) =>
    render(
      <NavigationContext.Provider value={navigation}>
        {element}
      </NavigationContext.Provider>,
    );

  it('omits the account switcher and scene subscriptions by default for TokenMarketInfo', () => {
    renderHeader(<TokenDetailHeader token={token} />);

    expect(screen.queryByTestId('token-detail-header-account')).toBeNull();
    expect(mockUseSceneAccountInfo).not.toHaveBeenCalled();
    expect(mockUseAccountSceneVisible).not.toHaveBeenCalled();
    expect(mockRightMore).toHaveBeenCalledTimes(1);
    expect(mockRightMore.mock.calls[0]?.[0]?.compact).toBeUndefined();
  });

  it('renders compact RightMore before compact AccountHeaderPill and respects Duo columnInset', () => {
    mockColumnInset = { left: 12, right: 16 };
    renderHeader(
      <TokenDetailHeader
        token={token}
        account={accountA}
        showAccountSwitcher
      />,
    );

    const pill = screen.getByTestId('token-detail-header-account');
    expect(pill).toBeTruthy();
    const rightGroup = screen.getByTestId('token-detail-header-right-group');
    const childTestIds = rightGroup.findAll(
      node =>
        typeof node.type === 'string' &&
        (node.props.testID === 'token-detail-header-more' ||
          node.props.testID === 'token-detail-header-account'),
    );
    expect(childTestIds.map(node => node.props.testID)).toEqual([
      'token-detail-header-more',
      'token-detail-header-account',
    ]);
    expect(mockAccountHeaderPill).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'compact',
        account: accountA,
        isOpen: false,
        disabled: false,
      }),
    );
    expect(mockRightMore).toHaveBeenCalledWith(
      expect.objectContaining({
        token,
        compact: true,
      }),
    );
    expect(screen.getByTestId('token-detail-header-row').props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          paddingLeft: 26,
          paddingRight: 30,
        }),
      ]),
    );
  });

  it('shows route account on frame 1 without stale flash and follows later scene switches', () => {
    const navigation = {
      addListener: jest.fn(() => jest.fn()),
    } as unknown as React.ContextType<typeof NavigationContext>;
    const view = renderHeader(
      <TokenDetailHeader
        token={token}
        account={accountB}
        showAccountSwitcher
      />,
      navigation,
    );

    expect(screen.getByText(accountB.address)).toBeTruthy();
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountB,
      { maybeReEntrant: true },
    );

    // 模拟 store 完成同步后再由用户切换到账户 C
    mockSceneState = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
    };
    view.rerender(
      <NavigationContext.Provider value={navigation}>
        <TokenDetailHeader
          token={token}
          account={accountB}
          showAccountSwitcher
        />
      </NavigationContext.Provider>,
    );
    mockSceneState = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
    };
    view.rerender(
      <NavigationContext.Provider value={navigation}>
        <TokenDetailHeader
          token={token}
          account={accountB}
          showAccountSwitcher
        />
      </NavigationContext.Provider>,
    );

    expect(screen.getByText(accountC.address)).toBeTruthy();
    // 页内切换后不能被初始路由账户 B 覆盖回去
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
  });

  it('toggles TokenDetail switcher visibility and prefetches on open only', () => {
    const navigation = {
      addListener: jest.fn(() => jest.fn()),
    } as unknown as React.ContextType<typeof NavigationContext>;
    const view = renderHeader(
      <TokenDetailHeader
        token={token}
        account={accountA}
        showAccountSwitcher
      />,
      navigation,
    );

    fireEvent.press(screen.getByTestId('token-detail-header-account'));
    expect(mockToggleSceneVisible).toHaveBeenCalledWith('TokenDetail', true);
    expect(mockPreFetchData).toHaveBeenCalledTimes(1);

    mockSceneVisible = true;
    view.rerender(
      <NavigationContext.Provider value={navigation}>
        <TokenDetailHeader
          token={token}
          account={accountA}
          showAccountSwitcher
        />
      </NavigationContext.Provider>,
    );
    fireEvent.press(screen.getByTestId('token-detail-header-account'));
    expect(mockToggleSceneVisible).toHaveBeenLastCalledWith(
      'TokenDetail',
      false,
    );
    expect(mockPreFetchData).toHaveBeenCalledTimes(1);
  });

  it('disables switching and hides RightMore for custom testnet tokens', () => {
    renderHeader(
      <TokenDetailHeader
        token={token}
        account={accountA}
        isCustomTestnetToken
        showAccountSwitcher
      />,
    );

    const pill = screen.getByTestId('token-detail-header-account');
    expect(pill.props.accessibilityState?.disabled ?? pill.props.disabled).toBe(
      true,
    );
    expect(mockRightMore).not.toHaveBeenCalled();

    fireEvent.press(pill);
    expect(mockToggleSceneVisible).not.toHaveBeenCalled();
    expect(mockPreFetchData).not.toHaveBeenCalled();
  });
});
