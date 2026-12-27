import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { getHomeBottomBarSpace } from '@/constant/layout';
import { navigateDeprecated } from '@/utils/navigation';
import { getTokenListRenderBatch, TokenList } from './TokenList';

const mockTokenRow = jest.fn();
const mockUseScrollToTopOnChainChange = jest.fn((_args?: unknown) => false);
const mockBatchGetTokenList = jest.fn();
const mockUsePulldownRefreshGesture = jest.fn((_args?: unknown) => ({
  panGestureRef: { current: {} },
  isRefreshing: false,
  svs: {
    pullDistance: { value: 0 },
    svIsRefreshing: { value: false },
    svIsManualRefreshing: { value: false },
  },
}));
const mockEnsureMultiAssetsResult = jest.fn(
  (..._args: unknown[]) => 'mock-projection-key',
);

let mockScope = {
  isSingleMode: true,
  singleAccount: {
    address: '0x1111111111111111111111111111111111111111',
    type: 'HD Key Tree',
    brandName: 'Mnemonic',
    aliasName: 'Wallet 1',
  },
  scopedAddresses: ['0x1111111111111111111111111111111111111111'],
  scopeKey:
    'single:HD Key Tree:Mnemonic:0x1111111111111111111111111111111111111111',
  getAccountByAddress: jest.fn(),
};

const lpOnlyProjection: {
  availability: 'unresolved' | 'restoring' | 'ready';
  result: {
    additionalCoreUsdValue: number;
    lowValueTokenPreviewLogoUrls: string[];
    lpLowValueTokenPreviewLogoUrls: string[];
    hasAdditionalTokens: boolean;
    hasLpTokens: boolean;
    segments: {
      primary: { tokenIds: string[]; rows: any[] };
      additionalDefault: { tokenIds: string[]; rows: any[] };
      additionalLp: { tokenIds: string[]; rows: any[] };
      lowValueDefault: { tokenIds: string[]; rows: any[] };
      lowValueLp: { tokenIds: string[]; rows: any[] };
    };
  };
} = {
  availability: 'ready',
  result: {
    additionalCoreUsdValue: 0,
    lowValueTokenPreviewLogoUrls: [],
    lpLowValueTokenPreviewLogoUrls: [],
    hasAdditionalTokens: true,
    hasLpTokens: true,
    segments: {
      primary: { tokenIds: [], rows: [] },
      additionalDefault: { tokenIds: [], rows: [] },
      additionalLp: {
        tokenIds: ['lp-1'],
        rows: [{ type: 'token', tokenId: 'lp-1' }],
      },
      lowValueDefault: { tokenIds: [], rows: [] },
      lowValueLp: { tokenIds: [], rows: [] },
    },
  },
};

let mockProjectionState = lpOnlyProjection;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));

jest.mock('react-native-collapsible-tab-view', () => ({
  useCurrentTabScrollY: () => ({ value: 0 }),
}));

jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/hooks/navigation', () => ({
  HomeTabName: {
    overview: 'overview',
    token: 'token',
    defi: 'defi',
    nft: 'nft',
  },
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: any) => any }) => ({
    styles: getStyle({
      colors2024: {},
      isLight: true,
      safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 },
    }),
    isLight: true,
  }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('./hooks', () => ({
  isTabsSwiping: { value: false },
}));

jest.mock('./hooks/useHomeAssetsScope', () => ({
  useHomeAssetsScope: () => mockScope,
}));

jest.mock('./hooks/share', () => ({
  useIsFocusedCurrentTab: () => ({ isFocused: true, isFocusing: true }),
}));

jest.mock('@/screens/Home/useChainInfo', () => ({
  useSelectedChainItem: () => undefined,
}));

jest.mock('@/hooks/useScrollToTopOnChainChange', () => ({
  useScrollToTopOnChainChange: (args: unknown) =>
    mockUseScrollToTopOnChainChange(args),
}));

jest.mock('@/hooks/useAppForeground', () => ({
  useAppForeground: () => undefined,
}));

jest.mock('@/store/balance', () => ({
  __esModule: true,
  default: {
    useAccountsBalanceTrigger: () => ({ triggerUpdate: jest.fn() }),
  },
}));

jest.mock('@/store/tokenDetail', () => ({
  prefetchTokenDetailInfo: jest.fn(),
}));

jest.mock('@/hooks/accountsSwitcher', () => ({
  storeApiAccountsSwitcher: {
    getSceneAccountInfo: () => ({
      finalSceneCurrentAccount: null,
    }),
  },
}));

jest.mock('@/store/tokens', () => {
  const emptySegment = { tokenIds: [], rows: [] };
  const emptyResult = {
    additionalCoreUsdValue: 0,
    lowValueTokenPreviewLogoUrls: [],
    lpLowValueTokenPreviewLogoUrls: [],
    hasAdditionalTokens: false,
    hasLpTokens: false,
    segments: {
      primary: emptySegment,
      additionalDefault: emptySegment,
      additionalLp: emptySegment,
      lowValueDefault: emptySegment,
      lowValueLp: emptySegment,
    },
  };
  return {
    __esModule: true,
    EMPTY_TOKEN_ASSETS_INDEX_RESULT: emptyResult,
    getMultiAssetsCacheKey: () => 'mock-projection-key',
    getTokenAssetsIndexRowKey: (row: { tokenId?: string }) =>
      row.tokenId || 'row',
    tokenEntityResourceStore: {
      useStore: require('zustand/vanilla').createStore(() => ({
        valueMap: {},
      })),
    },
    useTokenAssetsIndexStore: Object.assign(jest.fn(), {
      getState: () => ({
        ensureMultiAssetsResult: (...args: unknown[]) =>
          mockEnsureMultiAssetsResult(...args),
      }),
    }),
    default: Object.assign(jest.fn(), {
      getState: () => ({
        batchGetTokenList: (...args: unknown[]) =>
          mockBatchGetTokenList(...args),
      }),
    }),
  };
});

jest.mock('@/hooks/storeActivity/useActivityStore', () => ({
  useActivityStore: (
    store: any,
    selector: (state: any) => any,
    equal: (a: unknown, b: unknown) => boolean,
  ) => {
    const tokensMod = require('@/store/tokens');
    if (store === tokensMod.useTokenAssetsIndexStore) {
      return selector({
        multiDisplayAssetsResultByKey: {
          'mock-projection-key': mockProjectionState.result,
        },
        multiAssetsAvailabilityByKey: {
          'mock-projection-key': mockProjectionState.availability,
        },
      });
    }
    if (store === tokensMod.default) {
      return selector({ isLoading: false });
    }
    if (store === tokensMod.tokenEntityResourceStore.useStore) {
      return require('zustand/traditional').useStoreWithEqualityFn(
        store,
        selector,
        equal,
      );
    }
    return undefined;
  },
}));

jest.mock('@/screens/Home/components/TokenProjectionSectionList', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    TokenProjectionSectionList: ({
      sectionSpecs,
      renderItem,
      scrollEnabled,
      contentContainerStyle,
      maintainVisibleContentPosition,
    }: any) => {
      const elements: React.ReactNode[] = [];
      sectionSpecs.forEach((spec: any) => {
        const items =
          'segmentKey' in spec
            ? (mockProjectionState.result.segments as any)[spec.segmentKey]
                ?.rows || []
            : spec.data || [];
        items.forEach((item: any, index: number) => {
          elements.push(
            ReactModule.createElement(
              View,
              { key: `${spec.key}-${index}` },
              renderItem({
                item,
                index,
                section: { key: spec.key, data: items },
              }),
            ),
          );
        });
      });
      return ReactModule.createElement(
        View,
        {
          testID: 'token-section-list',
          scrollEnabled,
          contentContainerStyle,
          maintainVisibleContentPosition,
        },
        elements,
      );
    },
  };
});

jest.mock('@/screens/Home/components/AssetRenderItems', () => {
  const ReactModule = require('react');
  const { TouchableOpacity, Text, View } = require('react-native');
  return {
    TokenRowSectionLpTokenHeader: ({
      fold,
      isEnabled,
      onPressFold,
      onValueChange,
    }: any) =>
      ReactModule.createElement(
        View,
        { testID: 'additional-token-toggle' },
        ReactModule.createElement(
          TouchableOpacity,
          { testID: 'toggle-fold-btn', onPress: onPressFold },
          ReactModule.createElement(Text, null, fold ? 'All' : 'Less'),
        ),
        !fold
          ? ReactModule.createElement(
              TouchableOpacity,
              {
                testID: 'toggle-lp-btn',
                onPress: () => onValueChange(!isEnabled),
              },
              ReactModule.createElement(
                Text,
                null,
                isEnabled ? 'LP-ON' : 'LP-OFF',
              ),
            )
          : null,
      ),
    TokenRowV2: ({ data, onTokenPress }: any) => {
      mockTokenRow(data);
      return ReactModule.createElement(
        Text,
        { testID: `token-row-${data.id}`, onPress: onTokenPress },
        data.symbol,
      );
    },
  };
});

jest.mock('@/screens/Home/components/AssetRenderItems/EmptyAssets', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    EmptyAssets: ({ desc }: { desc: string }) =>
      ReactModule.createElement(
        Text,
        { testID: 'empty-assets-placeholder' },
        desc,
      ),
  };
});

jest.mock('@/screens/Home/components/AssetRenderItems/ScamTokenHeader', () => ({
  ScamTokenHeader: () => null,
}));
jest.mock('@/screens/Search/components/Skeleton', () => ({
  ItemLoader: () => null,
}));
jest.mock('@/screens/Home/components/TokenRowContextMenu', () => ({
  TokenRowContextMenu: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock('@/screens/Home/components/AccountOverview', () => ({
  AccountOverview: () => null,
}));
let mockCustomTestnetSections: any[] = [];

jest.mock('./CustomTestnetAssets/useCustomTestnetAssetSections', () => ({
  useCustomTestnetAssetSections: () => ({
    sections: mockCustomTestnetSections,
    hydrationState: 'ready',
    loadTokens: jest.fn(),
    loadToken: jest.fn(),
  }),
}));
jest.mock('./CustomTestnetAssets/CustomTestnetAssetSection', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    CustomTestnetAssetSection: ({ data }: any) =>
      ReactModule.createElement(View, {
        testID: `custom-testnet-section-${data.chain.serverId}`,
      }),
  };
});
jest.mock('./CustomTestnetAssets/CustomTestnetAssetDivider', () => ({
  CustomTestnetAssetDivider: () => null,
}));
jest.mock(
  '@/components/customized/react-native-collapsible-tab-view/SectionList',
  () => ({
    TabsSectionList: () => null,
  }),
);
jest.mock(
  '@/components/customized/ScrollViewLike/RefreshPlaceholderIOS',
  () => ({
    pulldownRefreshSizes: { homeHeaderHeight: 48 },
    RefreshPlaceholderIOS: () => null,
    useSuspendedVisibleAnchor: () => false,
    setPulldownRefreshStage: jest.fn(),
    usePulldownRefreshGesture: (args: unknown) =>
      mockUsePulldownRefreshGesture(args),
    usePulldownRefreshStyles: () => ({
      scrollableStyle: { container: {}, list: {} },
      refreshPlaceholderStyle: {},
    }),
  }),
);
jest.mock('@/components/customized/reexports', () => ({
  RNGHRefreshControl: () => null,
}));
jest.mock('@/components/Animated/RefreshNudgedTickerText', () => ({
  withAnimatedTickerRefreshNudge: (fn: () => Promise<unknown>) => fn(),
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: jest.fn(),
  removeGlobalBottomSheetModal2024: jest.fn(),
}));
jest.mock('@/components2024/RemoveTokenConfirmPopup', () => ({
  createRemoveTokenConfirmPopup: jest.fn(),
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { success: jest.fn(), show: jest.fn() },
}));
jest.mock('@/core/apis', () => ({
  apiCustomTestnet: { removeCustomTestnetToken: jest.fn() },
}));
jest.mock('@/devtools/regressionScenarios/react', () => ({
  useRegressionScenario: () => ({ active: false }),
}));
jest.mock('@/core/utils/assetDataLoadDiagnostics', () => ({
  beginAssetDataLoadDiagnostic: () => ({ finish: jest.fn() }),
}));
jest.mock('@/utils/navigation', () => ({
  navigateDeprecated: jest.fn(),
}));

describe('Android multi-wallet TokenList batches', () => {
  it.each([640, 780, 838, 839, 872, 960, 1440])(
    'covers a %i dp window including the synthetic header and a partial row',
    height => {
      const batch = getTokenListRenderBatch(height, 100);
      const rows = batch.initialNumToRender - 1;
      expect(rows * 78).toBeGreaterThanOrEqual(height - 58);
      expect((rows - 1) * 78).toBeLessThan(height - 58);
      expect(batch.maxToRenderPerBatch).toBeLessThan(6);
      expect(batch.maxToRenderPerBatch / batch.updateCellsBatchingPeriod).toBe(
        6 / 32,
      );
    },
  );

  it('keeps the mixed-section batch for missing measurements or short primary segments', () => {
    expect(getTokenListRenderBatch(0, 100).initialNumToRender).toBe(16);
    expect(getTokenListRenderBatch(872, 10).initialNumToRender).toBe(16);
    expect(getTokenListRenderBatch(872, 11).initialNumToRender).toBe(12);
  });
});

describe('TokenList LP-only empty state & scope scroll reset', () => {
  const rowStore = require('@/store/tokens').tokenEntityResourceStore.useStore;
  beforeEach(() => {
    jest.clearAllMocks();
    mockScope = {
      isSingleMode: true,
      singleAccount: {
        address: '0x1111111111111111111111111111111111111111',
        type: 'HD Key Tree',
        brandName: 'Mnemonic',
        aliasName: 'Wallet 1',
      },
      scopedAddresses: ['0x1111111111111111111111111111111111111111'],
      scopeKey:
        'single:HD Key Tree:Mnemonic:0x1111111111111111111111111111111111111111',
      getAccountByAddress: jest.fn(),
    };
    mockProjectionState = lpOnlyProjection;
    rowStore.setState({
      valueMap: {
        'lp-1': {
          id: 'lp-1',
          chain: 'eth',
          symbol: 'UNI-V2',
          owner_addr: mockScope.scopedAddresses[0],
          cex_ids: ['a'],
        },
      },
    });
  });

  it('skips an equal response and opens the latest token after a real update', () => {
    mockScope.getAccountByAddress.mockReturnValue(mockScope.singleAccount);
    render(<TokenList />);
    fireEvent.press(screen.getByTestId('toggle-fold-btn'));
    fireEvent.press(screen.getByTestId('toggle-lp-btn'));
    const token = rowStore.getState().valueMap['lp-1'];
    const publish = (next: unknown) => {
      act(() => rowStore.setState({ valueMap: { 'lp-1': next } }));
    };
    expect(screen.getByTestId('token-row-lp-1')).toBeTruthy();
    mockTokenRow.mockClear();
    publish({ ...token, cex_ids: ['a'] });
    expect(mockTokenRow).not.toHaveBeenCalled();
    const updated = { ...token, amount: 12, price: 3, usd_value: 36 };
    publish(updated);
    expect(mockTokenRow).toHaveBeenCalledWith(updated);
    const latest = { ...updated, cex_ids: ['b'] };
    publish(latest);
    fireEvent.press(screen.getByTestId('token-row-lp-1'));
    expect(navigateDeprecated).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ token: latest }),
    );
  });

  it('hides No Tokens placeholder when only LP tokens exist and reveals LP tokens on toggle', () => {
    render(<TokenList />);

    expect(screen.queryByTestId('empty-assets-placeholder')).toBeNull();
    expect(screen.getByTestId('additional-token-toggle')).toBeTruthy();

    fireEvent.press(screen.getByTestId('toggle-fold-btn'));
    expect(screen.queryByTestId('empty-assets-placeholder')).toBeNull();

    fireEvent.press(screen.getByTestId('toggle-lp-btn'));
    expect(screen.getByTestId('token-row-lp-1')).toBeTruthy();
  });

  it('shows No Tokens placeholder when neither regular tokens nor LP tokens exist', () => {
    mockProjectionState = {
      availability: 'ready',
      result: {
        additionalCoreUsdValue: 0,
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        hasAdditionalTokens: false,
        hasLpTokens: false,
        segments: {
          primary: { tokenIds: [], rows: [] },
          additionalDefault: { tokenIds: [], rows: [] },
          additionalLp: { tokenIds: [], rows: [] },
          lowValueDefault: { tokenIds: [], rows: [] },
          lowValueLp: { tokenIds: [], rows: [] },
        },
      },
    };

    render(<TokenList />);

    expect(screen.getByTestId('empty-assets-placeholder')).toBeTruthy();
    expect(screen.queryByTestId('additional-token-toggle')).toBeNull();
  });

  it('forwards scopeKey to scroll reset and collapses expanded LP state synchronously on address switch', () => {
    mockProjectionState = {
      availability: 'ready',
      result: {
        additionalCoreUsdValue: 0,
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        hasAdditionalTokens: true,
        hasLpTokens: true,
        segments: {
          primary: { tokenIds: [], rows: [] },
          additionalDefault: { tokenIds: [], rows: [] },
          additionalLp: {
            tokenIds: ['lp-1'],
            rows: [{ type: 'token', tokenId: 'lp-1' }],
          },
          lowValueDefault: { tokenIds: [], rows: [] },
          lowValueLp: { tokenIds: [], rows: [] },
        },
      },
    };

    const view = render(<TokenList />);
    fireEvent.press(screen.getByTestId('toggle-fold-btn'));
    fireEvent.press(screen.getByTestId('toggle-lp-btn'));
    expect(screen.getByTestId('token-row-lp-1')).toBeTruthy();

    mockScope = {
      ...mockScope,
      scopedAddresses: ['0x2222222222222222222222222222222222222222'],
      scopeKey:
        'single:HD Key Tree:Mnemonic:0x2222222222222222222222222222222222222222',
    };
    view.rerender(<TokenList />);

    expect(screen.queryByTestId('token-row-lp-1')).toBeNull();
    expect(mockUseScrollToTopOnChainChange).toHaveBeenLastCalledWith({
      chain: undefined,
      resetKey:
        'single:HD Key Tree:Mnemonic:0x2222222222222222222222222222222222222222:ready',
      isCurrentTab: true,
    });
  });

  it('hides custom testnet sections for Watch and Safe single accounts and empty scopedAddresses', () => {
    mockCustomTestnetSections = [
      {
        chain: { id: 999, serverId: 'custom-999', name: 'Custom 999' },
        ownerAddresses: ['0x1111111111111111111111111111111111111111'],
        tokens: [],
      },
    ];
    mockProjectionState = {
      availability: 'ready',
      result: {
        additionalCoreUsdValue: 0,
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        hasAdditionalTokens: false,
        hasLpTokens: false,
        segments: {
          primary: { tokenIds: [], rows: [] },
          additionalDefault: { tokenIds: [], rows: [] },
          additionalLp: { tokenIds: [], rows: [] },
          lowValueDefault: { tokenIds: [], rows: [] },
          lowValueLp: { tokenIds: [], rows: [] },
        },
      },
    };

    try {
      // 普通自有钱包单地址展示自定义测试网
      mockScope = {
        ...mockScope,
        isSingleMode: true,
        singleAccount: {
          address: '0x1111111111111111111111111111111111111111',
          type: 'HD Key Tree',
          brandName: 'Mnemonic',
        },
        scopedAddresses: ['0x1111111111111111111111111111111111111111'],
      };
      const view = render(<TokenList />);
      expect(
        screen.getByTestId('custom-testnet-section-custom-999'),
      ).toBeTruthy();

      // Watch 单地址不展示自定义测试网
      mockScope = {
        ...mockScope,
        singleAccount: {
          address: '0x1111111111111111111111111111111111111111',
          type: 'Watch Address',
          brandName: 'Watch Address',
        },
      };
      view.rerender(<TokenList />);
      expect(
        screen.queryByTestId('custom-testnet-section-custom-999'),
      ).toBeNull();

      // Safe 单地址不展示自定义测试网
      mockScope = {
        ...mockScope,
        singleAccount: {
          address: '0x1111111111111111111111111111111111111111',
          type: 'Gnosis',
          brandName: 'Gnosis',
        },
      };
      view.rerender(<TokenList />);
      expect(
        screen.queryByTestId('custom-testnet-section-custom-999'),
      ).toBeNull();

      // 空地址集也不展示自定义测试网
      mockScope = {
        ...mockScope,
        isSingleMode: false,
        singleAccount: null,
        scopedAddresses: [],
      };
      view.rerender(<TokenList />);
      expect(
        screen.queryByTestId('custom-testnet-section-custom-999'),
      ).toBeNull();
    } finally {
      mockCustomTestnetSections = [];
    }
  });

  it('keeps vertical scroll and pull-to-refresh enabled while vertically centering the empty placeholder above the bottom bar', () => {
    mockProjectionState = {
      availability: 'ready',
      result: {
        additionalCoreUsdValue: 0,
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        hasAdditionalTokens: false,
        hasLpTokens: false,
        segments: {
          primary: { tokenIds: [], rows: [] },
          additionalDefault: { tokenIds: [], rows: [] },
          additionalLp: { tokenIds: [], rows: [] },
          lowValueDefault: { tokenIds: [], rows: [] },
          lowValueLp: { tokenIds: [], rows: [] },
        },
      },
    };

    const view = render(<TokenList />);
    const emptyList = screen.getByTestId('token-section-list');
    expect(emptyList.props.scrollEnabled).not.toBe(false);
    expect(emptyList.props.maintainVisibleContentPosition).toBeUndefined();
    expect(mockUsePulldownRefreshGesture).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ enabled: false }),
    );
    expect(
      StyleSheet.flatten(emptyList.props.contentContainerStyle),
    ).toMatchObject({
      flexGrow: 1,
      minHeight: 0,
      justifyContent: 'center',
      paddingBottom: getHomeBottomBarSpace(0),
    });

    // 存在自定义测试网分区时，空主网占位下方还有内容，保持可滚动且不居中
    mockCustomTestnetSections = [
      {
        chain: { id: 999, serverId: 'custom-999', name: 'Custom' },
        tokens: [],
        usdValue: 0,
      },
    ];
    try {
      view.rerender(<TokenList />);
      const listWithTestnet = screen.getByTestId('token-section-list');
      expect(listWithTestnet.props.scrollEnabled).not.toBe(false);
      expect(listWithTestnet.props.maintainVisibleContentPosition).toEqual({
        minIndexForVisible: 0,
      });
      expect(
        StyleSheet.flatten(listWithTestnet.props.contentContainerStyle)
          .justifyContent,
      ).toBeUndefined();
    } finally {
      mockCustomTestnetSections = [];
    }
  });
});
