import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { autoLoginGasAccountIfNeeded } from '@/utils/autoLoginGasAccount';
import { createGetStyles2024 } from '@/utils/styles';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { clamp, useAnimatedStyle } from 'react-native-reanimated';

import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import * as apisAccount from '@/core/apis/account';
import {
  resetHomeStartupReady,
  scheduleHomeStartupReady,
  traceHomeStartupReady,
  useHomePostStartupReady,
} from '@/core/utils/homeStartupReady';
import {
  apisHomeTabIndex,
  HomeTabName,
  resetNavigationTo,
  TabbarLabels,
} from '@/hooks/navigation';
import { useSubscribePosition } from '@/hooks/perps/usePerpsStore';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import addressBalanceStore from '@/store/balance';
import { scene24hBalanceStore } from '@/store/balance24h';
import { resetFetchHistoryTxCount } from './hooks/history';
import { getReadyNavigationInstance } from '@/utils/navigation';
import { useRendererDetect } from '@/components/Perf/PerfDetector';
import { HomeGuidanceMultipleTabs } from '@/components2024/Animations/HomeGuidanceMultipleTabs';
import { deleteLongTimeCurveCache } from '@/utils/24balanceCurveCache';
import { deleteLongTime24hBalanceCache } from '@/utils/24hBalanceCache';
import { setIsFoldMultiChart } from '../Address/components/MultiAssets/RenderRow/CurveChart';
import { TabsMultiAssets } from '../Address/components/MultiAssets/TabsMultiAssets';
import { useSortAddressList } from '../Address/useSortAddressList';
import { useHomePositionAccounts } from '../Perps/components/PerpsMultiAssetPosition/useHomePositionAccounts';
import { useInitDetectDBAssets } from '../Search/useAssets';
import { storeApiAccounts } from '@/hooks/account';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { scheduleStartupTask } from '@/core/utils/startupScheduler';
import { markHomeContentReady } from '@/core/utils/homeStartupMilestones';
import { useHomeContentReadinessProjection } from '@/store/homePortfolio';

let hasStartedInitReadableAccountStoresIdleWarmup = false;
let hasStartedHomeSceneDerivedDataActivation = false;
const HOME_DB_STARTUP_CRITICAL_REASON = 'home_startup';

function cancelStartupTaskHandle(
  handle: ReturnType<typeof scheduleStartupTask> | undefined,
) {
  if (handle && typeof handle === 'object' && 'cancel' in handle) {
    const maybeCancelable = handle as { cancel?: unknown };
    if (typeof maybeCancelable.cancel === 'function') {
      maybeCancelable.cancel();
    }
  }
}

async function startInitReadableAccountStoresIdleWarmup() {
  if (hasStartedInitReadableAccountStoresIdleWarmup) {
    return;
  }

  const accounts = await storeApiAccounts.fetchAccounts();
  if (!accounts.length || hasStartedInitReadableAccountStoresIdleWarmup) {
    return;
  }

  hasStartedInitReadableAccountStoresIdleWarmup = true;
  try {
    const { startInitReadableAccountStores } = await import(
      '@/setup-app-before-render'
    );
    await startInitReadableAccountStores('all', 'home_idle_fallback');
  } catch (error) {
    hasStartedInitReadableAccountStoresIdleWarmup = false;
    throw error;
  }
}

async function startHomeSceneDerivedDataActivationWarmup() {
  if (hasStartedHomeSceneDerivedDataActivation) {
    return;
  }

  hasStartedHomeSceneDerivedDataActivation = true;
  try {
    const { startHomeSceneDerivedDataActivation } = await import(
      '@/store/homeSceneActivation'
    );
    await startHomeSceneDerivedDataActivation('home_post_startup_ready');
  } catch (error) {
    hasStartedHomeSceneDerivedDataActivation = false;
    throw error;
  }
}

const detectHasAccounts = async () => {
  const result = { redirectAction: null as Function | null };
  const hasAccountsInKeyring = await apisAccount.hasVisibleAccounts();

  if (!hasAccountsInKeyring) {
    result.redirectAction = () => {
      const navigation = getReadyNavigationInstance();
      navigation && resetNavigationTo(navigation, 'GetStarted');
    };
  }

  return result;
};

function startHomeDbLowPriorityHold() {
  let disposed = false;
  let isCriticalActive = false;
  let releaseHandle: ReturnType<typeof scheduleStartupTask> | undefined;
  let setCriticalMode: ((active: boolean, reason: string) => void) | null =
    null;

  const releaseCriticalMode = () => {
    if (!isCriticalActive) {
      return;
    }

    isCriticalActive = false;
    traceHomeStartupReady('home_db_low_priority_release', {
      reason: HOME_DB_STARTUP_CRITICAL_REASON,
    });

    if (setCriticalMode) {
      setCriticalMode(false, HOME_DB_STARTUP_CRITICAL_REASON);
      return;
    }

    import('@/databases/sync/scheduler')
      .then(({ setSyncSchedulerCriticalMode }) => {
        setSyncSchedulerCriticalMode(false, HOME_DB_STARTUP_CRITICAL_REASON);
      })
      .catch(error => {
        console.error('release Home DB low priority hold failed', error);
      });
  };

  import('@/databases/sync/scheduler')
    .then(({ setSyncSchedulerCriticalMode }) => {
      if (disposed) {
        return;
      }

      setCriticalMode = setSyncSchedulerCriticalMode;
      isCriticalActive = true;
      traceHomeStartupReady('home_db_low_priority_hold', {
        reason: HOME_DB_STARTUP_CRITICAL_REASON,
      });
      setSyncSchedulerCriticalMode(true, HOME_DB_STARTUP_CRITICAL_REASON);

      releaseHandle = scheduleStartupTask(
        releaseCriticalMode,
        STARTUP_TASKS.homeDbLowPriorityRelease,
      );
    })
    .catch(error => {
      console.error('start Home DB low priority hold failed', error);
    });

  return () => {
    disposed = true;
    cancelStartupTaskHandle(releaseHandle);
    releaseCriticalMode();
  };
}

// Overview and Ongoing share positions. Don't wait for either lazy tab or post-startup readiness.
function HomePerpsPositionSubscription() {
  const accounts = useHomePositionAccounts();
  const sortedAccounts = useSortAddressList(accounts);

  useSubscribePosition(sortedAccounts);

  return null;
}

function HomeDeferredLifecycle() {
  useInitDetectDBAssets();

  return null;
}

function HomeStartupReadyScheduler() {
  useEffect(() => {
    resetHomeStartupReady();
    traceHomeStartupReady('home_mount');
    const stopHomeDbLowPriorityHold = startHomeDbLowPriorityHold();
    const stopHomeStartupReady = scheduleHomeStartupReady();

    return () => {
      stopHomeStartupReady();
      stopHomeDbLowPriorityHold();
    };
  }, []);

  return null;
}

function HomeContentReadyScheduler() {
  const homePostStartupReady = useHomePostStartupReady();
  const hasSettledFirstContent = useHomeContentReadinessProjection(
    state => state.isReady,
  );

  useEffect(() => {
    if (!homePostStartupReady || !hasSettledFirstContent) {
      return;
    }
    markHomeContentReady('portfolio_first_content_settled');
  }, [hasSettledFirstContent, homePostStartupReady]);

  return null;
}

function HomeReadableAccountStoresBootstrap() {
  const homePostStartupReady = useHomePostStartupReady();

  useEffect(() => {
    if (!homePostStartupReady) {
      return;
    }

    const homeSceneHandle = scheduleStartupTask(
      () =>
        startHomeSceneDerivedDataActivationWarmup().catch(error => {
          console.error(
            'startHomeSceneDerivedDataActivationWarmup::error',
            error,
          );
          throw error;
        }),
      STARTUP_TASKS.homeSceneDerivedDataActivation,
    );

    const readableAccountHandle = scheduleStartupTask(
      () =>
        startInitReadableAccountStoresIdleWarmup().catch(error => {
          console.error(
            'startInitReadableAccountStoresIdleWarmup::error',
            error,
          );
          throw error;
        }),
      STARTUP_TASKS.readableAccountStoresIdleWarmup,
    );

    return () => {
      cancelStartupTaskHandle(homeSceneHandle);
      cancelStartupTaskHandle(readableAccountHandle);
    };
  }, [homePostStartupReady]);

  return null;
}

function HomePostStartupEffects({
  initialTabName,
}: {
  initialTabName: HomeTabName;
}) {
  const homePostStartupReady = useHomePostStartupReady();

  useEffect(() => {
    if (!homePostStartupReady) {
      return;
    }

    if (initialTabName !== HomeTabName.overview) {
      // 直接落到资产 Tab 时 Tab 0（HomeOverview）懒挂载未触发，补刷当前余额与 24h 涨跌以保持顶栏数据同步
      addressBalanceStore
        .fetchTotalBalance('from_cache')
        .catch(() => ({}))
        .then(balanceAccounts => {
          const balanceAddresses = Object.keys(balanceAccounts || {});
          scene24hBalanceStore.refresh24hAssets({
            addresses: balanceAddresses.length ? balanceAddresses : undefined,
            force: false,
            reason: 'manual_refresh',
          });
        });
    }

    const timeoutId = setTimeout(() => {
      deleteLongTimeCurveCache();
      deleteLongTime24hBalanceCache();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [homePostStartupReady, initialTabName]);

  useFocusEffect(
    useCallback(() => {
      if (!homePostStartupReady) {
        return;
      }

      // 上提到 MultiAddressHome，确保直达 Tab 2（HomeOverview 未挂载）时聚焦也能刷新 Pending 计数
      resetFetchHistoryTxCount().catch(() => {});

      (async () => {
        traceHomeStartupReady('home_has_visible_accounts_start');
        const { redirectAction } = await detectHasAccounts();
        traceHomeStartupReady('home_has_visible_accounts_end', {
          shouldRedirect: !!redirectAction,
        });
        if (redirectAction) {
          redirectAction();
        }
      })();
    }, [homePostStartupReady]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!homePostStartupReady) {
        return;
      }

      let cancelled = false;
      import('../GasAccount/hooks/atom')
        .then(({ storeApiGasAccount }) => {
          if (cancelled) {
            return;
          }

          storeApiGasAccount.scheduleSnapshotRefresh({
            reason: 'home_focus',
          });
          autoLoginGasAccountIfNeeded().catch(error => {
            console.error('autoLoginGasAccountIfNeeded error', error);
          });
        })
        .catch(error => {
          console.error('load gas account store api error', error);
        });

      return () => {
        cancelled = true;
      };
    }, [homePostStartupReady]),
  );

  if (!homePostStartupReady) {
    return null;
  }

  return (
    <>
      <HomeDeferredLifecycle />
      <HomeGuidanceMultipleTabs />
    </>
  );
}

function MultiAddressHome(): JSX.Element {
  const { styles, colors2024, isLight } = useTheme2024({
    getStyle,
  });
  const route =
    useRoute<GetNestedScreenRouteProp<'HomeNavigatorParamsList', 'Home'>>();
  const initialTabName =
    (route.params?.initialTabName as HomeTabName | undefined) ??
    HomeTabName.overview;
  const initialTabIndex = TabbarLabels[initialTabName]?.index ?? 0;
  const { safeHeaderTop } = useSafeSizes();
  const pageBackground = colors2024[isLight ? 'neutral-bg-2' : 'neutral-bg-1'];
  const bar = apisHomeTabIndex.svBottomBar;
  // The pager starts below the status bar. Extend Ongoing's fill over that inset.
  const ongoingInsetStyle = useAnimatedStyle(() => ({
    opacity: clamp(bar.value.slot - 1, 0, 1),
  }));
  useRendererDetect({ name: 'MultiAddressHome' });

  useEffect(() => {
    // The pager mounts already at initialTabIndex, so it never reports a settle
    // here; publish the reset so the shared index/name matches the target tab.
    apisHomeTabIndex.resetTabIndex(initialTabIndex, initialTabName);
    // 首页重新挂载（含锁屏解锁重进）时收起大曲线，避免 All Wallets 解锁误发 Top 10 曲线请求
    setIsFoldMultiChart(true);
  }, [initialTabIndex, initialTabName]);

  return (
    <NormalScreenContainer2024
      type="linear"
      noHeader
      linearProp={{
        colors: [colors2024['neutral-bg-1'], pageBackground],
        locations: [0, 1],
        start: { x: 0.5, y: 0 },
        end: { x: 0.5, y: 0.26 },
      }}
      // Start the whole home scroll area below the status-bar inset. On the
      // Duo outer screen safe-area-context reports `top = 0` while the native
      // header still reserves ~38pt, so use the same effective value as the
      // container instead of the raw safe-area top.
      overwriteStyle={{ paddingTop: safeHeaderTop }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.statusBarInset,
          { height: safeHeaderTop, backgroundColor: pageBackground },
          ongoingInsetStyle,
        ]}
      />
      <View
        style={[styles.paddingContainer]}
        onTouchStart={() => {
          setIsFoldMultiChart(true);
        }}>
        <TabsMultiAssets initialTabName={initialTabName} />
      </View>

      <HomePerpsPositionSubscription />
      <HomeStartupReadyScheduler />
      <HomeContentReadyScheduler />
      <HomeReadableAccountStoresBootstrap />
      <HomePostStartupEffects initialTabName={initialTabName} />
    </NormalScreenContainer2024>
  );
}

const getStyle = createGetStyles2024(() => ({
  statusBarInset: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  paddingContainer: {
    paddingHorizontal: 0,
    flex: 1,
    flexGrow: 1,
  },
}));

export default MultiAddressHome;
