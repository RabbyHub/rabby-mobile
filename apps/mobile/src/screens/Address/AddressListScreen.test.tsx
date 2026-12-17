import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

import { globalSheetModalEvents } from '@/components2024/GlobalBottomSheetModal/event';
import {
  EVENT_NAMES,
  MODAL_NAMES,
} from '@/components2024/GlobalBottomSheetModal/types';
import { RootNames } from '@/constant/layout';
import { perfEvents } from '@/core/utils/perf';

import { AddressListScreen } from './AddressListScreen';
import { AddressListHeader } from './components/AddressListHeader';

const mockNavBack = jest.fn();
let mockHasGlass = false;
const mockGoBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockNavigateDeprecated = jest.fn();
const mockNaviPush = jest.fn();
const mockRedirectToAddAddressEntry = jest.fn();
const mockSetHomeActiveAll = jest.fn();
const mockSetHomeActiveSingle = jest.fn();
const mockCreateModal = jest.fn();
const mockRemoveModal = jest.fn();
const mockNavigateToSingleHome = jest.fn();
const mockEnsurePinnedAddressesHydrated = jest.fn(() => Promise.resolve([]));
const mockHydrateCachedBalancesForAccounts = jest.fn(() =>
  Promise.resolve(undefined),
);
const mockBatchGetTotalBalance = jest.fn(() => Promise.resolve(undefined));
const mockHydrateAddress24hBalanceFromCache = jest.fn(
  (_address: string) => null as { data?: unknown; isExpired?: boolean } | null,
);
const mockRefreshAddress24hBalance = jest.fn(() => Promise.resolve(undefined));

const ACCOUNT_A = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_TYPE.HdKeyring,
  brandName: KEYRING_CLASS.MNEMONIC,
  aliasName: 'Wallet A',
  balance: 1200,
  evmBalance: 1200,
};
const ACCOUNT_B = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_TYPE.SimpleKeyring,
  brandName: KEYRING_CLASS.PRIVATE_KEY,
  aliasName: 'Wallet B',
  balance: 300,
  evmBalance: 300,
};
const WATCH_ACCOUNT = {
  address: '0x3333333333333333333333333333333333333333',
  type: KEYRING_TYPE.WatchAddressKeyring,
  brandName: KEYRING_CLASS.WATCH,
  aliasName: 'Watch C',
  balance: 9999,
  evmBalance: 9999,
};

let mockEffectiveHome: {
  mode: 'all' | 'single';
  singleAccount: typeof ACCOUNT_A | typeof WATCH_ACCOUNT | null;
  canUseAllMode: boolean;
  isUsingAllMode: boolean;
} = {
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
};

let mockAccountInfo = {
  myTop10Accounts: [ACCOUNT_A, ACCOUNT_B],
  myTop10Records: new Set([
    ACCOUNT_A.address.toLowerCase(),
    ACCOUNT_B.address.toLowerCase(),
  ]),
  notMatteredAccounts: [WATCH_ACCOUNT],
  rawAllAccounts: [ACCOUNT_A, ACCOUNT_B, WATCH_ACCOUNT],
};

let mockHasFetchedAccounts = true;
let mockIsFocused = true;
let mockIsLight = true;

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockIsFocused,
}));

jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (
    store: { getState: () => any },
    selector: (state: any) => any,
  ) => selector(store.getState()),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 16, left: 0, right: 0 }),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: any) => any }) => {
    const colors2024 = new Proxy({}, { get: (_target, prop) => String(prop) });
    const ctx = { colors2024, isLight: mockIsLight };
    return {
      ...ctx,
      styles: getStyle(ctx),
    };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({
    canGoBack: mockCanGoBack,
    goBack: mockGoBack,
    navigateDeprecated: mockNavigateDeprecated,
  }),
}));

jest.mock('@/hooks/useAppLayout', () => ({
  useCustomHeaderTop: () => 44,
}));

jest.mock('@/components/SafeWindowFrame/backdrop', () => ({
  useSystemColumnInset: () => ({ left: 0, right: 0 }),
}));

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
      <View testID="wallets-back-glass-surface" {...props}>
        {children}
      </View>
    );
  },
}));

jest.mock('@/assets/icons/header/back-cc.svg', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    const { View } = require('react-native');
    return <View testID="wallets-back-icon" {...props} />;
  },
}));

jest.mock('@/components/CustomTouchableOpacity', () => ({
  CustomTouchableOpacity: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => {
    const { TouchableOpacity } = require('react-native');
    return <TouchableOpacity {...props}>{children}</TouchableOpacity>;
  },
}));

jest.mock('@/components/NavigationHeaderBack', () => ({
  HeaderBackButton: ({ testID }: { testID?: string }) => {
    const { View } = require('react-native');
    return <View testID={testID || 'legacy-header-back'} />;
  },
  navBack: (...args: unknown[]) => mockNavBack(...args),
}));

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return ({
    children,
    overwriteStyle,
  }: {
    children: React.ReactNode;
    overwriteStyle?: unknown;
  }) =>
    ReactModule.createElement(
      View,
      { testID: 'wallets-screen-container', style: overwriteStyle },
      children,
    );
});

jest.mock('@/assets2024/icons/common/right-cc.svg', () => () => null);
jest.mock('@/components/AccountSwitcher/icons/correct-cc.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: Record<string, unknown>) =>
    ReactModule.createElement(View, props);
});

jest.mock('@/components/AccountSwitcher/StackedWalletAvatars', () => ({
  StackedWalletAvatars: (props: Record<string, unknown>) => {
    const ReactModule = require('react');
    const { View } = require('react-native');
    return ReactModule.createElement(View, {
      testID: 'stacked-wallet-avatars',
      ...props,
    });
  },
}));

jest.mock('./AddressListScreenButton', () => ({
  AddressListScreenButton: (props: { type: string; glass?: boolean }) => {
    const ReactModule = require('react');
    const { View } = require('react-native');
    return ReactModule.createElement(View, {
      testID: `address-list-add-btn-${props.type}`,
      glass: props.glass,
    });
  },
}));

jest.mock('./components/MultiAssets/RenderRow/AddressEntry', () => ({
  AddressEntry: ({
    data,
    onSelect,
    onManage,
    isSelected,
    disableNavigate,
    hiddenArrow,
  }: any) => {
    const ReactModule = require('react');
    const { TouchableOpacity, View, Text } = require('react-native');
    return ReactModule.createElement(
      View,
      {
        testID: `wallet-row-${data.address.toLowerCase()}`,
        accessibilityState: { selected: Boolean(isSelected) },
        disableNavigate,
        hiddenArrow,
      },
      ReactModule.createElement(
        TouchableOpacity,
        {
          testID: `wallet-select-${data.address.toLowerCase()}`,
          onPress: () => {
            onSelect?.();
            if (!disableNavigate) {
              mockNavigateToSingleHome(data);
            }
          },
        },
        ReactModule.createElement(Text, null, data.aliasName),
      ),
      onManage
        ? ReactModule.createElement(TouchableOpacity, {
            testID: `wallet-manage-${data.address.toLowerCase()}`,
            onPress: onManage,
          })
        : null,
    );
  },
}));

jest.mock('./components/MultiAssets/hooks', () => ({
  useHomeAssetAccountInfo: () => mockAccountInfo,
}));

jest.mock('@/store/account', () => ({
  __esModule: true,
  default: {
    getState: () => ({ hasFetchedAccounts: mockHasFetchedAccounts }),
    ensurePinnedAddressesHydrated: () => mockEnsurePinnedAddressesHydrated(),
    useStore: Object.assign(
      (selector: (state: { hasFetchedAccounts: boolean }) => unknown) =>
        selector({ hasFetchedAccounts: mockHasFetchedAccounts }),
      {
        getState: () => ({ hasFetchedAccounts: mockHasFetchedAccounts }),
      },
    ),
  },
}));

jest.mock('@/store/balance', () => ({
  __esModule: true,
  default: {
    useAddressesSnapshot: (addresses: string[]) =>
      addresses.map(address => ({ address, value: undefined })),
    hydrateCachedBalancesForAccounts: (...args: unknown[]) =>
      mockHydrateCachedBalancesForAccounts(...args),
    batchGetTotalBalance: (...args: unknown[]) =>
      mockBatchGetTotalBalance(...args),
  },
}));

jest.mock('@/store/balance24h', () => ({
  balance24hStore: {
    useAddresses24hBalanceSnapshots: (addresses: string[]) =>
      addresses.map(address => ({ address, value: undefined })),
    hydrateAddress24hBalanceFromCache: (address: string) =>
      mockHydrateAddress24hBalanceFromCache(address),
    refreshAddress24hBalance: (...args: unknown[]) =>
      mockRefreshAddress24hBalance(...args),
  },
}));

jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () => mockEffectiveHome,
  setHomeActiveAll: () => mockSetHomeActiveAll(),
  setHomeActiveSingle: (account: unknown) => mockSetHomeActiveSingle(account),
}));

jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: (params: unknown) =>
    mockCreateModal(params),
  removeGlobalBottomSheetModal2024: (...args: unknown[]) =>
    mockRemoveModal(...args),
}));

jest.mock('@/utils/navigation', () => ({
  naviPush: (...args: unknown[]) => mockNaviPush(...args),
  redirectToAddAddressEntry: (...args: unknown[]) =>
    mockRedirectToAddAddressEntry(...args),
}));

describe('AddressListScreen & AddressListHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasGlass = false;
    mockCanGoBack.mockReturnValue(true);
    mockHasFetchedAccounts = true;
    mockIsFocused = true;
    mockIsLight = true;
    mockEffectiveHome = {
      mode: 'all',
      singleAccount: null,
      canUseAllMode: true,
      isUsingAllMode: true,
    };
    mockAccountInfo = {
      myTop10Accounts: [ACCOUNT_A, ACCOUNT_B],
      myTop10Records: new Set([
        ACCOUNT_A.address.toLowerCase(),
        ACCOUNT_B.address.toLowerCase(),
      ]),
      notMatteredAccounts: [WATCH_ACCOUNT],
      rawAllAccounts: [ACCOUNT_A, ACCOUNT_B, WATCH_ACCOUNT],
    };
    mockCreateModal.mockReturnValue('more-wallets-modal-1');
  });

  it('renders only Add Wallet control without Settings icon in AddressListHeader', () => {
    render(<AddressListHeader />);

    expect(screen.queryByTestId('wallets-header-settings-button')).toBeNull();
    const addBtn = screen.getByTestId('address-list-add-btn-address');
    expect(addBtn).toBeTruthy();
    expect(addBtn.props.glass).toBe(true);
    expect(screen.queryByTestId('wallets-back-glass-surface')).toBeNull();
    expect(screen.getByTestId('wallets-header-back')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('wallets-header-row').props.style),
    ).toMatchObject({ height: 44 });
  });

  it('uses circular Liquid Glass back button in AddressListHeader only when hasGlass is true', () => {
    mockHasGlass = true;
    render(<AddressListHeader />);

    const glassSurface = screen.getByTestId('wallets-back-glass-surface');
    expect(StyleSheet.flatten(glassSurface.props.style)).toMatchObject({
      borderRadius: 22,
    });
    const backBtn = screen.getByTestId('wallets-header-back');
    expect(StyleSheet.flatten(backBtn.props.style)).toMatchObject({
      width: 44,
      height: 44,
    });
    expect(screen.getByTestId('wallets-back-icon').props).toMatchObject({
      width: 20,
      height: 20,
    });

    fireEvent.press(backBtn);
    expect(mockNavBack).toHaveBeenCalledTimes(1);
  });

  it('hides All Wallets when only one account exists', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: ACCOUNT_A,
      canUseAllMode: false,
      isUsingAllMode: false,
    };
    mockAccountInfo = {
      myTop10Accounts: [ACCOUNT_A],
      myTop10Records: new Set([ACCOUNT_A.address.toLowerCase()]),
      notMatteredAccounts: [],
      rawAllAccounts: [ACCOUNT_A],
    };

    render(<AddressListScreen />);

    expect(screen.queryByTestId('wallets-all-wallets-row')).toBeNull();
    expect(screen.queryByTestId('wallets-more-wallets-button')).toBeNull();
    expect(
      screen.getByTestId(`wallet-row-${ACCOUNT_A.address.toLowerCase()}`).props
        .accessibilityState.selected,
    ).toBe(true);
  });

  it('switches Home active address to All or Single without pushing legacy SingleAddressHome', () => {
    render(<AddressListScreen />);

    expect(mockEnsurePinnedAddressesHydrated).toHaveBeenCalledTimes(1);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('wallets-screen-container').props.style,
      ),
    ).toMatchObject({ paddingTop: 44 + 44 });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('wallets-flat-list').props.contentContainerStyle,
      ),
    ).toMatchObject({ paddingHorizontal: 16, paddingTop: 16 });
    expect(screen.getByTestId('wallets-all-wallets-row')).toBeTruthy();
    expect(screen.getByTestId('wallets-all-wallets-check')).toBeTruthy();
    const allRowStyle = StyleSheet.flatten(
      screen.getByTestId('wallets-all-wallets-row').props.style,
    );
    expect(allRowStyle.backgroundColor).toBe('neutral-bg-1');
    expect(allRowStyle.borderColor).toBe('neutral-bg-1');

    fireEvent.press(
      screen.getByTestId(`wallet-select-${ACCOUNT_B.address.toLowerCase()}`),
    );
    expect(mockSetHomeActiveSingle).toHaveBeenCalledWith(
      expect.objectContaining({ address: ACCOUNT_B.address }),
    );
    expect(mockNavigateToSingleHome).not.toHaveBeenCalled();
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('wallets-all-wallets-row'));
    expect(mockSetHomeActiveAll).toHaveBeenCalledTimes(1);
    expect(mockGoBack).toHaveBeenCalledTimes(2);
  });

  it('opens AddressDetail when pressing manage button without changing Home address', () => {
    render(<AddressListScreen />);

    fireEvent.press(
      screen.getByTestId(`wallet-manage-${ACCOUNT_A.address.toLowerCase()}`),
    );
    expect(mockNaviPush).toHaveBeenCalledWith(RootNames.StackAddress, {
      screen: RootNames.AddressDetail,
      params: {
        address: ACCOUNT_A.address,
        type: ACCOUNT_A.type,
        brandName: ACCOUNT_A.brandName,
      },
    });
    expect(mockSetHomeActiveSingle).not.toHaveBeenCalled();
  });

  it('opens NotMatterAddressDialog for More Wallets and selects Watch/Safe into Home single mode', () => {
    render(<AddressListScreen />);

    fireEvent.press(screen.getByTestId('wallets-more-wallets-button'));
    expect(mockCreateModal).toHaveBeenCalledTimes(1);
    const modalConfig = mockCreateModal.mock.calls[0][0];
    expect(modalConfig.name).toBe(MODAL_NAMES.NOT_MATTER_ADDRESS_DIALOG);
    expect(modalConfig.showBackArrow).toBe(false);

    // 重复点击在弹窗已打开时防重入
    fireEvent.press(screen.getByTestId('wallets-more-wallets-button'));
    expect(mockCreateModal).toHaveBeenCalledTimes(1);

    // 选中观察地址后关闭弹窗、切换首页单地址并返回首页
    act(() => {
      modalConfig.onSelectAccount(WATCH_ACCOUNT);
    });
    expect(mockRemoveModal).toHaveBeenCalledWith('more-wallets-modal-1', {
      duration: 0,
    });
    expect(mockSetHomeActiveSingle).toHaveBeenCalledWith(WATCH_ACCOUNT);
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('recovers More Wallets button after external modal clear and EVENT_NAMES.DISMISS events', () => {
    mockCreateModal
      .mockReturnValueOnce('NOT_MATTER_ADDRESS_DIALOG_1')
      .mockReturnValueOnce('NOT_MATTER_ADDRESS_DIALOG_2')
      .mockReturnValueOnce('NOT_MATTER_ADDRESS_DIALOG_3');
    render(<AddressListScreen />);

    fireEvent.press(screen.getByTestId('wallets-more-wallets-button'));
    expect(mockCreateModal).toHaveBeenCalledTimes(1);

    act(() => {
      perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
    });

    fireEvent.press(screen.getByTestId('wallets-more-wallets-button'));
    expect(mockCreateModal).toHaveBeenCalledTimes(2);

    act(() => {
      globalSheetModalEvents.emit(
        EVENT_NAMES.DISMISS,
        'NOT_MATTER_ADDRESS_DIALOG_2',
      );
    });

    fireEvent.press(screen.getByTestId('wallets-more-wallets-button'));
    expect(mockCreateModal).toHaveBeenCalledTimes(3);
  });

  it('hydrates Top-10 cached balances and refreshes stale 24h changes in Home single-address mode', () => {
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: ACCOUNT_A,
      canUseAllMode: true,
      isUsingAllMode: false,
    };
    mockHydrateAddress24hBalanceFromCache.mockImplementation(address =>
      address === ACCOUNT_A.address.toLowerCase()
        ? { data: { total_usd_value: 1000 }, isExpired: false }
        : null,
    );

    render(<AddressListScreen />);

    expect(mockHydrateCachedBalancesForAccounts).toHaveBeenCalledWith([
      ACCOUNT_A,
      ACCOUNT_B,
    ]);
    // 单地址冷启动进 Wallets 必须按 TTL 补拉当前余额，防止旧本地余额与新远程 24h 基线算出假涨跌
    expect(mockBatchGetTotalBalance).toHaveBeenCalledWith(
      [ACCOUNT_A.address.toLowerCase(), ACCOUNT_B.address.toLowerCase()],
      false,
      expect.objectContaining({
        requester: 'AddressListScreen',
        endpoint: 'openapi.getTotalBalanceV2',
      }),
    );
    expect(mockHydrateAddress24hBalanceFromCache).toHaveBeenCalledWith(
      ACCOUNT_A.address.toLowerCase(),
    );
    expect(mockHydrateAddress24hBalanceFromCache).toHaveBeenCalledWith(
      ACCOUNT_B.address.toLowerCase(),
    );
    // 仅对缓存缺失/过期的地址触发 24h 补拉，已有有效缓存的不重复发请求
    expect(mockRefreshAddress24hBalance).toHaveBeenCalledTimes(1);
    expect(mockRefreshAddress24hBalance).toHaveBeenCalledWith(
      ACCOUNT_B.address.toLowerCase(),
      false,
      expect.objectContaining({ requester: 'AddressListScreen' }),
      { cacheAlreadyHydrated: true },
    );
  });

  it('does not trigger Top-10 balance refreshes while leaving after selecting a single wallet and matches More Wallets avatar border to screen bg', () => {
    const view = render(<AddressListScreen />);
    const avatars = screen.getAllByTestId('stacked-wallet-avatars');
    // All Wallets 卡片内用卡片背景色，More Wallets 透明按钮内用页面底色
    expect(avatars[0].props.borderColor).toBe('neutral-bg-1');
    expect(avatars[1].props.borderColor).toBe('neutral-bg-0');

    jest.clearAllMocks();

    fireEvent.press(
      screen.getByTestId(`wallet-select-${ACCOUNT_B.address.toLowerCase()}`),
    );
    // 模拟退场动画尚未失焦时 homeActiveAddressStore 已切到单地址的重渲染
    mockEffectiveHome = {
      mode: 'single',
      singleAccount: ACCOUNT_B,
      canUseAllMode: true,
      isUsingAllMode: false,
    };
    view.rerender(<AddressListScreen />);

    expect(mockHydrateCachedBalancesForAccounts).not.toHaveBeenCalled();
    expect(mockBatchGetTotalBalance).not.toHaveBeenCalled();
    expect(mockRefreshAddress24hBalance).not.toHaveBeenCalled();
  });

  it('redirects to add-address entry only when focused, accounts have been fetched, and become empty', () => {
    mockHasFetchedAccounts = false;
    mockIsFocused = true;
    mockAccountInfo = {
      myTop10Accounts: [],
      myTop10Records: new Set(),
      notMatteredAccounts: [],
      rawAllAccounts: [],
    };
    const view = render(<AddressListScreen />);
    expect(mockRedirectToAddAddressEntry).not.toHaveBeenCalled();

    // 页面未聚焦（例如停留在 AddressDetail 删除最后钱包）时不抢跳
    mockHasFetchedAccounts = true;
    mockIsFocused = false;
    view.rerender(<AddressListScreen />);
    expect(mockRedirectToAddAddressEntry).not.toHaveBeenCalled();

    mockIsFocused = true;
    mockAccountInfo = {
      ...mockAccountInfo,
      rawAllAccounts: [ACCOUNT_A],
    };
    view.rerender(<AddressListScreen />);
    expect(mockRedirectToAddAddressEntry).not.toHaveBeenCalled();

    mockAccountInfo = {
      ...mockAccountInfo,
      rawAllAccounts: [],
    };
    view.rerender(<AddressListScreen />);
    expect(mockRedirectToAddAddressEntry).toHaveBeenCalledWith({
      action: 'resetTo',
    });
  });

  it('uses neutral-bg-5 border on All Wallets card in dark mode', () => {
    mockIsLight = false;
    render(<AddressListScreen />);

    const allRowStyle = StyleSheet.flatten(
      screen.getByTestId('wallets-all-wallets-row').props.style,
    );
    expect(allRowStyle).toMatchObject({
      backgroundColor: 'neutral-bg-2',
      borderWidth: 1,
      borderColor: 'neutral-bg-5',
    });
  });
});
