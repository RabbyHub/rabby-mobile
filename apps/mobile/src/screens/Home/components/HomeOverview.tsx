import RcIconDoubleArrowCC from '@/assets2024/icons/common/double-arrow-cc.svg';

import { useRegressionScenarioComponentAction } from '@/devtools/regressionScenarios/react';
import { useTheme2024 } from '@/hooks/theme';
import { fetchTop5TokensForAllAccountsOnce } from '@/components/AccountSwitcher/hooks';
import { createGetStyles2024 } from '@/utils/styles';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef } from 'react';
import type { ScrollView, ViewProps } from 'react-native';
import { View } from 'react-native';
import { useSafeSizes } from '@/hooks/useAppLayout';

import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  clamp,
  Extrapolate,
  interpolate,
  measure,
  runOnJS,
  runOnUI,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { currencyServiceApi } from '@/core/serviceApi/currency';
import { storeApiAccounts } from '@/hooks/account';
import { storeApiAccountsSwitcher } from '@/hooks/accountsSwitcher';
import {
  refreshMemeHoldings,
  refreshMemeHoldingsIfStale,
} from '@/screens/MemeCoin/data/memeHoldingsStore';
import { apisHomeTabIndex } from '@/hooks/navigation';
import addressBalanceStore, {
  balanceAccountsStore,
  getSelectedBalanceAddressesSnapshot,
} from '@/store/balance';
import { useTranslation } from 'react-i18next';
import { useSortAddressList } from '../../Address/useSortAddressList';
import {
  forceUpdateApprovalAlertCounts,
  triggerApprovalAlertCounts,
} from '../hooks/approvals';

import { useRendererDetect } from '@/components/Perf/PerfDetector';
import {
  HOME_REFRESH_INTERVAL,
  ITEM_GRID_GAP,
  ITEM_LAYOUT_PADDING_HORIZONTAL,
} from '@/constant/home';
import { getHomeBottomBarSpace } from '@/constant/layout';
import {
  HOME_GESTURE_AXIS,
  beginHomeGesture,
  resolveHomeGestureAxis,
} from '@/screens/Home/gesture/homeGestureAuthority';
import { perfEvents } from '@/core/utils/perf';
import { beginAssetDataLoadDiagnostic } from '@/core/utils/assetDataLoadDiagnostics';
import {
  useHomePostStartupReady,
  useHomeStartupReady,
} from '@/core/utils/homeStartupReady';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { scheduleStartupTask } from '@/core/utils/startupScheduler';
import { syncTop10History } from '@/databases/hooks/history';
import { useSubscribePosition } from '@/hooks/perps/usePerpsStore';
import { useFetchCexInfo } from '@/hooks/useAddrDesc';
import { refreshDayCurve } from '@/store/curve24h';
import { scene24hBalanceStore } from '@/store/balance24h';
import { deleteLongTimeCurveCache } from '@/utils/24balanceCurveCache';
import { deleteLongTime24hBalanceCache } from '@/utils/24hBalanceCache';
import { apisLending } from '../../Lending/hooks';
import { PerpsMultiAssetPosition } from '../../Perps/components/PerpsMultiAssetPosition';
import { useHomePositionAccounts } from '../../Perps/components/PerpsMultiAssetPosition/useHomePositionAccounts';
import { HomeCenterArea } from '../components/HomeCenterArea';
import { HomeDappDrawer } from '../components/HomeDappDrawer';
import {
  HOME_FEATURE_AUTO_MOVE_DURATION,
  HOME_FEATURE_EDIT_CARD_GAP,
  HOME_FEATURE_EDIT_HINT_UNDER_FOOTER,
  getHomeFeatureEditFooterHeight,
} from './HomeFeatures/constants';
import { HomeFeatureEditFooter } from './HomeFeatures/HomeFeatureEditFooter';
import { HomeFeatureGrid } from './HomeFeatures/HomeFeatureGrid';
import { HomeFeatureLongPressArea } from './HomeFeatures/HomeFeatureLongPressArea';
import { HomeFeaturesEmpty } from './HomeFeatures/HomeFeaturesEmpty';
import {
  useHasHomeFeatures,
  useHasMoreHomeFeatures,
  useIsHomeFeatureEditing,
} from '../hooks/homeFeatureLayout';
import { canSwipeToSecondFloor } from '../utils/homeFeatureLayout';
import { MultiAddressHomeHeader } from '../components/MultiAddressHomeHeader';
import {
  refreshSuccessAndFailList,
  resetFetchHistoryTxCount,
} from '../hooks/history';
import type { TabsScrollViewProps } from '@/components/customized/react-native-collapsible-tab-view/ScrollView';
import { TabsScrollView } from '@/components/customized/react-native-collapsible-tab-view/ScrollView';
import type { RNGHScrollView } from '@/components/customized/reexports';
import { RNGHRefreshControl } from '@/components/customized/reexports';
import {
  FIRST_FLOOR_REVEAL_END,
  getAutoFloorUpStep,
  getAutoScrollOffset,
  getDrawerTranslateYForHeight,
  getFirstFloorClearOffset,
  getFirstFloorRevealOffset,
  getHomeFloorTravel,
  getPullThreshold,
  getScrollContainerPb,
  homeDrawerAnimateMutable,
  impactOnFloorSwitch,
  isSecondFloorFullyOpen,
  SCROLLABLE_STATUS,
  THRESHOLD_PERCENT,
  shouldHoldFirstFloorAtEnd,
} from '../hooks/useHomeDrawerAnimate';
import { getAppHeight } from '@/core/dimensions';
import { svsLayout } from '@/hooks/useAppLayout';
import { useCurrentTabScrollY } from 'react-native-collapsible-tab-view';

import { useHomeBottomBarScrollPublisher } from '../hooks/useHomeBottomBarScroll';
import type { ScrollHandlerProps } from '@/components/customized/react-native-collapsible-tab-view/hooks';
import { triggerImpact } from '@/utils/common';
import type { WorkletFunction } from 'react-native-reanimated/lib/typescript/commonTypes';
import {
  HOME_TOP_HEADER_SIZES,
  SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING,
} from '@/constant/home';
import { useMemoizedFn } from 'ahooks';
import { useValueFromSharedValue } from '@/hooks/reanimated';
import { sleep } from '@/utils/async';
import { isEqual } from 'lodash';
import { preloadTransactionHotNavigator } from '@/perfs/preloads';
import type { OnRefreshOnJs } from '@/components/customized/ScrollViewLike/RefreshPlaceholderIOS';
import {
  isOverPulldownRefreshThreshold,
  pulldownRefreshSizes,
  RefreshPlaceholderIOS,
  setPulldownRefreshStage,
  useIOSPulldownRefreshStates,
  usePulldownRefreshStyles,
} from '@/components/customized/ScrollViewLike/RefreshPlaceholderIOS';
import { Text } from '@/components/Typography';
import { withAnimatedTickerRefreshNudge } from '@/components/Animated/RefreshNudgedTickerText';

function couldDoRefresh() {
  return apisHomeTabIndex.isHomeAtFirstTab();
}

/** the account the Memecoin entry shows */
function getMemeEntryAddress() {
  return storeApiAccountsSwitcher.getSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  }).finalSceneCurrentAccount?.address;
}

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

async function warmHomeHistoryAfterStartup() {
  const top10Addresses = getSelectedBalanceAddressesSnapshot();
  if (!top10Addresses.length) {
    return;
  }
  await syncTop10History(top10Addresses, false);
}

async function warmBridgeHistoryAfterStartup() {
  const { warmBridgeHistoryForAddresses } = await import(
    '@/screens/Transaction/bridgeHistoryWarmup'
  );
  await warmBridgeHistoryForAddresses(getSelectedBalanceAddressesSnapshot());
}

async function warmReceiveAddressListAfterStartup() {
  await Promise.all([
    storeApiAccounts.fetchAccounts(),
    fetchTop5TokensForAllAccountsOnce(),
    preloadTransactionHotNavigator(),
    import('@/screens/Address/ReceiveAddressListSheet'),
    import('@/components/AccountSelector/AccountsPanel'),
  ]);
}

const OFFSETS = {
  atBottomThreshold: 2,
  // homeSwipeThreadhold: 20,
};

const {
  isExpanded,
  translateY,
  pullPercent,
  tabsOpacity,
  scrollViewContentHeight,
  scrollViewLayoutHeight,
  swipeUpHintHeight,
  firstFloorContentEnd,
  firstFloorRevealY,
  firstFloorClearY,
  secondFloorAutoOpen,
  editingFloorTravel,
  secondFloorSwipeEnabled,
} = homeDrawerAnimateMutable;

/** From the last row of cards to the swipe-up hint, at least. */
const SWIPE_UP_HINT_GAP = 36;
/** The swipe-up hint: its 24 arrow, 4 of gap and a 20 line. */
const SWIPE_UP_HINT_HEIGHT = 48;
/**
 * Outside edit mode, a Home whose cards leave room (or that has none) ends a
 * little below the screen: at rest only the swipe-up hint's arrow shows, its
 * top this far above the bottom of the screen, as in the design. The rest of
 * the hint comes into view as the list is pushed up.
 */
const SWIPE_UP_HINT_PEEK = 42;
/**
 * Outside edit mode the hint's line is not seen with the hint at rest, where
 * it sits on the bottom edge of the screen: it fades in as the hint rises
 * this far from there.
 */
const SWIPE_UP_HINT_LINE_FADE_DISTANCE = 20;
/**
 * Let go past where the swipe-up hint rests, the list goes back there once
 * its offset has held this long (ms): whatever fling it was given is over.
 */
const HINT_SETTLE_STILL_MS = 50;
/** A list still moving this long (ms) after it was let go is left alone. */
const HINT_SETTLE_WAIT_MAX_MS = 4000;

/**
 * Bottom padding the swipe-up hint's box gets in edit mode. With the scroll
 * content's own bottom padding it makes room for the edit footer, so what the
 * Home ends with can scroll clear of it.
 *
 * With the hint shown, the hint rests under the footer with only its arrow
 * showing (`HOME_FEATURE_EDIT_HINT_UNDER_FOOTER`), and the last row of cards
 * stays at least `SWIPE_UP_HINT_GAP` above it. Without it (nothing is on the
 * second floor) the box holds nothing else, and it is the last row of cards
 * that comes to rest above the footer, `HOME_FEATURE_EDIT_CARD_GAP` from it
 * as in the design.
 */
function getEditingSwipeUpHintPadding(bottomInset: number, hintShown: boolean) {
  'worklet';
  return (
    getHomeFeatureEditFooterHeight(bottomInset) +
    (hintShown
      ? -HOME_FEATURE_EDIT_HINT_UNDER_FOOTER
      : HOME_FEATURE_EDIT_CARD_GAP) -
    getScrollContainerPb(bottomInset)
  );
}
/** Edit mode: from the swipe-up hint to the second floor's tab bar. */
const EDITING_FLOOR_GAP = 12;
/**
 * How long a resized first floor is pinned to its end again, frame by frame,
 * while it waits to be mounted with its new size. The mount takes a frame or
 * two; this only bounds the wait.
 */
const HOLD_AT_END_MAX_FRAMES = 60;
/**
 * Edit mode: the hint ends its trip just under the top of the screen, right
 * above the second floor's tab bar, so it fades out over this last stretch.
 */
const EDITING_SWIPE_UP_HINT_FADE_PERCENT = 20;
/** The list scrolling by itself while the cards are edited. */
const AUTO_SCROLL_TIMING = { duration: HOME_FEATURE_AUTO_MOVE_DURATION };
/**
 * The floors going up by themselves advance once per display frame: at
 * least this long apart, in milliseconds. A 120Hz frame is 8.3ms long.
 */
const AUTO_FLOOR_UP_MIN_STEP_GAP = 7.5;

/**
 * Share of a full screen the two floors travel: `translateY` spans a screen,
 * the floors are drawn over `getHomeFloorTravel`. The arguments are the
 * shared values' current values, read by the caller so that it tracks them.
 */
function getFloorTravelRatio(screenHeight: number, editingTravel: number) {
  'worklet';
  return screenHeight > 0
    ? getHomeFloorTravel(screenHeight, editingTravel) / screenHeight
    : 1;
}

function getIsAtBottom(scrollY: number) {
  'worklet';
  const contentHeight = scrollViewContentHeight.value;
  const layoutHeight = scrollViewLayoutHeight.value;

  if (contentHeight <= 0 || layoutHeight <= 0) {
    return false;
  }

  const scrollOffset = Math.max(0, contentHeight - layoutHeight);
  const restScrollOffset = clamp(scrollOffset - scrollY, 0, scrollOffset);
  return restScrollOffset <= OFFSETS.atBottomThreshold;
}

/**
 * Outside edit mode, the list's offset where the swipe-up hint rests with only
 * its arrow showing (`SWIPE_UP_HINT_PEEK`); -1 until it is measured. Past it
 * the rest of the hint is in view.
 */
function getHintPeekScrollOffset() {
  'worklet';
  const contentEnd = firstFloorContentEnd.value;
  const layoutHeight = scrollViewLayoutHeight.value;
  if (contentEnd <= 0 || layoutHeight <= 0) {
    return -1;
  }
  return Math.max(
    0,
    contentEnd - layoutHeight - (SWIPE_UP_HINT_HEIGHT - SWIPE_UP_HINT_PEEK),
  );
}

function hasOverThreshold() {
  'worklet';
  const screenHeight = getAppHeight();
  return (
    translateY.value *
      getFloorTravelRatio(screenHeight, editingFloorTravel.value) <
    getPullThreshold(screenHeight) * -1
  );
}

const tabsScrollHandlers = {
  onContentSizeChange: ((_, height) => {
    scrollViewContentHeight.value = height;
  }) as TabsScrollViewProps['onContentSizeChange'] & object,
  onLayout: (event => {
    scrollViewLayoutHeight.value = event.nativeEvent.layout.height;
  }) as TabsScrollViewProps['onLayout'] & object,
};

const scrollViewInnerHandlers = {
  onLayout: (event => {
    const { y, height } = event.nativeEvent.layout;
    firstFloorContentEnd.value = y + height;
  }) as ViewProps['onLayout'] & object,
};

const swipeUpViewHandlers = {
  onLayout: (event => {
    swipeUpHintHeight.value = event.nativeEvent.layout.height;
  }) as ViewProps['onLayout'] & object,
};

function getHomeGestureConfs() {
  return {
    activeY: Math.min(
      8,
      Math.round(Math.floor(getPullThreshold(getAppHeight()) * 0.1)),
    ),
  };
}

const usePulldownRefreshGesture = <T extends ScrollView | RNGHScrollView>({
  onJsPulldownRefresh: prop_onJsPulldownRefresh,
}: {
  onJsPulldownRefresh?: OnRefreshOnJs;
} = {}) => {
  const scrollableRef = useAnimatedRef<T>();
  const scrollY = useCurrentTabScrollY();

  const scrollableStatus = useSharedValue<SCROLLABLE_STATUS>(
    SCROLLABLE_STATUS.UNLOCKED,
  );

  const scrollToEnd = useCallback(
    (toBottom: boolean, animated = true) => {
      'worklet';
      if (toBottom) {
        scrollTo(scrollableRef, 0, 9999, animated);
      } else {
        scrollTo(scrollableRef, 0, 0, animated);
      }
      scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
    },
    [scrollableRef, scrollableStatus],
  );
  const { pullDistance, svIsRefreshing, svIsManualRefreshing } =
    useIOSPulldownRefreshStates();

  const onJsPulldownRefresh = useMemoizedFn(async () => {
    await prop_onJsPulldownRefresh?.({ svIsManualRefreshing });
  });

  useEffect(() => {
    const remove = addressBalanceStore.subscribe((cur, prev) => {
      if (cur.metaMap === prev.metaMap || isEqual(cur.metaMap, prev.metaMap)) {
        return;
      }
      const top10Addresses = balanceAccountsStore.getState().selectedAddresses;
      if (!top10Addresses.length) {
        return;
      }
      const isTop10BalanceLoading =
        addressBalanceStore.getAddressesFlowState(top10Addresses).isAnyLoading;

      if (!isTop10BalanceLoading) {
        runOnUI(setPulldownRefreshStage)({
          state: isTop10BalanceLoading ? 'refreshing' : 'finished',
          indicatorSpaceHeight: pulldownRefreshSizes.homeHeaderHeight,
          svIsRefreshing,
          pullDistance,
          svIsManualRefreshing,
        });
      }
    });

    return () => {
      remove();
    };
  }, [svIsRefreshing, pullDistance, svIsManualRefreshing]);

  useAnimatedReaction(
    () => translateY.value,
    (translateYValue, prevTranslateYValue) => {
      pullPercent.value = (translateYValue / getAppHeight()) * 100;
      const percentValue = pullPercent.value;
      // `<=` so an over-drag or a stale offset still counts as fully open.
      if (percentValue <= -100) {
        isExpanded.value = true;
        // Pin the list to its end when the second floor arrives, not when
        // it leaves: an animation away from it reports its start value once
        // more on its first step. A pin then lands after the Home icon has
        // started the list's trip back to the top, and unless the list is at
        // its exact end (iOS skips a scroll to where it already is), it
        // cancels that trip and the list stays at its end.
        if (prevTranslateYValue !== translateYValue) {
          scrollToEnd(true, false);
        }
      } else if (percentValue > -1) {
        // Tolerance, not `=== 0`: a float residue would keep it "expanded".
        isExpanded.value = false;
      }

      tabsOpacity.value = interpolate(
        percentValue,
        [-THRESHOLD_PERCENT, -0],
        [0, 1],
        Extrapolate.CLAMP,
      );
    },
  );

  // `translateY` is absolute pixels: re-park the drawer on the new height.
  // Read the shared values directly here - going through `getAppHeight()` did
  // not re-run this on a rotation.
  useAnimatedReaction(
    () => ({
      windowHeight: svsLayout.winLayout.value.height,
      insets: svsLayout.insets.value,
    }),
    (next, previous) => {
      const changed =
        !previous ||
        previous.windowHeight !== next.windowHeight ||
        previous.insets.top !== next.insets.top ||
        previous.insets.bottom !== next.insets.bottom;
      if (!next.windowHeight || !changed) {
        return;
      }
      const alignedTranslateY = getDrawerTranslateYForHeight({
        height: getAppHeight(),
        isExpanded: isExpanded.value,
      });
      if (translateY.value !== alignedTranslateY) {
        translateY.value = alignedTranslateY;
      }
    },
  );

  // The list scrolling by itself. The feature grid asks for the card that
  // was picked to be lifted clear of the edit footer, the swipe-up hint asks
  // for the list's end when it comes back, and the edit footer asks for the
  // second floor, which starts with the list going to its end.
  //
  // It is scrolled from here, frame by frame. The native animated scroll has
  // a speed of its own, too quick for a move the user did not make.
  //
  // Where the list is heading is worked out again on every frame. What is
  // asked for often lies past the end of the list, and that end is still on
  // its way when the request comes: edit mode adds room under the cards for
  // its footer, and a content height is only reported once it is mounted.
  // Each frame covers its share of what is left to the end known by then, so
  // the list arrives on time wherever the end turns out to be, and never
  // asks for an offset the mounted list does not have yet.
  const autoScrollProgress = useSharedValue(1);
  /** `autoScrollProgress` on the frame the list was last moved. */
  const autoScrollPrevProgress = useSharedValue(1);
  /** The offset asked for; the list may end before it. */
  const autoScrollRequest = useSharedValue(0);
  /** The offset last sent to the list. */
  const autoScrollOffset = useSharedValue(0);
  /**
   * A request the list could not reach: its content ended before it, and the
   * layout that makes it longer was still not mounted when the scroll was
   * over (a slow device takes seconds to draw edit mode). It stands until
   * the content grows and the list goes on, the finger takes the list over,
   * or the drawer holds the list at its end. -1 when there is none.
   *
   * The end of the list is left standing here on purpose when the floors
   * come to rest on the Home in edit mode: see where it is set.
   */
  const autoScrollUnmet = useSharedValue(-1);
  /**
   * Whether the scroll in flight goes on to the second floor: the list to its
   * end and the floors up from there, as one move under the same progress
   * (`getAutoFloorUpStep`). It was two moves, one after the other, each with
   * its own ease in and out, and the page stood still between them.
   */
  const autoScrollToFloor = useSharedValue(false);
  /** When that move last advanced, in `performance.now()` time. */
  const autoScrollToFloorStepAt = useSharedValue(0);
  const startAutoScroll = useCallback(
    (request: number, toFloor = false) => {
      'worklet';
      autoScrollUnmet.value = -1;
      autoScrollToFloor.value = toFloor;
      autoScrollRequest.value = request;
      autoScrollOffset.value = scrollY.value;
      autoScrollPrevProgress.value = 0;
      autoScrollProgress.value = 0;
      autoScrollProgress.value = withTiming(1, AUTO_SCROLL_TIMING);
    },
    [
      autoScrollOffset,
      autoScrollPrevProgress,
      autoScrollProgress,
      autoScrollRequest,
      autoScrollToFloor,
      autoScrollUnmet,
      scrollY,
    ],
  );
  useAnimatedReaction(
    () => firstFloorRevealY.value,
    pointY => {
      if (pointY < 0) {
        return;
      }
      firstFloorRevealY.value = -1;
      // Held at its end under the second floor, or on its way there: there
      // is nothing to bring up.
      if (
        autoScrollToFloor.value ||
        shouldHoldFirstFloorAtEnd(
          translateY.value,
          getAppHeight(),
          editingFloorTravel.value,
        )
      ) {
        return;
      }
      const viewport = measure(scrollableRef);
      if (!viewport) {
        return;
      }

      startAutoScroll(
        getFirstFloorRevealOffset(scrollY.value, pointY, viewport.pageY),
      );
    },
    [scrollableRef, scrollY, startAutoScroll],
  );
  // The same for a card the edit footer would come up over: its bottom edge
  // is brought `HOME_FEATURE_EDIT_CARD_GAP` above the footer. A card that is
  // clear of the footer already asks for nothing.
  const { safeOffBottom } = useSafeSizes();
  useAnimatedReaction(
    () => firstFloorClearY.value,
    pointY => {
      if (pointY < 0) {
        return;
      }
      firstFloorClearY.value = -1;
      const appHeight = getAppHeight();
      if (
        autoScrollToFloor.value ||
        shouldHoldFirstFloorAtEnd(
          translateY.value,
          appHeight,
          editingFloorTravel.value,
        )
      ) {
        return;
      }
      const lineY =
        appHeight -
        getHomeFeatureEditFooterHeight(safeOffBottom) -
        HOME_FEATURE_EDIT_CARD_GAP;
      const request = getFirstFloorClearOffset(scrollY.value, pointY, lineY);
      if (request > scrollY.value) {
        startAutoScroll(request);
      }
    },
    [safeOffBottom, scrollY, startAutoScroll],
  );
  useAnimatedReaction(
    () => autoScrollProgress.value,
    progress => {
      const prevProgress = autoScrollPrevProgress.value;
      if (progress <= prevProgress) {
        return;
      }
      const screenHeight = getAppHeight();
      const toFloor = autoScrollToFloor.value;
      // The floors started to move: from here the list is held at its end.
      // Unless this scroll is what moves them.
      if (
        !toFloor &&
        shouldHoldFirstFloorAtEnd(
          translateY.value,
          screenHeight,
          editingFloorTravel.value,
        )
      ) {
        cancelAnimation(autoScrollProgress);
        autoScrollUnmet.value = -1;
        return;
      }
      const contentHeight = scrollViewContentHeight.value;
      const layoutHeight = scrollViewLayoutHeight.value;
      if (contentHeight <= 0 || layoutHeight <= 0 || screenHeight <= 0) {
        return;
      }

      if (toFloor) {
        // One step per display frame. The move resizes the list as it goes:
        // the Home's header collapses with the floors' travel and the list's
        // frame grows by as much, which clamps an offset that is at the
        // list's end and reports a scroll. Reanimated runs the animation
        // frames that are due on every event it handles, so each step would
        // bring the next one on at once, a few milliseconds apart, and
        // nothing is drawn until that run is over: the floors stood still
        // for most of the move and then showed up at its end. A step that
        // comes this soon after the last is such an echo. It is left for
        // the next frame, which covers its share too.
        const now = performance.now();
        if (
          progress < 1 &&
          now - autoScrollToFloorStepAt.value < AUTO_FLOOR_UP_MIN_STEP_GAP
        ) {
          return;
        }
        autoScrollToFloorStepAt.value = now;
        const maxOffset = Math.max(0, contentHeight - layoutHeight);
        // A list that got shorter under the scroll (a row is on its way out
        // of the grid) stays at its end.
        let offset = Math.min(autoScrollOffset.value, maxOffset);
        const travel = getHomeFloorTravel(
          screenHeight,
          editingFloorTravel.value,
        );
        const floorLeft = Math.max(
          0,
          travel * (1 + translateY.value / screenHeight),
        );
        const step = getAutoFloorUpStep(
          maxOffset - offset,
          floorLeft,
          prevProgress,
          progress,
        );
        offset += step.scroll;
        autoScrollPrevProgress.value = progress;
        if (offset !== autoScrollOffset.value) {
          autoScrollOffset.value = offset;
          scrollTo(scrollableRef, 0, offset, false);
        }
        if (progress >= 1) {
          autoScrollToFloor.value = false;
          translateY.value = -screenHeight;
        } else if (step.floor > 0) {
          translateY.value = Math.max(
            -screenHeight,
            translateY.value - (step.floor / travel) * screenHeight,
          );
        }
        return;
      }

      const offset = getAutoScrollOffset(
        autoScrollOffset.value,
        Math.min(
          autoScrollRequest.value,
          Math.max(0, contentHeight - layoutHeight),
        ),
        prevProgress,
        progress,
      );
      autoScrollOffset.value = offset;
      autoScrollPrevProgress.value = progress;
      scrollTo(scrollableRef, 0, offset, false);
      if (progress >= 1) {
        autoScrollUnmet.value =
          autoScrollRequest.value - offset > 0.5 ? autoScrollRequest.value : -1;
      }
    },
    [scrollableRef],
  );

  // The edit footer asks for the second floor: the list goes to its end and
  // the floors go on from there, as one move.
  useAnimatedReaction(
    () => secondFloorAutoOpen.value,
    asked => {
      if (!asked) {
        return;
      }
      secondFloorAutoOpen.value = false;
      // Asked from the second floor (Edit was tapped there): it is up.
      if (isSecondFloorFullyOpen(translateY.value, getAppHeight())) {
        return;
      }
      startAutoScroll(FIRST_FLOOR_REVEAL_END, true);
    },
    [startAutoScroll],
  );

  // These requests belong to the edit session they were made in. A trip to
  // the second floor is called off with it while the floors have not moved;
  // once they have, it is seen through.
  useAnimatedReaction(
    () => editingFloorTravel.value > 0,
    isEditing => {
      if (isEditing) {
        return;
      }
      autoScrollUnmet.value = -1;
      if (autoScrollToFloor.value && translateY.value === 0) {
        cancelAnimation(autoScrollProgress);
        autoScrollToFloor.value = false;
      }
    },
    [],
  );

  // While the cards are edited the list is held at its end all the way down
  // from the second floor. Its sizes can still be on their way when the
  // floors come to rest on the Home: the viewport is resized with the header
  // along the travel, and a card that came back adds a row. On a slow device
  // those reports reach this thread after the hold is over, and the list
  // stayed short of its end by whatever they changed. So the end stays asked
  // for, and the list goes on to it when they come.
  useAnimatedReaction(
    () =>
      shouldHoldFirstFloorAtEnd(
        translateY.value,
        getAppHeight(),
        editingFloorTravel.value,
      ),
    (isHeld, wasHeld) => {
      if (wasHeld && !isHeld && editingFloorTravel.value > 0) {
        autoScrollUnmet.value = FIRST_FLOOR_REVEAL_END;
      }
    },
    [],
  );

  // The list is pinned to its end when the drawer starts to move and when it
  // opens. Its distance to that end still changes afterwards, so pin it again
  // whenever it does and the end is what has to show.
  useAnimatedReaction(
    () =>
      Math.max(0, scrollViewContentHeight.value - scrollViewLayoutHeight.value),
    (maxScrollOffset, prevMaxScrollOffset) => {
      if (
        prevMaxScrollOffset === null ||
        maxScrollOffset === prevMaxScrollOffset
      ) {
        return;
      }
      // On its way to the second floor the list follows its end by itself,
      // frame by frame. A pin here would make it jump there instead.
      if (autoScrollToFloor.value) {
        return;
      }
      if (
        shouldHoldFirstFloorAtEnd(
          translateY.value,
          getAppHeight(),
          editingFloorTravel.value,
        )
      ) {
        autoScrollUnmet.value = -1;
        scrollToEnd(true, false);
        return;
      }
      // The list can go further now: take up a request it had to stop short
      // of.
      if (autoScrollUnmet.value >= 0 && maxScrollOffset > prevMaxScrollOffset) {
        startAutoScroll(autoScrollUnmet.value);
      }
    },
    [scrollToEnd, startAutoScroll],
  );

  // A content height is reported once it is laid out, and the list may not
  // be mounted with it yet: React resizes the content when edit mode starts
  // or ends and when a card changes floors. The pin above then stops at the
  // old end and nothing takes the list to the new one. With edit mode started
  // on the second floor, the Home's last cards stayed in view behind it.
  //
  // Nothing tells this thread when the mount lands. So pin again on the
  // frames that follow, until the list's own offset says it is at its end.
  useAnimatedReaction(
    () => scrollViewContentHeight.value,
    (contentHeight, prevContentHeight) => {
      if (prevContentHeight === null || contentHeight === prevContentHeight) {
        return;
      }
      let framesLeft = HOLD_AT_END_MAX_FRAMES;
      const pin = () => {
        framesLeft -= 1;
        if (
          autoScrollToFloor.value ||
          !shouldHoldFirstFloorAtEnd(
            translateY.value,
            getAppHeight(),
            editingFloorTravel.value,
          ) ||
          getIsAtBottom(scrollY.value)
        ) {
          return;
        }
        scrollToEnd(true, false);
        if (framesLeft > 0) {
          requestAnimationFrame(pin);
        }
      };
      requestAnimationFrame(pin);
    },
    [scrollToEnd, scrollY],
  );

  const uiOnScrollBack = useCallback<WorkletFunction>(
    // @ts-expect-error
    () => {
      'worklet';
      // Editing holds the end of the first floor right above the second
      // floor all the way down (`shouldHoldFirstFloorAtEnd`), so the page
      // lands where it was left instead of rewinding under the drawer.
      if (editingFloorTravel.value > 0) {
        return;
      }
      scrollToEnd(false, true);
    },
    [scrollToEnd],
  );

  // The rest of the swipe-up hint is only seen while the list is pushed up.
  // Let go further on than where the hint rests with its arrow showing, the
  // list goes back there. Editing keeps its own place for the hint.
  //
  // A fling goes on after the finger is gone, so the list is watched frame by
  // frame until its offset holds still. The scroll view's own events cannot
  // tell: iOS reports a momentum end for every `scrollTo` too, the ones that
  // take the list back included. The scroll back is the list's own
  // frame-by-frame scroll, which the next drag takes over.
  /** Bumped to call off the watch in progress. */
  const hintSettleWatch = useSharedValue(0);
  const cancelHintSettle = useCallback(() => {
    'worklet';
    hintSettleWatch.value += 1;
  }, [hintSettleWatch]);
  const settleToHintPeekWhenStill = useCallback(() => {
    'worklet';
    const watch = hintSettleWatch.value + 1;
    hintSettleWatch.value = watch;
    const startedAt = performance.now();
    let lastY = scrollY.value;
    let stillSince = startedAt;
    const check = () => {
      if (hintSettleWatch.value !== watch) {
        return;
      }
      const now = performance.now();
      const y = scrollY.value;
      if (y !== lastY) {
        lastY = y;
        stillSince = now;
      } else if (now - stillSince >= HINT_SETTLE_STILL_MS) {
        if (editingFloorTravel.value > 0) {
          return;
        }
        const peekOffset = getHintPeekScrollOffset();
        if (peekOffset >= 0 && y > peekOffset + 1) {
          startAutoScroll(peekOffset);
        }
        return;
      }
      if (now - startedAt < HINT_SETTLE_WAIT_MAX_MS) {
        requestAnimationFrame(check);
      }
    };
    requestAnimationFrame(check);
  }, [hintSettleWatch, scrollY, startAutoScroll]);

  const onScrollHandlers = {
    onAnimatedScrollBeginDrag: useCallback<
      ScrollHandlerProps['onAnimatedScrollBeginDrag'] & object
    >(() => {
      // // leave here for debug on some android devices
      // console.debug(
      //   '[onScrollHandlers] onAnimatedScrollBeginDrag:: event.nativeEvent',
      //   event.nativeEvent,
      // );
    }, []),
    onScroll: useCallback<ScrollHandlerProps['onScroll'] & object>(() => {
      // console.debug(
      //   '[onScrollHandlers] onScroll:: event.nativeEvent',
      //   event.nativeEvent,
      // );
    }, []),
    onAnimatedScrollEndDrag: useCallback<
      ScrollHandlerProps['onAnimatedScrollEndDrag'] & object
    >(() => {
      // console.debug(
      //   '[onScrollHandlers] onAnimatedScrollEndDrag:: event.nativeEvent',
      //   event.nativeEvent,
      // );
    }, []),
  };

  const startValues = useSharedValue({
    startedAtTop: scrollY.value <= 5,
    /**
     * The second floor follows the finger: the list was at its end when the
     * drag started, or has reached it since.
     */
    isPullingDrawer: false,
    /** The drag's `translationY` when the second floor started to follow. */
    pullOriginY: 0,
    hasImpactOnPandown: false,
    hasImpactOnPanup: false,
    /**
     * Whether the list is taken back to where the swipe-up hint rests when
     * the finger lets go: not when the second floor is on its way up, which
     * keeps the list at its end.
     */
    settlesOnRelease: true,
  });

  const panGestureRef = useRef(
    Gesture.Pan()
      .shouldCancelWhenOutside(false)
      .activeOffsetY([
        -getHomeGestureConfs().activeY,
        getHomeGestureConfs().activeY,
      ])
      .maxPointers(1)
      // Share the Home-wide verdict: a horizontal drag belongs to the pager,
      // never to the pull-to-refresh / drawer-pull pan.
      .onTouchesDown(event => {
        'worklet';
        const touch = event.allTouches[0];
        if (touch) {
          beginHomeGesture(touch.absoluteX, touch.absoluteY);
        }
        cancelHintSettle();
        startValues.value.settlesOnRelease = true;
      })
      .onTouchesMove((event, stateManager) => {
        'worklet';
        const touch = event.allTouches[0];
        if (!touch) {
          stateManager.fail();
          return;
        }
        if (
          resolveHomeGestureAxis(touch.absoluteX, touch.absoluteY) ===
          HOME_GESTURE_AXIS.HORIZONTAL
        ) {
          stateManager.fail();
        }
      })
      .onStart(() => {
        // The finger takes the list over from a scroll it was making itself.
        cancelAnimation(autoScrollProgress);
        autoScrollToFloor.value = false;
        autoScrollUnmet.value = -1;
        startValues.value.isPullingDrawer =
          secondFloorSwipeEnabled.value && getIsAtBottom(scrollY.value);
        startValues.value.pullOriginY = 0;
        startValues.value.startedAtTop = scrollY.value <= 5;
        // Pin the first floor to its very end once, before the drawer starts
        // moving, so the content that stays visible above the drawer is always
        // the true end of the list. This used to be re-issued on every
        // `onUpdate` frame (animated, Android only), which kept a native
        // smooth scroll running on its own timeline next to the finger-driven
        // translate: the list kept gliding while dragging back, then snapped
        // in line once the finger stopped.
        if (startValues.value.isPullingDrawer) {
          scrollToEnd(true, false);
        }
      })
      .onUpdate(event => {
        panUp: {
          // A drag that starts short of the list's end scrolls the list
          // first. Once the list is at its end, the same drag goes on to pull
          // the second floor, counted from where the finger was by then: the
          // user does not have to let go and drag again.
          if (
            !startValues.value.isPullingDrawer &&
            secondFloorSwipeEnabled.value &&
            event.translationY < 0 &&
            getIsAtBottom(scrollY.value)
          ) {
            startValues.value.isPullingDrawer = true;
            startValues.value.pullOriginY = event.translationY;
            scrollToEnd(true, false);
          }
          const pullY = event.translationY - startValues.value.pullOriginY;

          if (startValues.value.isPullingDrawer && pullY < 0) {
            // The floors follow the finger one to one, whatever distance
            // they travel.
            translateY.value =
              pullY /
              getFloorTravelRatio(getAppHeight(), editingFloorTravel.value);
            scrollableStatus.value = SCROLLABLE_STATUS.LOCKED;
            // Keep the first floor frozen at its end while the drawer owns the
            // drag. If the native scroll view manages to move the offset (an
            // edge effect, a leftover fling, the few px before this pan
            // activates), the content would slide under the drawer-anchored
            // overlay while the finger keeps translating the drawer, so the
            // two layers drift by a random amount. Snap back instantly and
            // only when it actually drifted: no animation is started, nothing
            // runs when the offset is already stable.
            if (!getIsAtBottom(scrollY.value)) {
              scrollToEnd(true, false);
            }
          } else {
            translateY.value = 0;
            scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
            // The same finger that brought the floors down goes on to scroll
            // the list: it is no longer left at its end.
            if (autoScrollUnmet.value >= 0) {
              autoScrollUnmet.value = -1;
            }
          }

          if (
            startValues.value.isPullingDrawer &&
            hasOverThreshold() &&
            pullY < 0
          ) {
            !startValues.value.hasImpactOnPandown && impactOnFloorSwitch();
            startValues.value.hasImpactOnPandown = true;
          }
        }

        pullRefresh: {
          if (
            SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING &&
            startValues.value.startedAtTop &&
            !svIsRefreshing.value
          ) {
            pullDistance.value = Math.max(0, event.translationY);
            if (isOverPulldownRefreshThreshold(pullDistance.value)) {
              !startValues.value.hasImpactOnPanup &&
                runOnJS(triggerImpact)({ __DEV_ONLY__: true });
              startValues.value.hasImpactOnPanup = true;
            }
          }
        }
      })
      .onEnd(() => {
        panUp: {
          const hasImpactOnPandown = startValues.value.hasImpactOnPandown;

          if (startValues.value.isPullingDrawer && hasOverThreshold()) {
            translateY.value = withTiming(-getAppHeight(), undefined, () => {
              scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
            });
            !hasImpactOnPandown && impactOnFloorSwitch();
            startValues.value.settlesOnRelease = false;
          } else {
            translateY.value = withTiming(0, undefined, () => {
              scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
            });
          }
          startValues.value.isPullingDrawer = false;
          startValues.value.pullOriginY = 0;
          startValues.value.hasImpactOnPandown = false;
        }

        pullRefresh: {
          const hasImpactOnPanup = startValues.value.hasImpactOnPanup;
          if (
            SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING &&
            startValues.value.startedAtTop &&
            !svIsRefreshing.value
          ) {
            if (isOverPulldownRefreshThreshold(pullDistance.value)) {
              // svIsRefreshing.value = true;
              setPulldownRefreshStage({
                state: 'refreshing',
                indicatorSpaceHeight: pulldownRefreshSizes.homeHeaderHeight,
                svIsRefreshing,
                svIsManualRefreshing,
                pullDistance,
              });
              runOnJS(onJsPulldownRefresh)();
              !hasImpactOnPanup &&
                runOnJS(triggerImpact)({ __DEV_ONLY__: true });
            } else {
              setPulldownRefreshStage({
                state: 'finished',
                indicatorSpaceHeight: pulldownRefreshSizes.homeHeaderHeight,
                svIsRefreshing,
                svIsManualRefreshing,
                pullDistance,
              });
            }
            startValues.value.hasImpactOnPanup = false;
          }
        }
      })
      // Every touch that ends here, whether or not it got to drag: a tap can
      // stop a fling past where the hint rests, too.
      .onFinalize(() => {
        if (startValues.value.settlesOnRelease) {
          settleToHintPeekWhenStill();
        }
      }),
  );

  const isRefreshing = useValueFromSharedValue(svIsRefreshing);

  return {
    panGestureRef,

    onScrollHandlers,
    uiOnScrollBack,
    scrollableRef,

    isRefreshing,
    pullDistance,
    svIsRefreshing,
    svIsManualRefreshing,
  };
};

const getStyle = createGetStyles2024(({ colors2024, safeAreaInsets }) => ({
  main: {
    // Leave room for the floating header.
    flex: 1,
    marginTop: HOME_TOP_HEADER_SIZES.topHeaderHeight,
    overflow: 'hidden',

    // flex: 1,
    // ...makeDevOnlyStyle({
    //   backgroundColor: colors2024['red-light-2'],
    // }),
  },
  scroll: {
    flex: 1,
    paddingTop: 0,
  },
  // `flexGrow` alone keeps the content at least as tall as the list. The list
  // grows while the drawer is pulled (the top header collapses) and shrinks
  // back afterwards; a `minHeight: '100%'` here did not follow it back, which
  // left the content, and the swipe-up hint at its end, a header too low.
  // `minHeight: 0` drops the tab view's own minimum.
  scrollContainer: {
    flexGrow: 1,
    minHeight: 0,
    paddingBottom: getScrollContainerPb(safeAreaInsets.bottom),
    // ...makeDebugBorder('orange'),
  },
  // The content grows to fill the list as if it were this much taller: the
  // swipe-up hint, last in it, then starts `SWIPE_UP_HINT_PEEK` above the
  // bottom of the list, its arrow showing. Cards that fill more than that make
  // it longer anyway, and the hint follows them.
  scrollContainerHintPeek: {
    marginBottom: -(
      SWIPE_UP_HINT_HEIGHT -
      SWIPE_UP_HINT_PEEK +
      getScrollContainerPb(safeAreaInsets.bottom)
    ),
  },
  iosAbsIndicatorOffset: {
    paddingTop: 0,
  },
  // `scrollViewInner` and `grid` grow with the scroll content, which is at
  // least a screen tall: the spacer over the swipe-up hint takes that room.
  scrollViewInner: {
    flexGrow: 1,
    marginTop: !SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING
      ? HOME_TOP_HEADER_SIZES.tabInnerHomeTopOffset
      : 0,
    // ...makeDebugBorder('orange'),
    // ...makeDevOnlyStyle({
    //   backgroundColor: colors2024['orange-light-2'],
    // }),
  },
  featureArea: {
    flexGrow: 1,
  },
  grid: {
    flexGrow: 1,
    marginTop: 0,
    width: '100%',
    paddingHorizontal: ITEM_LAYOUT_PADDING_HORIZONTAL,
  },
  pullUpWrapper: {
    flex: 1,
    position: 'relative',
    // ...makeDebugBorder(),
  },
  swipeUpHint: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    // ...makeDebugBorder('purple'),
  },
  swipeUpHintContent: {
    alignItems: 'center',
  },
  // Only in edit mode with nothing on the second floor: the hint is not
  // there at all, and takes no room under the cards.
  swipeUpHintContentHidden: {
    display: 'none',
  },
  swipeUpHintGrowingGap: {
    minHeight: SWIPE_UP_HINT_GAP,
    flexGrow: 1,
  },
  // Under the last row of cards, a row's gap from it. Without a card the
  // positions take the cards' place.
  perpsPositionsUnderCards: {
    marginTop: ITEM_GRID_GAP,
  },
  // Room for the edit footer, so the last cards and this hint can scroll
  // clear of it. It stays inside the hint's own box: the edit-mode floor
  // travel is measured from the end of this box, minus this padding.
  swipeUpHintEditing: {
    paddingBottom: getEditingSwipeUpHintPadding(safeAreaInsets.bottom, true),
  },
  swipeUpHintEditingAlone: {
    paddingBottom: getEditingSwipeUpHintPadding(safeAreaInsets.bottom, false),
  },
  // Centred line by line: a translation can take two lines.
  swipeUpHintText: {
    marginTop: 4,
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
}));

type HomeOverviewTriggerUpdate = ReturnType<
  typeof addressBalanceStore.useAccountsBalanceTrigger
>['triggerUpdate'];

function HomeOverviewDeferredStartupGate({
  triggerUpdate,
}: {
  triggerUpdate: HomeOverviewTriggerUpdate;
}) {
  const startupReady = useHomeStartupReady();

  if (!startupReady) {
    return null;
  }

  return (
    <>
      <HomeOverviewCriticalStartupEffects triggerUpdate={triggerUpdate} />
      <HomeOverviewPostStartupGate triggerUpdate={triggerUpdate} />
    </>
  );
}

function HomeOverviewCriticalStartupEffects({
  triggerUpdate,
}: {
  triggerUpdate: HomeOverviewTriggerUpdate;
}) {
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (hasTriggeredRef.current) {
      return;
    }
    hasTriggeredRef.current = true;

    void triggerUpdate({ localOnly: true });
  }, [triggerUpdate]);

  return null;
}

function HomeOverviewPostStartupGate({
  triggerUpdate,
}: {
  triggerUpdate: HomeOverviewTriggerUpdate;
}) {
  const postStartupReady = useHomePostStartupReady();

  if (!postStartupReady) {
    return null;
  }

  return <HomeOverviewPostStartupEffects triggerUpdate={triggerUpdate} />;
}

// Deliberately outside the startup gates: every ms this waits behind
// postReady is added to the position card's blank time.
function HomeOverviewPerpsPositionSubscription() {
  const accounts = useHomePositionAccounts();
  const sortedAccounts = useSortAddressList(accounts);

  useSubscribePosition(sortedAccounts);

  return null;
}

function HomeOverviewPostStartupEffects({
  triggerUpdate,
}: {
  triggerUpdate: HomeOverviewTriggerUpdate;
}) {
  const isFirstTriggerRef = useRef(true);

  useFetchCexInfo();

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      deleteLongTimeCurveCache();
      deleteLongTime24hBalanceCache();
    }, 0);

    return () => clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    const historyWarmupHandle = scheduleStartupTask(
      () => warmHomeHistoryAfterStartup(),
      STARTUP_TASKS.homeHistoryWarmup,
    );
    const bridgeHistoryWarmupHandle = scheduleStartupTask(
      () => warmBridgeHistoryAfterStartup(),
      STARTUP_TASKS.homeBridgeHistoryWarmup,
    );
    const receiveAddressListWarmupHandle = scheduleStartupTask(
      () => warmReceiveAddressListAfterStartup(),
      STARTUP_TASKS.homeReceiveAddressListWarmup,
    );

    return () => {
      cancelStartupTaskHandle(historyWarmupHandle);
      cancelStartupTaskHandle(bridgeHistoryWarmupHandle);
      cancelStartupTaskHandle(receiveAddressListWarmupHandle);
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSuccessAndFailList();
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      resetFetchHistoryTxCount();
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      const isFirstTrigger = isFirstTriggerRef.current;
      const canRefreshOverview = couldDoRefresh();

      if (!isFirstTrigger && !canRefreshOverview) {
        return;
      }

      if (isFirstTriggerRef.current) {
        isFirstTriggerRef.current = false;
      }

      triggerUpdate(isFirstTrigger || undefined).then(balanceAccounts => {
        // console.debug('[perf] MultiAddressHome triggerUpdate refreshed:: balanceAccounts', balanceAccounts);
        const balanceAddresses = Object.keys(balanceAccounts);
        scene24hBalanceStore.refresh24hAssets({
          addresses: balanceAddresses.length ? balanceAddresses : undefined,
          force: isFirstTrigger,
          reason: 'manual_refresh',
        });
        refreshDayCurve({
          addresses: balanceAddresses.length ? balanceAddresses : undefined,
          force: isFirstTrigger,
          reason: 'manual_refresh',
        });
      });

      if (!canRefreshOverview) {
        return;
      }

      triggerApprovalAlertCounts(HOME_REFRESH_INTERVAL);
      const memeAddress = getMemeEntryAddress();
      if (memeAddress) {
        refreshMemeHoldingsIfStale(memeAddress, HOME_REFRESH_INTERVAL);
      }
      // // leave here to measure perf impact
      // isNonPublicProductionEnv && apisLending.fetchLendingData({ persistOnly: true });
    }, [triggerUpdate]),
  );

  return null;
}

function DeferredHomeDappDrawer({
  onScrollBack,
}: {
  onScrollBack: React.ComponentProps<typeof HomeDappDrawer>['onScrollBack'];
}) {
  const postStartupReady = useHomePostStartupReady();

  if (!postStartupReady) {
    return null;
  }

  return <HomeDappDrawer onScrollBack={onScrollBack} />;
}

/**
 * Lets no touch through to what it wraps while the feature cards are edited:
 * nothing above the cards opens or switches anything then. A drag that starts
 * on it still scrolls the list. The switch is flipped on the UI thread, so
 * entering or leaving edit mode renders nothing here.
 */
function HomeFeatureEditTouchLock({ children }: { children: React.ReactNode }) {
  const lockStyle = useAnimatedStyle(() => ({
    pointerEvents: editingFloorTravel.value > 0 ? 'none' : 'auto',
  }));

  return <Animated.View style={lockStyle}>{children}</Animated.View>;
}

/**
 * The Home's scroll view. Outside edit mode the Home is at least a screen
 * tall, plus the part of the hint under `SWIPE_UP_HINT_PEEK`, so where the
 * cards leave room, or there is none, the hint at its end rests on the bottom
 * of the screen with only its arrow showing: the content grows to fill the
 * scroll view and that room under it (a negative bottom margin), and the
 * spacer over the hint takes that room. Edit mode has its own place for the
 * hint, under the edit footer.
 *
 * It reads the edit state itself and is handed the content, so entering or
 * leaving edit mode renders the scroll view and not the whole overview.
 */
function HomeTabsScrollView(props: TabsScrollViewProps) {
  const { styles } = useTheme2024({ getStyle });
  const isEditing = useIsHomeFeatureEditing();

  return (
    <TabsScrollView
      {...props}
      contentContainerStyle={[
        styles.scrollContainer,
        !isEditing && styles.scrollContainerHintPeek,
      ]}
    />
  );
}

/**
 * The open Perps positions, under the cards or, without a card, in their
 * place. Not while the cards are edited: the Home and the second floor are
 * one page of cards then. It reads the edit state and the cards itself, so
 * neither repaints the overview around it.
 */
function HomePerpsPositions() {
  const { styles } = useTheme2024({ getStyle });
  const isEditing = useIsHomeFeatureEditing();
  const hasHomeFeatures = useHasHomeFeatures();

  if (isEditing) {
    return null;
  }

  return (
    <PerpsMultiAssetPosition
      style={hasHomeFeatures ? styles.perpsPositionsUnderCards : undefined}
    />
  );
}

/**
 * The hint under the cards. It reads the edit state itself, so entering or
 * leaving edit mode repaints this line and not the whole overview.
 */
function HomeSwipeUpHint() {
  const { styles, colors2024 } = useTheme2024({
    getStyle,
  });
  const { t } = useTranslation();
  const isEditing = useIsHomeFeatureEditing();
  const hasMoreFeatures = useHasMoreHomeFeatures();
  const { safeHeaderTop, safeOffBottom } = useSafeSizes();
  const scrollY = useCurrentTabScrollY();

  // While editing, the hint points at the cards kept on the second floor.
  // With every card on the Home there is nothing up there to edit, so it is
  // not shown and takes no room: its box is then only the room the last row
  // of cards needs to clear the edit footer.
  //
  // It goes at once, with the render that starts editing: a plain style, so
  // "edit More" is never spelled out for a frame first. It comes back with a
  // fade, when the first card lands on the second floor.
  //
  // The swipe goes with the hint: where it is not shown, a swipe up does not
  // pull the second floor either.
  const isShown = canSwipeToSecondFloor(isEditing, hasMoreFeatures);
  const shown = useSharedValue(isShown ? 1 : 0);
  useEffect(() => {
    shown.value = isShown ? withTiming(1, { duration: 200 }) : 0;
    secondFloorSwipeEnabled.value = isShown;
  }, [isShown, shown]);

  // The hint coming back while editing makes the Home longer under its last
  // row. A list that was at its end goes on to the new one by itself, or the
  // hint would come back under the edit footer, unseen.
  const hintStateRef = useRef({ isEditing, isShown });
  useEffect(() => {
    const prev = hintStateRef.current;
    hintStateRef.current = { isEditing, isShown };
    if (!prev.isEditing || !isEditing || prev.isShown || !isShown) {
      return;
    }
    runOnUI(() => {
      'worklet';
      if (getIsAtBottom(scrollY.value)) {
        firstFloorRevealY.value = FIRST_FLOOR_REVEAL_END;
      }
    })();
  }, [isEditing, isShown, scrollY]);

  // Editing treats the two floors as one page: the second floor's tab bar
  // follows this hint at `EDITING_FLOOR_GAP`. The floors therefore travel
  // from where the hint rests at the end of the Home to where that tab bar
  // rests on the second floor, not a full screen.
  useAnimatedReaction(
    () => {
      if (!isEditing) {
        return 0;
      }
      const screenHeight = getAppHeight();
      const contentHeight = scrollViewContentHeight.value;
      const contentEnd = firstFloorContentEnd.value;
      if (screenHeight <= 0 || contentHeight <= 0 || contentEnd <= 0) {
        // Not measured yet: still editing, over a full screen.
        return screenHeight;
      }

      // With the Home scrolled to its end, from the hint's own bottom edge
      // to the bottom of the screen.
      const belowHint =
        Math.max(0, contentHeight - contentEnd) +
        getEditingSwipeUpHintPadding(safeOffBottom, isShown);
      return screenHeight - belowHint + EDITING_FLOOR_GAP - safeHeaderTop;
    },
    travel => {
      editingFloorTravel.value = travel;
    },
    [isEditing, isShown, safeHeaderTop, safeOffBottom],
  );

  const hintStyle = useAnimatedStyle(
    () => ({
      opacity:
        shown.value *
        (isEditing
          ? interpolate(
              pullPercent.value,
              [-100, EDITING_SWIPE_UP_HINT_FADE_PERCENT - 100],
              [0, 1],
              Extrapolate.CLAMP,
            )
          : 1),
    }),
    [isEditing],
  );

  // Outside edit mode the line goes with where the hint is in the list: not
  // seen at rest, where the line sits on the bottom edge of the screen, in
  // full once the hint has risen `SWIPE_UP_HINT_LINE_FADE_DISTANCE` from
  // there. A Home whose cards fill the screen brings its hint up already
  // risen; a pull to refresh only takes it further down.
  const lineStyle = useAnimatedStyle(() => {
    if (isEditing) {
      return { opacity: 1 };
    }
    const contentEnd = firstFloorContentEnd.value;
    const layoutHeight = scrollViewLayoutHeight.value;
    if (contentEnd <= 0 || layoutHeight <= 0) {
      return { opacity: 0 };
    }
    // How far the hint's bottom edge is under the bottom of the list.
    const belowListEnd = contentEnd - scrollY.value - layoutHeight;
    const atRest = SWIPE_UP_HINT_HEIGHT - SWIPE_UP_HINT_PEEK;
    return {
      opacity: interpolate(
        belowListEnd,
        [atRest - SWIPE_UP_HINT_LINE_FADE_DISTANCE, atRest],
        [1, 0],
        Extrapolate.CLAMP,
      ),
    };
  }, [isEditing]);

  return (
    <>
      {/* Takes the room the cards leave on the screen, which puts the hint at
          the bottom, with only its arrow showing: in edit mode under the edit
          footer. Without a hint there is no gap to keep. */}
      {isEditing && !isShown ? null : (
        <View style={styles.swipeUpHintGrowingGap} />
      )}
      <Animated.View
        style={[
          styles.swipeUpHint,
          isEditing &&
            (isShown
              ? styles.swipeUpHintEditing
              : styles.swipeUpHintEditingAlone),
          // Edit mode already reserves space for its own footer.
          !isEditing && { marginBottom: getHomeBottomBarSpace(safeOffBottom) },
          hintStyle,
        ]}
        onLayout={swipeUpViewHandlers.onLayout}>
        <View
          style={[
            styles.swipeUpHintContent,
            !isShown && styles.swipeUpHintContentHidden,
          ]}>
          <RcIconDoubleArrowCC color={colors2024['neutral-secondary']} />
          <Animated.View style={lineStyle}>
            <Text style={styles.swipeUpHintText}>
              {isEditing
                ? t('page.home.swipeUp.editMore')
                : t('page.home.swipeUp.viewMore')}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </>
  );
}

export const HomeOverview = React.memo(() => {
  const { styles } = useTheme2024({
    getStyle,
  });

  useHomeBottomBarScrollPublisher();

  const { triggerUpdate } = addressBalanceStore.useAccountsBalanceTrigger();

  const refreshManualBalance = useCallback(() => {
    return triggerUpdate(true).then(balanceAccounts => {
      const balanceAddresses = Object.keys(balanceAccounts);
      scene24hBalanceStore.refresh24hAssets({
        addresses: balanceAddresses.length ? balanceAddresses : undefined,
        force: true,
        reason: 'manual_refresh',
      });
      refreshDayCurve({
        addresses: balanceAddresses.length ? balanceAddresses : undefined,
        force: true,
        reason: 'manual_refresh',
      });
    });
  }, [triggerUpdate]);

  const refreshManualHomeBackgroundData = useCallback(async () => {
    // update at background
    forceUpdateApprovalAlertCounts();
    apisLending.fetchLendingData();
    // keep the wallet entry balance in sync with the account it shows
    const memeAddress = getMemeEntryAddress();
    if (memeAddress) {
      refreshMemeHoldings(memeAddress);
    }
    const forceRefresh = true;
    void currencyServiceApi.syncCurrencyList(forceRefresh).catch(error => {
      console.error('[HomeOverview] refresh currency list failed', error);
    });

    const top10Addresses = getSelectedBalanceAddressesSnapshot();
    if (!top10Addresses.length) {
      return;
    }
    syncTop10History(top10Addresses, forceRefresh);
    // Token/DeFi lists are refreshed by their own tabs' pull-to-refresh, so
    // the overview refresh does not pay for them.
  }, []);

  const onRefresh = useCallback(async () => {
    if (!couldDoRefresh()) {
      return;
    }

    perfEvents.emit('HOME_WILL_BE_REFRESHED_MANUALLY');
    return refreshManualBalance().finally(refreshManualHomeBackgroundData);
  }, [refreshManualBalance, refreshManualHomeBackgroundData]);

  // 只有手动刷新需要检查跳跃数字是否和刷新前是否一致
  const handleManualPulldownRefresh = useCallback(async () => {
    if (!couldDoRefresh()) {
      return;
    }

    perfEvents.emit('HOME_WILL_BE_REFRESHED_MANUALLY');
    const refreshTrace = beginAssetDataLoadDiagnostic(
      'home-manual-refresh',
      'home',
    );
    const balanceRefresh = refreshManualBalance();
    refreshTrace.mark('foreground-requests-dispatched');
    void balanceRefresh.then(
      () => refreshTrace.mark('balance-refresh-settled'),
      () => refreshTrace.mark('balance-refresh-failed'),
    );
    const fullRefresh = balanceRefresh.finally(() => {
      refreshTrace.mark('foreground-requests-settled');
      refreshTrace.mark('asset-refresh-dispatch-started');
      return refreshManualHomeBackgroundData();
    });
    const safeFullRefresh = fullRefresh.then(
      () => {
        refreshTrace.mark('asset-refresh-dispatched');
        refreshTrace.finish({ path: 'manual-refresh-dispatched' });
      },
      error => {
        refreshTrace.fail({ phase: 'manual-refresh' });
        console.error('Refresh failed:', error);
      },
    );

    withAnimatedTickerRefreshNudge(() =>
      Promise.race([balanceRefresh, sleep(3000)]),
    ).catch(error => {
      console.error('Refresh balance failed:', error);
    });
    await Promise.race([safeFullRefresh, sleep(3000)]);
  }, [refreshManualBalance, refreshManualHomeBackgroundData]);

  // Regression scenarios call the same refresh path as the native pull-down
  // control. The production alias is a no-op, so this has no release behavior.
  useRegressionScenarioComponentAction(
    'home.manual-pulldown-refresh',
    handleManualPulldownRefresh,
  );

  const {
    onScrollHandlers,
    uiOnScrollBack,
    scrollableRef,
    panGestureRef,

    isRefreshing,
    pullDistance,
    svIsRefreshing,
    svIsManualRefreshing,
  } = usePulldownRefreshGesture<RNGHScrollView>({
    onJsPulldownRefresh: async ctx => {
      ctx.svIsManualRefreshing.value = true;
      await handleManualPulldownRefresh();
    },
  });

  const pulldownRefreshReturns = usePulldownRefreshStyles({
    indicatorSpaceHeight: pulldownRefreshSizes.homeHeaderHeight,
    pullDistanceMaxValue: HOME_TOP_HEADER_SIZES.tabInnerHomeTopOffset,
    states: { pullDistance, svIsRefreshing, svIsManualRefreshing },
  });

  const mainStyle = useAnimatedStyle(() => {
    const screenHeight = getAppHeight();
    return {
      // overflow: 'hidden',
      // The first floor has nothing to show while the second floor rests
      // fully open, so it is not drawn then. A list that is a frame short of
      // its end, right after its content was resized, cannot show through
      // the second floor either.
      opacity: isSecondFloorFullyOpen(translateY.value, screenHeight) ? 0 : 1,
      transform: [
        {
          // translateY: Math.min(HOME_TOP_HEADER_SIZES.scrollableListTopOffset * 2, translateY.value),
          translateY:
            Math.min(0, translateY.value) *
            getFloorTravelRatio(screenHeight, editingFloorTravel.value),
        },
      ],
    };
  });

  useRendererDetect({ name: 'MultiAddressHome::HomeOverview' });

  return (
    <View style={styles.pullUpWrapper}>
      <HomeOverviewPerpsPositionSubscription />
      <HomeOverviewDeferredStartupGate triggerUpdate={triggerUpdate} />
      <Animated.View style={[styles.main, mainStyle]}>
        <GestureDetector gesture={panGestureRef.current}>
          <HomeTabsScrollView
            ref={scrollableRef}
            showsVerticalScrollIndicator={false}
            style={[styles.scroll, { flex: undefined }]}
            bounces={false}
            overScrollMode={'never'}
            scrollEventThrottle={16}
            onContentSizeChange={tabsScrollHandlers.onContentSizeChange}
            onLayout={tabsScrollHandlers.onLayout}
            onAnimatedScrollBeginDrag={
              onScrollHandlers.onAnimatedScrollBeginDrag
            }
            onAnimatedScrollEndDrag={onScrollHandlers.onAnimatedScrollEndDrag}
            onScroll={onScrollHandlers.onScroll}
            // scrollableEnabled={scrollableEnabled}
            simultaneousHandlers={[panGestureRef]}
            {...(!SHOULD_SHOW_CUSTOM_INDICATOR_WHEN_LOADING && {
              refreshControl: (
                <RNGHRefreshControl
                  style={{ paddingHorizontal: 16 }}
                  refreshing={isRefreshing}
                  onRefresh={handleManualPulldownRefresh}
                />
              ),
            })}>
            <RefreshPlaceholderIOS
              hooksReturn={pulldownRefreshReturns}
              animatedStyle={pulldownRefreshReturns.refreshPlaceholderStyle}
              animatedIndicatorStyle={styles.iosAbsIndicatorOffset}
              __PICK_MANUAL__
            />
            <Animated.View
              style={[styles.scrollViewInner]}
              onLayout={scrollViewInnerHandlers.onLayout}>
              <HomeFeatureEditTouchLock>
                <MultiAddressHomeHeader onRefresh={onRefresh} />

                <HomeCenterArea />
              </HomeFeatureEditTouchLock>
              {/* Everything under the header takes a long press that starts
                  editing the cards, not only the cards. */}
              <HomeFeatureLongPressArea place="home" style={styles.featureArea}>
                {/* Before the grid, which has no height without a card: its
                    place in this view then follows the header alone. */}
                <HomeFeaturesEmpty pullDistance={pullDistance} />
                <View style={styles.grid}>
                  <HomeFeatureGrid place="home" />
                  <HomePerpsPositions />
                  <HomeSwipeUpHint />
                </View>
              </HomeFeatureLongPressArea>
            </Animated.View>
          </HomeTabsScrollView>
        </GestureDetector>
      </Animated.View>
      <DeferredHomeDappDrawer onScrollBack={uiOnScrollBack} />
      <HomeFeatureEditFooter />
    </View>
  );
});
