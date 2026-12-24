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
  useIsHomeAssetTab,
  useIsHomeOngoing,
} from '@/hooks/navigation';
import { HomeCustomMaterialTabBar } from '@/screens/Home/components/CustomTabBar';
import { TabsTopHeader } from '@/screens/Home/components/OverviewTopHeader';
import { useCollapsibleScene } from '@rabby-wallet/rn-collapsible-scene-view';
import { NFTList } from './NFTList';
import { ProtocolList } from './ProtocolList';
import { TokenList } from './TokenList';
import { HomeOverview } from '@/screens/Home/components/HomeOverview';
import { OngoingPage } from '@/screens/Home/components/OngoingPage';
import { useIsHomeFeatureEditing } from '@/screens/Home/hooks/homeFeatureLayout';
import { homeDrawerAnimateMutable } from '@/screens/Home/hooks/useHomeDrawerAnimate';
import {
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated';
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
  chromeBackdrop?: React.ReactNode;
}
import { HomeSceneContainer } from '@/screens/Home/components/scene/HomeSceneContainer';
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

const HomeTabActivityBoundary = ({
  children,
  name,
}: {
  children: ReactNode;
  name: HomeTabName;
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { activeTab: focusedTab } = useCollapsibleScene();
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
  return (
    <HomeTabActivityBoundary name={name}>{children}</HomeTabActivityBoundary>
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

export const TabsMultiAssets: React.FC<TabMultiAssetsProps> = ({
  initialTabName = HomeTabName.overview,
  chromeBackdrop,
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const isScreenFocused = useIsFocused();
  const { safeHeaderTop } = useSafeSizes();

  const isOngoing = useIsHomeOngoing();
  const ongoingScrollY = useSharedValue(0);
  const openedOngoing = React.useRef(false);
  useEffect(() => {
    if (isOngoing) {
      openedOngoing.current = true;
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
  const swipeEnabled = !isEditing && !isSecondFloorUp;

  const pages = React.useMemo(
    () => ({
      [HomeTabName.overview]: (
        <HomeTabActivityBoundary name={HomeTabName.overview}>
          <HomeOverview />
        </HomeTabActivityBoundary>
      ),
      [HomeTabName.token]: (
        <HomeAssetTabContent name={HomeTabName.token}>
          <TokenList />
        </HomeAssetTabContent>
      ),
      [HomeTabName.defi]: (
        <HomeAssetTabContent name={HomeTabName.defi}>
          <ProtocolList />
        </HomeAssetTabContent>
      ),
      [HomeTabName.nft]: (
        <HomeAssetTabContent name={HomeTabName.nft}>
          <NFTList />
        </HomeAssetTabContent>
      ),
    }),
    [],
  );

  useRendererDetect({ name: 'TabsMultiAssets' });

  return (
    <View style={styles.container}>
      <View
        style={[styles.container, { marginTop: safeHeaderTop }]}
        pointerEvents={isOngoing ? 'none' : 'auto'}
        accessibilityElementsHidden={isOngoing}
        importantForAccessibility={isOngoing ? 'no-hide-descendants' : 'auto'}>
        <HomeSceneContainer
          chromeBackdrop={chromeBackdrop}
          header={<TabsTopHeader />}
          initialTabName={pagerTab}
          onTabSelected={scheduleReadableAccountStoreWarmupForTab}
          pages={pages}
          swipeEnabled={swipeEnabled}
          tabBar={<HomeCustomMaterialTabBar />}
        />
        <HomeSingleAssetPrefetcher />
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
