import React from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

let mockFlatListProps: any;
let mockBottomSheetProps: any;
let mockSearchBarProps: any;
const mockExchangeLogosRender = jest.fn();
const mockAddressItemRender = jest.fn();
const mockGetWalletIcon2024 = jest.fn((..._args: any[]) => 1);

jest.mock('@/store/account', () => {
  const { createStore } = require('zustand/vanilla');
  const {
    KEYRING_CLASS: KeyringClass,
  } = require('@rabby-wallet/keyring-utils');
  const useStore = createStore(() => ({
    accounts: [
      {
        address: '0x1111111111111111111111111111111111111111',
        brandName: KeyringClass.MNEMONIC,
        type: KeyringClass.MNEMONIC,
      },
      {
        address: '0x2222222222222222222222222222222222222222',
        brandName: KeyringClass.WATCH,
        type: KeyringClass.WATCH,
      },
    ],
  }));
  return {
    __esModule: true,
    default: { useStore },
  };
});

jest.mock('@/components2024/AddressItem/AddressItem', () => ({
  AddressItem: (props: any) => {
    mockAddressItemRender(props);
    return null;
  },
}));

jest.mock('@/utils/walletInfo2024', () => ({
  getWalletAvator2024: () => null,
  getWalletIcon2024: (...args: any[]) => mockGetWalletIcon2024(...args),
  showSubWalletIcon: () => false,
}));

jest.mock('@/hooks/theme', () => {
  const colors = new Proxy({}, { get: () => '#000000' });
  const cache = new WeakMap<object, any>();
  return {
    useTheme2024: (opts?: { getStyle?: any }) => {
      if (!opts?.getStyle) {
        return { isLight: true, colors2024: colors, classicalColors: colors };
      }
      let styles = cache.get(opts.getStyle);
      if (!styles) {
        styles = opts.getStyle.getStyles({
          colors,
          colors2024: colors,
          isLight: true,
        });
        cache.set(opts.getStyle, styles);
      }
      return {
        styles,
        isLight: true,
        colors2024: colors,
        classicalColors: colors,
      };
    },
  };
});

jest.mock('@/components/Typography', () => {
  const { Text, TextInput } = require('react-native');
  return { Text, TextInput };
});

jest.mock('@gorhom/bottom-sheet', () => {
  const ReactMock = require('react');
  const { View } = require('react-native');
  return {
    BottomSheetFlatList: (props: any) => {
      mockFlatListProps = props;
      return (
        <View>
          {(props.data || []).map((item: any, index: number) => (
            <ReactMock.Fragment key={props.keyExtractor(item, index)}>
              {props.renderItem({ item, index })}
            </ReactMock.Fragment>
          ))}
        </View>
      );
    },
  };
});

jest.mock('@/components/customized/BottomSheet', () => ({
  AppBottomSheetModal: (props: any) => {
    mockBottomSheetProps = props;
    return props.children;
  },
}));
jest.mock('@/components/customized/BottomSheetHandle', () => ({
  BottomSheetHandlableView: ({ children }: any) => children,
}));
jest.mock(
  '@/components/AutoLockView',
  () =>
    ({ children }: any) =>
      children,
);
jest.mock('@/components/patches/refreshAutoLockUI', () => ({
  RefreshAutoLockBottomSheetBackdrop: () => null,
}));
jest.mock('@/hooks/useSheetModal', () => ({
  useSheetModal: () => ({
    sheetModalRef: { current: null },
    toggleShowSheetModal: jest.fn(),
  }),
}));
jest.mock('@/core/dimensions', () => ({
  getDimensionsSnapshot: () => ({ height: 900, width: 400 }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: () => undefined,
  useIsFocused: () => true,
  useRoute: () => ({ name: 'SwapBridge' }),
}));
jest.mock('jotai', () => ({
  atom: (v: any) => v,
  useAtom: () => [false, jest.fn()],
}));
jest.mock('@/screens/Swap/hooks/atom', () => ({ isFromBackAtom: {} }));
jest.mock('@/hooks/useAppGesture', () => ({
  useHandleBackPressClosable: () => ({
    onHardwareBackHandler: () => undefined,
  }),
}));
jest.mock('@/hooks/useCexSupportList', () => ({
  useCexSupportList: () => ({
    list: [{ id: 'binance', logo_url: 'https://cex/binance.png' }],
  }),
}));
jest.mock('@/hooks/useChainList', () => ({
  useChainList: () => ({ mainnetList: [], testnetList: [] }),
  useFindChainInStore: () => null,
}));
jest.mock('@/hooks/account', () => ({
  useMyAccounts: () => ({ accounts: [] }),
}));
jest.mock('@/hooks/useTokenSettings', () => ({
  useIsUserTokenPinned: () => false,
}));
jest.mock('@/screens/Home/components/AssetRenderItems/ExchangeLogos', () => ({
  ExchangeLogos: (props: any) => {
    mockExchangeLogosRender(props);
    return null;
  },
}));
jest.mock('@/screens/Home/components/AssetRenderItems', () => ({
  ExternalTokenRow: () => null,
  formatPercentage: (v: number) => `${v}%`,
}));
jest.mock('@/components/AssetAvatar', () => ({ AssetAvatar: () => null }));
jest.mock('@/components/Token/TokenContextMenu', () => ({
  gotoTokenDetail: jest.fn(),
  TokenItemContextMenu: ({ children }: any) => children,
}));
jest.mock('@/components/Token/ChainFilterItem', () => ({
  __esModule: true,
  default: () => null,
  AccountFilterItem: () => null,
}));
jest.mock('@/components/Token/FavoriteFilterItem', () => () => null);
jest.mock('@/components2024/PillsSwitch/NetSwitchTabs', () => () => null);
jest.mock('@/components2024/SearchBar', () => ({
  NextSearchBar: (props: any) => {
    mockSearchBarProps = props;
    return null;
  },
}));
jest.mock('@/components2024/Favorite', () => ({ FavoriteTag: () => null }));
jest.mock('@/screens/Approvals/components/Layout', () => ({
  NotMatchedHolder: () => null,
}));
jest.mock('@/screens/Home/components/LpTokenSwitch', () => () => null);
jest.mock('@/screens/Home/components/LpTokenIcon', () => () => null);
jest.mock('@/screens/Send/components/CustomNetworkChainPreview', () => ({
  CustomNetworkChainPreview: () => null,
}));
jest.mock('@/screens/Send/components/InModalChainInfo', () => ({
  InnerModalChainInfo: () => null,
}));
jest.mock('@/assets2024/icons/common', () => ({
  RcIconWarningCircleCC: () => null,
}));
jest.mock('@/assets/icons/common/token-detail-info-cc.svg', () => () => null);
jest.mock('@/components2024/Toast', () => ({ toast: { info: jest.fn() } }));
jest.mock('@/utils/navigation', () => ({
  getLatestNavigationName: () => 'SwapBridge',
  navigateDeprecated: jest.fn(),
}));
jest.mock('@/utils/touch', () => ({ touchedFeedback: jest.fn() }));
jest.mock('@/utils/lpToken', () => ({ isLpToken: () => false }));
jest.mock('@/utils/chain', () => ({
  findChainByEnum: () => null,
  findChainByServerID: () => null,
  getTop3Chains: () => [],
}));
jest.mock('@/utils/account', () => ({
  findAccountByPriority: (arr: any[]) => arr[0],
  isWatchOrSafeAccount: () => false,
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  isSameAccount: (a: any, b: any) => a === b,
}));
jest.mock('@/store/tokens', () => {
  const { createStore } = require('zustand/vanilla');
  return {
    buildTokenEntityId: (t: any) => `${t.owner_addr}:${t.chain}:${t.id}`,
    getTokenSelectIndexRowKey: (r: any) => r.tokenId,
    tokenEntityResourceStore: {
      useStore: createStore(() => ({ valueMap: {} })),
    },
  };
});
jest.mock('./tokenSelectorRenderProbe', () => ({
  clearTokenSelectorRenderProbeActiveTokens: jest.fn(),
  setTokenSelectorRenderProbeActiveTokens: jest.fn(),
  useShouldShowTokenSelectorRenderProbe: () => false,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
jest.mock('@rneui/themed', () => ({ Skeleton: () => null }));

import accountStore from '@/store/account';
import { AccountInfoInTokenRow } from './AccountWidgets';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import {
  TokenSelectorSheetModal,
  useTokenSelectorModalVisible,
} from './TokenSelectorSheetModal';

describe('TokenSelector P0-2 row weight and fixed getItemLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFlatListProps = undefined;
  });

  it('renders AccountInfoInTokenRow directly without mounting AddressItem wrapper', () => {
    const view = render(
      <AccountInfoInTokenRow
        ownerAccount={{
          address: '0x1111111111111111111111111111111111111111',
          brandName: KEYRING_CLASS.MNEMONIC,
          type: KEYRING_CLASS.MNEMONIC,
          aliasName: 'Main Wallet',
        }}
      />,
    );

    expect(view.getByText('Main Wallet')).toBeTruthy();
    expect(mockAddressItemRender).not.toHaveBeenCalled();
  });

  it('does not rerender non-watch WalletIcon when accountStore updates, while updating watch icon when its own watch state changes', () => {
    render(
      <WalletIcon
        type={KEYRING_CLASS.MNEMONIC}
        address="0x1111111111111111111111111111111111111111"
        width={14}
        height={14}
      />,
    );
    expect(mockGetWalletIcon2024).toHaveBeenCalledTimes(1);

    act(() => {
      (accountStore.useStore as any).setState({
        accounts: [
          {
            address: '0x1111111111111111111111111111111111111111',
            brandName: KEYRING_CLASS.MNEMONIC,
            type: KEYRING_CLASS.MNEMONIC,
          },
          {
            address: '0x3333333333333333333333333333333333333333',
            brandName: KEYRING_CLASS.WATCH,
            type: KEYRING_CLASS.WATCH,
          },
        ],
      });
    });

    // Non-watch WalletIcon must not rerender when unrelated accounts change
    expect(mockGetWalletIcon2024).toHaveBeenCalledTimes(1);

    // Watch WalletIcon reacts only when its own watch membership flips
    mockGetWalletIcon2024.mockClear();
    render(
      <WalletIcon
        type={KEYRING_CLASS.WATCH}
        address="0x3333333333333333333333333333333333333333"
        width={14}
        height={14}
      />,
    );
    expect(mockGetWalletIcon2024).toHaveBeenLastCalledWith(
      KEYRING_CLASS.WATCH,
      true,
      true,
    );

    act(() => {
      (accountStore.useStore as any).setState({
        accounts: [
          {
            address: '0x1111111111111111111111111111111111111111',
            brandName: KEYRING_CLASS.MNEMONIC,
            type: KEYRING_CLASS.MNEMONIC,
          },
        ],
      });
    });
    expect(mockGetWalletIcon2024).toHaveBeenLastCalledWith(
      KEYRING_CLASS.WATCH,
      true,
      false,
    );
  });

  it('provides fixed 78px getItemLayout in normal mode, disables it with disableItemCheck/loading, and skips empty ExchangeLogos', () => {
    const tokenWithoutCex = {
      id: '0xtoken1',
      chain: 'eth',
      symbol: 'AAA',
      owner_addr: '0x1111',
      amount: 1,
      price: 10,
      usd_value: 10,
      cex_ids: [],
    } as any;
    const tokenWithCex = {
      id: '0xtoken2',
      chain: 'eth',
      symbol: 'BBB',
      owner_addr: '0x1111',
      amount: 2,
      price: 20,
      usd_value: 40,
      cex_ids: ['binance'],
    } as any;

    const view = render(
      <TokenSelectorSheetModal
        visible
        type="swapTo"
        list={[tokenWithoutCex, tokenWithCex]}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        onSearch={jest.fn()}
        isLoading={false}
      />,
    );

    expect(mockFlatListProps.getItemLayout).toBeDefined();
    expect(mockFlatListProps.getItemLayout(null, 0)).toEqual({
      length: 78,
      offset: 0,
      index: 0,
    });
    expect(mockFlatListProps.getItemLayout(null, 3)).toEqual({
      length: 78,
      offset: 234,
      index: 3,
    });

    const firstKeyExtractor = mockFlatListProps.keyExtractor;
    const firstItem = mockFlatListProps.data[0];
    const fixedKey = firstKeyExtractor(firstItem, 0);
    expect(fixedKey).toMatch(/^fixed-/);
    expect(mockFlatListProps.ListHeaderComponent).toBeNull();

    // Only the token with non-empty cexLogos mounts ExchangeLogos
    expect(mockExchangeLogosRender).toHaveBeenCalledTimes(1);
    expect(mockExchangeLogosRender).toHaveBeenCalledWith(
      expect.objectContaining({ logos: ['https://cex/binance.png'] }),
    );

    // Passing disableItemCheck disables fixed getItemLayout and switches to dynamic key bucket
    view.rerender(
      <TokenSelectorSheetModal
        visible
        type="swapTo"
        list={[tokenWithoutCex, tokenWithCex]}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        onSearch={jest.fn()}
        isLoading={false}
        disableItemCheck={() => ({
          disable: false,
          reason: '',
          simpleReason: '',
        })}
      />,
    );
    expect(mockFlatListProps.getItemLayout).toBeUndefined();
    const dynamicKeyExtractor = mockFlatListProps.keyExtractor;
    expect(dynamicKeyExtractor).not.toBe(firstKeyExtractor);
    const dynamicKey = dynamicKeyExtractor(mockFlatListProps.data[0], 0);
    expect(dynamicKey).toMatch(/^dynamic-/);
    expect(dynamicKey).not.toBe(fixedKey);

    // Loading mode also disables fixed getItemLayout and stays on the stable dynamic keyExtractor
    view.rerender(
      <TokenSelectorSheetModal
        visible
        type="swapTo"
        list={[tokenWithoutCex, tokenWithCex]}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        onSearch={jest.fn()}
        isLoading
      />,
    );
    expect(mockFlatListProps.getItemLayout).toBeUndefined();
    expect(mockFlatListProps.keyExtractor).toBe(dynamicKeyExtractor);
    expect(mockFlatListProps.data).toEqual([]);
    expect(mockFlatListProps.ListHeaderComponent).not.toBeNull();
    expect(mockFlatListProps.ListEmptyComponent).toBeNull();

    // Verify with real RN ListMetricsAggregator that dynamic-mode measurements
    // (e.g. from search/disableItemCheck) never poison metrics once fixed layout resumes.
    const ListMetricsAggregator =
      require('@react-native/virtualized-lists/Lists/ListMetricsAggregator').default;
    const metrics = new ListMetricsAggregator();
    const orientation = { horizontal: false, rtl: false };
    metrics.notifyCellLayout({
      cellIndex: 0,
      cellKey: dynamicKeyExtractor(firstItem, 0),
      orientation,
      layout: { x: 0, y: 780, width: 360, height: 0 },
    });

    view.rerender(
      <TokenSelectorSheetModal
        visible
        type="swapTo"
        list={[tokenWithoutCex, tokenWithCex]}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        onSearch={jest.fn()}
        isLoading={false}
      />,
    );
    expect(mockFlatListProps.keyExtractor).toBe(firstKeyExtractor);
    expect(
      metrics.getCellMetrics(0, {
        data: mockFlatListProps.data,
        getItem: (data: any[], index: number) => data[index],
        getItemCount: (data: any[]) => data.length,
        getItemLayout: mockFlatListProps.getItemLayout,
        keyExtractor: mockFlatListProps.keyExtractor,
      }),
    ).toEqual({
      index: 0,
      length: 78,
      offset: 0,
      isMounted: true,
    });
  });

  it('cancels stale visibility and show timers in useTokenSelectorModalVisible on rapid close-reopen and unmount', () => {
    jest.useFakeTimers();
    try {
      const { result, unmount } = renderHook(() =>
        useTokenSelectorModalVisible(),
      );
      const mockToggleShow = jest.fn();
      (result.current.tokenSelectorModalRef as any).current = {
        toggleShow: mockToggleShow,
      };

      act(() => {
        result.current.setTokenSelectorVisible(true);
        jest.advanceTimersByTime(100);
      });
      expect(result.current.visible).toBe(true);

      // 长延迟关闭后短延迟重开：旧关闭定时器到期时不得把 visible 回写为 false
      act(() => {
        result.current.setTokenSelectorVisible(false, { delaySetState: 200 });
        jest.advanceTimersByTime(50);
        result.current.setTokenSelectorVisible(true, { delaySetState: 100 });
      });

      act(() => {
        jest.advanceTimersByTime(100);
      });
      expect(result.current.visible).toBe(true);

      act(() => {
        jest.advanceTimersByTime(100);
      });
      expect(result.current.visible).toBe(true);

      // 卸载时取消尚未触发的延迟展示定时器
      mockToggleShow.mockClear();
      act(() => {
        result.current.setTokenSelectorVisible(false, {
          delayShowModal: 200,
          delaySetState: 200,
        });
      });
      unmount();
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(mockToggleShow).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancels pending 100ms open timer synchronously when clearPendingTimers is called before deferred close', () => {
    jest.useFakeTimers();
    try {
      const { result } = renderHook(() => useTokenSelectorModalVisible());

      // 打开后 100ms 延迟设 visible=true 尚未触发
      act(() => {
        result.current.setTokenSelectorVisible(true);
      });
      expect(result.current.visible).toBe(false);

      // 100ms 内发生关闭入口同步取消待执行定时器，即使未立刻 setTokenSelectorVisible(false) 也不会回写 true
      act(() => {
        jest.advanceTimersByTime(50);
        result.current.clearPendingTimers();
        jest.advanceTimersByTime(100);
      });
      expect(result.current.visible).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('resets search state on native onChange(-1) even when reopened within 100ms', () => {
    jest.useFakeTimers();
    try {
      const onSearch = jest.fn();

      let triggerVisible!: (next: boolean) => void;
      function ControlledHarness() {
        const { visible, tokenSelectorModalRef, setTokenSelectorVisible } =
          useTokenSelectorModalVisible();
        triggerVisible = (next: boolean) => setTokenSelectorVisible(next);
        return (
          <TokenSelectorSheetModal
            ref={tokenSelectorModalRef}
            visible={visible}
            list={[]}
            onConfirm={jest.fn()}
            onCancel={() => setTokenSelectorVisible(false)}
            onSearch={onSearch}
            type="swapFrom"
          />
        );
      }

      render(<ControlledHarness />);

      // 打开弹窗并输入关键词 BBB，等待 250ms 防抖进入搜索模式
      act(() => {
        triggerVisible(true);
        mockBottomSheetProps.onChange(0);
      });
      act(() => {
        jest.advanceTimersByTime(100);
      });
      act(() => {
        mockSearchBarProps.onChangeText('BBB');
      });
      act(() => {
        jest.advanceTimersByTime(250);
      });
      expect(mockFlatListProps.getItemLayout).toBeUndefined();
      onSearch.mockClear();

      // 模拟原生下滑关闭并在 50ms 内（< 100ms）立刻重开
      act(() => {
        mockBottomSheetProps.onChange(-1);
      });
      act(() => {
        jest.advanceTimersByTime(50);
      });
      act(() => {
        triggerVisible(true);
        mockBottomSheetProps.onChange(0);
      });
      act(() => {
        jest.advanceTimersByTime(100);
      });

      // 搜索状态应已在 onChange(-1) 时清空，重开恢复定高默认模式
      expect(onSearch).toHaveBeenCalledWith(
        expect.objectContaining({ keyword: '' }),
      );
      expect(mockFlatListProps.getItemLayout).toBeDefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
