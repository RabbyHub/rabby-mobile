import React, { useEffect, useState, type ReactNode } from 'react';
import { InteractionManager, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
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
  useIsHomeOngoing,
} from '@/hooks/navigation';
import { HomeCustomMaterialTabBar } from '@/screens/Home/components/CustomTabBar';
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
import {
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';
import {
  homeActiveAddressStore,
  useHomeEffectiveAddress,
} from '@/store/homeActiveAddress';
import nftListStore from '@/store/nfts';
import useProtocolListStore from '@/store/protocols';
import { getAccountIdentityKey } from '@/utils/isSameAccount';
import {
  ensureHomeTabPerfRun,
  finishHomeTabPerfRun,
  markHomeTabPerf,
} from '@/screens/Home/utils/homeTabPerf';

interface TabMultiAssetsProps {
  initialTabName?: HomeTabName;
}
import { MultiAssetsContainer } from '@/components/customized/react-native-collapsible-tab-view/MultiAssetsContainer';
export { HomeTabName as TabName };

const homeTabScrollerRef = apisHomeTabIndex.homeTabScrollerRef;
type ReadableAccountStoreWarmupTarget = 'token' | 'nft' | 'protocol';
const scheduledReadableAccountStoreWarmupTargets =
  new Set<ReadableAccountStoreWarmupTarget>();

runStartupTask(() => {
  perfEvents.subscribe('NAV_BACK_ON_HOME', apisHomeTabIndex.goBack);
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
  const isAssetTab = name !== HomeTabName.overview;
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

  React.useEffect(() => {
    if (active) {
      markHomeTabPerf('tab-active', { tab: name });
    }
  }, [active, name]);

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

function HomeAssetTabContent({
  name,
  children,
}: {
  name: HomeTabName.token | HomeTabName.defi | HomeTabName.nft;
  children: ReactNode;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });
  return (
    <HomeTabActivityBoundary name={name}>
      <View style={styles.pageUnderChrome}>{children}</View>
    </HomeTabActivityBoundary>
  );
}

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
  const { safeHeaderTop } = useSafeSizes();

  const isOngoing = useIsHomeOngoing();
  const ongoingScrollY = useSharedValue(0);
  const openedOngoing = React.useRef(false);
  const prevIsOngoingRef = React.useRef(isOngoing);
  useEffect(() => {
    const wasOngoing = prevIsOngoingRef.current;
    prevIsOngoingRef.current = isOngoing;

    if (isOngoing) {
      openedOngoing.current = true;
      ensureHomeTabPerfRun({
        kind: 'enter-ongoing',
        fromTab: 'startup',
        toTab: 'ongoing',
        source: 'mount',
      });
      markHomeTabPerf('overlay-visible', { tab: 'ongoing' });
      markHomeTabPerf('tab-active', { tab: 'ongoing' });
      const frame = requestAnimationFrame(() => {
        markHomeTabPerf('first-frame');
        finishHomeTabPerfRun();
      });
      return () => cancelAnimationFrame(frame);
    }

    if (wasOngoing) {
      markHomeTabPerf('ongoing-hidden');
      const frame = requestAnimationFrame(() => {
        markHomeTabPerf('first-frame');
        finishHomeTabPerfRun();
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [isOngoing]);

  const pagerTab =
    initialTabName === HomeTabName.ongoing ? HomeTabName.token : initialTabName;
  const initialIndex = TabbarLabels[pagerTab].index;

  // 直接挂载在非 Overview Tab（如创建/导入后直达 Token Tab）时不会触发 onIndexChange，主动预热对应可读 Store
  useEffect(() => {
    if (initialIndex > 0) {
      scheduleReadableAccountStoreWarmupForTab(initialIndex);
    }
  }, [initialIndex]);
  useRendererDetect({ name: 'TabsMultiAssets' });

  return (
    <View style={styles.container}>
      <View
        style={[styles.container, { marginTop: safeHeaderTop }]}
        pointerEvents={isOngoing ? 'none' : 'auto'}
        accessibilityElementsHidden={isOngoing}
        importantForAccessibility={isOngoing ? 'no-hide-descendants' : 'auto'}>
        <View style={styles.headerOverlay} pointerEvents="box-none">
          <RenderActivityBoundary
            active={isScreenFocused && !isOngoing}
            label="home-multi-assets-header">
            <TabsTopHeader />
            <HomeCustomMaterialTabBar />
          </RenderActivityBoundary>
        </View>
        <HomeTabsSwipeLock />
        <HomeSingleAssetPrefetcher />
        <MultiAssetsContainer
          ref={homeTabScrollerRef}
          ongoingScrollY={isOngoing ? ongoingScrollY : undefined}
          initialTabName={pagerTab}
          onIndexChange={onIndexChange}
          workletOnIndexDecimalChange={apisHomeTabIndex.onTabSvsChange}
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
                event.nativeEvent.pageScrollState !== 'idle';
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
            <HomeAssetTabContent name={HomeTabName.token}>
              <TokenList />
            </HomeAssetTabContent>
          </Tabs.Tab>
          <Tabs.Tab
            key={HomeTabName.defi}
            name={HomeTabName.defi}
            label={() => null}>
            <HomeAssetTabContent name={HomeTabName.defi}>
              <ProtocolList />
            </HomeAssetTabContent>
          </Tabs.Tab>
          <Tabs.Tab
            key={HomeTabName.nft}
            name={HomeTabName.nft}
            label={() => null}>
            <HomeAssetTabContent name={HomeTabName.nft}>
              <NFTList />
            </HomeAssetTabContent>
          </Tabs.Tab>
        </MultiAssetsContainer>
      </View>
      {/* Cover the pager without changing the opacity of its iOS glass header. */}
      {(isOngoing || openedOngoing.current) && (
        <View
          style={[
            styles.ongoing,
            { paddingTop: safeHeaderTop },
            !isOngoing && styles.hidden,
          ]}
          pointerEvents={isOngoing ? 'auto' : 'none'}
          accessibilityElementsHidden={!isOngoing}
          importantForAccessibility={
            isOngoing ? 'auto' : 'no-hide-descendants'
          }>
          <RenderActivityBoundary
            active={isScreenFocused && isOngoing}
            label="home-multi-assets-ongoing">
            <OngoingPage scrollY={ongoingScrollY} />
          </RenderActivityBoundary>
        </View>
      )}
    </View>
  );
};

const getStyles = createGetStyles2024(({ colors2024, isLight }) => ({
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
  ongoing: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors2024[isLight ? 'neutral-bg-2' : 'neutral-bg-1'],
  },
  hidden: {
    opacity: 0,
  },
  tabBoundary: {
    flex: 1,
  },
  tabBoundaryStale: {
    opacity: 0,
  },
}));
