import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { createStore } from 'zustand';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { RootNames } from '@/constant/layout';
import { apisHomeTabIndex } from '@/hooks/navigation';
import { homeDrawerAnimateMutable } from '../hooks/useHomeDrawerAnimate';
import { HomeCustomMaterialTabBar } from './CustomTabBar';

// Component unit coverage: execute the real style callbacks at controlled
// inputs. This does not simulate Fabric mounting, native hit testing, animation
// timing, or PagerView settling; those need device validation.
jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  return {
    __esModule: true,
    default: {
      View: NativeView,
      createAnimatedComponent: (component: React.ComponentType) => component,
      addWhitelistedNativeProps: jest.fn(),
    },
    // As in Reanimated's Jest mock, interpolation is not simulated. Assertions
    // below cover the overlay's real opacity and pointer gates, not indicator
    // geometry or the asset-label fade interpolation.
    interpolate: jest.fn(),
    Extrapolation: { CLAMP: 'clamp' },
    useAnimatedStyle: (callback: () => object) => callback(),
    useDerivedValue: (callback: () => number) => ({ value: callback() }),
    useSharedValue: (value: unknown) => ReactModule.useRef({ value }).current,
    makeMutable: (value: unknown) => ({ value }),
    clamp: (value: number, lowerBound: number, upperBound: number) =>
      Math.min(Math.max(value, lowerBound), upperBound),
    withTiming: (value: unknown) => value,
    // The tab bar mirrors the pager through an animated reaction; run it once
    // per render so the assertions see the bridged value.
    useAnimatedReaction: (
      prepare: () => unknown,
      react: (value: unknown) => void,
    ) => {
      react(prepare());
    },
    // Added when the tab bar started bridging the pager sample stream.
    useFrameCallback: () => ({ setActive: jest.fn() }),
    runOnJS: (fn: unknown) => fn,
    Easing: { linear: (value: number) => value },
  };
});

let mockHasGlass = false;
let mockIsFocused = true;
let mockTabIndex = 0;
let mockSelectedAddresses: string[] = [];
let mockTokensConfirmed = true;
const mockBatchGetTokenList = jest.fn();
const mockNavigationDispatch = jest.fn();
type MockEffectiveHome = {
  isUsingAllMode: boolean;
  singleAccount: {
    address: string;
    type: KEYRING_TYPE;
    brandName: string;
  } | null;
};
const mockEffectiveHomeStore = createStore<MockEffectiveHome>(() => ({
  isUsingAllMode: true,
  singleAccount: null,
}));

jest.mock('@/components2024/GlassSurface', () => ({
  get hasGlass() {
    return mockHasGlass;
  },
}));
jest.mock('@/hooks/useAppLayout', () => ({
  ...jest.requireActual('@/hooks/useAppLayout'),
  useSafeSizes: () => ({ safeHeaderTop: 0 }),
}));
jest.mock('@react-navigation/native', () => ({
  StackActions: {
    push: (name: string, params?: object) => ({
      type: 'PUSH',
      payload: { name, params },
    }),
  },
  useIsFocused: () => mockIsFocused,
}));
jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () =>
    require('zustand').useStore(mockEffectiveHomeStore),
}));
jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true, IS_IOS: false }));
jest.mock('react-native-collapsible-tab-view', () => ({}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: '3rdParty', init: () => undefined },
}));
jest.mock('@/hooks/navigation', () => ({
  apisHomeTabIndex: {
    svTabIndexDecimal: { value: 0 },
    svSampledIndexDecimal: { value: 0 },
    svSettledIndex: { value: 0 },
    svPagerIdle: { value: 0 },
    svTabName: { value: 'overview' },
    setTabIndex: jest.fn(),
  },
  HomeTabName: {
    overview: 'overview',
    token: 'token',
    defi: 'defi',
    nft: 'nft',
    ongoing: 'ongoing',
  },
  TabbarLabels: {
    overview: { index: 0, label: '' },
    token: { index: 1, label: 'Tokens' },
    defi: { index: 2, label: 'DeFi' },
    nft: { index: 3, label: 'NFTs' },
    ongoing: { index: 4, label: '' },
  },
  useHomeTabIndex: () => ({
    tabIndex: mockTabIndex,
    setTabIndex: jest.fn(),
  }),
  useRabbyAppNavigation: () => ({
    dispatch: mockNavigationDispatch,
  }),
}));

// Keep the component's own static and animated style factories. The theme
// provider is outside this unit's boundary, not the style values under test.
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (
    input: { reanimatedStyles?: object } | (() => object),
    styles?: () => object,
  ) => ({
    getStyles: styles ?? input,
    getReanimatedStyles:
      typeof input === 'function' ? {} : input.reanimatedStyles ?? {},
  }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: any = {}) => {
    const colors2024 = new Proxy({}, { get: () => '#123456' });
    const context = {
      colors2024,
      isLight: true,
      winLayout: { value: { width: 390, height: 844 } },
    };
    return {
      ...context,
      styles: getStyle?.getStyles(context) ?? {},
      reanimatedStyles: Object.fromEntries(
        Object.entries(getStyle?.getReanimatedStyles ?? {}).map(
          ([name, getAnimatedStyle]) => [
            name,
            () =>
              (getAnimatedStyle as (mockContext: object) => object)(context),
          ],
        ),
      ),
    };
  },
}));
jest.mock('../useChainInfo', () => ({
  getComputedChainInfo: () => ({ chainAssets: [] }),
  getSelectChainItem: () => undefined,
  setSelectChainItem: jest.fn(),
  useChainStatsLoading: () => false,
  useSelectedChainItem: () => undefined,
  useChainLength: () => 0,
  useChainProjectionReady: () => true,
  useTop3Chains: () => [],
}));
jest.mock('@/store/balance', () => ({
  balanceAccountsStore: {
    hasResolvedSelection: true,
    isAnyBalanceLoadingWithoutValue: false,
    get selectedAddresses() {
      return mockSelectedAddresses;
    },
  },
}));
jest.mock('@/store/tokens', () => ({
  __esModule: true,
  default: {
    sourceSnapshotReadyByAddress: {},
    getState: () => ({
      batchGetTokenList: mockBatchGetTokenList,
    }),
  },
}));
jest.mock('@/store/assetProjectionAvailability', () => ({
  hasConfirmedAssetProjectionSources: () => mockTokensConfirmed,
}));
jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (store: object, selector: (state: object) => unknown) =>
    selector(store),
}));
jest.mock('./AssetRenderItems/SectionHeaders', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  return {
    ChainSelector: () =>
      ReactModule.createElement(NativeView, { testID: 'home-chain-selector' }),
    CHAIN_SELECTOR_SLOT_WIDTH: 96,
  };
});
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('./Tabs/CustomLabel', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return ({ text }: { text: string }) =>
    ReactModule.createElement(Text, {}, text);
});
// Avoid loading `core/config/online` at import time (its module-level bootstrap
// fetch can reject after this suite tears down and fail Jest with a late log).
jest.mock('../pagerOffsetStrategy', () => ({
  usePagerOffsetStrategy: () => 'pull',
}));

function getOverlayStyle() {
  const overlay = screen.UNSAFE_getAllByType(View).find(node => {
    const style = StyleSheet.flatten(node.props.style);
    return (
      style?.position === 'absolute' &&
      style.top === HOME_TOP_HEADER_SIZES.headerHeight &&
      style.left === 0 &&
      style.right === 0
    );
  });
  expect(overlay).toBeDefined();
  return StyleSheet.flatten(overlay!.props.style);
}

function getAssetsRowStyle() {
  const row = screen.UNSAFE_getAllByType(View).find(node => {
    const style = StyleSheet.flatten(node.props.style);
    return (
      style?.flexDirection === 'row' &&
      style.paddingHorizontal === HOME_TOP_HEADER_SIZES.portfolioContainerPx
    );
  });
  expect(row).toBeDefined();
  return StyleSheet.flatten(row!.props.style);
}

describe('HomeCustomMaterialTabBar presentation contract', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasGlass = false;
    mockIsFocused = true;
    mockTabIndex = 0;
    mockSelectedAddresses = [];
    mockTokensConfirmed = true;
    mockEffectiveHomeStore.setState({
      isUsingAllMode: true,
      singleAccount: null,
    });
    apisHomeTabIndex.svTabIndexDecimal.value = 0;
    apisHomeTabIndex.svSampledIndexDecimal.value = 0;
    homeDrawerAnimateMutable.tabsOpacity.value = 1;
    homeDrawerAnimateMutable.pullPercent.value = 0;
  });

  it('keeps the overlay at one zIndex across Overview and asset pages', () => {
    const view = render(<HomeCustomMaterialTabBar />);

    for (const index of [0, 0.5, 1, 2, 3, 1, 0.5, 0]) {
      apisHomeTabIndex.svTabIndexDecimal.value = index;
      view.rerender(<HomeCustomMaterialTabBar />);

      expect(getOverlayStyle()).toMatchObject({
        zIndex: 10,
        opacity: 1,
        pointerEvents: 'box-none',
      });
      // Overview retains its two indicator controls instead of hiding the
      // whole overlay when index < 1.
      const indicatorControls = screen
        .UNSAFE_getAllByType(View)
        .filter(node => node.props.hitSlop != null);
      expect(indicatorControls).toHaveLength(2);
      for (const control of indicatorControls) {
        // The vertical touch area now lives on the indicator container
        // (`indicatorHitPaddingY`); the pressables must not add upward slop
        // that could cover the header's eye/add buttons.
        expect(control.props.hitSlop.top).toBe(0);
        expect(control.props.hitSlop.bottom).toBe(0);
      }
    }
  });

  it.each([0, 1])(
    'preserves drawer fading and disables the overlay below the hit threshold at index %s',
    index => {
      apisHomeTabIndex.svTabIndexDecimal.value = index;
      const view = render(<HomeCustomMaterialTabBar />);

      for (const opacity of [1, 0.5, 0.1, 0.099, 0, 1]) {
        homeDrawerAnimateMutable.tabsOpacity.value = opacity;
        view.rerender(<HomeCustomMaterialTabBar />);

        expect(getOverlayStyle()).toMatchObject({
          zIndex: 10,
          opacity,
          pointerEvents: opacity < 0.1 ? 'none' : 'box-none',
        });
      }
    },
  );

  it('keeps the overlay opaque on Liquid Glass so it rides up with the header', () => {
    mockHasGlass = true;
    homeDrawerAnimateMutable.tabsOpacity.value = 0;
    render(<HomeCustomMaterialTabBar />);

    expect(getOverlayStyle()).toMatchObject({
      opacity: 1,
      pointerEvents: 'none',
    });
  });

  it('keeps asset-row hit testing disabled until the asset page is reached', () => {
    const view = render(<HomeCustomMaterialTabBar />);

    for (const index of [0, 0.5, 0.999, 1, 2, 4, 0, 4, 1, 0]) {
      apisHomeTabIndex.svTabIndexDecimal.value = index;
      view.rerender(<HomeCustomMaterialTabBar />);

      expect(getAssetsRowStyle().pointerEvents).toBe(
        index > 0.99 ? 'auto' : 'none',
      );
    }
  });

  it('backfills token snapshots when switching wallets on DeFi/NFT tabs without affecting Overview or Token tabs', () => {
    mockSelectedAddresses = ['0xbbb'];
    mockTokensConfirmed = false;

    // Overview (0) 与 Token (1) 不触发补拉（前者不影响冷启动，后者由 TokenList 自己拉）
    mockTabIndex = 0;
    const view = render(<HomeCustomMaterialTabBar />);
    expect(mockBatchGetTokenList).not.toHaveBeenCalled();

    mockTabIndex = 1;
    view.rerender(<HomeCustomMaterialTabBar />);
    expect(mockBatchGetTokenList).not.toHaveBeenCalled();

    // 停在 DeFi Tab 但首页失焦（例如正在 Wallets 选钱包）时不提前拉
    mockTabIndex = 2;
    mockIsFocused = false;
    view.rerender(<HomeCustomMaterialTabBar />);
    expect(mockBatchGetTokenList).not.toHaveBeenCalled();

    // 选完钱包回到 DeFi Tab 聚焦后，按 TTL 补拉一次以解除链筛选器 loading
    mockIsFocused = true;
    view.rerender(<HomeCustomMaterialTabBar />);
    expect(mockBatchGetTokenList).toHaveBeenCalledTimes(1);
    expect(mockBatchGetTokenList).toHaveBeenCalledWith(['0xbbb'], false);

    // 切换到 NFT Tab 下再换新钱包，补拉新地址集合
    mockTabIndex = 3;
    mockSelectedAddresses = ['0xccc'];
    view.rerender(<HomeCustomMaterialTabBar />);
    expect(mockBatchGetTokenList).toHaveBeenCalledTimes(2);
    expect(mockBatchGetTokenList).toHaveBeenLastCalledWith(['0xccc'], false);

    // 停留在 Ongoing (4) Tab 不触发补拉
    mockTabIndex = 4;
    mockSelectedAddresses = ['0xddd'];
    view.rerender(<HomeCustomMaterialTabBar />);
    expect(mockBatchGetTokenList).toHaveBeenCalledTimes(2);
  });

  it('shows ChainSelector instead of Safe Queue entry in All Wallets and non-Safe single-address modes', () => {
    const hdAccount = {
      address: '0x2222222222222222222222222222222222222222',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'Rabby',
    };
    const watchAccount = {
      address: '0x3333333333333333333333333333333333333333',
      type: KEYRING_TYPE.WatchAddressKeyring,
      brandName: 'WATCH',
    };

    apisHomeTabIndex.svTabIndexDecimal.value = 1;
    render(<HomeCustomMaterialTabBar />);
    expect(
      screen.getByTestId('home-chain-selector', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId('home-safe-queue-entry')).toBeNull();

    act(() => {
      mockEffectiveHomeStore.setState({
        isUsingAllMode: false,
        singleAccount: hdAccount,
      });
    });
    expect(
      screen.getByTestId('home-chain-selector', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId('home-safe-queue-entry')).toBeNull();

    act(() => {
      mockEffectiveHomeStore.setState({
        isUsingAllMode: false,
        singleAccount: watchAccount,
      });
    });
    expect(
      screen.getByTestId('home-chain-selector', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId('home-safe-queue-entry')).toBeNull();
  });

  it('replaces ChainSelector with Safe Queue entry in Safe single-address mode, skips chain backfill, and opens GnosisTransactionQueue', () => {
    const safeAccount = {
      address: '0x1111111111111111111111111111111111111111',
      type: KEYRING_TYPE.GnosisKeyring,
      brandName: 'Gnosis',
    };

    apisHomeTabIndex.svTabIndexDecimal.value = 1;
    mockTabIndex = 2;
    mockSelectedAddresses = [safeAccount.address];
    mockTokensConfirmed = false;
    mockEffectiveHomeStore.setState({
      isUsingAllMode: false,
      singleAccount: safeAccount,
    });

    render(<HomeCustomMaterialTabBar />);

    expect(
      screen.queryByTestId('home-chain-selector', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    const queueEntry = screen.getByTestId('home-safe-queue-entry');
    expect(queueEntry).toBeTruthy();
    const queueEntryStyle =
      typeof queueEntry.props.style === 'function'
        ? queueEntry.props.style({ pressed: false })
        : queueEntry.props.style;
    expect(StyleSheet.flatten(queueEntryStyle)).toMatchObject({
      minWidth: 50,
    });
    expect(screen.getByText('page.home.services.queue')).toBeTruthy();
    expect(mockBatchGetTokenList).not.toHaveBeenCalled();

    fireEvent.press(queueEntry);
    expect(mockNavigationDispatch).toHaveBeenCalledWith({
      type: 'PUSH',
      payload: {
        name: RootNames.StackTransaction,
        params: {
          screen: RootNames.GnosisTransactionQueue,
          params: {
            account: safeAccount,
          },
        },
      },
    });
  });
});
