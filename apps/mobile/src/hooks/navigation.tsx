import React, { useCallback, useEffect, useMemo } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { debounce, get, merge } from 'lodash';
import type {
  NativeStackNavigationOptions,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';

import { apisTheme, useGetBinaryMode } from '../hooks/theme';
import {
  getReadyNavigationInstance,
  navigationRef,
  naviPush,
  naviReplace,
} from '@/utils/navigation';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import {
  HeaderBackPressable,
  headerBackStyles,
  navBack,
} from '@/components/NavigationHeaderBack';
export {
  HeaderBackButton,
  HeaderBackPressable,
  navBack,
} from '@/components/NavigationHeaderBack';
import { renderFoldableStackHeader } from '@/components/FoldableStackHeader';
import { isFoldableSideColumnPosture } from '@/core/utils/foldableDevice';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { default as RcIconHeaderBack } from '@/assets/icons/header/back-cc.svg';
import type { AppRootName } from '@/constant/layout';
import { RootNames, makeHeadersPresets } from '@/constant/layout';
import { APP_FEATURE_SWITCH } from '@/constant';
import type { NavigationContainerRef } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';

import type { RootStackParamsList } from '@/navigation-type';
import * as apisLock from '@/core/apis/lock';
import * as apisAccount from '@/core/apis/account';
import { IS_IOS } from '@/core/native/utils';
import {
  cleanSpecialSoloWeightFont,
  RoundedFontStyles,
} from '@/core/utils/fonts';
import { zCreate } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import {
  makeAvoidParallelAsyncFunc,
  resolveValFromUpdater,
} from '@/core/utils/store';
import { perfEvents } from '@/core/utils/perf';
import type { CollapsibleRef } from 'react-native-collapsible-tab-view';
import { autoLockEvent } from '@/core/apis/autoLock';
import { notificationEvents } from '@/core/notifications/data';
import {
  prepareTxHistoryDisplayUIData,
  txResultToToHistoryDisplayItem,
} from '@/utils/transaction';
// import { SampleNotifiedTxResult } from '@/core/notifications/sample-data';
import { bindKeyringEventAfterRegistration } from '@/core/serviceApi/keyring';
import { getPinnedTokenSnapshot } from '@/core/serviceApi/preference';
import {
  getTransactionHistoryCustomTxItemMap,
  getTransactionHistoryTransactions,
} from '@/core/serviceApi/transactionHistory';
import { browserApis } from './browser/useBrowser';
import { notificationOpenapi } from '@/core/notifications/openapi';
import { toast, toastLoading } from '@/components2024/Toast';
import i18next from 'i18next';
import { switchSceneCurrentAccount } from './accountsSwitcher';
import { findMyAccountByOwnerAddress } from '@/core/notifications/utils';
import { makeMutable } from 'react-native-reanimated';
import PQueue from 'p-queue';
import { resolveWalletEntryDestination } from '@/core/utils/walletEntryState';
import { createAutoUnlockGate } from '@/utils/autoUnlockGate';
import { logger } from '@/utils/logger';
import {
  getHomeBackTarget,
  getHomeBottomBarSlot,
} from '@/screens/Home/utils/homePager';

type NavigationInstance =
  | NativeStackScreenProps<RootStackParamsList>['navigation']
  | NavigationContainerRef<RootStackParamsList>;

type NavigationRouteStore = {
  currentRouteName: AppRootName | string | undefined;
};
const navigationRouteStore = zCreate<NavigationRouteStore>(() => ({
  currentRouteName: undefined,
}));
function setCurrentRouteName(
  valOrFunc: UpdaterOrPartials<NavigationRouteStore['currentRouteName']>,
) {
  navigationRouteStore.setState(prev => {
    const { newVal, changed } = resolveValFromUpdater(
      prev.currentRouteName,
      valOrFunc,
    );

    if (changed) return { ...prev, currentRouteName: newVal };

    return prev;
  });
}
perfEvents.addListener('EVENT_ROUTE_CHANGE', ({ currentRouteName }) => {
  setCurrentRouteName(currentRouteName as AppRootName | string | undefined);
});

autoLockEvent.addListener('timeout', ctx => {
  const routeName = navigationRouteStore.getState().currentRouteName;

  const atUnlock = routeName === RootNames.Unlock;
  if (atUnlock) {
    ctx.delayLock();
  } else {
    requestExpireUnlockSessionAndBackToUnlockScreen();
  }
});

export function useCurrentRouteName() {
  return {
    currentRouteName: navigationRouteStore(s => s.currentRouteName),
  };
}

type ScreenOptions = Omit<NativeStackNavigationOptions, 'headerTitleStyle'> & {
  headerTitleStyle: NativeStackNavigationOptions['headerTitleStyle'] & object;
};

const IOS_LIQUID_GLASS_HEADER_OPTIONS = {
  headerLeftBackgroundVisible: false,
  headerRightBackgroundVisible: false,
} as const;

export const useStackScreenConfig = () => {
  const appThemeMode = useGetBinaryMode();
  const insets = useSafeAreaInsets();
  /**
   * On the Duo outer screen the app tree is full width so backgrounds run
   * under the system column. react-native-screens cannot place a UIKit bar
   * item on that wider view, so every stack header becomes the JS replica.
   * Other devices/postures keep the native header untouched.
   */
  const foldableOuter = isFoldableSideColumnPosture({
    top: insets.top,
    right: insets.right,
  });

  /** @deprecated for new screen use mergeScreenOptions2024 instead */
  const mergeScreenOptions = useCallback(
    (...optsList: Partial<ScreenOptions>[]) => {
      const { colors, colors2024 } = apisTheme.getColors2024(appThemeMode);
      const headerPresets = makeHeadersPresets({ colors, colors2024 });

      const screenOptions: ScreenOptions = {
        animation: IS_IOS ? 'slide_from_right' : 'none',
        animationDuration: 200,
        ...IOS_LIQUID_GLASS_HEADER_OPTIONS,
        ...headerPresets.onlyTitle,
        // Native bar button item: UIKit owns the layout (correct on every
        // device) and hidesSharedBackground keeps the iOS 26 glass capsule off.
        // The Duo outer posture needs the JS replica instead.
        unstable_headerLeftItems:
          IS_IOS && !foldableOuter ? renderNativeBackItems : undefined,
        ...(foldableOuter ? { header: renderFoldableStackHeader } : {}),
        headerTitleStyle: {
          ...(headerPresets.onlyTitle.headerTitleStyle as object),
          color: colors['neutral-title-1'],
          fontWeight: '500',
        },
        // headerTintColor: colors['neutral-bg-1'],
        headerTintColor: colors['neutral-title-1'],
        // iOS uses the native bar button item above; Android keeps the custom
        // headerLeft because `onlyTitle` sets headerBackVisible: false and the
        // custom control also provides the navBack fallback on first routes.
        ...(IS_IOS
          ? {}
          : {
              headerLeft: ({ tintColor }: { tintColor?: string }) => (
                <CustomTouchableOpacity
                  as="RNGHTouchableOpacity"
                  style={headerBackStyles.backButtonStyle}
                  hitSlop={24}
                  onPress={navBack}>
                  <RcIconHeaderBack
                    width={24}
                    height={24}
                    color={tintColor || colors['neutral-body']}
                  />
                </CustomTouchableOpacity>
              ),
            }),
      };

      const result = merge(
        {},
        screenOptions,
        ...optsList.map(x => ({ ...x })),
      ) as ScreenOptions;

      result.headerTitleStyle =
        cleanSpecialSoloWeightFont(result.headerTitleStyle) ||
        result.headerTitleStyle;

      return result;
    },
    [appThemeMode, foldableOuter],
  );

  const mergeScreenOptions2024 = useCallback(
    (optsList: Partial<ScreenOptions>[], options?: any) => {
      const { colors, colors2024 } = apisTheme.getColors2024(appThemeMode);
      const headerPresets = makeHeadersPresets({ colors, colors2024 });

      const screenOptions: ScreenOptions = {
        animation: IS_IOS ? 'slide_from_right' : 'none',
        animationDuration: 200,
        ...IOS_LIQUID_GLASS_HEADER_OPTIONS,
        ...headerPresets.onlyTitle,
        unstable_headerLeftItems:
          IS_IOS && !foldableOuter ? renderNativeBackItems : undefined,
        ...(foldableOuter ? { header: renderFoldableStackHeader } : {}),
        headerTitleStyle: {
          ...(headerPresets.onlyTitle.headerTitleStyle as object),
          color: colors2024['neutral-title-1'],
          ...RoundedFontStyles.heavy,
          fontSize: 20,
        },
        headerTintColor: colors2024['neutral-title-1'],
        // iOS uses the native bar button item above; Android keeps the custom
        // back control for the same reasons as `mergeScreenOptions`.
        ...(IS_IOS
          ? {}
          : {
              headerLeft: ({ tintColor }: { tintColor?: string }) => (
                <HeaderBackPressable tintColor={tintColor} />
              ),
            }),
      };

      const result = merge(
        {},
        screenOptions,
        ...optsList.map(x => ({ ...x })),
      ) as ScreenOptions;

      result.headerTitleStyle =
        cleanSpecialSoloWeightFont(result.headerTitleStyle) ||
        result.headerTitleStyle;

      return result;
    },
    [appThemeMode, foldableOuter],
  );

  return { mergeScreenOptions, mergeScreenOptions2024 };
};

// NOTE: `unstable_headerLeftItems` is the native-stack bridge to RNScreens'
// `headerLeftBarButtonItems`. It gives UIKit ownership of the bar item layout
// (correct on every device) and lets us pass `hidesSharedBackground` to drop the
// iOS 26 glass capsule. Re-check this prop name on every @react-navigation
// upgrade; if it is renamed/removed, fall back to a custom headerLeft with a
// device-independent layout rather than a fixed offset.
// The native bar item's leading inset matches the custom header's (16pt), so
// the only difference was the SF Symbol's own optical padding: it pushed the
// glyph ~8pt right of the app icon. Use the same 24pt chevron artwork as the
// JS header so both paths render at the same x on every device.
const renderNativeBackItems: NonNullable<
  NativeStackNavigationOptions['unstable_headerLeftItems']
> = ({ tintColor }) => {
  // iOS 26 hands the native bar item a ~6pt smaller leading inset than iOS 27
  // (16pt vs 22pt), so the same artwork lands left of the JS header pages on
  // iOS 26 (QA 1360: iPhone 15 / iOS 26.5). Pad the artwork by that delta on
  // iOS 26 only; iOS 27 keeps the original 44pt canvas.
  const isIOS26 = Platform.OS === 'ios' && Number(Platform.Version) < 27;

  return [
    {
      type: 'button',
      label: '',
      // A 44x24 image (chevron drawn in the leading 24pt) keeps the standard
      // 44pt tap target while making the glyph start at the item's leading edge,
      // which is the same 16pt inset the JS header used. No offset needed.
      // Keep the PNG alpha anti-aliased: a hard 0/255 alpha export makes UIKit
      // render the diagonal stroke with visible stair-steps (QA 1359).
      icon: {
        type: 'xcasset',
        name: isIOS26 ? 'HeaderBackChevronIOS26' : 'HeaderBackChevron',
        // react-native-screens supports `xcasset` icons (it declares the type
        // itself); @react-navigation/native-stack's re-declared PlatformIconIOS
        // lags behind and only lists imageSource/sfSymbol, so the runtime-valid
        // shape needs a cast here.
      } as any,
      width: isIOS26 ? 50 : 44,
      tintColor,
      hidesSharedBackground: true,
      onPress: navBack,
    },
  ];
};

export function useRabbyAppNavigation<
  K extends NativeStackScreenProps<RootStackParamsList>['navigation'],
>() {
  return useNavigation<K>();
}

const tabIndexStore = zCreate<{ tabIndex: number }>(() => ({ tabIndex: 0 }));
export function useHomeTabIndex() {
  const tabIndex = tabIndexStore(s => s.tabIndex);

  return {
    tabIndex,
    setTabIndex: apisHomeTabIndex.setTabIndex,
  };
}

export const enum HomeTabName {
  overview = 'overview',
  token = 'token',
  defi = 'defi',
  nft = 'nft',
  /** Standalone Home destination, not a native pager page. */
  ongoing = 'ongoing',
}
export const TabbarLabels: {
  [P in HomeTabName]: {
    index: number;
    label: string;
  };
} = {
  [HomeTabName.overview]: { index: 0, label: '' },
  [HomeTabName.token]: { index: 1, label: 'Token' },
  [HomeTabName.defi]: { index: 2, label: 'DeFi' },
  [HomeTabName.nft]: { index: 3, label: 'NFT' },
  [HomeTabName.ongoing]: { index: 4, label: '' },
};

const homeTabNames = Object.keys(TabbarLabels) as HomeTabName[];

export function resolveHomeTabName(name?: string) {
  return homeTabNames.find(tab => tab === name) ?? HomeTabName.overview;
}

const ongoingIndex = TabbarLabels[HomeTabName.ongoing].index;
const homeBottomBarSlot = (page: number) =>
  getHomeBottomBarSlot(page, ongoingIndex);

export function useIsHomeOngoing() {
  return tabIndexStore(s => s.tabIndex === ongoingIndex);
}

export function useHomeBottomBarSlot() {
  return tabIndexStore(s => homeBottomBarSlot(s.tabIndex));
}

export function useIsHomeAssetTab() {
  return tabIndexStore(s => homeBottomBarSlot(s.tabIndex) === 1);
}

// Keep preloaded pages mounted until this Home unmounts, even after swiping back.
export function useHomeEagerTabs() {
  const [tabs, setTabs] = React.useState<HomeTabName[]>([]);
  useEffect(() => {
    const preload = ({ tabIndex }: { tabIndex: number }) => {
      if (tabIndex > 0 && tabIndex !== ongoingIndex) {
        setTabs(current => (current.length ? current : [HomeTabName.nft]));
      }
    };
    preload(tabIndexStore.getState());
    return tabIndexStore.subscribe(preload);
  }, []);
  return tabs;
}
/**
 * The Home's tab container: the library's handle, plus a switch for swiping
 * between its pages. Jumping to a page by its index or name is not affected.
 */
export type HomeTabScrollerRef = CollapsibleRef<string> & {
  setIndexWithoutAnimation: (page: number, scrollOnReselect?: boolean) => void;
  setSwipeEnabled: (enabled: boolean) => void;
};
const homeTabScrollerRef = React.createRef<HomeTabScrollerRef>();
const ongoingRef = React.createRef<{ scrollToTop: () => void }>();
export type HomePagerChange = {
  indexDecimal: number;
  tabName: HomeTabName;
};

const tabIndexSvs = {
  // Raw event-stream sample (`onPageScroll` -> worklet), kept for business /
  // non-chrome consumers for now.
  svIndexDecimal: makeMutable(0),
  // Unified display-rate sampled value for the home pager chrome (native
  // sampler when available, smoothed fallback otherwise). Only the tab-bar
  // chrome consumes it today; other scenes can opt in later.
  svSampledIndexDecimal: makeMutable(0),
  svTabName: makeMutable(HomeTabName.overview),
  svBottomBar: makeMutable({ slot: 0, selectedSlot: 0 }),
  // Last page the pager settled on, plus whether it is at rest. The chrome
  // reads these at rest so a stalled raw/sampler stream cannot leave the
  // asset tab row off-screen (QA 1731).
  svSettledIndex: makeMutable(0),
  svPagerIdle: makeMutable(1),
};

function showHomeDestination(page: number, name: HomeTabName) {
  const slot = homeBottomBarSlot(page);
  tabIndexSvs.svBottomBar.value = { slot, selectedSlot: slot };
  tabIndexSvs.svTabName.value = name;
  if (page !== ongoingIndex) {
    tabIndexSvs.svSettledIndex.value = page;
  }
  if (tabIndexStore.getState().tabIndex !== page) {
    tabIndexStore.setState({ tabIndex: page });
  }
}

function selectHomeTab(page: number, animated: boolean) {
  const current = tabIndexStore.getState().tabIndex;
  if (page === ongoingIndex) {
    if (current === ongoingIndex) {
      ongoingRef.current?.scrollToTop();
    } else {
      showHomeDestination(page, HomeTabName.ongoing);
    }
    return;
  }

  const pager = homeTabScrollerRef.current;
  const leavingOngoing = current === ongoingIndex;
  // No native selection event when the pager is absent or already on the target.
  const syncSelection =
    leavingOngoing ||
    !pager ||
    (current !== page && pager.getCurrentIndex() === page);
  if (animated && !leavingOngoing) {
    pager?.setIndex(page);
  } else {
    pager?.setIndexWithoutAnimation(page, !leavingOngoing);
  }
  if (syncSelection) {
    const name = homeTabNames.find(tab => TabbarLabels[tab].index === page);
    if (name) {
      showHomeDestination(page, name);
    }
  }
}

export const apisHomeTabIndex = {
  ongoingRef,
  get homeTabScrollerRef() {
    return homeTabScrollerRef;
  },
  selectBottomTab(page: number) {
    selectHomeTab(page, false);
  },
  goBack() {
    const page =
      tabIndexStore.getState().tabIndex === ongoingIndex
        ? ongoingIndex
        : homeTabScrollerRef.current?.getCurrentIndex() ?? 0;
    const target = getHomeBackTarget(page, ongoingIndex);
    if (target !== null) {
      selectHomeTab(target, true);
    }
  },
  get svTabIndexDecimal() {
    return tabIndexSvs.svIndexDecimal;
  },
  get svSampledIndexDecimal() {
    return tabIndexSvs.svSampledIndexDecimal;
  },
  get svTabName() {
    return tabIndexSvs.svTabName;
  },
  get svBottomBar() {
    return tabIndexSvs.svBottomBar;
  },
  get svSettledIndex() {
    return tabIndexSvs.svSettledIndex;
  },
  get svPagerIdle() {
    return tabIndexSvs.svPagerIdle;
  },
  setPagerIdle(idle: boolean) {
    tabIndexSvs.svPagerIdle.value = idle ? 1 : 0;
  },
  onTabSvsChange: (ctx: HomePagerChange) => {
    'worklet';
    const { indexDecimal, tabName } = ctx;
    tabIndexSvs.svIndexDecimal.value = indexDecimal;
    // A late scroll sample from the covered pager cannot dismiss Ongoing.
    if (tabIndexSvs.svTabName.value === HomeTabName.ongoing) {
      return;
    }
    const slot = Math.min(1, Math.max(0, indexDecimal));
    const selectedSlot = Math.round(slot);
    const bar = tabIndexSvs.svBottomBar;
    if (bar.value.slot !== slot || bar.value.selectedSlot !== selectedSlot) {
      bar.value = { slot, selectedSlot };
    }
    if (tabName) {
      tabIndexSvs.svTabName.value = tabName;
    }
  },
  isHomeAtFirstTab() {
    return (
      tabIndexStore.getState().tabIndex !== ongoingIndex &&
      tabIndexSvs.svIndexDecimal.value === 0
    );
  },
  /**
   * Command a tab change. The pager owns the visible index: `svIndexDecimal`
   * must only be written by the pager's own UI-thread index callback, because a
   * JS write that lands one frame late is exactly what makes the highlight
   * flash back to the previous tab right after a settle.
   */
  setTabIndex(val: number) {
    selectHomeTab(val, true);
  },
  /**
   * Reset the home tab while the pager is (re)mounting, e.g. right after a
   * `navigation.reset` from another screen. The pager cannot report a settle
   * when it mounts already at `val`, so this also publishes the shared
   * index/name — otherwise the highlight and `isHomeAtFirstTab()` keep the tab
   * the user came from (QA: NFT detail -> send -> home showed overview content
   * with the NFT tab still selected).
   */
  resetTabIndex(val: number, tabName: HomeTabName) {
    showHomeDestination(val, tabName);
    if (val !== ongoingIndex) {
      tabIndexSvs.svIndexDecimal.value = val;
      tabIndexSvs.svSampledIndexDecimal.value = val;
      tabIndexSvs.svSettledIndex.value = val;
      tabIndexSvs.svPagerIdle.value = 1;
      homeTabScrollerRef.current?.setIndex(val);
    }
  },
  /**
   * Report a page the pager already settled on. This must never command the
   * pager: calling `setIndex` from the pager's own commit callback re-enters the
   * gesture and can overwrite an in-flight settle.
   */
  publishSettledIndex(val: number) {
    if (tabIndexSvs.svSettledIndex.value !== val) {
      tabIndexSvs.svSettledIndex.value = val;
    }
    const current = tabIndexStore.getState().tabIndex;
    if (current !== ongoingIndex && current !== val) {
      tabIndexStore.setState({ tabIndex: val });
    }
  },
};

export function resetNavigationTo(
  navigation: NavigationInstance,
  type: 'Home' | 'Unlock' | 'GetStarted' = 'Home',
  homeParams?: {
    initialTabName?: HomeTabName;
  },
) {
  switch (type) {
    default:
    case 'Home': {
      const initialTabName = resolveHomeTabName(homeParams?.initialTabName);
      const initialTabIndex = TabbarLabels[initialTabName].index;
      navigation.reset({
        index: 0,
        routes: [
          {
            name: RootNames.StackRoot,
            params: {
              screen: RootNames.Home,
              ...(homeParams ? { params: homeParams } : undefined),
            },
          },
        ],
      });
      apisHomeTabIndex.resetTabIndex(initialTabIndex, initialTabName);
      break;
    }
    case 'Unlock': {
      perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
      navigation.reset({
        index: 0,
        routes: [
          {
            name: RootNames.Unlock,
            params: {
              disableAutoTriggerUnlock: true,
            },
          },
        ],
      });
      unlockUIState.finishedUnlockResetNav = false;

      break;
    }
    case 'GetStarted': {
      navigation.reset({
        index: 0,
        routes: [
          {
            name: RootNames.StackGetStarted,
            params: {
              screen: RootNames.GetStarted,
            },
          },
        ],
      });
      break;
    }
  }
}

export const resetNavigationOnTopOfHome: typeof naviReplace = (
  stack,
  params?,
) => {
  const navigation = getReadyNavigationInstance();
  if (!navigation) return;

  navigation.reset({
    index: 0,
    routes: [
      {
        name: RootNames.StackRoot,
        params: {
          screen: RootNames.Home,
        },
      },
      {
        name: stack,
        params: params || {},
      },
    ],
  });
  apisHomeTabIndex.setTabIndex(0);
};

export const requestLockWalletAndBackToUnlockScreen =
  makeAvoidParallelAsyncFunc(async () => {
    const lockInfo = await apisLock.getRabbyLockInfo();
    const result = { canLockWallet: false };
    if (!lockInfo.isUseCustomPwd) return result;

    if (apisLock.isUnlocked()) {
      result.canLockWallet = true;
      await apisLock.lockWallet();
    } else {
      result.canLockWallet = true;
      apisLock.clearUnlockTime();
    }

    console.debug('will back to unlock screen');
    const navigation = getReadyNavigationInstance();
    if (navigation) resetNavigationTo(navigation, 'Unlock');

    return result;
  });

export const requestExpireUnlockSessionAndBackToUnlockScreen =
  makeAvoidParallelAsyncFunc(async () => {
    const lockInfo = await apisLock.getRabbyLockInfo();
    const result = { canLockWallet: false };
    if (!lockInfo.isUseCustomPwd) return result;

    if (apisLock.isUnlocked()) {
      result.canLockWallet = true;
      await apisLock.lockWallet();
    } else {
      apisLock.clearUnlockTime();
    }

    console.debug('will expire unlock session and back to unlock screen');
    const navigation = getReadyNavigationInstance();
    if (navigation) resetNavigationTo(navigation, 'Unlock');

    return result;
  });

type ResetNaviOnUIUnlockFn = (ctx: {
  navigation: NavigationInstance;
  hasUnlockOnce: boolean;
  /**
   * @description if not provided, means default action has been taken
   * @returns
   */
  defaultAction?: () => void;
}) => Promise<void> | void;

const unlockUIState = {
  unlockOnceRef: false,
  finishedUnlockResetNav: false,
  resetNaviOnTopOfHomeWhenUnlockRef: null as null | ResetNaviOnUIUnlockFn,
};
const isAppInForeground = () => AppState.currentState !== 'background';
const autoUnlockGate = createAutoUnlockGate({
  isAtUnlock: () =>
    navigationRouteStore.getState().currentRouteName === RootNames.Unlock,
  isAppActive: isAppInForeground,
  dispatch: () => perfEvents.emit('AUTO_TRIGGER_UNLOCK'),
});
AppState.addEventListener('change', nextAppState => {
  if (nextAppState === 'active') {
    autoUnlockGate.dispatchIfReady();
  }
});
perfEvents.addListener('EVENT_ROUTE_CHANGE', ({ currentRouteName }) => {
  if (currentRouteName === RootNames.Unlock) {
    autoUnlockGate.dispatchIfReady();
  }
});
bindKeyringEventAfterRegistration('lock', () => {
  unlockUIState.finishedUnlockResetNav = false;
  autoUnlockGate.clearPending();
});
export class UnlockUIManager {
  static triggerAutoUnlock(options?: { bypassPresentationReady?: boolean }) {
    if (!isAppInForeground()) {
      logger.info('[Unlock] auto unlock waits for the app to be active', {
        appState: AppState.currentState,
      });
    }
    autoUnlockGate.request(options);
  }

  static setAutoUnlockScreenReady(ready: boolean) {
    autoUnlockGate.setScreenReady(ready);
  }

  static setAutoUnlockPresentationReady(ready: boolean) {
    autoUnlockGate.setPresentationReady(ready);
  }

  static markUnlockedOnce() {
    unlockUIState.unlockOnceRef = true;
  }

  static queueResetNaviOnTopOfHomeWhenUnlock(
    fn: ResetNaviOnUIUnlockFn,
    options?: { forceWaitUnlock?: boolean },
  ) {
    const navigation = getReadyNavigationInstance();
    if (!navigation) return;

    // previous reset nav has been processed, do it immediately
    if (unlockUIState.finishedUnlockResetNav && !options?.forceWaitUnlock) {
      fn({
        navigation,
        hasUnlockOnce: unlockUIState.unlockOnceRef,
      });
      return;
    } else {
      unlockUIState.resetNaviOnTopOfHomeWhenUnlockRef = async ctx => {
        const ret = await fn(ctx);
        unlockUIState.finishedUnlockResetNav = true;
        unlockUIState.resetNaviOnTopOfHomeWhenUnlockRef = null;
        return ret;
      };
    }
  }

  static clearQueuedResetNaviOnTopOfHomeWhenUnlock() {
    unlockUIState.resetNaviOnTopOfHomeWhenUnlockRef = null;
  }

  static async resetNavOnUIUnlock() {
    const navigation = getReadyNavigationInstance();
    if (!navigation) return;

    const hasUnlockOnce = unlockUIState.unlockOnceRef;
    const defaultAction = async () => {
      if (
        unlockUIState.finishedUnlockResetNav ||
        navigationRouteStore.getState().currentRouteName !== RootNames.Unlock
      )
        return;
      let hasVisibleAccounts: boolean | null = null;
      try {
        hasVisibleAccounts = await apisAccount.hasVisibleAccounts();
      } catch (error) {
        console.error(
          'UnlockUIManager.resetNavOnUIUnlock::account-check-error',
          error,
        );
      }
      const destination = resolveWalletEntryDestination({
        accountState:
          hasVisibleAccounts === null
            ? 'unknown'
            : hasVisibleAccounts
            ? 'available'
            : 'empty',
        isAppUnlocked: true,
        isUnlockSessionValid: true,
      });
      resetNavigationTo(navigation, destination || 'Home');
      unlockUIState.finishedUnlockResetNav = true;
    };
    if (unlockUIState.resetNaviOnTopOfHomeWhenUnlockRef) {
      await unlockUIState.resetNaviOnTopOfHomeWhenUnlockRef({
        navigation,
        hasUnlockOnce,
        defaultAction,
      });
    } else {
      await defaultAction();
    }
  }
}

export function usePreventGoBack({
  navigation,
  shouldGoback,
}: {
  navigation?: ReturnType<typeof useRabbyAppNavigation>;
  shouldGoback: (() => boolean) | React.RefObject<boolean | null>;
}) {
  const shouldPreventFn = useCallback(() => {
    if (typeof shouldGoback === 'function') {
      return !shouldGoback();
    }

    return !shouldGoback.current;
  }, [shouldGoback]);

  const registerPreventEffect = useCallback(() => {
    if (!navigation) return;

    const listener: Parameters<
      typeof navigation.addListener<'beforeRemove'>
    >[1] = e => {
      if (shouldPreventFn()) {
        // Prevent default behavior of leaving the screen
        e.preventDefault();

        return false;
      }
    };

    navigation.addListener('beforeRemove', listener);

    return () => {
      navigation.removeListener('beforeRemove', listener);
    };
  }, [navigation, shouldPreventFn]);

  return {
    registerPreventEffect,
  };
}

export function startSubscribeRemoteNotification() {
  if (!APP_FEATURE_SWITCH.transactionNotification) {
    return;
  }

  function earlyReturnL1<T = any>(retValue?: T) {
    return retValue;
  }

  const notificationProcessQueue = new PQueue({ concurrency: 1 });

  const canOpenNotificationTransaction = () =>
    apisLock.isUnlocked() || apisLock.isUnlockSessionValid();

  notificationEvents.subscribe(
    'onParsedReceivedData',
    async ({ parsedData }) => {
      console.debug(
        '[notifications] [startSubscribeRemoteNotification] onParsedReceivedData:: parsedData',
        parsedData,
      );

      // Only transaction notifications have a detail page to open. Tapping any
      // other notification just brings the app to the foreground.
      if (parsedData.bizType !== 'transaction_created') return;

      notificationProcessQueue.add(async () => {
        console.debug(
          '[notifications] [startSubscribeRemoteNotification] queue start processing parsedData',
          parsedData,
        );

        const ownerAddress = parsedData.txInfo?.ownerAddress;
        if (!ownerAddress) {
          toast.info(i18next.t('notifications.unknownAddressFromTransaction'), {
            duration: 8 * 1000,
            hideOnPress: true,
          });
          return earlyReturnL1();
        }

        const txDetailPromise = notificationOpenapi
          .getUserTxDetail({
            chainId: parsedData.txInfo?.chainServerId || '',
            txId: parsedData.txInfo?.txHash || '',
            userAddr: ownerAddress || '',
          })
          .catch(error => {
            console.debug(
              '[notifications] [startSubscribeRemoteNotification] Failed to get tx detail:',
            );
            console.error(error);
            return null;
          });

        const openNotificationTransaction = async (ctx?: {
          defaultAction?: () => void;
        }) => {
          const foundAccount = await findMyAccountByOwnerAddress(ownerAddress);
          const hideToastRef = {
            current: toastLoading(
              i18next.t('notifications.loadingTransaction'),
              {
                duration: 3 * 1000,
              },
            ),
          };

          const earlyReturn = (shouldExecuteDefaultAction = false) => {
            earlyReturnL1();
            hideToastRef.current();
            if (shouldExecuteDefaultAction) {
              ctx?.defaultAction?.();
            }
          };

          if (!foundAccount) {
            console.debug(
              '[notifications] [startSubscribeRemoteNotification] No matched account found for ownerAddress:',
              ownerAddress,
            );
            toast.error(i18next.t('notifications.noTransactionOwnerAddress'), {
              duration: 8 * 1000,
              hideOnPress: true,
            });
            return earlyReturn(true);
          }

          const txDetail = await txDetailPromise;

          console.debug('[notifications] txDetail', txDetail);

          if (!txDetail) {
            const warnMsg = `[notifications] [startSubscribeRemoteNotification] No tx detail found for txHash: ${parsedData.txInfo?.txHash} on chainId: ${parsedData.txInfo?.chainServerId}`;
            console.warn(warnMsg);

            const currentRouteName =
              navigationRouteStore.getState().currentRouteName;
            const needReplace = currentRouteName === RootNames.History;
            const naviFn = needReplace ? naviReplace : naviPush;

            await switchSceneCurrentAccount('History', foundAccount);
            hideToastRef.current();
            naviFn(RootNames.StackTransaction, {
              screen: RootNames.History,
              params: {
                isForMultipleAddress: false,
              },
            });

            return earlyReturn(false);
          }

          hideToastRef.current();

          const pinedQueue = getPinnedTokenSnapshot();
          const [customTxItemsMap, transactions] = await Promise.all([
            getTransactionHistoryCustomTxItemMap(),
            getTransactionHistoryTransactions(),
          ]);
          const historyDisplayItem = txResultToToHistoryDisplayItem({
            address: parsedData.txInfo?.ownerAddress || '',
            res: txDetail,
            pinedQueue,
            customTxItemsMap,
            transactions,
          })[0];
          console.debug(
            '[notifications] [startSubscribeRemoteNotification] received parsedData',
            historyDisplayItem,
          );
          if (!historyDisplayItem) {
            toast.show(i18next.t('notifications.noTransactionDetail'), {
              duration: 8 * 1000,
              hideOnPress: true,
            });
            return earlyReturn(true);
          }
          earlyReturn(false);

          const currentRouteName =
            navigationRouteStore.getState().currentRouteName;
          const needReplace = currentRouteName === RootNames.HistoryDetail;

          const naviFn = needReplace ? naviReplace : naviPush;
          naviFn(RootNames.StackTransaction, {
            screen: RootNames.HistoryDetail,
            params: {
              isForMultipleAddress: false,
              data: historyDisplayItem,
              title:
                prepareTxHistoryDisplayUIData(historyDisplayItem).formatTitle,
              treatSmallAssetsAsScam: false,
            },
          });

          perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
        };

        if (canOpenNotificationTransaction()) {
          await openNotificationTransaction();
          return earlyReturnL1();
        }

        UnlockUIManager.queueResetNaviOnTopOfHomeWhenUnlock(
          ctx =>
            openNotificationTransaction({
              defaultAction: ctx.defaultAction,
            }),
          { forceWaitUnlock: true },
        );
        await requestExpireUnlockSessionAndBackToUnlockScreen();
        UnlockUIManager.triggerAutoUnlock();
        return earlyReturnL1();
      });
    },
  );
}
