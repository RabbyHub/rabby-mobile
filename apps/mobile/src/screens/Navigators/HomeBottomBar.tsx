import React from 'react';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  TurboModuleRegistry,
  View,
} from 'react-native';
import Animated, { clamp, useAnimatedStyle } from 'react-native-reanimated';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';

import RcIconOverview from '@/assets2024/icons/home/bottomBar/overview-cc.svg';
import RcIconAssets from '@/assets2024/icons/home/bottomBar/assets-cc.svg';
import RcIconOngoing from '@/assets2024/icons/home/bottomBar/ongoing-cc.svg';
import RcIconPerps from '@/assets2024/icons/home/bottomBar/perps-cc.svg';
import {
  HOME_BOTTOM_BAR_BOTTOM_OFFSET,
  HOME_BOTTOM_BAR_GAP,
  HOME_BOTTOM_BAR_HEIGHT,
  HOME_BOTTOM_BAR_INNER_INSET,
  HOME_BOTTOM_BAR_SIDE_OFFSET,
} from '@/constant/layout';
import { useWindowDimensions } from '@/core/dimensions';
import { IS_IOS } from '@/core/native/utils';
import {
  HomeTabName,
  TabbarLabels,
  apisHomeTabIndex,
  useHomeTabIndex,
} from '@/hooks/navigation';
import { useIsHomeFeatureEditing } from '@/screens/Home/hooks/homeFeatureLayout';
import {
  getBarTravel,
  homeBottomBarOffset,
} from '@/screens/Home/hooks/useHomeBottomBarScroll';
import { homeDrawerAnimateMutable } from '@/screens/Home/hooks/useHomeDrawerAnimate';
import { useTheme2024 } from '@/hooks/theme';
import { navigateToPerpsHome } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { naviPush } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';

const SLOTS = [
  {
    name: 'overview',
    page: TabbarLabels[HomeTabName.overview].index,
    Icon: RcIconOverview,
  },
  {
    name: 'assets',
    page: TabbarLabels[HomeTabName.token].index,
    Icon: RcIconAssets,
  },
  {
    name: 'ongoing',
    page: TabbarLabels[HomeTabName.ongoing].index,
    Icon: RcIconOngoing,
  },
] as const;
const PIXEL_RATIO = PixelRatio.get();
const SURFACE_RADIUS = HOME_BOTTOM_BAR_HEIGHT / 2;

// The library calls getEnforcing on import. Older binaries may not have the pod.
function getBarSurface() {
  if (!IS_IOS || !TurboModuleRegistry.get('NativeLiquidGlassModule')) {
    return View;
  }
  const { LiquidGlassView, isLiquidGlassSupported } =
    require('@callstack/liquid-glass') as typeof import('@callstack/liquid-glass');
  return isLiquidGlassSupported ? LiquidGlassView : View;
}

const Surface = getBarSurface();
const hasGlass = Surface !== View;

function SlotIcon({ slot }: { slot: number }) {
  const { colors2024 } = useTheme2024();
  const { Icon } = SLOTS[slot];
  const bar = apisHomeTabIndex.svBottomBar;
  const selectedStyle = useAnimatedStyle(() => ({
    opacity: bar.value.selectedSlot === slot ? 1 : 0,
  }));

  return (
    <View pointerEvents="none">
      <Icon width={24} height={24} color={colors2024['neutral-info']} />
      <Animated.View style={[StyleSheet.absoluteFill, selectedStyle]}>
        <Icon width={24} height={24} color={colors2024['neutral-title-1']} />
      </Animated.View>
    </View>
  );
}

function handlePerpsPress() {
  return navigateToPerpsHome({
    navigation: { push: naviPush },
    source: 'home-bottom-bar',
  });
}

export function HomeBottomBar({ insets }: Pick<BottomTabBarProps, 'insets'>) {
  const { t } = useTranslation();
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const glassProps = hasGlass
    ? ({ effect: 'regular', colorScheme: isLight ? 'light' : 'dark' } as const)
    : {};
  const { width } = useWindowDimensions();
  const editing = useIsHomeFeatureEditing();
  const { tabIndex } = useHomeTabIndex();
  const bar = apisHomeTabIndex.svBottomBar;
  const travel = getBarTravel(insets.bottom);
  const capsuleWidth =
    width -
    HOME_BOTTOM_BAR_SIDE_OFFSET * 2 -
    HOME_BOTTOM_BAR_GAP -
    HOME_BOTTOM_BAR_HEIGHT;
  const slotWidth =
    (capsuleWidth -
      (HOME_BOTTOM_BAR_INNER_INSET + StyleSheet.hairlineWidth) * 2) /
    SLOTS.length;

  const containerStyle = useAnimatedStyle(() => {
    const drawer = -homeDrawerAnimateMutable.pullPercent.value / 100;
    const y = clamp(
      Math.max(homeBottomBarOffset.value, drawer * travel),
      0,
      travel,
    );
    return {
      transform: [{ translateY: y }],
      opacity: hasGlass ? 1 : Math.max(0, 1 - y / (travel * 0.85)),
      pointerEvents: y > 0.5 ? 'none' : 'box-none',
    };
  });
  const jumpOffset = apisHomeTabIndex.svJumpOffset;
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          Math.round(
            (bar.value.slot + jumpOffset.value) * slotWidth * PIXEL_RATIO,
          ) / PIXEL_RATIO,
      },
    ],
  }));

  if (editing) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.container,
        containerStyle,
        { bottom: HOME_BOTTOM_BAR_BOTTOM_OFFSET + insets.bottom },
      ]}>
      <Surface
        {...glassProps}
        style={[styles.surface, styles.capsule, { width: capsuleWidth }]}>
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { width: slotWidth }, indicatorStyle]}
        />
        {SLOTS.map(({ name, page }, slot) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{
              selected:
                tabIndex >= page &&
                tabIndex < (SLOTS[slot + 1]?.page ?? Infinity),
            }}
            accessibilityLabel={t(`page.home.bottomBar.${name}`)}
            style={styles.slot}
            onPress={() => apisHomeTabIndex.setTabIndex(page)}>
            <SlotIcon slot={slot} />
          </Pressable>
        ))}
      </Surface>
      <Surface
        {...glassProps}
        {...(hasGlass ? { interactive: true } : {})}
        style={[styles.surface, styles.roundButton]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('page.home.bottomBar.perps')}
          style={styles.perpsAction}
          onPress={handlePerpsPress}>
          <RcIconPerps
            width={24}
            height={24}
            color={colors2024['neutral-title-1']}
          />
        </Pressable>
      </Surface>
    </Animated.View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    position: 'absolute',
    left: HOME_BOTTOM_BAR_SIDE_OFFSET,
    right: HOME_BOTTOM_BAR_SIDE_OFFSET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: HOME_BOTTOM_BAR_GAP,
  },
  surface: {
    height: HOME_BOTTOM_BAR_HEIGHT,
    borderRadius: SURFACE_RADIUS,
    borderCurve: 'continuous',
    alignItems: 'center',
    backgroundColor: hasGlass ? 'transparent' : colors2024['neutral-bg-1'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: hasGlass ? 'transparent' : colors2024['neutral-line'],
  },
  capsule: {
    flexDirection: 'row',
    paddingHorizontal: HOME_BOTTOM_BAR_INNER_INSET,
  },
  indicator: {
    position: 'absolute',
    top: HOME_BOTTOM_BAR_INNER_INSET,
    bottom: HOME_BOTTOM_BAR_INNER_INSET,
    left: HOME_BOTTOM_BAR_INNER_INSET,
    borderRadius: SURFACE_RADIUS - HOME_BOTTOM_BAR_INNER_INSET,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-4'],
  },
  slot: {
    height: HOME_BOTTOM_BAR_HEIGHT - HOME_BOTTOM_BAR_INNER_INSET * 2,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundButton: {
    width: HOME_BOTTOM_BAR_HEIGHT,
  },
  perpsAction: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
