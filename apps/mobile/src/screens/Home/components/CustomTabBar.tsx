import {
  PixelRatio,
  useWindowDimensions,
  View,
  Pressable,
  ViewStyle,
} from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { MaterialTabBar } from 'react-native-collapsible-tab-view';

import React, { useCallback, useEffect, useRef } from 'react';
import { StackActions, useIsFocused } from '@react-navigation/native';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import Animated, {
  Easing,
  executeOnUIRuntimeSync,
  clamp,
  useAnimatedReaction,
  useFrameCallback,
  useAnimatedStyle,
  useSharedValue,
  runOnJS,
  withTiming,
  interpolate,
  AnimatedStyle,
  Extrapolation,
} from 'react-native-reanimated';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { useMeasureLayoutForHomeGuidanceMultipleTabs } from '@/components2024/Animations/HomeGuidanceMultipleTabs';
import { ChainSelector } from '@/screens/Home/components/AssetRenderItems/SectionHeaders';
import { Text } from '@/components/Typography';
import { RootNames } from '@/constant/layout';
import { addressBalanceStore, balanceAccountsStore } from '@/store/balance';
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

type ItemLayout = {
  width: number;
  x: number;
};
type IndicatorProps = {
  indexDecimal: Animated.SharedValue<number>;
  itemsLayout: ItemLayout[];
  style?: AnimatedStyle;
  fadeIn?: boolean;
  animatedStyle?: AnimatedStyle<ViewStyle>;
  secondaryIndicatorViewRef?: React.RefObject<View | null>;
  onLeftPress?: () => void;
  onRightPress?: () => void;
  // handleMeasureSecondaryIndicator?: ViewProps['onLayout'];
  handleMeasureSecondaryIndicator?: () => void;
};

const Indicator = ({
  indexDecimal,
  itemsLayout,
  fadeIn = false,
  animatedStyle,
  secondaryIndicatorViewRef,
  onLeftPress,
  onRightPress,
  handleMeasureSecondaryIndicator,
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

  // One bar that travels from slot to slot, like the build before the plate
  // rework: on Token <-> DeFi it visibly crosses the 12pt gap between the two
  // rails instead of leaving one slot and growing out of the other one.
  // The offset is quantised to whole device pixels, otherwise a translated bar
  // re-rasterises at every fractional step and shimmers on Android.
  const slotWidth = itemsLayout[0]?.width ?? 0;
  const mirrorStyle = React.useMemo(() => ({ width: slotWidth }), [slotWidth]);
  const snapPixels = (value: number) => {
    'worklet';
    return Math.round(value * STRIP_PIXEL) / STRIP_PIXEL;
  };
  const movingBarStyle = useAnimatedStyle(() => {
    const indices = itemsLayout.map((_, i) => i);
    const translateX =
      itemsLayout.length > 1
        ? interpolate(
            indexDecimal.value,
            indices,
            itemsLayout.map(v => v.x),
          )
        : itemsLayout[0]?.x ?? 0;
    const width =
      itemsLayout.length > 1
        ? interpolate(
            indexDecimal.value,
            indices,
            itemsLayout.map(v => v.width),
          )
        : itemsLayout[0]?.width ?? 0;

    return {
      transform: [{ translateX: snapPixels(translateX) }],
      width,
      opacity: withTiming(opacity.value),
    };
  }, [indexDecimal, itemsLayout]);

  React.useEffect(() => {
    if (fadeIn) {
      opacity.value = 1;
    }
  }, [fadeIn, opacity]);

  return (
    <Animated.View style={[styles.indicatorContainer, animatedStyle]}>
      <Animated.View style={[movingBarStyle, styles.indicator]} />
      <Animated.View
        style={[rStyles.leftBackground /* , styles.leftBackground */]}
      />
      <Pressable
        onPress={onLeftPress}
        style={styles.leftPressable}
        hitSlop={leftHitSlop}
      />
      <Animated.View
        style={[rStyles.rightBackground /* , styles.rightBackground */]}
      />
      <Pressable
        style={styles.rightPressable}
        onPress={onRightPress}
        hitSlop={rightHitSlop}
      />
      {/*
        Invisible mirror of the drawn bar, used only for measurement: it has the
        bar's exact box (not the 22pt touch area), so consumers can align a
        highlight to it without guessing offsets.
      */}
      <View
        ref={secondaryIndicatorViewRef}
        collapsable={false}
        pointerEvents="none"
        onLayout={() => {
          handleMeasureSecondaryIndicator?.();
        }}
        style={[styles.indicatorBarMirror, mirrorStyle]}
      />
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
      // Same box as the drawn bar: the container insets it 20pt from the right
      // edge, and the bar itself is not offset by the pressable's hit padding.
      indicatorBarMirror: {
        position: 'absolute',
        right: 20,
        top: indicatorMarginTop + indicatorHitPaddingY,
        height: indicatorHeight,
        opacity: 0,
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

const SafeQueueEntry = React.memo(function SafeQueueEntry() {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();
  const effectiveHome = useHomeEffectiveAddress();

  const safeAccount =
    !effectiveHome.isUsingAllMode &&
    effectiveHome.singleAccount?.type === KEYRING_TYPE.GnosisKeyring
      ? effectiveHome.singleAccount
      : null;

  const handlePress = useCallback(() => {
    if (!safeAccount) {
      return;
    }
    navigation.dispatch(
      StackActions.push(RootNames.StackTransaction, {
        screen: RootNames.GnosisTransactionQueue,
        params: {
          account: safeAccount,
        },
      }),
    );
  }, [navigation, safeAccount]);

  if (!safeAccount) {
    return null;
  }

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
      <Text style={styles.safeQueueText}>{t('page.home.services.queue')}</Text>
    </Pressable>
  );
});

function SideChainSelector() {
  const { styles, isLight, colors2024 } = useTheme2024({ getStyle: getStyles });
  // Cold start: show the selector's loading state until the aggregate balance
  // load settles, instead of an empty pill that only fills in seconds later
  // (QA 1157).
  const { loadBalanceFromApiStage } =
    addressBalanceStore.useLoadBalanceFromApiStage();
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
  const hasResolvedSelection = balanceAccountsStore(
    state => state.hasResolvedSelection,
  );
  const isAnyBalanceLoading = balanceAccountsStore(
    state => state.isAnyBalanceLoadingWithoutValue,
  );
  const selectedAddresses = balanceAccountsStore(
    state => state.selectedAddresses,
  );
  const isScreenFocused = useIsFocused();
  const { tabIndex } = useHomeTabIndex();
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
  const selectedAddressesKey = selectedAddresses.join(',');
  const shouldBackfillTokens =
    isScreenFocused &&
    tabIndex >= TabbarLabels.defi.index &&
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
  const loading =
    !projectionReady ||
    !hasResolvedSelection ||
    isAnyBalanceLoading ||
    tokensLoading ||
    loadBalanceFromApiStage === 'loading' ||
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

type MaterialTabBarProps = React.ComponentProps<typeof MaterialTabBar>;

const AssetsTabLabels = [
  TabbarLabels[HomeTabName.token],
  TabbarLabels[HomeTabName.defi],
  TabbarLabels[HomeTabName.nft],
];

// Snap the strip to whole device pixels: a sub-pixel translate makes the whole
// row shimmer while it rides in.
const STRIP_PIXEL = PixelRatio.get();

// The assets pager: overview + token + defi + nft. Used to ignore offsets
// published by an unrelated pager while the home chrome is mounted.
const HOME_TAB_PAGE_COUNT = AssetsTabLabels.length + 1;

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
      // pointerEvents={focusedTab === HomeTabName.overview ? 'none' : 'auto'}
      style={[styles.portfolioContainer, stylez, tabbarContainerStyle]}>
      {/* <CustomLabel.Slider indexDecimal={indexDecimal} /> */}
      <View style={styles.assetTabsGroup}>
        {AssetsTabLabels.map(({ index, label }) => {
          const key = `tab-label-${index}`;
          return (
            <Pressable
              key={key}
              style={styles.assetTabItem}
              onPress={() => {
                apisHomeTabIndex.setTabIndex(index, true);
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
        <SafeQueueEntry />
        <SideChainSelector />
      </View>
    </Animated.View>
  );
}

export const HomeCustomMaterialTabBar = ({}: Partial<
  Pick<MaterialTabBarProps, 'indexDecimal'>
>) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const rawIndexDecimal = apisHomeTabIndex.svTabIndexDecimal;
  const { tabsOpacity } = useHomeDrawerOpacityStyle();

  // `onPageScroll` delivers the pager position as discrete samples (~60 per
  // second, while the pager itself moves natively at the display rate). Driving
  // the chrome straight from that value makes it advance in steps on a fast
  // fling. Bridge each sample with a linear `withTiming` whose duration equals
  // the *measured* sample interval (wall clock, so any refresh rate works), and
  // lead the target by ~half a sample to cancel the ~1-sample lag of the event
  // stream. The lead is dropped once samples stop so the settle lands exactly.
  const indexDecimal = useSharedValue(rawIndexDecimal.value);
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
    if (pagerOffsetStrategy === 'push') {
      try {
        bound = executeOnUIRuntimeSync(bindNativePagerOffset)(indexDecimal);
      } catch (error) {
        console.warn('[pager-offset-strategy] push bind failed:', error);
      }
      if (__DEV__) {
        console.log('[pager-offset-strategy] push bound:', bound);
      }
    }
    pushBound.value = bound ? 1 : 0;
    return () => {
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
      // Nothing left to correct: stop scheduling frames until the next sample.
      runOnJS(setFrameActive)(false);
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
      restSettled.value = 0;
      runOnJS(setFrameActive)(true);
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

  // Keep the native sibling order stable while PagerView is settling. Changing
  // zIndex here can detach/reinsert the pager under Fabric and stop its scroll.
  // The transparent overlay must not consume touches outside its children.
  // Its children take none either while the feature cards are edited: a tap
  // on a rail would leave the overview.
  const containerStyle = useAnimatedStyle(() => {
    return {
      opacity: tabsOpacity.value,
      pointerEvents:
        tabsOpacity.value < 0.1 || editingFloorTravel.value > 0
          ? 'none'
          : 'box-none',
    };
  });

  const {
    // measureTabBarWrapper,
    // homeGuidanceMultipleTabsTargetViewRef,
    secondaryIndicatorViewRef,
    measureSecondaryIndicator,
  } = useMeasureLayoutForHomeGuidanceMultipleTabs();
  // const focusedTab = useFocusedTab();

  const handleMeasureSecondaryIndicator = useCallback(() => {
    measureSecondaryIndicator();
  }, [measureSecondaryIndicator]);

  // const winWidth = Dimensions.get('window').width;
  const { width: winWidth } = useWindowDimensions();

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      // ref={homeGuidanceMultipleTabsTargetViewRef}
      // onLayout={() => {
      //   measureTabBarWrapper();
      // }}
    >
      <Indicator
        indexDecimal={indexDecimal}
        itemsLayout={[
          {
            width: getHomeTabIndicatorWidth(winWidth),
            x: 20,
          },
          {
            width: getHomeTabIndicatorWidth(winWidth),
            x: 20 + getHomeTabIndicatorWidth(winWidth) + 12,
          },
          {
            width: getHomeTabIndicatorWidth(winWidth),
            x: 20 + getHomeTabIndicatorWidth(winWidth) + 12,
          },
          {
            width: getHomeTabIndicatorWidth(winWidth),
            x: 20 + getHomeTabIndicatorWidth(winWidth) + 12,
          },
        ]}
        fadeIn
        secondaryIndicatorViewRef={secondaryIndicatorViewRef}
        handleMeasureSecondaryIndicator={handleMeasureSecondaryIndicator}
        onLeftPress={() => {
          apisHomeTabIndex.setTabIndex(0, true);
        }}
        onRightPress={() => {
          if (indexDecimal.value < 1) {
            apisHomeTabIndex.setTabIndex(1, true);
          }
        }}
      />
      <AssetsTabBar indexDecimal={indexDecimal} />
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
  hideInnerIndicator: {
    height: 0,
  },
  // Keep the slot (so the tabs do not grow) while hiding the empty filter.
  chainSelectorHidden: {
    opacity: 0,
  },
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
  },
  tabBar: {},
  contentContainerStyle: {
    width: '100%',
    // display: 'flex',
    // justifyContent: 'flex-end',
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
    gap: 8,
    flexShrink: 0,
    paddingBottom: HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom,
  },
  assetTabItem: {
    paddingBottom: HOME_TOP_HEADER_SIZES.headerTabItemPaddingBottom,
  },
}));
