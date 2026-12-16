import React, { useEffect, useState, type ReactNode } from 'react';
import { InteractionManager, PixelRatio, View } from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import { useIsFocused } from '@react-navigation/native';

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import { useRendererDetect } from '@/components/Perf/PerfDetector';
import { perfEvents } from '@/core/utils/perf';
import { runStartupTask } from '@/core/utils/startupScheduler';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import {
  apisHomeTabIndex,
  HomeTabName,
  TabbarLabels,
  useHomeEagerTabs,
  useIsHomeAssetTab,
} from '@/hooks/navigation';
import {
  HomeCustomMaterialTabBar,
  StaticHomeChromeStrip,
} from '@/screens/Home/components/CustomTabBar';
import { TabsTopHeader } from '@/screens/Home/components/OverviewTopHeader';
import { Tabs, useFocusedTab } from 'react-native-collapsible-tab-view';
import { isTabsSwiping } from './hooks';
import { NFTList } from './NFTList';
import { ProtocolList } from './ProtocolList';
import { TokenList } from './TokenList';
import { IS_IOS } from '@/core/native/utils';
import { HomeOverview } from '@/screens/Home/components/HomeOverview';
import { OngoingPage } from '@/screens/Home/components/OngoingPage';
import { useIsHomeFeatureEditing } from '@/screens/Home/hooks/homeFeatureLayout';
import { homeDrawerAnimateMutable } from '@/screens/Home/hooks/useHomeDrawerAnimate';
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { hasGlass } from '@/components2024/GlassSurface';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import {
  homeActiveAddressStore,
  useHomeEffectiveAddress,
} from '@/store/homeActiveAddress';
import nftListStore from '@/store/nfts';
import useProtocolListStore from '@/store/protocols';
import { getAccountIdentityKey } from '@/utils/isSameAccount';

interface TabMultiAssetsProps {
  initialTabName?: HomeTabName;
}
import { MultiAssetsContainer } from '@/components/customized/react-native-collapsible-tab-view/MultiAssetsContainer';
export { HomeTabName as TabName };

const HEADER_HANDOVER_EPSILON = 0.01;
const PIXEL_RATIO = PixelRatio.get();
const homeTabScrollerRef = apisHomeTabIndex.homeTabScrollerRef;
type ReadableAccountStoreWarmupTarget = 'token' | 'nft' | 'protocol';
const scheduledReadableAccountStoreWarmupTargets =
  new Set<ReadableAccountStoreWarmupTarget>();

runStartupTask(() => {
  perfEvents.subscribe('NAV_BACK_ON_HOME', () => {
    if (!homeTabScrollerRef.current) {
      return;
    }
    const currentIndex = homeTabScrollerRef.current?.getCurrentIndex() || 0;
    if (currentIndex > 0) {
      homeTabScrollerRef.current?.setIndex(Math.max(0, currentIndex - 1));
    }
  });
}, STARTUP_TASKS.homeTabBackListener);

function getReadableAccountStoreWarmupTargetByIndex(
  idx: number,
): ReadableAccountStoreWarmupTarget | null {
  if (idx === 1) {
    return 'token';
  }
  if (idx === 2) {
    return 'protocol';
  }
  if (idx === 3) {
    return 'nft';
  }
  return null;
}

function scheduleReadableAccountStoreWarmupForTab(idx: number) {
  const target = getReadableAccountStoreWarmupTargetByIndex(idx);
  if (!target || scheduledReadableAccountStoreWarmupTargets.has(target)) {
    return;
  }

  scheduledReadableAccountStoreWarmupTargets.add(target);
  InteractionManager.runAfterInteractions(() => {
    setTimeout(() => {
      import('@/setup-app-before-render')
        .then(({ startInitReadableAccountStores }) =>
          startInitReadableAccountStores(target, `home_tab_${target}`),
        )
        .catch(error => {
          scheduledReadableAccountStoreWarmupTargets.delete(target);
          console.error(
            `scheduleReadableAccountStoreWarmupForTab::${target}::error`,
            error,
          );
        });
    }, 80);
  });
}

const onIndexChange = (idx: number) => {
  // `onIndexChange` fires for every page the pager rounds through, so it is not
  // a settle. The settled page is published from `onPageSelected` instead.
  scheduleReadableAccountStoreWarmupForTab(idx);
};

const HomeTabActivityBoundary = ({
  children,
  name,
}: {
  children: ReactNode;
  name: HomeTabName;
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const focusedTab = useFocusedTab();
  const isScreenFocused = useIsFocused();
  const regressionScenario = useRegressionScenario<'Home'>();
  const active = isScreenFocused && focusedTab === name;
  const isAssetTab =
    name !== HomeTabName.overview && name !== HomeTabName.ongoing;
  // 监听实时选址键：资产 Tab 冻结期间若地址已切换，隐藏旧地址残留画面，防止滑入瞬间闪现上一地址列表
  const liveAddressKey = homeActiveAddressStore(state =>
    isAssetTab
      ? state.mode === 'single' && state.singleAccount
        ? `single:${getAccountIdentityKey(state.singleAccount)}`
        : 'all'
      : '',
  );
  const lastActiveAddressKeyRef = React.useRef<string | null>(null);
  if (active && isAssetTab) {
    lastActiveAddressKeyRef.current = liveAddressKey;
  }
  const isStaleFrozen =
    isAssetTab &&
    !active &&
    lastActiveAddressKeyRef.current !== null &&
    lastActiveAddressKeyRef.current !== liveAddressKey;
  const lastRegressionStateKeyRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (
      !regressionScenario.active ||
      regressionScenario.scenario !== 'high-cardinality-assets'
    ) {
      return;
    }

    const stateKey = [
      regressionScenario.runId,
      name,
      focusedTab || 'none',
      isScreenFocused,
      active,
    ].join(':');
    if (lastRegressionStateKeyRef.current === stateKey) {
      return;
    }
    lastRegressionStateKeyRef.current = stateKey;

    regressionScenario.report('perf-mark', {
      mark: 'home-tab-activity-boundary',
      tabName: name,
      focusedTab: focusedTab || null,
      isScreenFocused,
      active,
    });
  }, [active, focusedTab, isScreenFocused, name, regressionScenario]);

  const content = (
    <RenderActivityBoundary active={active} label={`home-multi-assets-${name}`}>
      {children}
    </RenderActivityBoundary>
  );

  if (!isAssetTab) {
    return content;
  }

  return (
    <View
      style={[styles.tabBoundary, isStaleFrozen && styles.tabBoundaryStale]}>
      {content}
    </View>
  );
};

// Keep the NFT header ready for swipes in both directions.
const NftChromeCopyBoundary = ({ children }: { children: ReactNode }) => {
  const focusedTab = useFocusedTab();
  const isScreenFocused = useIsFocused();
  const active =
    isScreenFocused &&
    (focusedTab === HomeTabName.nft || focusedTab === HomeTabName.ongoing);

  return (
    <RenderActivityBoundary active={active} label="home-nft-chrome-copy">
      {children}
    </RenderActivityBoundary>
  );
};

/**
 * 停留在资产 Tab（Token/DeFi/NFT）切换单地址时，按缓存 TTL 后台静默预拉该单地址的 DeFi 与 NFT 快照：
 * - 不在 Tab 1 Overview 触发（零冷启动开销），不对 All Wallets 10 地址批量并发；
 * - 两个 Store 均有在途去重，用户立刻划过去不会重复发请求，预拉完成则切过去直接秒出新地址数据。
 */
const HomeSingleAssetPrefetcher = React.memo(
  function HomeSingleAssetPrefetcher() {
    const isScreenFocused = useIsFocused();
    const isAssetTab = useIsHomeAssetTab();
    const effectiveHome = useHomeEffectiveAddress();
    const singleAddress =
      !effectiveHome.isUsingAllMode && effectiveHome.singleAccount?.address
        ? effectiveHome.singleAccount.address.toLowerCase()
        : '';

    useEffect(() => {
      if (!isScreenFocused || !isAssetTab || !singleAddress) {
        return;
      }
      if (
        !useProtocolListStore.getState().sourceSnapshotReadyByAddress[
          singleAddress
        ]
      ) {
        useProtocolListStore
          .getState()
          .batchGetProtocols([singleAddress], false)
          .catch(() => {});
      }
      if (
        !nftListStore.getState().sourceSnapshotReadyByAddress[singleAddress]
      ) {
        nftListStore
          .getState()
          .batchGetNFTList(false, { realTimeAddresses: [singleAddress] })
          .catch(() => {});
      }
    }, [isAssetTab, isScreenFocused, singleAddress]);

    return null;
  },
);

/**
 * The asset pages are a swipe away from the first floor only. There is no
 * swiping to them while the Home's cards are edited (on the overview page),
 * nor while the second floor is up or on its way: a drag there that the floor
 * reads as vertical reaches no gesture of the floor's, and the native pager
 * then took its sideways part, sliding the whole floor over to the asset
 * list. It is its own component so that these switches render this and
 * nothing else of the Home's tabs.
 */
function HomeTabsSwipeLock() {
  const isEditing = useIsHomeFeatureEditing();
  const [isSecondFloorUp, setIsSecondFloorUp] = useState(false);

  useAnimatedReaction(
    () => homeDrawerAnimateMutable.translateY.value < 0,
    (up, wasUp) => {
      if (up !== wasUp) {
        runOnJS(setIsSecondFloorUp)(up);
      }
    },
  );

  useEffect(() => {
    homeTabScrollerRef.current?.setSwipeEnabled(!isEditing && !isSecondFloorUp);
  }, [isEditing, isSecondFloorUp]);

  return null;
}

export const TabsMultiAssets: React.FC<TabMultiAssetsProps> = ({
  initialTabName = HomeTabName.overview,
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const isScreenFocused = useIsFocused();
  const eagerTabNames = useHomeEagerTabs();

  const initialIndex = TabbarLabels[initialTabName]?.index ?? 0;

  // 直接挂载在非 Overview Tab（如创建/导入后直达 Token Tab）时不会触发 onIndexChange，主动预热对应可读 Store
  useEffect(() => {
    if (initialIndex > 0) {
      scheduleReadableAccountStoreWarmupForTab(initialIndex);
    }
  }, [initialIndex]);
  useRendererDetect({ name: 'TabsMultiAssets' });

  const { width } = useWindowDimensions();
  const { safeHeaderTop } = useSafeSizes();
  const chromeCopyOffscreenY = -(
    HOME_TOP_HEADER_SIZES.topHeaderHeight +
    HOME_TOP_HEADER_SIZES.tabItemLineHeight +
    safeHeaderTop +
    16
  );
  const jumpOffset = apisHomeTabIndex.svJumpOffset;
  // Android direct jumps move the destination and its header as a single layer.
  const entranceStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          Math.round(-jumpOffset.value * 24 * PIXEL_RATIO) / PIXEL_RATIO,
      },
    ],
  }));
  const headerIndex = useSharedValue(initialIndex);
  const headerTravel = useSharedValue(0);

  useEffect(() => {
    headerIndex.value = initialIndex;
    headerTravel.value = 0;
  }, [headerIndex, headerTravel, initialIndex]);
  const handoverAt =
    TabbarLabels[HomeTabName.nft].index + HEADER_HANDOVER_EPSILON;

  // NFT ↔ Ongoing uses the copy carried by the native page. On a direct iOS
  // jump NFT isn't on screen, so slide the original header with its endpoint.
  // iOS 26 液态玻璃下保持 opacity 为 1 并移出屏幕，避免在 Ongoing 跳转返回后毛玻璃丢失。
  const chromeStyle = useAnimatedStyle(() => {
    const handedOver = headerIndex.value > handoverAt;
    const travel = headerTravel.value;
    const effectiveTravel =
      hasGlass && handedOver ? Math.max(travel, 1) : travel;
    return {
      transform: [
        {
          translateX:
            Math.round(-effectiveTravel * width * PIXEL_RATIO) / PIXEL_RATIO,
        },
      ],
      opacity: hasGlass ? 1 : handedOver ? 0 : 1,
      pointerEvents: handedOver || travel > 0 ? 'none' : 'box-none',
    };
  }, [handoverAt, width]);

  const chromeCopyStyle = useAnimatedStyle(() => {
    const visible = headerIndex.value > handoverAt;
    if (hasGlass) {
      return {
        opacity: 1,
        transform: [{ translateY: visible ? 0 : chromeCopyOffscreenY }],
      };
    }
    return {
      opacity: visible ? 1 : 0,
    };
  }, [chromeCopyOffscreenY, handoverAt]);

  return (
    <Animated.View style={[styles.container, entranceStyle]}>
      <Animated.View style={[styles.headerOverlay, chromeStyle]}>
        <RenderActivityBoundary
          active={isScreenFocused}
          label="home-multi-assets-header">
          <TabsTopHeader indexDecimal={headerIndex} />
          <HomeCustomMaterialTabBar indexDecimal={headerIndex} />
        </RenderActivityBoundary>
      </Animated.View>
      <HomeTabsSwipeLock />
      <HomeSingleAssetPrefetcher />
      <MultiAssetsContainer
        ref={homeTabScrollerRef}
        initialTabName={initialTabName}
        onIndexChange={onIndexChange}
        workletOnIndexDecimalChange={ctx => {
          'worklet';
          headerIndex.value = ctx.frame.headerIndex;
          headerTravel.value = ctx.frame.headerTravel;
          apisHomeTabIndex.onTabSvsChange(ctx);
        }}
        renderHeader={() => null}
        renderTabBar={() => null}
        headerHeight={0}
        minHeaderHeight={0}
        tabBarHeight={0}
        allowHeaderOverscroll={IS_IOS}
        lazy
        cancelLazyFadeIn
        pagerProps={{
          onPageScrollStateChanged: event => {
            isTabsSwiping.value =
              event?.nativeEvent?.pageScrollState !== 'idle';
          },
          onPageSelected: event => {
            apisHomeTabIndex.publishSettledIndex(event.nativeEvent.position);
          },
        }}
        eagerTabNames={eagerTabNames}
        containerStyle={styles.tabsContainer}
        headerContainerStyle={styles.headerContainer}>
        <Tabs.Tab
          key={HomeTabName.overview}
          name={HomeTabName.overview}
          label={() => null}>
          <HomeTabActivityBoundary name={HomeTabName.overview}>
            <HomeOverview />
          </HomeTabActivityBoundary>
        </Tabs.Tab>

        <Tabs.Tab
          key={HomeTabName.token}
          name={HomeTabName.token}
          label={() => null}>
          <HomeTabActivityBoundary name={HomeTabName.token}>
            <View style={styles.pageUnderChrome}>
              <TokenList />
            </View>
          </HomeTabActivityBoundary>
        </Tabs.Tab>
        <Tabs.Tab
          key={HomeTabName.defi}
          name={HomeTabName.defi}
          label={() => null}>
          <HomeTabActivityBoundary name={HomeTabName.defi}>
            <View style={styles.pageUnderChrome}>
              <ProtocolList />
            </View>
          </HomeTabActivityBoundary>
        </Tabs.Tab>
        <Tabs.Tab
          key={HomeTabName.nft}
          name={HomeTabName.nft}
          label={() => null}>
          <View style={styles.page}>
            <HomeTabActivityBoundary name={HomeTabName.nft}>
              <View style={styles.pageUnderChrome}>
                <NFTList />
              </View>
            </HomeTabActivityBoundary>
            <NftChromeCopyBoundary>
              <Animated.View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.chromeCopy, chromeCopyStyle]}>
                <TabsTopHeader isCopy />
                <StaticHomeChromeStrip />
              </Animated.View>
            </NftChromeCopyBoundary>
          </View>
        </Tabs.Tab>
        <Tabs.Tab
          key={HomeTabName.ongoing}
          name={HomeTabName.ongoing}
          label={() => null}>
          <HomeTabActivityBoundary name={HomeTabName.ongoing}>
            <OngoingPage />
          </HomeTabActivityBoundary>
        </Tabs.Tab>
      </MultiAssetsContainer>
    </Animated.View>
  );
};

const getStyles = createGetStyles2024(() => ({
  container: {
    position: 'relative',
    flex: 1,
  },
  tabsContainer: {
    flex: 1,
  },
  headerContainer: {
    backgroundColor: 'transparent',
    shadowColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  // Asset lists already reserve the tab row via scrollableListTopOffset.
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: HOME_TOP_HEADER_SIZES.topHeaderHeight,
    zIndex: 2,
  },
  pageUnderChrome: {
    flex: 1,
    paddingTop: HOME_TOP_HEADER_SIZES.topHeaderHeight,
  },
  page: {
    flex: 1,
  },
  chromeCopy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  tabBoundary: {
    flex: 1,
  },
  tabBoundaryStale: {
    opacity: 0,
  },
}));
