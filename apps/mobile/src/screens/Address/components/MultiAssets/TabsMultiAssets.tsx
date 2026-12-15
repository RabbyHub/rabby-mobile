import React, { useCallback, useEffect, useState, type ReactNode } from 'react';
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
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { RenderActivityBoundary } from '@/hooks/storeActivity/RenderActivityBoundary';
import { useRegressionScenario } from '@/devtools/regressionScenarios/react';

interface TabMultiAssetsProps {}

import { HomeTabName as TabName } from '@/hooks/navigation';
import { MultiAssetsContainer } from '@/components/customized/react-native-collapsible-tab-view/MultiAssetsContainer';
export { HomeTabName as TabName } from '@/hooks/navigation';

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

// Keep the NFT header ready for swipes in both directions.
const NftChromeCopyBoundary = ({ children }: { children: ReactNode }) => {
  const focusedTab = useFocusedTab();
  const isScreenFocused = useIsFocused();
  const active =
    isScreenFocused &&
    (focusedTab === TabName.nft || focusedTab === TabName.ongoing);

  return (
    <RenderActivityBoundary active={active} label="home-nft-chrome-copy">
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

export const TabsMultiAssets: React.FC<TabMultiAssetsProps> = () => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const isScreenFocused = useIsFocused();
  const eagerTabNames = useHomeEagerTabs();

  const handleTabChange = useCallback(
    ({ prevIndex, index }: { prevIndex: number; index: number }) => {
      // 在前两个tab之间切换
    },
    [],
  );
  useRendererDetect({ name: 'TabsMultiAssets' });

  const { width } = useWindowDimensions();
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
  const headerIndex = useSharedValue(0);
  const headerTravel = useSharedValue(0);
  const handoverAt =
    TabbarLabels[HomeTabName.nft].index + HEADER_HANDOVER_EPSILON;

  // NFT ↔ Ongoing uses the copy carried by the native page. On a direct iOS
  // jump NFT isn't on screen, so slide the original header with its endpoint.
  const chromeStyle = useAnimatedStyle(() => {
    const handedOver = headerIndex.value > handoverAt;
    const travel = headerTravel.value;
    return {
      transform: [
        { translateX: Math.round(-travel * width * PIXEL_RATIO) / PIXEL_RATIO },
      ],
      opacity: handedOver ? 0 : 1,
      pointerEvents: handedOver || travel > 0 ? 'none' : 'box-none',
    };
  }, [handoverAt, width]);

  const chromeCopyStyle = useAnimatedStyle(
    () => ({
      opacity: headerIndex.value > handoverAt ? 1 : 0,
    }),
    [handoverAt],
  );

  return (
    <Animated.View style={[styles.container, entranceStyle]}>
      <Animated.View style={[styles.headerOverlay, chromeStyle]}>
        <RenderActivityBoundary
          active={isScreenFocused}
          label="home-multi-assets-header">
          <TabsTopHeader indexDecimal={headerIndex} />
        </RenderActivityBoundary>
        <HomeCustomMaterialTabBar indexDecimal={headerIndex} />
      </Animated.View>
      <HomeTabsSwipeLock />
      <MultiAssetsContainer
        ref={homeTabScrollerRef}
        onIndexChange={onIndexChange}
        onTabChange={handleTabChange}
        // renderHeader={renderTabHeaderStub}
        workletOnIndexDecimalChange={ctx => {
          'worklet';
          headerIndex.value = ctx.frame.headerIndex;
          headerTravel.value = ctx.frame.headerTravel;
          apisHomeTabIndex.onTabSvsChange(
            ctx.indexDecimal,
            ctx.tabName as HomeTabName,
            ctx.frame,
            ctx.directJump,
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
          onPageSelected: event => {
            apisHomeTabIndex.publishSettledIndex(event.nativeEvent.position);
          },
          // scrollEnabled: !accountToShowReceiveTip,
        }}
        eagerTabNames={eagerTabNames}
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
            <View style={styles.pageUnderChrome}>
              <TokenList />
            </View>
          </HomeTabActivityBoundary>
        </Tabs.Tab>
        <Tabs.Tab key={TabName.defi} name={TabName.defi} label={() => null}>
          <HomeTabActivityBoundary name={TabName.defi}>
            <View style={styles.pageUnderChrome}>
              <ProtocolList />
            </View>
          </HomeTabActivityBoundary>
        </Tabs.Tab>
        <Tabs.Tab key={TabName.nft} name={TabName.nft} label={() => null}>
          <View style={styles.page}>
            <HomeTabActivityBoundary name={TabName.nft}>
              <View style={styles.pageUnderChrome}>
                <NFTList />
              </View>
            </HomeTabActivityBoundary>
            <NftChromeCopyBoundary>
              <Animated.View
                pointerEvents="none"
                style={[styles.chromeCopy, chromeCopyStyle]}>
                <TabsTopHeader />
                <StaticHomeChromeStrip />
              </Animated.View>
            </NftChromeCopyBoundary>
          </View>
        </Tabs.Tab>
        <Tabs.Tab
          key={TabName.ongoing}
          name={TabName.ongoing}
          label={() => null}>
          <HomeTabActivityBoundary name={TabName.ongoing}>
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
}));
