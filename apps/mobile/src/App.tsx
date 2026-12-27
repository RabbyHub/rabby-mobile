import 'react-native-gesture-handler';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

// Keep the persisted diagnostics setting out of the production startup path.
if (isNonProductionDiagnosticsEnabled) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('@/store/entryFreezePersistence');
}
/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */
import AppNavigation from '@/AppNavigation';
import AppErrorBoundary from '@/components/ErrorBoundary';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import {
  ThemeProvider,
  createTheme,
} from '@rneui/themed/dist/config/ThemeProvider';
import React, { Suspense, useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootSiblingParent } from 'react-native-root-siblings';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import BigNumber from 'bignumber.js';
import { ThemeColors } from './constant/theme';
import { useSetupServiceStub } from './core/storage/serviceStoreStub';
import {
  useAppCouldRender,
  useBootstrapApp,
  useInitializeAppOnTop,
} from './hooks/useBootstrap';
import { AppProvider, loadSecurityChain } from './hooks/global';
import { ScreenSceneAccountProvider } from './hooks/accountsSwitcher';
import { useIAPListener } from './hooks/iap/useIAPListener';
import { useIncreaseTxCountOnAppTop } from './components/RateModal/hooks';
import { useUniversalLinkOnTop } from './hooks/universalLink';
import { useBizMockDeeplink } from './devtools/bizMock/useBizMockDeeplink';
import Safe from '@rabby-wallet/gnosis-sdk';
import {
  RerenderDetector,
  useRendererDetect,
} from './components/Perf/PerfDetector';
import { isEqual } from 'lodash';
import { svsLayout } from './hooks/useAppLayout';
import { openapi } from './core/request';
import { DEFAULT_RABBY_MOBILE_CODE, IS_ROZENITE_ENABLED } from './constant/env';
import { startSetupAppBeforeRenderDeferred } from './setup-app-before-render';
import { runAfterHomePostStartupReady } from './core/utils/homeStartupReady';
import { traceAndroidInstant } from './core/utils/androidTrace';
import { startLaunchPhase } from './startup/launchPlan';
import { StartupRuntimePanelHost } from './screens/Settings/components/StartupRuntimePanelHost';
import { NEED_DEVSETTINGBLOCKS } from './constant';
import { AnimatedBootSplash } from './components/BootSplash/AnimatedBootSplash';
import { RegressionScenarioHost } from '@/devtools/regressionScenarios/react';
import SafeWindowFrame from '@/components/SafeWindowFrame';

Safe.openapiService = openapi;

BigNumber.config({ EXPONENTIAL_AT: [-20, 100] });

const rneuiTheme = createTheme({
  lightColors: {
    grey4: ThemeColors.light['neutral-card-2'],
    grey5: ThemeColors.light['neutral-card-3'],
  },
  darkColors: {
    grey4: ThemeColors.dark['neutral-card-2'],
    grey5: ThemeColors.dark['neutral-card-3'],
  },
});

type AppProps = { rabbitCode: string };

const MemoziedAppNav = React.memo(AppNavigation);
const RozeniteDevTools = IS_ROZENITE_ENABLED
  ? require('./devtools/RozeniteDevTools').default
  : null;

const MainScreen = React.memo(({ rabbitCode }: AppProps) => {
  useInitializeAppOnTop();
  useSetupServiceStub();
  useUniversalLinkOnTop();
  useBizMockDeeplink();
  useIAPListener();
  useIncreaseTxCountOnAppTop({ isTop: true });

  useRendererDetect({ name: 'MainScreen' });

  const { couldRender } = useAppCouldRender();

  React.useEffect(() => {
    traceAndroidInstant('react.MainScreen.mounted');
  }, []);

  React.useEffect(() => {
    traceAndroidInstant('bootstrap.couldRender.changed', {
      couldRender,
    });
  }, [couldRender]);

  React.useEffect(() => {
    if (!couldRender) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelHomePostReadyWait: (() => void) | null = null;
    const frameId = requestAnimationFrame(() => {
      timeoutId = setTimeout(() => {
        cancelHomePostReadyWait = runAfterHomePostStartupReady(
          () => {
            startSetupAppBeforeRenderDeferred('home_post_startup_ready').catch(
              error => {
                console.error(
                  'startSetupAppBeforeRenderDeferred::error',
                  error,
                );
              },
            );
          },
          {
            fallbackMs: 5000,
            label: 'setup_before_render_deferred',
          },
        );
      }, 120);
    });

    return () => {
      cancelHomePostReadyWait?.();
      cancelAnimationFrame(frameId);
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [couldRender]);

  return (
    <AppProvider
      value={{ rabbitCode, securityChain: loadSecurityChain({ rabbitCode }) }}>
      <RerenderDetector name="UnderAppProvider" />
      <BottomSheetModalProvider>
        <ScreenSceneAccountProvider>
          {couldRender ? <MemoziedAppNav /> : null}
        </ScreenSceneAccountProvider>
      </BottomSheetModalProvider>
    </AppProvider>
  );
});

function SizeWatcher() {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const prevInsets = svsLayout.insets.value;
    if (isEqual(prevInsets, insets)) {
      return;
    }
    svsLayout.insets.value = insets;
  }, [insets]);

  return null;
}

function App({ rabbitCode: propRabbitCode }: AppProps): JSX.Element {
  const rabbitCode = __DEV__ ? DEFAULT_RABBY_MOBILE_CODE : propRabbitCode || '';
  useEffect(() => {
    traceAndroidInstant('react.App.mounted');
    startLaunchPhase();
  }, []);
  useBootstrapApp({ rabbitCode });

  return (
    <AppErrorBoundary>
      <ThemeProvider theme={rneuiTheme}>
        <SafeAreaProvider>
          <SafeWindowFrame>
            <RootSiblingParent>
              {RozeniteDevTools ? <RozeniteDevTools /> : null}
              <SizeWatcher />
              <Suspense fallback={null}>
                {/* TODO: measure to check if memory leak occured when refresh on iOS */}
                <GestureHandlerRootView style={{ flex: 1 }}>
                  {NEED_DEVSETTINGBLOCKS ? <StartupRuntimePanelHost /> : null}
                  <RegressionScenarioHost />
                  {/* read from native bundle on production */}
                  <MainScreen rabbitCode={rabbitCode} />
                </GestureHandlerRootView>
              </Suspense>
              <AnimatedBootSplash />
            </RootSiblingParent>
          </SafeWindowFrame>
        </SafeAreaProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

export default App;
