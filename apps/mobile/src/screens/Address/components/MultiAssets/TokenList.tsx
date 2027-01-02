import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  type SectionListRenderItem,
  View,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useCurrentTabScrollY } from 'react-native-collapsible-tab-view';
import { useShallow } from 'zustand/shallow';

import {
  ASSETS_ITEM_HEIGHT_NEW,
  getHomeBottomBarSpace,
  RootNames,
} from '@/constant/layout';
import { useTheme2024 } from '@/hooks/theme';
import {
  TokenRowSectionLpTokenHeader,
  TokenRowV2,
} from '@/screens/Home/components/AssetRenderItems';
import { navigateDeprecated } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';
import { ItemLoader } from '@/screens/Search/components/Skeleton';
import { ScamTokenHeader } from '@/screens/Home/components/AssetRenderItems/ScamTokenHeader';
import { GestureDetector } from 'react-native-gesture-handler';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { isTabsSwiping } from './hooks';
import { useHomeAssetsScope } from './hooks/useHomeAssetsScope';
import { prefetchTokenDetailInfo } from '@/store/tokenDetail';
import { storeApiAccountsSwitcher } from '@/hooks/accountsSwitcher';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { EmptyAssets } from '@/screens/Home/components/AssetRenderItems/EmptyAssets';
import { HomeTabName as TabName } from '@/hooks/navigation';
import useTokenList, {
  EMPTY_TOKEN_ASSETS_INDEX_RESULT,
  getMultiAssetsCacheKey,
  getTokenAssetsIndexRowKey,
  ITokenItem,
  type TokenEntityId,
  tokenEntityResourceStore,
  useTokenAssetsIndexStore,
} from '@/store/tokens';
import { useIsFocusedCurrentTab } from './hooks/share';
import { useSelectedChainItem } from '@/screens/Home/useChainInfo';
import {
  HOME_TOP_HEADER_SIZES,
  SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING,
} from '@/constant/home';
import { TabsSectionList } from '@/components/customized/react-native-collapsible-tab-view/SectionList';
import {
  pulldownRefreshSizes,
  RefreshPlaceholderIOS,
  useSuspendedVisibleAnchor,
  setPulldownRefreshStage,
  usePulldownRefreshGesture,
  usePulldownRefreshStyles,
} from '@/components/customized/ScrollViewLike/RefreshPlaceholderIOS';
import { RNGHRefreshControl } from '@/components/customized/reexports';
import { useAppForeground } from '@/hooks/useAppForeground';
import addressBalanceStore from '@/store/balance';
import { withAnimatedTickerRefreshNudge } from '@/components/Animated/RefreshNudgedTickerText';
import { CustomTestnetAssetSection } from './CustomTestnetAssets/CustomTestnetAssetSection';
import { CustomTestnetAssetDivider } from './CustomTestnetAssets/CustomTestnetAssetDivider';
import { useCustomTestnetAssetSections } from './CustomTestnetAssets/useCustomTestnetAssetSections';
import type { CustomTestnetAssetSectionData } from './CustomTestnetAssets/types';
import { AccountOverview } from '@/screens/Home/components/AccountOverview';
import { useNavigation } from '@react-navigation/native';
import { useIsFocusedDeferredBlur } from '@/hooks/useIsFocusedDeferredBlur';
import { apiCustomTestnet } from '@/core/apis';
import { toast } from '@/components2024/Toast';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { TokenRowContextMenu } from '@/screens/Home/components/TokenRowContextMenu';
import { createRemoveTokenConfirmPopup } from '@/components2024/RemoveTokenConfirmPopup';
import { IS_ANDROID } from '@/core/native/utils';
import { beginAssetDataLoadDiagnostic } from '@/core/utils/assetDataLoadDiagnostics';
import { formatAssetNetworth } from '@/utils/math';
import { useScrollToTopOnChainChange } from '@/hooks/useScrollToTopOnChainChange';
import {
  TokenProjectionSectionList,
  type TokenProjectionSection,
  type TokenProjectionSectionItem,
  type TokenProjectionSectionSpec,
} from '@/screens/Home/components/TokenProjectionSectionList';
import { resolveAssetProjectionViewState } from '@/store/assetProjectionAvailability';

const MemoizedItemLoader = React.memo(ItemLoader);
// SectionList counts its synthetic section cells against initialNumToRender.
// Inside the collapsible tab, follow-up batches can wait for the first scroll
// event, so cover one tall-device viewport (plus section overhead) up front.
const TOKEN_LIST_INITIAL_RENDER_COUNT = 16;
const TOKEN_LIST_RENDER_BATCH_SIZE = 6;
const TOKEN_LIST_WINDOW_SIZE = 7;
const TOKEN_LIST_BATCHING_PERIOD_MS = 32;

// 首页资产页不再读取或覆盖 tokenDisplayMode 缓存：多地址固定平铺按地址，单地址按单币展示
const FIXED_TOKEN_PROJECTION_MODE = 'byAddress' as const;

type TokenResourceRowProps = {
  tokenId: TokenEntityId;
  showAccount: boolean;
  getAccountByAddress(address?: string): KeyringAccountWithAlias | undefined;
  onTokenPress(token: ITokenItem): void;
  style?: ViewStyle;
};

const TokenResourceRowContent = React.memo(
  ({
    tokenId,
    showAccount,
    getAccountByAddress,
    onTokenPress,
    style,
  }: TokenResourceRowProps) => {
    const token = useActivityStore(
      tokenEntityResourceStore.useStore,
      state => state.valueMap[tokenId],
      Object.is,
      { storeLabel: 'home-multi-assets-token-entities' },
    );
    const account =
      showAccount && token ? getAccountByAddress(token.owner_addr) : undefined;

    const handlePress = useCallback(() => {
      if (!token) {
        return;
      }
      onTokenPress(token);
    }, [onTokenPress, token]);

    if (!token) {
      return <MemoizedItemLoader />;
    }

    return (
      <TokenRowV2
        data={token}
        hasContextMenu
        onTokenPress={handlePress}
        logoSize={40}
        style={style}
        chainLogoSize={18}
        account={account}
        scene="portfolio"
      />
    );
  },
);

const TokenResourceRow = React.memo(
  ({
    onRemoveToken,
    ...rowProps
  }: TokenResourceRowProps & {
    onRemoveToken(token: ITokenItem): void;
  }) => (
    // 菜单壳不订阅余额变化，由子组件独自承接单币实体刷新
    <TokenRowContextMenu
      tokenId={rowProps.tokenId}
      onRemoveToken={onRemoveToken}>
      <TokenResourceRowContent {...rowProps} />
    </TokenRowContextMenu>
  ),
);

type TokenListExtraItem =
  | {
      type: 'additional_token_toggle';
    }
  | {
      type: 'low_value_tokens';
      data: {
        total: number;
        logoUrls: string[];
      };
    }
  | {
      type: 'custom_testnet_assets';
      data: CustomTestnetAssetSectionData;
    }
  | {
      type: 'custom_testnet_divider';
    }
  | {
      type: 'empty-assets';
      data: string;
    }
  | {
      type: 'loading-skeleton';
      data: string;
    };

type TokenListItem = TokenProjectionSectionItem<TokenListExtraItem>;

const { batchGetTokenList } = useTokenList.getState();
const EMPTY_ADDRESSES: string[] = [];
const EMPTY_CUSTOM_TESTNET_SECTIONS: CustomTestnetAssetSectionData[] = [];
const ADDITIONAL_TOGGLE_ITEMS: TokenListExtraItem[] = [
  { type: 'additional_token_toggle' },
];
const LOADING_ITEMS: TokenListExtraItem[] = Array.from(
  { length: 5 },
  (_, index) => ({
    type: 'loading-skeleton',
    data: `index-token-${index.toString()}`,
  }),
);

export const TokenList = () => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const regressionScenario = useRegressionScenario<'Home'>();
  const regressionScenarioActive = regressionScenario.active;
  const regressionScenarioId = regressionScenario.active
    ? regressionScenario.scenario
    : null;
  const regressionScenarioRunId = regressionScenario.active
    ? regressionScenario.runId
    : null;
  const regressionScenarioReport = regressionScenario.active
    ? regressionScenario.report
    : null;
  const {
    isSingleMode,
    singleAccount,
    scopedAddresses,
    scopeKey,
    getAccountByAddress,
  } = useHomeAssetsScope();
  const selectedChainItem = useSelectedChainItem();
  const chain = selectedChainItem?.chain;

  const [showAllTokens, setShowAllTokens] = useState(false);
  const [showLowValueTokens, setShowLowValueTokens] = useState(false);
  const [isLpTokenEnabled, setIsLpTokenEnabled] = useState(false);
  const [customTestnetCollapseKey, setCustomTestnetCollapseKey] = useState(0);
  const customTestnetAddTokenModalIdRef = useRef<ReturnType<
    typeof createGlobalBottomSheetModal2024
  > | null>(null);

  // Watch/Safe 单地址与空地址集不展示自定义测试网（与旧单地址首页及选择器口径一致，避免引入 @/utils/account 重依赖）
  const isWatchOrSafeSingle =
    isSingleMode &&
    !!singleAccount &&
    (singleAccount.type === KEYRING_CLASS.WATCH ||
      singleAccount.type === KEYRING_CLASS.GNOSIS);
  const {
    sections: customTestnetSections,
    hydrationState: customTestnetHydrationState,
    loadTokens: loadCustomTestnetTokens,
    loadToken: loadCustomTestnetToken,
  } = useCustomTestnetAssetSections(
    isWatchOrSafeSingle ? EMPTY_ADDRESSES : scopedAddresses,
  );
  const shouldShowCustomTestnetSections =
    !chain &&
    !isLpTokenEnabled &&
    scopedAddresses.length > 0 &&
    !isWatchOrSafeSingle;
  const isCustomTestnetSnapshotPending =
    shouldShowCustomTestnetSections &&
    customTestnetHydrationState !== 'ready' &&
    customTestnetHydrationState !== 'failed';
  const { triggerUpdate } = addressBalanceStore.useAccountsBalanceTrigger();

  const { isFocused, isFocusing } = useIsFocusedCurrentTab(TabName.token);
  const isScreenFocused = useIsFocusedDeferredBlur();
  const navigation = useNavigation();

  // 使用 React 推荐的渲染期状态对比复位展开态，避免并发重试时 ref 被提前改写
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  if (prevScopeKey !== scopeKey) {
    setPrevScopeKey(scopeKey);
    if (showAllTokens) {
      setShowAllTokens(false);
    }
    if (showLowValueTokens) {
      setShowLowValueTokens(false);
    }
    if (isLpTokenEnabled) {
      setIsLpTokenEnabled(false);
    }
    if (customTestnetSections.length > 0) {
      setCustomTestnetCollapseKey(key => key + 1);
    }
  }

  const closeCustomTestnetAddTokenModal = useCallback(() => {
    const modalId = customTestnetAddTokenModalIdRef.current;
    if (!modalId) {
      return;
    }
    removeGlobalBottomSheetModal2024(modalId);
    customTestnetAddTokenModalIdRef.current = null;
  }, []);

  useEffect(() => {
    if (!isScreenFocused || !isFocusing) {
      closeCustomTestnetAddTokenModal();
    }
  }, [closeCustomTestnetAddTokenModal, isFocusing, isScreenFocused]);

  // `isScreenFocused` reports blur late, or not at all on a quick return, so
  // blur cleanup listens to the navigator. The sheet is hosted outside it and
  // closes at once. The collapse reset re-renders the list, so it is applied
  // when the deferred blur arrives, or on refocus if that comes first.
  const isCollapseResetPendingRef = useRef(false);
  useEffect(() => {
    const unsubscribeBlur = navigation.addListener('blur', () => {
      closeCustomTestnetAddTokenModal();
      isCollapseResetPendingRef.current = true;
    });
    const unsubscribeFocus = navigation.addListener('focus', () => {
      if (isCollapseResetPendingRef.current) {
        isCollapseResetPendingRef.current = false;
        setCustomTestnetCollapseKey(key => key + 1);
      }
    });
    return () => {
      unsubscribeBlur();
      unsubscribeFocus();
    };
  }, [closeCustomTestnetAddTokenModal, navigation]);

  useEffect(() => {
    return closeCustomTestnetAddTokenModal;
  }, [closeCustomTestnetAddTokenModal]);

  useEffect(() => {
    if (!isScreenFocused) {
      isCollapseResetPendingRef.current = false;
      setCustomTestnetCollapseKey(key => key + 1);
    }
  }, [isScreenFocused]);

  const multiAssetsKey = useMemo(
    () =>
      getMultiAssetsCacheKey(
        scopedAddresses,
        chain,
        false,
        FIXED_TOKEN_PROJECTION_MODE,
      ),
    [scopedAddresses, chain],
  );

  useLayoutEffect(() => {
    const trace = beginAssetDataLoadDiagnostic(
      'multi-address-token-projection',
      scopedAddresses.join('|'),
      {
        addressCount: scopedAddresses.length,
        chainServerId: chain || 'all',
        tokenDisplayMode: FIXED_TOKEN_PROJECTION_MODE,
      },
    );
    const projectionKey = useTokenAssetsIndexStore
      .getState()
      .ensureMultiAssetsResult({
        addresses: scopedAddresses,
        chainServerId: chain,
        isLpTokenEnabled: false,
        tokenDisplayMode: FIXED_TOKEN_PROJECTION_MODE,
      });
    trace.finish({
      projectionKeyMatches: projectionKey === multiAssetsKey,
    });
  }, [chain, multiAssetsKey, scopedAddresses]);

  const tokenProjectionMetadata = useActivityStore(
    useTokenAssetsIndexStore,
    useShallow(state => {
      const result =
        state.multiDisplayAssetsResultByKey[multiAssetsKey] ||
        EMPTY_TOKEN_ASSETS_INDEX_RESULT;
      return {
        availability: state.multiDisplayAssetsResultByKey[multiAssetsKey]
          ? state.multiAssetsAvailabilityByKey[multiAssetsKey] || 'unresolved'
          : 'unresolved',
        additionalCoreUsdValue: result.additionalCoreUsdValue,
        lowValueTokenPreviewLogoUrls: result.lowValueTokenPreviewLogoUrls,
        lpLowValueTokenPreviewLogoUrls: result.lpLowValueTokenPreviewLogoUrls,
        hasAdditionalTokens: result.hasAdditionalTokens,
        hasLpTokens: result.hasLpTokens,
        primaryTokenCount: result.segments.primary.tokenIds.length,
        additionalDefaultTokenCount:
          result.segments.additionalDefault.tokenIds.length,
        additionalLpTokenCount: result.segments.additionalLp.tokenIds.length,
        lowValueDefaultTokenCount:
          result.segments.lowValueDefault.tokenIds.length,
        lowValueLpTokenCount: result.segments.lowValueLp.tokenIds.length,
      };
    }),
    Object.is,
    { storeLabel: 'home-multi-assets-token-assets-index' },
  );
  const {
    availability: tokenProjectionAvailability,
    additionalCoreUsdValue,
    lowValueTokenPreviewLogoUrls,
    lpLowValueTokenPreviewLogoUrls,
    hasAdditionalTokens,
    hasLpTokens,
    primaryTokenCount,
    additionalDefaultTokenCount,
    additionalLpTokenCount,
    lowValueDefaultTokenCount,
    lowValueLpTokenCount,
  } = tokenProjectionMetadata;
  const selectedAdditionalTokenCount = isLpTokenEnabled
    ? additionalLpTokenCount
    : additionalDefaultTokenCount;
  const selectedLowValueTokenCount = isLpTokenEnabled
    ? lowValueLpTokenCount
    : lowValueDefaultTokenCount;
  const selectedLowValueTokenPreviewLogoUrls = isLpTokenEnabled
    ? lpLowValueTokenPreviewLogoUrls
    : lowValueTokenPreviewLogoUrls;
  const projectedTokenCount =
    primaryTokenCount +
    selectedAdditionalTokenCount +
    selectedLowValueTokenCount;
  const additionalTokenUsdValue = useMemo(
    () => formatAssetNetworth(additionalCoreUsdValue),
    [additionalCoreUsdValue],
  );

  const isLoading = useActivityStore(
    useTokenList,
    state => state.isLoading,
    Object.is,
    { storeLabel: 'home-multi-assets-token-loading' },
  );
  // 仅存在 LP token 时仍会展示折叠切换区，不应再把列表判为空状态或持续加载
  const hasTokenData = projectedTokenCount > 0 || hasLpTokens;
  const tokenProjectionViewState = resolveAssetProjectionViewState({
    availability: tokenProjectionAvailability,
    hasData: hasTokenData,
  });
  const shouldHideCustomTestnetSectionsWhileLoading =
    tokenProjectionViewState === 'loading';
  const visibleCustomTestnetSections =
    shouldShowCustomTestnetSections &&
    customTestnetHydrationState === 'ready' &&
    !shouldHideCustomTestnetSectionsWhileLoading
      ? customTestnetSections
      : EMPTY_CUSTOM_TESTNET_SECTIONS;
  const isTokenListDisplayLoading =
    tokenProjectionViewState === 'loading' ||
    (isCustomTestnetSnapshotPending && !hasTokenData);

  const suspendVisibleAnchor = useScrollToTopOnChainChange({
    chain,
    resetKey: `${scopeKey}:${isTokenListDisplayLoading ? 'loading' : 'ready'}`,
    isCurrentTab: isFocusing && isScreenFocused,
  });

  useEffect(() => {
    if (!scopedAddresses.length) {
      return;
    }
    batchGetTokenList(scopedAddresses, false, {
      preferredMultiAssetsProjectionKey: multiAssetsKey,
    });
  }, [multiAssetsKey, scopedAddresses]);

  const handleForeground = useCallback(() => {
    if (isLoading || !isFocusing || !scopedAddresses.length) {
      return;
    }
    triggerUpdate(false);
    batchGetTokenList(scopedAddresses, false, {
      preferredMultiAssetsProjectionKey: multiAssetsKey,
    });
  }, [isFocusing, isLoading, multiAssetsKey, scopedAddresses, triggerUpdate]);

  useAppForeground({
    enabled: isFocusing,
    onForeground: handleForeground,
  });

  const hasAdditionalSection = hasAdditionalTokens || isLpTokenEnabled;
  const hasNoAssets =
    tokenProjectionViewState === 'empty' &&
    !isTokenListDisplayLoading &&
    !hasAdditionalSection &&
    isFocused;

  const lastScenarioViewStateKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      !regressionScenarioActive ||
      regressionScenarioId !== 'home-assets' ||
      !regressionScenarioRunId ||
      !regressionScenarioReport ||
      !isFocused
    ) {
      return;
    }

    const stateKey = [
      regressionScenarioRunId,
      tokenProjectionViewState,
      projectedTokenCount,
      tokenProjectionAvailability,
    ].join(':');
    if (lastScenarioViewStateKeyRef.current === stateKey) {
      return;
    }
    lastScenarioViewStateKeyRef.current = stateKey;
    regressionScenarioReport('assertion', {
      assertion: 'home-assets-token-view-state',
      passed: true,
      state: tokenProjectionViewState,
      availability: tokenProjectionAvailability,
      tokenCount: projectedTokenCount,
      hasLpTokens,
    });
  }, [
    hasLpTokens,
    isFocused,
    projectedTokenCount,
    regressionScenarioActive,
    regressionScenarioId,
    regressionScenarioReport,
    regressionScenarioRunId,
    tokenProjectionAvailability,
    tokenProjectionViewState,
  ]);
  const [scenarioReadyCheckTick, setScenarioReadyCheckTick] = useState(0);
  useEffect(() => {
    if (
      !regressionScenarioActive ||
      regressionScenarioId !== 'home-assets' ||
      !isFocused
    ) {
      return;
    }

    const timer = setTimeout(() => {
      setScenarioReadyCheckTick(Date.now());
    }, 350);
    return () => clearTimeout(timer);
  }, [
    isFocused,
    multiAssetsKey,
    regressionScenarioActive,
    regressionScenarioId,
    regressionScenarioRunId,
  ]);

  const lastReadyReportKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      !regressionScenarioActive ||
      regressionScenarioId !== 'home-assets' ||
      !regressionScenarioRunId ||
      !regressionScenarioReport ||
      !isFocused ||
      !scenarioReadyCheckTick ||
      isTokenListDisplayLoading
    ) {
      return;
    }

    const tokenCount = projectedTokenCount;
    const customTestnetSectionCount = visibleCustomTestnetSections.length;
    const readyKey = [
      regressionScenarioRunId,
      multiAssetsKey,
      tokenCount,
      customTestnetSectionCount,
      hasLpTokens ? 'has-lp' : 'no-lp',
    ].join(':');
    if (lastReadyReportKeyRef.current === readyKey) {
      return;
    }
    lastReadyReportKeyRef.current = readyKey;

    regressionScenarioReport('assertion', {
      assertion: 'home-assets-token-ready',
      passed: true,
      state:
        tokenCount > 0 || hasLpTokens || customTestnetSectionCount > 0
          ? 'data'
          : hasNoAssets
          ? 'empty-assets'
          : 'empty-token',
      accountCount: scopedAddresses.length,
      tokenCount,
      customTestnetSectionCount,
      selectedChain: chain || null,
      tokenDisplayMode: FIXED_TOKEN_PROJECTION_MODE,
      isLpTokenEnabled,
    });
  }, [
    chain,
    hasLpTokens,
    hasNoAssets,
    isFocused,
    isTokenListDisplayLoading,
    isLpTokenEnabled,
    multiAssetsKey,
    scopedAddresses.length,
    regressionScenarioActive,
    regressionScenarioId,
    regressionScenarioReport,
    regressionScenarioRunId,
    scenarioReadyCheckTick,
    projectedTokenCount,
    visibleCustomTestnetSections.length,
  ]);

  const handleOpenTokenDetail = useCallback(
    (
      token: ITokenItem,
      account?: KeyringAccountWithAlias,
      options?: {
        isCustomTestnetToken?: boolean;
      },
    ) => {
      if (isTabsSwiping.value) {
        return;
      }
      const prefetchAddress =
        account?.address ||
        storeApiAccountsSwitcher.getSceneAccountInfo({
          forScene: 'TokenDetail',
        }).finalSceneCurrentAccount?.address ||
        token.owner_addr;
      if (prefetchAddress) {
        void prefetchTokenDetailInfo({
          address: prefetchAddress,
          chain: token.chain,
          tokenId: token.id,
          isCustomTestnetToken: !!options?.isCustomTestnetToken,
          baseToken: token,
        });
      }
      navigateDeprecated(RootNames.TokenDetail, {
        token: token,
        unHold: false,
        needUseCacheToken: true,
        account,
        isCustomTestnetToken: options?.isCustomTestnetToken,
      });
    },
    [],
  );

  const handleTokenPress = useCallback(
    (token: ITokenItem) => {
      handleOpenTokenDetail(token, getAccountByAddress(token.owner_addr));
    },
    [getAccountByAddress, handleOpenTokenDetail],
  );

  const handleCustomTestnetTokenPress = useCallback(
    (token: ITokenItem) => {
      handleOpenTokenDetail(token, getAccountByAddress(token.owner_addr), {
        isCustomTestnetToken: true,
      });
    },
    [getAccountByAddress, handleOpenTokenDetail],
  );

  const renderCustomTestnetAccount = useCallback(
    (account: KeyringAccountWithAlias, textStyle: TextStyle) => (
      <AccountOverview account={account} logoSize={14} textStyle={textStyle} />
    ),
    [],
  );

  const handleCustomTestnetTokenButtonPress = useCallback(
    (data: CustomTestnetAssetSectionData, onConfirmCB?: () => void) => {
      const closeModal = () => {
        closeCustomTestnetAddTokenModal();
      };

      closeCustomTestnetAddTokenModal();
      customTestnetAddTokenModalIdRef.current =
        createGlobalBottomSheetModal2024({
          name: MODAL_NAMES.CUSTOM_TESTNET_ADD_TOKEN,
          chain: data.chain,
          onCancel: closeModal,
          onConfirm: () => {
            closeModal();
            onConfirmCB?.();
          },
        });
    },
    [closeCustomTestnetAddTokenModal],
  );

  const handleCustomTestnetTokenRemove = useCallback(
    async (token: ITokenItem, data: CustomTestnetAssetSectionData) => {
      try {
        await apiCustomTestnet.removeCustomTestnetToken({
          chainId: data.chain.id,
          id: token.id,
        });
        toast.success(t('global.Deleted'));
      } catch (error: any) {
        toast.show(
          error?.message || t('page.customTestnet.addToken.removeFailed'),
        );
        throw error;
      }
    },
    [t],
  );

  const onRefresh = useCallback(async () => {
    const balanceRefresh = triggerUpdate(true);
    const tokenRefresh = scopedAddresses.length
      ? batchGetTokenList(scopedAddresses, true)
      : Promise.resolve();

    withAnimatedTickerRefreshNudge(() => balanceRefresh).catch(error => {
      console.error('Refresh balance failed:', error);
    });

    try {
      await tokenRefresh;
    } catch (error) {
      console.error('Refresh failed:', error);
    }
  }, [scopedAddresses, triggerUpdate]);

  const handleLpTokenEnabledChange = useCallback((nextEnabled: boolean) => {
    setIsLpTokenEnabled(nextEnabled);
  }, []);

  const handleToggleAdditionalTokens = useCallback(() => {
    if (showAllTokens) {
      setShowLowValueTokens(false);
      handleLpTokenEnabledChange(false);
    }
    setShowAllTokens(visible => !visible);
  }, [handleLpTokenEnabledChange, showAllTokens]);

  const emptyAssetsText = useMemo(
    () =>
      t('page.singleHome.sectionHeader.NoData', {
        name: t('page.singleHome.sectionHeader.Token'),
      }),
    [t],
  );
  const emptyItems = useMemo<TokenListExtraItem[]>(
    () => [{ type: 'empty-assets', data: emptyAssetsText }],
    [emptyAssetsText],
  );
  const lowValueSummaryItems = useMemo<TokenListExtraItem[]>(
    () => [
      {
        type: 'low_value_tokens',
        data: {
          total: selectedLowValueTokenCount,
          logoUrls: selectedLowValueTokenPreviewLogoUrls,
        },
      },
    ],
    [selectedLowValueTokenCount, selectedLowValueTokenPreviewLogoUrls],
  );
  const customTestnetItems = useMemo<TokenListExtraItem[]>(() => {
    if (!visibleCustomTestnetSections.length) {
      return [];
    }
    return [
      { type: 'custom_testnet_divider' },
      ...visibleCustomTestnetSections.map(data => ({
        type: 'custom_testnet_assets' as const,
        data,
      })),
    ];
  }, [visibleCustomTestnetSections]);
  const additionalSegmentKey = isLpTokenEnabled
    ? ('additionalLp' as const)
    : ('additionalDefault' as const);
  const lowValueSegmentKey = isLpTokenEnabled
    ? ('lowValueLp' as const)
    : ('lowValueDefault' as const);
  const sectionSpecs = useMemo<
    TokenProjectionSectionSpec<TokenListExtraItem>[]
  >(() => {
    const specs: TokenProjectionSectionSpec<TokenListExtraItem>[] = [];
    const hasNoTokenItems =
      !hasTokenData && visibleCustomTestnetSections.length === 0;

    if (isTokenListDisplayLoading && hasNoTokenItems) {
      return [{ key: 'loading', data: LOADING_ITEMS }];
    }

    if (hasNoAssets) {
      specs.push({ key: 'empty', data: emptyItems });
    }

    specs.push({ key: 'primary', segmentKey: 'primary' });
    if (hasAdditionalSection) {
      specs.push({ key: 'additional-toggle', data: ADDITIONAL_TOGGLE_ITEMS });
    }
    if (hasAdditionalSection && showAllTokens) {
      specs.push({ key: 'additional', segmentKey: additionalSegmentKey });
      if (selectedLowValueTokenCount > 0) {
        specs.push(
          showLowValueTokens
            ? { key: 'low-value', segmentKey: lowValueSegmentKey }
            : { key: 'low-value-summary', data: lowValueSummaryItems },
        );
      }
      if (customTestnetItems.length) {
        specs.push({ key: 'custom-testnet', data: customTestnetItems });
      }
    }
    if (!hasAdditionalSection && customTestnetItems.length) {
      specs.push({ key: 'custom-testnet', data: customTestnetItems });
    }

    return specs;
  }, [
    additionalSegmentKey,
    customTestnetItems,
    emptyItems,
    hasAdditionalSection,
    hasTokenData,
    isTokenListDisplayLoading,
    hasNoAssets,
    lowValueSegmentKey,
    lowValueSummaryItems,
    selectedLowValueTokenCount,
    showAllTokens,
    showLowValueTokens,
    visibleCustomTestnetSections.length,
  ]);

  const renderItem = useCallback<
    SectionListRenderItem<
      TokenListItem,
      TokenProjectionSection<TokenListExtraItem>
    >
  >(
    ({ item, index, section }) => {
      switch (item.type) {
        case 'token': {
          const isLast = index === section.data.length - 1;
          return (
            <View style={[styles.rowWrap, isLast ? styles.lastRowWrap : null]}>
              <TokenResourceRow
                tokenId={item.tokenId}
                showAccount={!isSingleMode}
                getAccountByAddress={getAccountByAddress}
                onTokenPress={handleTokenPress}
                onRemoveToken={createRemoveTokenConfirmPopup}
                style={styles.renderItemWrapper}
              />
            </View>
          );
        }
        case 'additional_token_toggle':
          return (
            <TokenRowSectionLpTokenHeader
              style={styles.tokenSectionHeader}
              fold={!showAllTokens}
              str={additionalTokenUsdValue}
              onPressFold={handleToggleAdditionalTokens}
              isEnabled={isLpTokenEnabled}
              onValueChange={handleLpTokenEnabledChange}
            />
          );
        case 'low_value_tokens':
          return (
            <View style={styles.rowWrap}>
              <ScamTokenHeader
                total={item.data.total}
                logoUrls={item.data.logoUrls}
                style={styles.scamTokenHeader}
                onPress={() => setShowLowValueTokens(true)}
              />
            </View>
          );
        case 'custom_testnet_assets':
          return (
            <CustomTestnetAssetSection
              style={styles.customTestnetSection}
              data={item.data}
              tokenButtonLabel={t('page.singleHome.sectionHeader.Token')}
              loadTokens={loadCustomTestnetTokens}
              loadToken={loadCustomTestnetToken}
              getAccountByAddress={getAccountByAddress}
              tokenDisplayMode={FIXED_TOKEN_PROJECTION_MODE}
              hideAccount={isSingleMode}
              renderAccount={renderCustomTestnetAccount}
              onTokenPress={handleCustomTestnetTokenPress}
              onTokenButtonPress={handleCustomTestnetTokenButtonPress}
              onTokenRemove={handleCustomTestnetTokenRemove}
              collapseKey={customTestnetCollapseKey}
            />
          );
        case 'custom_testnet_divider':
          return <CustomTestnetAssetDivider />;
        case 'empty-assets':
          return (
            <EmptyAssets
              style={styles.emptyAssets}
              desc={item.data}
              type={'empty-assets'}
            />
          );
        case 'loading-skeleton':
          return <MemoizedItemLoader style={styles.loadingItem} />;
        default:
          return null;
      }
    },
    [
      isSingleMode,
      customTestnetCollapseKey,
      getAccountByAddress,
      handleCustomTestnetTokenPress,
      handleCustomTestnetTokenButtonPress,
      handleCustomTestnetTokenRemove,
      renderCustomTestnetAccount,
      handleTokenPress,
      handleLpTokenEnabledChange,
      handleToggleAdditionalTokens,
      additionalTokenUsdValue,
      isLpTokenEnabled,
      loadCustomTestnetToken,
      loadCustomTestnetTokens,
      styles,
      showAllTokens,
      t,
    ],
  );

  const keyExtractor = useCallback((item: TokenListItem) => {
    if (item.type === 'token') {
      return `token-${getTokenAssetsIndexRowKey(item)}`;
    }
    if (item.type === 'custom_testnet_assets') {
      return `custom-testnet-assets-${item.data.chain.id}`;
    }
    if (item.type === 'custom_testnet_divider') {
      return 'custom-testnet-divider';
    }
    if (item.type === 'empty-assets') {
      return `empty-assets-${item.data}`;
    }
    if (item.type === 'loading-skeleton') {
      return `loading-skeleton-${item.data}`;
    }
    return item.type;
  }, []);

  const isEmptyPlaceholderOnly = hasNoAssets && customTestnetItems.length === 0;

  const scrollY = useCurrentTabScrollY();
  const {
    panGestureRef,
    isRefreshing,
    svs: { pullDistance, svIsRefreshing, svIsManualRefreshing },
  } = usePulldownRefreshGesture({
    scrollViewYValue: scrollY,
    onJsPulldownRefresh: ctx => {
      ctx.svIsManualRefreshing.value = true;
      return onRefresh();
    },
  });
  // RefreshPlaceholderIOS changes the list header height throughout the pull
  // and its closing animation. Keeping the native visible anchor enabled while
  // that header shrinks anchors the first token row to a stale offset, leaving
  // a large blank area above short token lists.
  // #1285: re-enabling the native visible anchor in the frame the placeholder
  // collapses re-anchors the first row against the pre-collapse layout and
  // leaves a transient blank at the top; wait for the layout to settle.
  const isPullRefreshVisible = useSuspendedVisibleAnchor(pullDistance);

  useEffect(() => {
    console.debug('[PulldownRefresh] TokenList isLoading changed', isLoading);
    if (!isLoading) {
      setPulldownRefreshStage({
        state: isLoading ? 'refreshing' : 'finished',
        indicatorSpaceHeight: pulldownRefreshSizes.homeHeaderHeight,
        svIsRefreshing,
        svIsManualRefreshing,
        pullDistance,
      });
    }
  }, [isLoading, svIsRefreshing, svIsManualRefreshing, pullDistance]);

  const pulldownRefreshReturns = usePulldownRefreshStyles({
    indicatorSpaceHeight: pulldownRefreshSizes.homeHeaderHeight,
    pullDistanceMaxValue: HOME_TOP_HEADER_SIZES.tabInnerHomeTopOffset,
    states: { pullDistance, svIsRefreshing, svIsManualRefreshing },
  });

  return (
    <GestureDetector gesture={panGestureRef.current}>
      <TokenProjectionSectionList
        projectionKey={multiAssetsKey}
        sectionSpecs={sectionSpecs}
        ListComponent={TabsSectionList}
        storeLabel="home-multi-assets-token-section-list"
        style={[
          styles.container,
          pulldownRefreshReturns.scrollableStyle.container,
        ]}
        contentContainerStyle={[
          styles.list,
          pulldownRefreshReturns.scrollableStyle.list,
          isEmptyPlaceholderOnly && styles.emptyList,
        ]}
        ListHeaderComponent={
          <RefreshPlaceholderIOS
            hooksReturn={pulldownRefreshReturns}
            animatedStyle={pulldownRefreshReturns.refreshPlaceholderStyle}
            __PICK_MANUAL__
          />
        }
        // ListFooterComponent={ListRenderFooter}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode={'never'}
        scrollEventThrottle={16}
        simultaneousHandlers={[panGestureRef]}
        {...(!SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING && {
          refreshControl: (
            <RNGHRefreshControl
              style={styles.refreshControl}
              refreshing={isRefreshing}
              onRefresh={onRefresh}
            />
          ),
        })}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        stickySectionHeadersEnabled={false}
        initialNumToRender={TOKEN_LIST_INITIAL_RENDER_COUNT}
        windowSize={TOKEN_LIST_WINDOW_SIZE}
        maxToRenderPerBatch={TOKEN_LIST_RENDER_BATCH_SIZE}
        updateCellsBatchingPeriod={TOKEN_LIST_BATCHING_PERIOD_MS}
        removeClippedSubviews={IS_ANDROID}
        maintainVisibleContentPosition={
          suspendVisibleAnchor ||
          isPullRefreshVisible ||
          isTokenListDisplayLoading ||
          isEmptyPlaceholderOnly
            ? undefined
            : { minIndexForVisible: 0 }
        }
      />
    </GestureDetector>
  );
};

const getStyles = createGetStyles2024(({ safeAreaInsets }) => ({
  container: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 12,
    paddingBottom: getHomeBottomBarSpace(safeAreaInsets.bottom),
  },
  emptyList: {
    flexGrow: 1,
    minHeight: 0,
    justifyContent: 'center',
  },
  tokenSectionHeader: {
    paddingLeft: 0,
    paddingRight: 0,
    backgroundColor: 'transparent',
    marginBottom: 12,
  },
  emptyAssets: {
    marginHorizontal: 0,
  },
  loadingItem: {
    height: ASSETS_ITEM_HEIGHT_NEW,
    marginBottom: 8,
  },
  rowWrap: {
    height: ASSETS_ITEM_HEIGHT_NEW,
    marginBottom: 8,
  },
  lastRowWrap: {
    marginBottom: 12,
  },
  customTestnetSection: {
    marginBottom: 8,
  },
  renderItemWrapper: {
    height: ASSETS_ITEM_HEIGHT_NEW,
  },
  scamTokenHeader: {
    height: ASSETS_ITEM_HEIGHT_NEW,
    flexGrow: 0,
  },
  refreshControl: {
    paddingHorizontal: 16,
  },
}));
