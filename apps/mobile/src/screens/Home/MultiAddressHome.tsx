import { notificationPreferences } from '@/core/notifications/preferences';
import { APP_FEATURE_SWITCH } from '@/constant';
import { useTheme2024 } from '@/hooks/theme';
import { autoLoginGasAccountIfNeeded } from '@/utils/autoLoginGasAccount';
import { createGetStyles2024 } from '@/utils/styles';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect } from 'react';
import { View } from 'react-native';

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
  resolveHomeTabName,
  TabbarLabels,
} from '@/hooks/navigation';
import { useSubscribePosition } from '@/hooks/perps/usePerpsStore';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import addressBalanceStore from '@/store/balance';
import { scene24hBalanceStore } from '@/store/balance24h';
import { resetFetchHistoryTxCount } from './hooks/history';
import { resetHomeDrawerAnimateState } from './hooks/useHomeDrawerAnimate';
import { getReadyNavigationInstance } from '@/utils/navigation';
import { useRendererDetect } from '@/components/Perf/PerfDetector';
import { deleteLongTimeCurveCache } from '@/utils/24balanceCurveCache';
import { deleteLongTime24hBalanceCache } from '@/utils/24hBalanceCache';
import { setIsFoldMultiChart } from '../Address/components/MultiAssets/RenderRow/CurveChart';
import { TabsMultiAssets } from '../Address/components/MultiAssets/TabsMultiAssets';
import { useSortAddressList } from '../Address/useSortAddressList';
import { HomePerpsCloseHost } from '../Perps/components/HomePerpsClose';
import { useHomePositionAccounts } from '../Perps/components/PerpsMultiAssetPosition/useHomePositionAccounts';
import { useInitDetectDBAssets } from '../Search/useAssets';
import { storeApiAccounts } from '@/hooks/account';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { scheduleStartupTask } from '@/core/utils/startupScheduler';
import { markHomeContentReady } from '@/core/utils/homeStartupMilestones';
import { useHomeContentReadinessProjection } from '@/store/homePortfolio';
import { useBootSplashEntryReadyOnMount } from '@/components/BootSplash/useBootSplashEntryReadyOnMount';

let hasStartedInitReadableAccountStoresIdleWarmup = false;
let hasStartedHomeSceneDerivedDataActivation = false;
let mountedMultiAddressHomeCount = 0;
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

const FirstHomeNotificationPrompt = React.lazy(
  () => import('./components/FirstHomeNotificationPrompt'),
);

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

  if (
    APP_FEATURE_SWITCH.transactionNotification &&
    homePostStartupReady &&
    hasSettledFirstContent &&
    notificationPreferences.getState().firstHomePrompt === 'pending'
  ) {
    return (
      <React.Suspense fallback={null}>
        <FirstHomeNotificationPrompt />
      </React.Suspense>
    );
  }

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

  return <HomeDeferredLifecycle />;
}

function MultiAddressHome(): JSX.Element {
  useBootSplashEntryReadyOnMount();
  const { styles, isLight } = useTheme2024({
    getStyle,
  });
  const route =
    useRoute<GetNestedScreenRouteProp<'HomeNavigatorParamsList', 'Home'>>();
  const initialTabName = resolveHomeTabName(route.params?.initialTabName);
  const initialTabIndex = TabbarLabels[initialTabName].index;
  useRendererDetect({ name: 'MultiAddressHome' });

  useEffect(() => {
    mountedMultiAddressHomeCount += 1;
    // 首页重挂载（如二楼进入设置后锁屏解锁、添加钱包 reset 回首页）时，
    // 必须重置二楼抽屉的全局动画共享值，避免新首页停在二楼展开态导致卡死。
    resetHomeDrawerAnimateState();

    return () => {
      mountedMultiAddressHomeCount = Math.max(
        0,
        mountedMultiAddressHomeCount - 1,
      );
      if (mountedMultiAddressHomeCount === 0) {
        resetHomeDrawerAnimateState({ includeLayout: true });
      }
    };
  }, []);

  useEffect(() => {
    // The pager mounts already at initialTabIndex, so it never reports a settle
    // here; publish the reset so the shared index/name matches the target tab.
    apisHomeTabIndex.resetTabIndex(initialTabIndex, initialTabName);
    // 首页重新挂载（含锁屏解锁重进）时收起大曲线，避免 All Wallets 解锁误发 Top 10 曲线请求
    setIsFoldMultiChart(true);
  }, [initialTabIndex, initialTabName]);

  return (
    <NormalScreenContainer2024
      // One flat color behind both floors: the second floor has no
      // background of its own and shows this one.
      type={isLight ? 'bg2' : 'bg1'}
      noHeader
      // TabsMultiAssets insets the content, not the full-height page background.
      overwriteStyle={styles.fullHeight}>
      <View
        style={[styles.paddingContainer]}
        onTouchStart={() => {
          setIsFoldMultiChart(true);
        }}>
        <TabsMultiAssets initialTabName={initialTabName} />
      </View>

      <HomePerpsPositionSubscription />
      <HomePerpsCloseHost />
      <HomeStartupReadyScheduler />
      <HomeContentReadyScheduler />
      <HomeReadableAccountStoresBootstrap />
      <HomePostStartupEffects initialTabName={initialTabName} />
    </NormalScreenContainer2024>
  );
}

const getStyle = createGetStyles2024(() => ({
  fullHeight: {
    paddingTop: 0,
  },
  paddingContainer: {
    paddingHorizontal: 0,
    flex: 1,
    flexGrow: 1,
  },
}));

export default MultiAddressHome;
