import { withScreenPropsInjection } from '@/devtools/screenRegistry/screenInjection';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { createCustomNativeStackNavigator as createNativeStackNavigator } from '@/utils/CustomNativeStackNavigator';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  NavigationIndependentTree,
} from '@react-navigation/native';
import React, { useCallback } from 'react';
import {
  BackHandler,
  InteractionManager,
  StyleSheet,
  View,
} from 'react-native';
import * as Sentry from '@sentry/react-native';
import { useAppTheme, useThemeColors } from '@/hooks/theme';

import { navigationRef } from '@/utils/navigation';
import { RootNames } from './constant/layout';
import {
  apisHomeTabIndex,
  UnlockUIManager,
  useStackScreenConfig,
} from './hooks/navigation';
import { analytics } from './utils/analytics/ga4';

import { AppStatusBar } from './components/AppStatusBar';
import AutoLockView from './components/AutoLockView';
import { GlobalBottomSheetModal } from './components/GlobalBottomSheetModal/GlobalBottomSheetModal';
import { GlobalBottomSheetModal2024 } from './components2024/GlobalBottomSheetModal/GlobalBottomSheetModal';
import { useAppUnlocked } from './hooks/useLock';
import { resolveWalletEntryDestination } from './core/utils/walletEntryState';

import type {
  AccountNavigatorParamList,
  RootStackParamsList,
} from './navigation-type';

// import { GlobalAccountSwitcherStub } from './components/AccountSwitcher/SheetModal';
import { toast } from './components2024/Toast';
import RNHelpers from './core/native/RNHelpers';
import { IS_IOS } from './core/native/utils';
import {
  MyBundleScreen,
  NFTDetailScreen,
  NotFoundScreen,
  ScannerScreen,
  TokenDetailScreen,
  TokenMarketInfoScreen,
} from '@/perfs/loadables/screens';
import { NftDetailHeader } from '@/screens/NftDetail/NftDetailHeader';
import UnlockScreen from '@/screens/Unlock/Unlock';
import { TokenDetailHeader } from '@/screens/TokenDetail/components/HeaderArea';
import SetupWallet from '@/screens/Address/SetupWallet';
import SelectImportMethod from '@/screens/Address/SelectImportMethod';
import ImportRabbyWallet from '@/screens/Address/ImportRabbyWallet';
import { ImportSecret } from '@/screens/Address/ImportSecret';
import MoreImportMethods from '@/screens/Address/MoreImportMethods';
import SelectAddMethod from '@/screens/Address/SelectAddMethod';
import { AutoFitCenterHeader } from '@/components/AutoFitCenterHeader';
import Backup from '@/screens/Address/Backup';
import BiometricsStubModal from './components/AuthenticationModal/BiometricsStubModal';
import { ScreenshotFeedbackHost } from './components/Screenshot/SubmitFeedback/GlobalHost';
import { perfEvents } from './core/utils/perf';
import { hasBootSplashExited } from './core/utils/bootSplashExit';
import { RefLikeObject } from './utils/type';
import { useRendererDetect } from './components/Perf/PerfDetector';
import { useTranslation } from 'react-i18next';
import {
  AliasNameEditModal,
  ApprovalTokenDetailSheetModalStub,
  BackgroundSecureBlurView,
  BottomSheetBrowser,
  BottomSheetDappInfoPopup,
  BrowserFavoritePopup,
  BrowserManagePopup,
  DuplicateAddressModal,
  FloatingDbSyncSummaryPanel,
  FloatingDiagnosticsPanel,
  FloatingKeyringRuntimePanel,
  FloatingOpenApiSummaryPanel,
  FloatingStartupTaskSummaryPanel,
  GlobalMiniApproval,
  GlobalMiniSignTypedDataPortal,
  GlobalSecurityTipStubModal,
  GlobalSignerPortal,
  GlobalTipsPopup,
  QrCodeModal,
  ToggleCollateralModal,
  UpgradePromptModal,
  WalletConnectModalHost,
  WideScreenDebugPanel,
} from '@/perfs/loadables/appNavigationGlobals';
import {
  AddressNavigator,
  DappsNavigator,
  HomeNonTabNavigator,
  SettingNavigator,
  TestkitsNavigator,
  TransactionNavigator,
} from '@/perfs/loadables/navigators';
import { SingleAddressNavigator } from '@/screens/Navigators/SingleAddressNavigator';
import { HomeScreenNavigator } from '@/perfs/loadables/homeRootNavigator';
import { GetStartedNavigator } from './screens/Navigators/GetStartedNavigator';
import { APP_TEST_PASSWORD, NEED_DEVSETTINGBLOCKS } from './constant';
import { startReadableAccountBootstrapWarmups } from './setup-app-before-render';
import { useHomePostStartupReady } from './core/utils/homeStartupReady';
import { FeedbackHistoryHost } from './components/Screenshot/FeedbackHistory/GlobalHost';
import { setServiceRuntimeDiagnosticsContextProvider } from './core/serviceApi/serviceRuntimeDiagnostics';
import {
  withRegressionScenario,
  withScreenErrorBoundary,
} from '@/devtools/regressionScenarios/react';
import { createAutoUnlockPresentationPolicy } from '@/utils/autoUnlockPresentationPolicy';
import { browserPerpsNavigation } from '@/hooks/browser/browserPerpsNavigation';

const RootStack = createNativeStackNavigator<RootStackParamsList>();
const AccountStack = createNativeStackNavigator<AccountNavigatorParamList>();
const LazyWalletRescueScreen = React.lazy(
  () => import('@/screens/WalletRescue/WalletRescue'),
);

function WalletRescueRoute() {
  return (
    <React.Suspense fallback={null}>
      <LazyWalletRescueScreen />
    </React.Suspense>
  );
}

const autoUnlockPresentationPolicy = createAutoUnlockPresentationPolicy({
  isIOS: IS_IOS,
  bootSplashExited: hasBootSplashExited(),
  setPresentationReady: ready =>
    UnlockUIManager.setAutoUnlockPresentationReady(ready),
});
const RegressionUnlockScreen = withRegressionScenario(UnlockScreen, {
  screen: 'Unlock',
  injectProps: context => ({
    regressionScenario: {
      runId: context.runId,
      autoSubmit:
        context.scenario === 'lock-unlock' &&
        context.params.autoSubmit === 'true',
      claimAutoSubmit: () => context.claimOnce('unlock-password-auto-submit'),
      skipBiometricsEnrollmentPrompt: context.scenario === 'lock-unlock',
      password: APP_TEST_PASSWORD,
      report: context.report,
    },
  }),
});

const RootAnimOptions: React.ComponentProps<
  typeof RootStack.Navigator
>['screenOptions'] &
  object = {
  animation: 'none',
  animationDuration: 200,
};

const REST_COUNTS = {
  CANT_EXIT: 10,
  ON_EXIT: -1,
  PRE_EXIT: 0,
};

const backRestCountRef = {
  current: REST_COUNTS.CANT_EXIT,
  resetTimer: null as ReturnType<typeof setTimeout> | null,
};

const getBackRestCount = () => {
  return backRestCountRef.current;
};

const setBackRestCount = (value: number) => {
  backRestCountRef.current = value;
};

const setBackStage = (
  stage: (typeof REST_COUNTS)[keyof typeof REST_COUNTS],
) => {
  backRestCountRef.current = stage;
  if (stage !== REST_COUNTS.CANT_EXIT) {
    backRestCountRef.resetTimer = setTimeout(() => {
      setBackRestCount(REST_COUNTS.CANT_EXIT);
    }, 2500);
  }
};

function atHome() {
  return navigationRef.getCurrentRoute()?.name === RootNames.Home;
}
function atHomeFirstTab() {
  return atHome() && apisHomeTabIndex.isHomeAtFirstTab();
}

const PREVENT_GESTURE_BOOL = true;

function useDetermineExitAppOnPressBack() {
  React.useEffect(() => {
    /**
     * in fact, BackHandler.addEventListener('hardwareBackPress', backAction) is not working on iOS,
     * we just put it here for the sake of robustness.
     */
    if (IS_IOS) {
      return;
    }

    const backAction = () => {
      if (atHome()) {
        if (!atHomeFirstTab()) {
          perfEvents.emit('NAV_BACK_ON_HOME');
          return PREVENT_GESTURE_BOOL;
        }
      }

      // not prevent by default
      const finalRet = !PREVENT_GESTURE_BOOL;

      const restCount = getBackRestCount();
      const navigationInst = navigationRef.current;
      if (navigationInst && !navigationInst?.canGoBack()) {
        /* if (restCount > REST_COUNTS.PRE_EXIT) {
          toast.info('Press back 2 times to exit');
          setBackStage(REST_COUNTS.ON_EXIT);
        } else  */ if (restCount >= REST_COUNTS.PRE_EXIT) {
          toast.info('Press back again to exit');
          setBackStage(REST_COUNTS.ON_EXIT);
        } else if (restCount === REST_COUNTS.ON_EXIT) {
          try {
            RNHelpers.forceExitApp();
            return PREVENT_GESTURE_BOOL;
          } catch (error) {
            console.error(error);
            Sentry.captureException(
              new Error(`exit app failed, ${JSON.stringify(error)}`),
            );
            // BackHandler.exitApp();
            return finalRet;
          }
        }

        return PREVENT_GESTURE_BOOL;
      } else {
        setBackStage(REST_COUNTS.CANT_EXIT);
      }

      return finalRet;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction,
    );

    return () => backHandler.remove();
  }, []);
}

const onRouteChange = (
  _currentRouteName?: string,
  previousRouteName = routeNameRef.current,
) => {
  const currentRouteName =
    _currentRouteName || navigationRef.getCurrentRoute()?.name;
  routeNameRef.current = currentRouteName;

  perfEvents.emit('EVENT_ROUTE_CHANGE', {
    currentRouteName,
    previousRouteName: previousRouteName ?? undefined,
  });
  autoUnlockPresentationPolicy.onRouteChange(
    currentRouteName === RootNames.Unlock,
  );
};

const onStateChange: React.ComponentProps<
  typeof NavigationContainer
>['onStateChange'] &
  object = _navState => {
  const previousRouteName = routeNameRef?.current;
  const currentRouteName = navigationRef?.current?.getCurrentRoute()?.name;

  if (previousRouteName !== currentRouteName) {
    onRouteChange(currentRouteName, previousRouteName);

    analytics.logScreenView({
      screen_name: currentRouteName || '',
      screen_class: currentRouteName || '',
    });
  }
  routeNameRef.current = currentRouteName;
};

const routeNameRef: RefLikeObject<string | undefined | null> = { current: '' };

type DeferredGlobalsSlot = 'navigation-pre' | 'navigation-post';
const DEFERRED_GLOBALS_AFTER_UNLOCK_DELAY_MS = 800;

function useRenderDeferredGlobalsAfterFirstUnlock(isAppUnlocked: boolean) {
  const [hasUnlockedOnce, setHasUnlockedOnce] = React.useState(isAppUnlocked);

  React.useEffect(() => {
    if (!isAppUnlocked || hasUnlockedOnce) {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const interactionHandle = InteractionManager.runAfterInteractions(() => {
      timeoutId = setTimeout(() => {
        setHasUnlockedOnce(true);
      }, DEFERRED_GLOBALS_AFTER_UNLOCK_DELAY_MS);
    });

    return () => {
      interactionHandle.cancel?.();
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [hasUnlockedOnce, isAppUnlocked]);

  React.useEffect(() => {
    if (isAppUnlocked) {
      return;
    }

    setHasUnlockedOnce(false);
  }, [isAppUnlocked]);

  return hasUnlockedOnce;
}

function useReadableAccountWarmupsOnHomeVisible({
  shouldWarmupReadableAccounts,
  hasVisibleAccounts,
  homePostStartupReady,
}: {
  shouldWarmupReadableAccounts: boolean;
  hasVisibleAccounts: boolean;
  homePostStartupReady: boolean;
}) {
  const startedRef = React.useRef(false);

  React.useEffect(() => {
    if (
      startedRef.current ||
      !shouldWarmupReadableAccounts ||
      !hasVisibleAccounts ||
      !homePostStartupReady
    ) {
      return;
    }

    startedRef.current = true;
    startReadableAccountBootstrapWarmups().catch(error => {
      startedRef.current = false;
      console.error('useReadableAccountWarmupsOnHomeVisible::error', error);
    });
  }, [shouldWarmupReadableAccounts, hasVisibleAccounts, homePostStartupReady]);
}

function AppNavigationDeferredGlobals({
  slot,
  enabled,
}: {
  slot: DeferredGlobalsSlot;
  enabled: boolean;
}) {
  if (!enabled) {
    return null;
  }

  if (slot === 'navigation-pre') {
    return (
      <>
        <DuplicateAddressModal />
        <AliasNameEditModal />
        <QrCodeModal />
      </>
    );
  }

  if (slot === 'navigation-post') {
    return (
      <>
        <BiometricsStubModal />
      </>
    );
  }

  return null;
}

function AppNavigationOverlayGlobals({
  deferredGlobalsEnabled,
  postUnlockGlobalsEnabled,
}: {
  deferredGlobalsEnabled: boolean;
  postUnlockGlobalsEnabled: boolean;
}) {
  const showDiagnostics = NEED_DEVSETTINGBLOCKS;

  return (
    <>
      <ScreenshotFeedbackHost />
      <FeedbackHistoryHost />
      {postUnlockGlobalsEnabled && <ToggleCollateralModal />}

      {/** @warning put all business stub components before this modal */}
      {deferredGlobalsEnabled && <GlobalSecurityTipStubModal />}
      {postUnlockGlobalsEnabled && <UpgradePromptModal />}
      {showDiagnostics && <FloatingDiagnosticsPanel />}
      {showDiagnostics && <FloatingDbSyncSummaryPanel />}
      {showDiagnostics && <FloatingKeyringRuntimePanel />}
      {showDiagnostics && <FloatingOpenApiSummaryPanel />}
      {showDiagnostics && <FloatingStartupTaskSummaryPanel />}
      {postUnlockGlobalsEnabled && (
        <GlobalMiniApproval key="global-mini-approval" />
      )}
      {postUnlockGlobalsEnabled && (
        <GlobalMiniSignTypedDataPortal key="global-mini-sign-typed-data" />
      )}
      {postUnlockGlobalsEnabled && <GlobalTipsPopup />}
      {postUnlockGlobalsEnabled && (
        <GlobalSignerPortal key="global-signer-portal" />
      )}
    </>
  );
}

function AppNavigationPostUnlockGlobals({ enabled }: { enabled: boolean }) {
  if (!enabled) {
    return null;
  }

  return (
    <>
      <ApprovalTokenDetailSheetModalStub />
      <BottomSheetBrowser />
      <BrowserManagePopup />
      <BrowserFavoritePopup />
      <BottomSheetDappInfoPopup />
      <WalletConnectModalHost />
    </>
  );
}

export default function AppNavigation() {
  const { mergeScreenOptions, mergeScreenOptions2024 } = useStackScreenConfig();
  const { binaryTheme: colorScheme } = useAppTheme({ isAppTop: true });
  const { t } = useTranslation();

  const colors = useThemeColors();

  React.useEffect(
    () =>
      setServiceRuntimeDiagnosticsContextProvider(() => ({
        route: navigationRef.getCurrentRoute()?.name,
      })),
    [],
  );

  const {
    isAppUnlocked,
    isUnlockSessionValid,
    hasVisibleAccounts,
    accountState,
  } = useAppUnlocked();
  const homePostStartupReady = useHomePostStartupReady();
  const entryDestination = resolveWalletEntryDestination({
    accountState,
    isAppUnlocked,
    isUnlockSessionValid,
  });
  const initialRouteName =
    entryDestination === 'Home'
      ? RootNames.StackRoot
      : entryDestination === 'Unlock'
      ? RootNames.Unlock
      : entryDestination === 'GetStarted'
      ? RootNames.StackGetStarted
      : undefined;
  const shouldRenderDeferredGlobals =
    useRenderDeferredGlobalsAfterFirstUnlock(isAppUnlocked);
  const shouldRenderPostUnlockGlobals =
    shouldRenderDeferredGlobals || isUnlockSessionValid;

  React.useEffect(() => {
    const onBootSplashExited = () => {
      autoUnlockPresentationPolicy.onBootSplashExited(
        navigationRef.getCurrentRoute()?.name === RootNames.Unlock,
      );
    };
    const sub = perfEvents.subscribe('BOOT_SPLASH_EXITED', onBootSplashExited);

    if (hasBootSplashExited()) {
      onBootSplashExited();
    }

    return () => sub.remove();
  }, []);

  useReadableAccountWarmupsOnHomeVisible({
    shouldWarmupReadableAccounts: !isAppUnlocked && isUnlockSessionValid,
    hasVisibleAccounts,
    homePostStartupReady,
  });

  const onReady = useCallback<
    React.ComponentProps<typeof NavigationContainer>['onReady'] & object
  >(() => {
    const readyRootName = navigationRef.getCurrentRoute()?.name!;
    perfEvents.emit('APP_NAVIGATION_READY', {
      readyRootName,
    });
    onRouteChange(readyRootName);
    autoUnlockPresentationPolicy.onInitialRouteReady(
      readyRootName === RootNames.Unlock,
    );

    analytics.logScreenView({
      screen_name: readyRootName,
      screen_class: readyRootName,
    });
  }, []);

  useDetermineExitAppOnPressBack();

  useRendererDetect({ name: 'AppNavigation' });

  if (!initialRouteName) {
    return (
      <AutoLockView.ForAppNav
        style={{ flex: 1, backgroundColor: colors['neutral-bg-2'] }}>
        <AppStatusBar />
      </AutoLockView.ForAppNav>
    );
  }

  return (
    <AutoLockView.ForAppNav
      style={{ flex: 1, backgroundColor: colors['neutral-bg-2'] }}>
      <AppStatusBar />
      <GlobalBottomSheetModal />
      <GlobalBottomSheetModal2024 />
      {/* <GlobalAccountSwitcherStub /> */}
      <View style={appNavigationStyles.layout}>
        <View style={appNavigationStyles.mainPane}>
          <NavigationIndependentTree>
            <NavigationContainer
              navigationInChildEnabled
              ref={navigationRef}
              // key={userId}
              onReady={onReady}
              onStateChange={onStateChange}
              theme={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
              <AppNavigationDeferredGlobals
                slot="navigation-pre"
                enabled={shouldRenderPostUnlockGlobals}
              />
              <RootNavigatorSlot>
                <RootStack.Navigator
                  screenOptions={{
                    ...RootAnimOptions,
                    headerShown: false,
                    navigationBarColor: 'transparent',
                    freezeOnBlur: false,
                  }}
                  screenListeners={({ route }) => ({
                    transitionStart: event => {
                      autoUnlockPresentationPolicy.onTransitionStart({
                        isUnlockRoute: route.name === RootNames.Unlock,
                        closing: event.data.closing,
                      });
                    },
                    transitionEnd: event => {
                      autoUnlockPresentationPolicy.onTransitionEnd({
                        isUnlockRoute: route.name === RootNames.Unlock,
                        closing: event.data.closing,
                      });
                    },
                  })}
                  initialRouteName={initialRouteName}>
                  <RootStack.Screen
                    name={RootNames.StackGetStarted}
                    component={withScreenPropsInjection(GetStartedNavigator)}
                  />
                  <RootStack.Screen
                    name={RootNames.StackRoot}
                    component={withScreenPropsInjection(HomeScreenNavigator)}
                    options={{
                      ...RootAnimOptions,
                      // Home keeps animated pagers mounted across nested add-wallet
                      // routes. Fabric freezing detaches their animated views, so
                      // returning from a second pushed screen can leave Home blank.
                      freezeOnBlur: false,
                    }}
                  />
                  <RootStack.Screen
                    name={RootNames.StackHomeNonTab}
                    component={withScreenPropsInjection(HomeNonTabNavigator)}
                    options={RootAnimOptions}
                  />
                  <RootStack.Screen
                    name={RootNames.SingleAddressStack}
                    component={withScreenPropsInjection(SingleAddressNavigator)}
                  />
                  <RootStack.Screen
                    name={RootNames.Unlock}
                    component={withScreenPropsInjection(RegressionUnlockScreen)}
                    options={mergeScreenOptions({
                      title: '',
                      // another valid composition
                      // animationTypeForReplace: isSlideFromGetStarted ? 'push' : 'pop',
                      // animation: isSlideFromGetStarted ? 'fade_from_bottom' : 'slide_from_left',
                      // animationTypeForReplace: 'push',
                      animation: 'fade_from_bottom',
                      headerTitle: '',
                      headerBackVisible: false,
                      headerShadowVisible: false,
                      // headerShown: true,
                      headerTransparent: true,
                      headerStyle: {
                        // backgroundColor: colors['neutral-bg1'],
                      },
                    })}
                  />
                  <RootStack.Screen
                    name={RootNames.WalletRescue}
                    component={WalletRescueRoute}
                    options={mergeScreenOptions2024([
                      {
                        headerShown: true,
                        headerTitle: t('page.walletRescue.title'),
                      },
                    ])}
                  />
                  <RootStack.Screen
                    name={RootNames.NotFound}
                    component={withScreenPropsInjection(NotFoundScreen)}
                    options={mergeScreenOptions({
                      title: 'Rabby Wallet',
                      headerShadowVisible: false,
                      headerShown: true,
                      headerTransparent: false,
                      headerStyle: {
                        backgroundColor: colors['neutral-bg1'],
                      },
                    })}
                  />
                  <RootStack.Screen
                    name={RootNames.StackTestkits}
                    component={withScreenPropsInjection(TestkitsNavigator)}
                  />
                  <RootStack.Screen
                    name={RootNames.AccountTransaction}
                    component={withScreenPropsInjection(AccountNavigator)}
                  />
                  <RootStack.Screen
                    name={RootNames.StackTransaction}
                    component={withScreenPropsInjection(TransactionNavigator)}
                    listeners={({ route, navigation }) => ({
                      transitionEnd: event => {
                        browserPerpsNavigation.onTransitionEnd({
                          requestId: route.params?.browserPerpsNavigationId,
                          closing: event.data.closing,
                          isFocused: navigation.isFocused(),
                        });
                      },
                    })}
                  />
                  <RootStack.Screen
                    name={RootNames.StackSettings}
                    component={withScreenPropsInjection(SettingNavigator)}
                  />
                  <RootStack.Screen
                    name={RootNames.StackAddress}
                    component={withScreenPropsInjection(AddressNavigator)}
                  />
                  <RootStack.Screen
                    name={RootNames.SetupWallet}
                    component={withScreenPropsInjection(SetupWallet)}
                    options={{ headerShown: false }}
                  />
                  <RootStack.Screen
                    name={RootNames.SelectImportMethod}
                    component={withScreenPropsInjection(SelectImportMethod)}
                    options={mergeScreenOptions2024([
                      {
                        headerShown: true,
                        headerTitle: t(
                          'screens.addressStackTitle.ImportMethods',
                        ),
                      },
                    ])}
                  />
                  <RootStack.Screen
                    name={RootNames.ImportRabbyWallet}
                    component={withScreenPropsInjection(ImportRabbyWallet)}
                    options={mergeScreenOptions2024([
                      {
                        headerShown: true,
                        // Same native-title overflow as SelectAddMethod (QA 1352).
                        header: () => (
                          <AutoFitCenterHeader
                            title={t(
                              'page.newUserOnboarding.restoreWallet.title',
                            )}
                            titleKey="page.newUserOnboarding.restoreWallet.title"
                          />
                        ),
                      },
                    ])}
                  />
                  <RootStack.Screen
                    name={RootNames.ImportSecret}
                    component={withScreenPropsInjection(ImportSecret)}
                    options={({ route }) => {
                      // The entry card picks the copy only; the input is always
                      // auto-detected, so this screen never swaps headers
                      // (QA 1344 contract).
                      const titleKey =
                        route.params?.entryType === 'privateKey'
                          ? 'screens.addressStackTitle.ImportPrivateKey'
                          : route.params?.entryType === 'seedPhrase'
                          ? 'screens.addressStackTitle.ImportMnemonic'
                          : 'page.nextComponent.addAddress.importAddress';

                      return mergeScreenOptions2024([
                        {
                          headerShown: true,
                          // Same JS row as ImportHardwareAddress /
                          // SelectAddMethod (QA 1352): the native title
                          // overflows on long translations, and this page is
                          // reached from the scanner, whose native bar would
                          // otherwise be the only bar in the transition.
                          header: () => (
                            <AutoFitCenterHeader
                              title={t(titleKey)}
                              titleKey={titleKey}
                            />
                          ),
                        },
                      ]);
                    }}
                  />
                  <RootStack.Screen
                    name={RootNames.MoreImportMethods}
                    component={withScreenPropsInjection(MoreImportMethods)}
                    options={mergeScreenOptions2024([
                      {
                        headerShown: true,
                        // Same native-title overflow as SelectAddMethod (QA 1352).
                        header: () => (
                          <AutoFitCenterHeader
                            title={t(
                              'screens.addressStackTitle.MoreImportMethods',
                            )}
                            titleKey="screens.addressStackTitle.MoreImportMethods"
                          />
                        ),
                      },
                    ])}
                  />
                  <RootStack.Screen
                    name={RootNames.SelectAddMethod}
                    component={withScreenPropsInjection(SelectAddMethod)}
                    options={mergeScreenOptions2024([
                      {
                        headerShown: true,
                        // Production keeps this title left-aligned next to the
                        // back control; the native header centred the long pt-BR
                        // translation and pushed it past the trailing edge
                        // (QA 1352).
                        header: () => (
                          <AutoFitCenterHeader
                            title={t(
                              'page.nextComponent.addAddress.selectAddMethod',
                            )}
                            titleKey="page.nextComponent.addAddress.selectAddMethod"
                          />
                        ),
                      },
                    ])}
                  />
                  <RootStack.Screen
                    name={RootNames.Backup}
                    component={withScreenPropsInjection(Backup)}
                    options={mergeScreenOptions2024([
                      {
                        headerShown: true,
                        title: t('screens.addressStackTitle.ChooseBackup'),
                        // Native iOS headers shift a long title away from the
                        // back button (QA 1439 on the SE: the English title sat
                        // +20pt right, the shorter Chinese one stayed centred).
                        // The JS header keeps equal leading/trailing slots.
                        header: () => (
                          <AutoFitCenterHeader
                            title={t('screens.addressStackTitle.ChooseBackup')}
                            titleKey="screens.addressStackTitle.ChooseBackup"
                          />
                        ),
                      },
                    ])}
                  />
                  <RootStack.Screen
                    name={RootNames.StackDapps}
                    component={withScreenPropsInjection(DappsNavigator)}
                  />
                  <RootStack.Group
                    screenOptions={
                      {
                        // freezeOnBlur: true,
                      }
                    }>
                    <RootStack.Screen
                      name={RootNames.NftDetail}
                      component={withScreenPropsInjection(NFTDetailScreen)}
                      options={({ route }) =>
                        mergeScreenOptions({
                          headerShown: true,
                          // QA 1343: the row draws its own back button, so the
                          // native item must not exist even for the first frame
                          // of the push transition.
                          headerBackVisible: false,
                          headerLeft: () => null,
                          unstable_headerLeftItems: () => [],
                          header: () => (
                            <NftDetailHeader
                              token={route.params?.token as any}
                            />
                          ),
                          headerStyle: {
                            backgroundColor: 'transparent',
                          },
                        })
                      }
                    />
                    <RootStack.Screen
                      name={RootNames.TokenDetail}
                      component={withScreenPropsInjection(TokenDetailScreen)}
                      options={({ route }) =>
                        mergeScreenOptions({
                          headerShown: true,
                          headerTitleAlign: 'left',
                          // QA 1343: the title row renders its own back button,
                          // so the native item must not exist even for the first
                          // frame of the push transition.
                          headerBackVisible: false,
                          headerLeft: () => null,
                          unstable_headerLeftItems: () => [],
                          // Build the row from route params so token detail and
                          // token market detail render the same header from the
                          // first frame, with no layout shift between them.
                          // Custom header: fixed leading/middle/trailing slots
                          // owned by us, so the row does not depend on the
                          // native title-slot origin (QA 1343).
                          header: () => (
                            <TokenDetailHeader
                              token={
                                (route.params as { token?: any } | undefined)
                                  ?.token
                              }
                              isCustomTestnetToken={
                                (
                                  route.params as {
                                    isCustomTestnetToken?: boolean;
                                  }
                                )?.isCustomTestnetToken
                              }
                            />
                          ),
                          headerStyle: {
                            // backgroundColor: colors['neutral-bg-2'],
                            backgroundColor: 'transparent',
                          },
                        })
                      }
                      getId={({ params }) => {
                        const idStr = [
                          params.token.id,
                          params.isSwapToTokenDetail ? 'swapTo' : 'normal',
                          params.tokenSelectType,
                        ]
                          .filter(Boolean)
                          .join('-');
                        return idStr || undefined;
                      }}
                    />
                    <RootStack.Screen
                      name={RootNames.TokenMarketInfo}
                      component={withScreenPropsInjection(
                        TokenMarketInfoScreen,
                      )}
                      options={({ route }) =>
                        mergeScreenOptions({
                          headerShown: true,
                          headerTitleAlign: 'left',
                          headerBackVisible: false,
                          headerLeft: () => null,
                          unstable_headerLeftItems: () => [],
                          // Custom header: fixed leading/middle/trailing slots
                          // owned by us, so the row does not depend on the
                          // native title-slot origin (QA 1343).
                          header: () => (
                            <TokenDetailHeader
                              token={
                                (route.params as { token?: any } | undefined)
                                  ?.token
                              }
                              isCustomTestnetToken={
                                (
                                  route.params as {
                                    isCustomTestnetToken?: boolean;
                                  }
                                )?.isCustomTestnetToken
                              }
                            />
                          ),
                          headerStyle: {
                            // backgroundColor: colors['neutral-bg-2'],
                            backgroundColor: 'transparent',
                          },
                        })
                      }
                      getId={({ params }) => {
                        const idStr = [
                          params.token.id,
                          params.isSwapToTokenDetail ? 'swapTo' : 'normal',
                          params.tokenSelectType,
                        ]
                          .filter(Boolean)
                          .join('-');
                        return idStr || undefined;
                      }}
                    />
                    <RootStack.Screen
                      name={RootNames.Scanner}
                      component={withScreenPropsInjection(ScannerScreen)}
                      options={mergeScreenOptions({
                        title: 'Scan',
                        headerShadowVisible: false,
                        headerShown: true,
                        headerStyle: {
                          backgroundColor: colors['neutral-black'],
                        },
                        headerTintColor: colors['neutral-title-2'],
                        headerTitleStyle: {
                          color: colors['neutral-title-2'],
                          ...RoundedFontStyles.heavy,
                        },
                      })}
                    />
                  </RootStack.Group>
                </RootStack.Navigator>
              </RootNavigatorSlot>
              <AppNavigationDeferredGlobals
                slot="navigation-post"
                enabled={shouldRenderDeferredGlobals}
              />
              <AppNavigationPostUnlockGlobals
                enabled={shouldRenderPostUnlockGlobals}
              />
            </NavigationContainer>
          </NavigationIndependentTree>
        </View>
        {shouldRenderDeferredGlobals ? <WideScreenDebugPanel /> : null}
      </View>
      <AppNavigationOverlayGlobals
        deferredGlobalsEnabled={shouldRenderDeferredGlobals}
        postUnlockGlobalsEnabled={shouldRenderPostUnlockGlobals}
      />
      <BackgroundSecureBlurView />
    </AutoLockView.ForAppNav>
  );
}

const appNavigationStyles = StyleSheet.create({
  layout: {
    flex: 1,
    flexDirection: 'row',
    minWidth: 0,
  },
  mainPane: {
    flex: 1,
    minWidth: 0,
    height: '100%',
  },
});

// Non-production only: keeps a single failing screen from unmounting the whole
// navigation tree (and the universal-link hook with it). Production is the
// identity function, so this adds no wrapper at all.
const ScreenRenderBoundary = withScreenErrorBoundary(
  ({ children }: { children?: React.ReactNode }) => <>{children}</>,
);
const RootNavigatorSlot =
  ScreenRenderBoundary as unknown as React.ComponentType<{
    children?: React.ReactNode;
  }>;

function AccountNavigator() {
  const { mergeScreenOptions } = useStackScreenConfig();
  const colors = useThemeColors();

  return (
    <AccountStack.Navigator
      screenOptions={mergeScreenOptions({
        gestureEnabled: false,
        headerTitleAlign: 'center',
        headerStyle: {
          backgroundColor: 'transparent',
        },
        headerTitleStyle: {
          color: colors['neutral-title-1'],
          fontWeight: '400',
        },
      })}>
      <AccountStack.Screen
        name={RootNames.MyBundle}
        component={withScreenPropsInjection(MyBundleScreen)}
        options={{
          title: 'My Bundle',
        }}
      />
    </AccountStack.Navigator>
  );
}
