import React from 'react';
import {
  type ColorValue,
  type NativeSyntheticEvent,
  PixelRatio,
  Pressable,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
  type ViewProps,
} from 'react-native';
import Animated, { clamp, useAnimatedStyle } from 'react-native-reanimated';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';

import RcIconOverview from '@/assets2024/icons/home/bottomBar/overview-cc.svg';
import RcIconAssets from '@/assets2024/icons/home/bottomBar/assets-cc.svg';
import RcIconOngoing from '@/assets2024/icons/home/bottomBar/ongoing-cc.svg';
import RcIconPerps from '@/assets2024/icons/home/bottomBar/perps-cc.svg';
import {
  getHomeBottomBarBottomOffset,
  getHomeBottomBarTravel,
  HOME_BOTTOM_BAR_CAPSULE_MAX_WIDTH,
  HOME_BOTTOM_BAR_GAP,
  HOME_BOTTOM_BAR_HEIGHT,
  HOME_BOTTOM_BAR_INNER_INSET,
  HOME_BOTTOM_BAR_SIDE_OFFSET,
} from '@/constant/layout';
import { useWindowDimensions } from '@/core/dimensions';
import { GlassSurface, hasGlass } from '@/components2024/GlassSurface';
import {
  HomeTabName,
  TabbarLabels,
  apisHomeTabIndex,
  useHomeBottomBarSlot,
} from '@/hooks/navigation';
import { useIsHomeFeatureEditing } from '@/screens/Home/hooks/homeFeatureLayout';
import { homeBottomBarOffset } from '@/screens/Home/hooks/useHomeBottomBarScroll';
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

type TabSelectEvent = NativeSyntheticEvent<{ slot: number }>;

// Older binaries only have the three-tab view, without a Perps button.
const NativeHomeBottomBar =
  hasGlass && UIManager.hasViewManagerConfig('RabbyHomeBottomBar')
    ? requireNativeComponent<
        ViewProps & {
          selectedSlot: number;
          tabLabels: string[];
          activeColor: ColorValue;
          inactiveColor: ColorValue;
          darkMode: boolean;
          perpsGap: number;
          perpsLabel: string;
          onPerpsPress: () => void;
          onTabSelect: (event: TabSelectEvent) => void;
        }
      >('RabbyHomeBottomBar')
    : null;

function selectBottomTab(slot: number) {
  const target = SLOTS[slot];
  if (target) {
    apisHomeTabIndex.homeTabScrollerRef.current?.setIndexWithoutAnimation(
      target.page,
    );
  }
}

function handleTabSelect({ nativeEvent: { slot } }: TabSelectEvent) {
  selectBottomTab(slot);
}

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

function FallbackTabs({
  width,
  selectedSlot,
}: {
  width: number;
  selectedSlot: number;
}) {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const bar = apisHomeTabIndex.svBottomBar;
  const jumpOffset = apisHomeTabIndex.svJumpOffset;
  const slotWidth =
    (width - (HOME_BOTTOM_BAR_INNER_INSET + StyleSheet.hairlineWidth) * 2) /
    SLOTS.length;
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

  return (
    <GlassSurface
      interactive={false}
      style={[styles.surface, styles.capsule, { width }]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.indicator, { width: slotWidth }, indicatorStyle]}
      />
      {SLOTS.map(({ name }, slot) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityState={{ selected: selectedSlot === slot }}
          accessibilityLabel={t(`page.home.bottomBar.${name}`)}
          style={styles.slot}
          onPress={() => selectBottomTab(slot)}>
          <SlotIcon slot={slot} />
        </Pressable>
      ))}
    </GlassSurface>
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
  const { width } = useWindowDimensions();
  const editing = useIsHomeFeatureEditing();
  const selectedSlot = useHomeBottomBarSlot();
  const travel = getHomeBottomBarTravel(insets.bottom);
  const barWidth = width - HOME_BOTTOM_BAR_SIDE_OFFSET * 2;
  const capsuleWidth = Math.min(
    HOME_BOTTOM_BAR_CAPSULE_MAX_WIDTH,
    barWidth - HOME_BOTTOM_BAR_GAP - HOME_BOTTOM_BAR_HEIGHT,
  );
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

  if (editing) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.container,
        containerStyle,
        {
          width: barWidth,
          bottom: getHomeBottomBarBottomOffset(insets.bottom),
        },
      ]}>
      {NativeHomeBottomBar ? (
        <NativeHomeBottomBar
          style={{ width: barWidth, height: HOME_BOTTOM_BAR_HEIGHT }}
          perpsGap={HOME_BOTTOM_BAR_GAP}
          perpsLabel={t('page.home.bottomBar.perps')}
          onPerpsPress={handlePerpsPress}
          selectedSlot={selectedSlot}
          tabLabels={SLOTS.map(({ name }) => t(`page.home.bottomBar.${name}`))}
          activeColor={colors2024['neutral-title-1']}
          inactiveColor={colors2024['neutral-info']}
          darkMode={!isLight}
          onTabSelect={handleTabSelect}
        />
      ) : (
        <>
          <FallbackTabs width={capsuleWidth} selectedSlot={selectedSlot} />
          <GlassSurface style={[styles.surface, styles.roundButton]}>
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
          </GlassSurface>
        </>
      )}
    </Animated.View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    position: 'absolute',
    left: HOME_BOTTOM_BAR_SIDE_OFFSET,
    flexDirection: 'row',
    justifyContent: 'center',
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
