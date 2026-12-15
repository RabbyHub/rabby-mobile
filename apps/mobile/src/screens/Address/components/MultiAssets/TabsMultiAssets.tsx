import React, { useCallback, useEffect, useState, type ReactNode } from 'react';
import { InteractionManager, View } from 'react-native';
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
import { useIsHomeFeatureEditing } from '@/screens/Home/hooks/homeFeatureLayout';
import { homeDrawerAnimateMutable } from '@/screens/Home/hooks/useHomeDrawerAnimate';
import { runOnJS, useAnimatedReaction } from 'react-native-reanimated';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';

interface TabMultiAssetsProps {
  initialTabName?: HomeTabName;
}

import { HomeTabName as TabName } from '@/hooks/navigation';
import { MultiAssetsContainer } from '@/components/customized/react-native-collapsible-tab-view/MultiAssetsContainer';
export { HomeTabName as TabName } from '@/hooks/navigation';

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
  apisHomeTabIndex.publishSettledIndex(idx);
  scheduleReadableAccountStoreWarmupForTab(idx);
};

const HomeTabActivityBoundary = ({
  children,
  name,
}: {
  children: ReactNode;
  name: HomeTabName;
}) => {
  const focusedTab = useFocusedTab();
  const isScreenFocused = useIsFocused();
  const regressionScenario = useRegressionScenario<'Home'>();
  const active = isScreenFocused && focusedTab === name;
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

  return (
    <RenderActivityBoundary active={active} label={`home-multi-assets-${name}`}>
      {children}
    </RenderActivityBoundary>
  );
};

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

  // 直接挂载在非 Overview Tab（如创建/导入后直达 Token Tab）时不会触发 onIndexChange，主动预热对应可读 Store
  useEffect(() => {
    const initialIndex = TabbarLabels[initialTabName]?.index ?? 0;
    if (initialIndex > 0) {
      scheduleReadableAccountStoreWarmupForTab(initialIndex);
    }
  }, [initialTabName]);

  const handleTabChange = useCallback(
    ({ prevIndex, index }: { prevIndex: number; index: number }) => {
      // 在前两个tab之间切换
    },
    [],
  );
  useRendererDetect({ name: 'TabsMultiAssets' });

  return (
    <View style={styles.container}>
      <RenderActivityBoundary
        active={isScreenFocused}
        label="home-multi-assets-header">
        <TabsTopHeader />
      </RenderActivityBoundary>
      <HomeCustomMaterialTabBar />
      <HomeTabsSwipeLock />
      <MultiAssetsContainer
        ref={homeTabScrollerRef}
        initialTabName={initialTabName}
        onIndexChange={onIndexChange}
        onTabChange={handleTabChange}
        // renderHeader={renderTabHeaderStub}
        workletOnIndexDecimalChange={ctx => {
          'worklet';
          apisHomeTabIndex.onTabSvsChange(
            ctx.indexDecimal,
            ctx.tabName as HomeTabName,
          );
        }}
        renderHeader={() => null}
        renderTabBar={() => null}
        // renderTabBar={renderTabBar}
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
          // scrollEnabled: !accountToShowReceiveTip,
        }}
        containerStyle={styles.tabsContainer}
        headerContainerStyle={styles.headerContainer}>
        <Tabs.Tab
          key={TabName.overview}
          name={TabName.overview}
          label={() => null}>
          <HomeTabActivityBoundary name={TabName.overview}>
            <HomeOverview />
          </HomeTabActivityBoundary>
        </Tabs.Tab>

        <Tabs.Tab key={TabName.token} name={TabName.token} label={() => null}>
          <HomeTabActivityBoundary name={TabName.token}>
            <TokenList />
          </HomeTabActivityBoundary>
        </Tabs.Tab>
        <Tabs.Tab key={TabName.defi} name={TabName.defi} label={() => null}>
          <HomeTabActivityBoundary name={TabName.defi}>
            <ProtocolList />
          </HomeTabActivityBoundary>
        </Tabs.Tab>
        <Tabs.Tab key={TabName.nft} name={TabName.nft} label={() => null}>
          <HomeTabActivityBoundary name={TabName.nft}>
            <NFTList />
          </HomeTabActivityBoundary>
        </Tabs.Tab>
      </MultiAssetsContainer>
    </View>
  );
};

const getStyles = createGetStyles2024(() => ({
  container: {
    position: 'relative',
    flex: 1,
    // paddingTop: safeAreaInsets.top,
  },
  tabsContainer: {
    flex: 1,
    // marginTop: safeAreaInsets.top,
    // ...makeDebugBorder('blue'),
  },
  headerContainer: {
    backgroundColor: 'transparent',
    shadowColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
}));
