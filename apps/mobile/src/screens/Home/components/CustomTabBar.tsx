import { PixelRatio, useWindowDimensions, View, Pressable } from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { hasGlass } from '@/components2024/GlassSurface';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { IS_ANDROID } from '@/core/native/utils';

import React, { useCallback, useEffect, useRef } from 'react';
import { StackActions, useIsFocused } from '@react-navigation/native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import Animated, {
  Easing,
  executeOnUIRuntimeSync,
  clamp,
  useAnimatedReaction,
  useDerivedValue,
  useFrameCallback,
  useAnimatedStyle,
  useSharedValue,
  runOnJS,
  withTiming,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { ChainSelector } from '@/screens/Home/components/AssetRenderItems/SectionHeaders';
import { Text } from '@/components/Typography';
import { RootNames } from '@/constant/layout';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { balanceAccountsStore } from '@/store/balance';
import { useHomeEffectiveAddress } from '@/store/homeActiveAddress';
import tokenStore from '@/store/tokens';
import { hasConfirmedAssetProjectionSources } from '@/store/assetProjectionAvailability';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  getComputedChainInfo,
  getSelectChainItem,
  setSelectChainItem,
  useChainStatsLoading,
  useSelectedChainItem,
  useChainLength,
  useChainProjectionReady,
  useTop3Chains,
} from '../useChainInfo';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components2024/GlobalBottomSheetModal/types';
import { ChainListItem } from '@/components2024/SelectChainWithDistribute';
import { useTranslation } from 'react-i18next';
import {
  homeDrawerAnimateMutable,
  useHomeDrawerOpacityStyle,
} from '../hooks/useHomeDrawerAnimate';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import {
  apisHomeTabIndex,
  HomeTabName,
  TabbarLabels,
  useHomeTabIndex,
  useRabbyAppNavigation,
} from '@/hooks/navigation';
import CustomLabel from './Tabs/CustomLabel';
import { getHomeTabIndicatorWidth } from '../utils/homeTabIndicator';
import { usePagerOffsetStrategy } from '../pagerOffsetStrategy';
import { useLegacyHomeChromeBridge } from '../debugHomeChromeBridge';

const { editingFloorTravel } = homeDrawerAnimateMutable;

type IndicatorProps = {
  indexDecimal: Animated.SharedValue<number>;
  fadeIn?: boolean;
  onLeftPress?: () => void;
  onRightPress?: () => void;
};

const Indicator = ({
  indexDecimal,
  fadeIn = false,
  onLeftPress,
  onRightPress,
}: IndicatorProps) => {
  const { styles, reanimatedStyles } = useTheme2024({
    getStyle: indicatorStyles,
  });
  const rStyles = {
    leftBackground: useAnimatedStyle(reanimatedStyles.leftBackground),
    rightBackground: useAnimatedStyle(reanimatedStyles.rightBackground),
  };
  const opacity = useSharedValue(fadeIn ? 0 : 1);
  const leftHitSlop = {
    top: leftHitSlopTop,
    bottom: leftHitSlopBottom,
    left: 0,
    right: 0,
  };
  const rightHitSlop = {
    top: rightHitSlopTop,
    bottom: rightHitSlopBottom,
    left: 0,
    right: 0,
  };

  const { width } = useWindowDimensions();
  const slotWidth = getHomeTabIndicatorWidth(width);
  // Only Overview → Token moves the bar. DeFi and NFT share the same rail.
  const movingBarStyle = useAnimatedStyle(() => {
    const x = 20 + clamp(indexDecimal.value, 0, 1) * (slotWidth + 12);
    return {
      transform: [{ translateX: Math.round(x * STRIP_PIXEL) / STRIP_PIXEL }],
      opacity: opacity.value,
    };
  });

  useEffect(() => {
    if (fadeIn) {
      opacity.value = withTiming(1);
    }
  }, [fadeIn, opacity]);

  return (
    <Animated.View style={styles.indicatorContainer}>
      <Animated.View
        style={[styles.indicator, { width: slotWidth }, movingBarStyle]}
      />
      <Animated.View style={rStyles.leftBackground} />
      {onLeftPress ? (
        <Pressable
          onPress={onLeftPress}
          style={styles.leftPressable}
          hitSlop={leftHitSlop}
        />
      ) : null}
      <Animated.View style={rStyles.rightBackground} />
      {onRightPress ? (
        <Pressable
          onPress={onRightPress}
          style={styles.rightPressable}
          hitSlop={rightHitSlop}
        />
      ) : null}
    </Animated.View>
  );
};

const indicatorMarginTop = 0;
const indicatorHeight = HOME_TOP_HEADER_SIZES.headerIndicatorHeight;
/**
 * Extra touch area above and below the indicator bars, in pt. The container
 * grows by twice this value and pulls the same amount back with negative
 * margins, so the bars keep their exact visual position while the tappable
 * height grows. Tapping slightly off the bar used to fall through to the pager.
 */
const indicatorHitPaddingY = 8;
// Keep the indicator hit regions below the header's eye/action buttons.
// Expanding 50pt upward overlaps those controls under Fabric hit testing.
// The vertical touch area is owned by `indicatorHitPaddingY` on the container
// now, so the pressables do not add their own slop on top of it.
const leftHitSlopTop = 0;
const leftHitSlopBottom = 0;
const rightHitSlopTop = 0;
const rightHitSlopBottom = 0;

const indicatorStyles = createGetStyles2024(
  {
    reanimatedStyles: {
      leftBackground: ({ colors2024, winLayout }) => {
        'worklet';
        const winWidth = Math.floor(winLayout.value.width);
        const indicatorWidth = getHomeTabIndicatorWidth(winWidth);

        return {
          position: 'absolute',
          top: indicatorMarginTop + indicatorHitPaddingY,
          left: 20,
          width: indicatorWidth,
          height: indicatorHeight,
          borderRadius: 12,
          backgroundColor: colors2024['neutral-line'],
          zIndex: 98,
        };
      },
      rightBackground: ({ colors2024, winLayout }) => {
        'worklet';
        const winWidth = Math.floor(winLayout.value.width);
        const indicatorWidth = getHomeTabIndicatorWidth(winWidth);

        return {
          position: 'absolute',
          top: indicatorMarginTop + indicatorHitPaddingY,
          right: 20,
          width: indicatorWidth,
          height: indicatorHeight,
          borderRadius: 12,
          backgroundColor: colors2024['neutral-line'],
          zIndex: 98,
        };
      },
    },
  },
  ({ isLight, colors2024, windowWidth }) => {
    // Prefer the reactive width only when it is strictly narrower than the
    // native window: that is the Duo outer screen (382pt content column inside
    // a 466pt window). Every other platform keeps the window width.
    const snapshotWidth = getDimensionsSnapshot('window').width;
    const winWidth =
      typeof windowWidth === 'number' &&
      windowWidth > 0 &&
      windowWidth < snapshotWidth
        ? windowWidth
        : snapshotWidth;
    const indicatorWidth = getHomeTabIndicatorWidth(winWidth);
    // The right segment covers the whole right bar: half of it was dead before,
    // so tapping the right half of the grey bar did nothing.
    const rightPressableWidth = indicatorWidth;
    const rightPressableOffset = 0;
    return {
      indicator: {
        height: indicatorHeight,
        backgroundColor: isLight
          ? 'rgba(0, 0, 0, 1)'
          : colors2024['brand-default'],
        position: 'absolute',
        borderRadius: 12,
        top: indicatorMarginTop + indicatorHitPaddingY,
        zIndex: 99,
      },
      indicatorContainer: {
        position: 'relative',
        paddingTop: indicatorMarginTop,
        height: indicatorMarginTop + indicatorHeight + indicatorHitPaddingY * 2,
        marginTop: -indicatorHitPaddingY,
        marginBottom: -indicatorHitPaddingY,
      },
      indicatorBgBox: {
        backgroundColor: colors2024['neutral-bg-1'],
      },
      leftPressable: {
        position: 'absolute',
        top: indicatorMarginTop,
        left: 20,
        width: indicatorWidth,
        height: indicatorHeight + indicatorHitPaddingY * 2,
        zIndex: 99,
      },
      rightPressable: {
        position: 'absolute',
        right: 20 + rightPressableOffset,
        top: indicatorMarginTop,
        width: rightPressableWidth,
        height: indicatorHeight + indicatorHitPaddingY * 2,
        zIndex: 99,
      },
    };
  },
);
const SAFE_QUEUE_HIT_SLOP = { top: 8, bottom: 8, left: 6, right: 6 } as const;

const SafeQueueEntry = React.memo(function SafeQueueEntry({
  safeAccount,
}: {
  safeAccount: KeyringAccountWithAlias;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();

  const handlePress = useCallback(() => {
    navigation.dispatch(
      StackActions.push(RootNames.StackTransaction, {
        screen: RootNames.GnosisTransactionQueue,
        params: {
          account: safeAccount,
        },
      }),
    );
  }, [navigation, safeAccount]);

  return (
    <Pressable
      testID="home-safe-queue-entry"
      accessibilityRole="button"
      hitSlop={SAFE_QUEUE_HIT_SLOP}
      style={({ pressed }) => [
        styles.safeQueueButton,
        pressed && styles.safeQueueButtonPressed,
      ]}
      onPress={handlePress}>
      <Text numberOfLines={1} style={styles.safeQueueText}>
        {t('page.home.services.queue')}
      </Text>
    </Pressable>
  );
});

function SideChainTokensBackfiller({
  selectedAddresses,
  tokensLoading,
}: {
  selectedAddresses: string[];
  tokensLoading: boolean;
}) {
  const isScreenFocused = useIsFocused();
  const { tabIndex } = useHomeTabIndex();
  const selectedAddressesKey = selectedAddresses.join(',');
  const shouldBackfillTokens =
    isScreenFocused &&
    (tabIndex === TabbarLabels[HomeTabName.defi].index ||
      tabIndex === TabbarLabels[HomeTabName.nft].index) &&
    selectedAddresses.length > 0 &&
    tokensLoading;

  // 在 DeFi/NFT Tab 直接切换钱包时，TokenList 处于非活跃冻结态不会拉取 Token 快照，
  // 这里按缓存 TTL 补调一次，避免 SideChainSelector 永久卡在 loading 状态（不触碰 Overview 冷启动）。
  useEffect(() => {
    if (!shouldBackfillTokens) {
      return;
    }
    tokenStore.getState().batchGetTokenList(selectedAddresses, false);
    // 仅在进入 DeFi/NFT Tab 缺快照或选中地址集合变化时触发，避免同地址下反复重拉
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAddressesKey, shouldBackfillTokens]);

  return null;
}

function SideChainSelector() {
  const { styles, isLight, colors2024 } = useTheme2024({ getStyle: getStyles });
  const chainStatsLoading = useChainStatsLoading();

  const chainSelectModalRef = useRef<
    ReturnType<typeof createGlobalBottomSheetModal2024> | undefined
  >(undefined);
  const { t } = useTranslation();
  const selectedChainItem = useSelectedChainItem();
  const handleOnChainClick = useCallback(
    (clear: boolean) => {
      if (clear) {
        setSelectChainItem(undefined);
        return;
      }

      if (chainSelectModalRef.current) {
        removeGlobalBottomSheetModal2024(chainSelectModalRef.current);
        chainSelectModalRef.current = undefined;
      }
      chainSelectModalRef.current = createGlobalBottomSheetModal2024({
        name: MODAL_NAMES.SELECT_CHAIN_WITH_DISTRIBUTE,
        value: getSelectChainItem(),
        bottomSheetModalProps: {
          enableContentPanningGesture: true,
          enablePanDownToClose: true,
          rootViewType: 'View',
          handleStyle: {
            backgroundColor: isLight
              ? colors2024['neutral-bg-0']
              : colors2024['neutral-bg-1'],
          },
        },
        chainList: getComputedChainInfo().chainAssets,
        titleText: t('page.receiveAddressList.selectChainTitle'),
        onChange: (v: ChainListItem) => {
          setSelectChainItem(v);
          if (chainSelectModalRef.current) {
            removeGlobalBottomSheetModal2024(chainSelectModalRef.current);
            chainSelectModalRef.current = undefined;
          }
        },
        onClose: () => {
          if (chainSelectModalRef.current) {
            removeGlobalBottomSheetModal2024(chainSelectModalRef.current);
            chainSelectModalRef.current = undefined;
          }
        },
      });
    },
    [colors2024, isLight, t],
  );

  const top3Chains = useTop3Chains();
  const chainLength = useChainLength();
  const projectionReady = useChainProjectionReady();
  // Identical loading state for every address; only the settled outcome differs
  // (chains -> keep the filter, none -> hide the pill, keep the slot).
  const hasResolvedSelection = useActivityStore(
    balanceAccountsStore,
    state => state.hasResolvedSelection,
  );
  const isAnyBalanceLoading = useActivityStore(
    balanceAccountsStore,
    state => state.isAnyBalanceLoadingWithoutValue,
  );
  const selectedAddresses = useActivityStore(
    balanceAccountsStore,
    state => state.selectedAddresses,
  );
  const sourceSnapshotReady = useActivityStore(
    tokenStore,
    state => state.sourceSnapshotReadyByAddress,
    Object.is,
    { storeLabel: 'token-source-snapshot-ready' },
  );
  // True until every selected address's token source snapshot is confirmed.
  // The aggregate page does not populate `isLoadingByAddress`, so that flag can
  // never close this window.
  const tokensLoading = !hasConfirmedAssetProjectionSources(
    selectedAddresses,
    sourceSnapshotReady,
  );
  const loading =
    !projectionReady ||
    !hasResolvedSelection ||
    isAnyBalanceLoading ||
    tokensLoading ||
    chainStatsLoading;

  // Render the filter while the projection is pending (QA 1145), but once it
  // settles with no chain assets there is nothing to filter: hide the pill
  // (QA 1197). The slot itself must stay in the row, otherwise the three tabs
  // expand into the space the filter occupied.
  //
  // Hysteresis: a fast start can momentarily look "settled at 0" between two
  // projection updates. Holding the visible state for a short grace period and
  // cross-fading absorbs that blip instead of flashing hidden -> visible.
  const shouldHide = !loading && chainLength === 0;
  const [hidden, setHidden] = React.useState(shouldHide);
  const opacity = useSharedValue(shouldHide ? 0 : 1);

  React.useEffect(() => {
    if (!shouldHide) {
      setHidden(false);
      return undefined;
    }
    const timer = setTimeout(() => setHidden(true), 300);
    return () => clearTimeout(timer);
  }, [shouldHide]);

  React.useEffect(() => {
    opacity.value = withTiming(hidden ? 0 : 1, { duration: 180 });
  }, [hidden, opacity]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'auto'}
      style={[
        fadeStyle,
        styles.chainSelectorSlot,
        hidden && styles.chainSelectorSlotHidden,
      ]}>
      <SideChainTokensBackfiller
        selectedAddresses={selectedAddresses}
        tokensLoading={tokensLoading}
      />
      <ChainSelector
        top3Chains={top3Chains}
        onChainClick={handleOnChainClick}
        chainServerId={selectedChainItem?.chain}
        style={styles.chainSelector}
        loading={loading}
      />
    </Animated.View>
  );
}

const AssetsTabLabels = [
  TabbarLabels[HomeTabName.token],
  TabbarLabels[HomeTabName.defi],
  TabbarLabels[HomeTabName.nft],
];

// Snap the strip to whole device pixels: a sub-pixel translate makes the whole
// row shimmer while it rides in.
const STRIP_PIXEL = PixelRatio.get();

// Ongoing is outside the four-page native pager.
const HOME_TAB_PAGE_COUNT = TabbarLabels[HomeTabName.nft].index + 1;

/**
 * Push variant (QA 1396): native calls this worklet on every sampled frame, so
 * the shared value is already fresh when Reanimated's frame callbacks run.
 */
function applyNativePagerOffset(
  target: Animated.SharedValue<number>,
  offset: number,
  pageCount: number,
) {
  'worklet';
  if (pageCount !== HOME_TAB_PAGE_COUNT) {
    return;
  }
  target.value = offset;
}

/** Installs the push setter. Returns whether the native binder is available. */
function bindNativePagerOffset(target: Animated.SharedValue<number>): boolean {
  'worklet';
  const bind = (global as any).__pagerOffsetBind;
  if (typeof bind !== 'function') {
    return false;
  }
  return bind(applyNativePagerOffset, target);
}

function unbindNativePagerOffset() {
  'worklet';
  const bind = (global as any).__pagerOffsetBind;
  if (typeof bind === 'function') {
    bind(null, null);
  }
}

function AssetsTabBarRightControl() {
  const effectiveHome = useHomeEffectiveAddress();
  const safeAccount =
    !effectiveHome.isUsingAllMode &&
    effectiveHome.singleAccount?.type === KEYRING_TYPE.GnosisKeyring
      ? effectiveHome.singleAccount
      : null;

  if (safeAccount) {
    return <SafeQueueEntry safeAccount={safeAccount} />;
  }

  return <SideChainSelector />;
}

function AssetsTabBar({
  indexDecimal,
}: {
  indexDecimal: Animated.SharedValue<number>;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { width: winWidth } = useWindowDimensions();

  // The strip belongs to the assets pages: it rides in from the right at the
  // same rate as the pages, so the tab row and the list below look like one
  // sheet instead of the labels fading in over the overview.
  const stylez = useAnimatedStyle(() => {
    const progress = clamp(indexDecimal.value, 0, 1);
    return {
      transform: [
        {
          translateX:
            Math.round((1 - progress) * winWidth * STRIP_PIXEL) / STRIP_PIXEL,
        },
      ],
      // Fallback version: the row still rides in 1:1 with the pager, and the
      // fade hides the fast-fling tail where the event stream trails the page.
      opacity: interpolate(
        progress,
        [0, 0.45, 0.85, 1],
        [0, 0.3, 0.8, 1],
        Extrapolation.CLAMP,
      ),
    };
  }, [winWidth]);

  const tabbarContainerStyle = useAnimatedStyle(() => {
    const progress = clamp(indexDecimal.value, 0, 1);
    return {
      pointerEvents: progress > 0.99 ? 'auto' : 'none',
    };
  });

  return (
    <Animated.View
      style={[styles.portfolioContainer, stylez, tabbarContainerStyle]}>
      <View style={styles.assetTabsGroup}>
        {AssetsTabLabels.map(({ index, label }) => {
          const key = `tab-label-${index}`;
          return (
            <Pressable
              key={key}
              style={styles.assetTabItem}
              onPress={() => {
                apisHomeTabIndex.setTabIndex(index);
              }}>
              <CustomLabel
                index={index}
                indexDecimal={indexDecimal}
                text={label}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.rightControlsGroup}>
        <AssetsTabBarRightControl />
      </View>
    </Animated.View>
  );
}

export const HomeCustomMaterialTabBar = () => {
  const rawIndexDecimal = apisHomeTabIndex.svTabIndexDecimal;
  const settledIndex = apisHomeTabIndex.svSettledIndex;
  const pagerIdle = apisHomeTabIndex.svPagerIdle;
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { tabsOpacity, pullPercent } = useHomeDrawerOpacityStyle();
  const { safeHeaderTop } = useSafeSizes();
  // 与顶栏上滑位移一致，避免过程中追上标题文字。
  const chromeOffscreenY = -(
    HOME_TOP_HEADER_SIZES.topHeaderHeight +
    safeHeaderTop +
    16
  );

  // `onPageScroll` delivers the pager position as discrete samples (~60 per
  // second, while the pager itself moves natively at the display rate). Driving
  // the chrome straight from that value makes it advance in steps on a fast
  // fling. Bridge each sample with a linear `withTiming` whose duration equals
  // the *measured* sample interval (wall clock, so any refresh rate works), and
  // lead the target by ~half a sample to cancel the ~1-sample lag of the event
  // stream. The lead is dropped once samples stop so the settle lands exactly.
  // Unified display-rate sampled value (from apisHomeTabIndex). Other scenes
  // can migrate to it later; only the tab chrome reads it today.
  const indexDecimal = apisHomeTabIndex.svSampledIndexDecimal;
  const nowMs = useSharedValue(0);
  const lastSampleMs = useSharedValue(0);
  const sampleIntervalMs = useSharedValue(16);
  const lastRawValue = useSharedValue(rawIndexDecimal.value);
  const velocity = useSharedValue(0); // pages per ms
  const restSettled = useSharedValue(1);

  // Native path (QA 1396): the patched pager samples the real page offset at
  // the display rate and hands it to the UI runtime. `pull` reads it from this
  // frame callback, `push` lets native write `indexDecimal` itself. Both are
  // debug-switch driven; `off` keeps the interpolation fallback below, which is
  // still the shipped behaviour.
  const pagerOffsetStrategy = usePagerOffsetStrategy();
  // iOS falls back to the pre-#2395 raw sample stream by default; Android keeps
  // the tuned bridge. Flip with `_cmd=toggle-home-chrome-bridge` on device.
  const legacyBridge = useLegacyHomeChromeBridge();
  // 0 = off, 1 = pull, 2 = push
  const nativeMode = useSharedValue(0);
  // Whether the push setter is actually installed on this app session.
  const pushBound = useSharedValue(0);
  const nativeActive = useSharedValue(0);

  useEffect(() => {
    nativeMode.value =
      pagerOffsetStrategy === 'push'
        ? 2
        : pagerOffsetStrategy === 'pull'
        ? 1
        : 0;
    let bound = false;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const tryBindPush = () => {
      if (cancelled || bound) {
        return;
      }
      try {
        bound = executeOnUIRuntimeSync(bindNativePagerOffset)(indexDecimal);
      } catch (error) {
        console.warn('[pager-offset-strategy] push bind failed:', error);
      }
      if (bound) {
        pushBound.value = 1;
        if (__DEV__) {
          console.log('[pager-offset-strategy] push bound:', true);
        }
        return;
      }
      pushBound.value = 0;
      // The native bridge resolves the Reanimated UI runtime on the JS queue
      // and is often still unavailable when Home mounts under RN 0.82 (the
      // queue is saturated by startup work). Retry until it is installed.
      retryTimer = setTimeout(tryBindPush, 250);
    };
    if (pagerOffsetStrategy === 'push') {
      tryBindPush();
    } else if (__DEV__) {
      console.log('[pager-offset-strategy] push bound:', false);
    }
    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
      }
      if (!bound) {
        return;
      }
      pushBound.value = 0;
      try {
        executeOnUIRuntimeSync(unbindNativePagerOffset)();
      } catch (error) {
        console.warn('[pager-offset-strategy] push unbind failed:', error);
      }
    };
  }, [pagerOffsetStrategy, indexDecimal, nativeMode, pushBound]);

  // Declared before the frame callback on purpose: a worklet captures the
  // values it references when it is created, and `runOnJS(setFrameActive)` with
  // a function defined further down hands the UI runtime `undefined` (native
  // crash: `Cannot read property '__remoteFunction' of undefined`).
  const frameCallbackRef = React.useRef<{
    setActive: (active: boolean) => void;
  } | null>(null);
  const frameActiveRef = React.useRef(false);
  const setFrameActive = React.useCallback((active: boolean) => {
    if (frameActiveRef.current === active) {
      return;
    }
    frameActiveRef.current = active;
    frameCallbackRef.current?.setActive(active);
  }, []);

  const frameCallback = useFrameCallback(info => {
    if (legacyBridge) {
      return;
    }
    nowMs.value += info.timeSincePreviousFrame ?? 1000 / 60;
    if (nativeMode.value === 2) {
      // Native writes `indexDecimal`; just keep the fallback writer quiet.
      nativeActive.value = pushBound.value;
      if (pushBound.value === 1) {
        return;
      }
    } else if (nativeMode.value === 1) {
      const readOffset = (global as any).__pagerOffset;
      const readPageCount = (global as any).__pagerOffsetPages;
      if (
        typeof readOffset === 'function' &&
        typeof readPageCount === 'function' &&
        readPageCount() === HOME_TAB_PAGE_COUNT
      ) {
        const nativeOffset = readOffset();
        if (typeof nativeOffset === 'number' && Number.isFinite(nativeOffset)) {
          nativeActive.value = 1;
          indexDecimal.value = nativeOffset;
          return;
        }
      }
    }
    nativeActive.value = 0;
    // Once samples stop, land on the exact last sample: the timing target
    // carries a small velocity lead that must not survive the settle.
    if (
      !restSettled.value &&
      nowMs.value - lastSampleMs.value > sampleIntervalMs.value * 1.5
    ) {
      restSettled.value = 1;
      indexDecimal.value = withTiming(lastRawValue.value, {
        duration: 80,
        easing: Easing.linear,
      });
      // Only park the loop in `off` mode. When the native sampler owns the
      // chrome we must keep the frame callback alive: the bridge can become
      // available after the first settle, and a stopped `useFrameCallback`
      // cannot be relied on to restart under Reanimated 4.
      if (nativeMode.value === 0) {
        runOnJS(setFrameActive)(false);
      }
    }
  }, false);

  // The tuned bridge is a JS-mode callback: `autostart` only seeds the ref, so
  // switching the A/B mode has to go through `setActive` as well.
  frameCallbackRef.current = frameCallback;
  React.useEffect(() => {
    setFrameActive(!legacyBridge);
  }, [legacyBridge, setFrameActive]);

  useAnimatedReaction(
    () => rawIndexDecimal.value,
    value => {
      // Legacy raw stream: mirror the sample straight through, no extrapolation.
      if (legacyBridge) {
        indexDecimal.value = value;
        return;
      }
      const gapMs = Math.max(
        8,
        Math.min(120, nowMs.value - lastSampleMs.value),
      );
      lastSampleMs.value = nowMs.value;
      const wasSettled = restSettled.value === 1;
      restSettled.value = 0;
      if (wasSettled) {
        runOnJS(setFrameActive)(true);
      }
      const dv = value - lastRawValue.value;
      lastRawValue.value = value;
      velocity.value = velocity.value * 0.6 + (dv / gapMs) * 0.4;
      // Light smoothing: one unusually long gap should not stall the chrome.
      sampleIntervalMs.value = sampleIntervalMs.value * 0.7 + gapMs * 0.3;
      const lead = Math.max(
        -0.2,
        Math.min(0.2, velocity.value * sampleIntervalMs.value * 0.5),
      );
      // The native sampler already owns `indexDecimal` while it is live.
      if (nativeActive.value === 1) {
        return;
      }
      indexDecimal.value = withTiming(value + lead, {
        duration: Math.max(16, Math.min(80, sampleIntervalMs.value)),
        easing: Easing.linear,
      });
    },
    [legacyBridge, setFrameActive],
  );

  // ViewPager2 can jump without entering SETTLING, so the display-rate
  // sampler can still hold the previous page. Trust the exact landing instead.
  const visibleIndex = useDerivedValue(() => {
    // At rest, trust the page the pager actually settled on. This check must
    // come before the integer-raw shortcut: a stalled event stream can leave
    // `raw` at a stale integer (e.g. 0 from the mount reset) while the pager
    // is already on another page.
    if (pagerIdle.value === 1) {
      return settledIndex.value;
    }
    const raw = rawIndexDecimal.value;
    if (IS_ANDROID && Number.isInteger(raw)) {
      return raw;
    }
    return indexDecimal.value;
  });

  // Keep the native sibling order stable while PagerView is settling. Changing
  // zIndex here can detach/reinsert the pager under Fabric and stop its scroll.
  // The transparent overlay must not consume touches outside its children.
  // Its children take none either while the feature cards are edited: a tap
  // on a rail would leave the overview.
  const containerStyle = useAnimatedStyle(() => {
    const pointerEvents =
      tabsOpacity.value < 0.1 || editingFloorTravel.value > 0
        ? 'none'
        : 'box-none';
    if (hasGlass) {
      return {
        // 跟随顶栏上滑；末尾淡出，避免回到屏幕上传留一小截指示条。
        opacity: clamp((pullPercent.value + 16) / 4, 0, 1),
        pointerEvents,
        transform: [
          {
            translateY: interpolate(
              pullPercent.value,
              [0, -16],
              [0, chromeOffscreenY],
              Extrapolation.CLAMP,
            ),
          },
        ],
      };
    }
    return {
      opacity: tabsOpacity.value,
      pointerEvents,
    };
  }, [chromeOffscreenY]);

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      <Indicator
        indexDecimal={visibleIndex}
        fadeIn
        onLeftPress={() => {
          apisHomeTabIndex.setTabIndex(0);
        }}
        onRightPress={() => {
          if (visibleIndex.value < 1) {
            apisHomeTabIndex.setTabIndex(1);
          }
        }}
      />
      <AssetsTabBar indexDecimal={visibleIndex} />
    </Animated.View>
  );
};

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  container: {
    position: 'absolute',
    top: HOME_TOP_HEADER_SIZES.headerHeight,
    left: 0,
    right: 0,
    paddingHorizontal: 0,
    maxHeight: HOME_TOP_HEADER_SIZES.tabItemLineHeight,
    zIndex: 10,
    // ...makeDevOnlyStyle({
    //   backgroundColor: colors2024['neutral-foot'],
    // }),
    // ...makeDebugBorder('green'),
  },
  // Keep the slot (so the tabs do not grow) while hiding the empty filter.
  chainSelectorSlot: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  chainSelectorSlotHidden: {
    display: 'none',
  },
  chainSelector: {
    height: 30,
  },
  safeQueueButton: {
    height: 30,
    minWidth: 50,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: colors2024['brand-light-1'],
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  safeQueueButtonPressed: {
    opacity: 0.7,
  },
  safeQueueText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors2024['brand-default'],
    textAlign: 'center',
    includeFontPadding: false,
  },
  portfolioContainer: {
    position: 'relative',
    paddingHorizontal: HOME_TOP_HEADER_SIZES.portfolioContainerPx,
    paddingTop: HOME_TOP_HEADER_SIZES.headerOffsetAfterIndicator,
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    // ...makeDevOnlyStyle({
    //   backgroundColor: colors2024['red-light-1'],
    // }),
    // height: HOME_TOP_HEADER_SIZES.tabItemLineHeight,
  },
  assetTabsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  rightControlsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    paddingBottom: HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom,
  },
  assetTabItem: {
    paddingBottom: HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom,
  },
}));
