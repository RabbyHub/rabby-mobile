import React, { useCallback, useMemo } from 'react';
import { PixelRatio, Pressable, TouchableOpacity, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { MaterialTabBar } from 'react-native-collapsible-tab-view';
import type { TabBarProps } from 'react-native-collapsible-tab-view';
import Animated, {
  Extrapolate,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { Text } from '@/components/Typography';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { IS_ANDROID } from '@/core/native/utils';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { homeDrawerAnimateMutable } from '../../hooks/useHomeDrawerAnimate';
import {
  DRAWER_CATEGORY_BAR_GAP,
  DRAWER_CATEGORY_BAR_HEIGHT,
  DRAWER_TOP_BAR_HEIGHT,
} from './constants';

const { drawerTabPosition } = homeDrawerAnimateMutable;

/** Same row geometry as the first floor's indicator: 20 + slot + 12 + slot + 20. */
const INDICATOR_PADDING_X = 20;
const INDICATOR_GAP = 12;
const INDICATOR_HIT_SLOP = { top: 8, bottom: 8, left: 0, right: 0 };
const PIXEL_RATIO = PixelRatio.get();

export type HomeDrawerTabBarAction = {
  label: string;
  onPress: () => void;
};

type HomeDrawerTabBarProps = TabBarProps<string> & {
  moreTitle: string;
  websitesTitle: string;
  /** The text button on the right of the title row, if the tab has one. */
  action?: HomeDrawerTabBarAction | null;
  onPressMore: () => void;
  onPressWebsites: () => void;
  categoryBarStyle?: StyleProp<ViewStyle>;
  categoryBarContentStyle?: StyleProp<ViewStyle>;
  categoryIndicatorStyle?: StyleProp<ViewStyle>;
  categoryTabStyle?: StyleProp<ViewStyle>;
};

/**
 * The chrome of the second floor. Its pager is flat, like the first floor's:
 * page 0 is "More Features" and every later page is a website category. The
 * two-segment indicator and the title follow that split, and the category
 * strip only exists while a website page is on screen.
 */
export function HomeDrawerTabBar({
  tabNames,
  tabProps,
  index,
  indexDecimal,
  focusedTab,
  containerRef,
  onTabPress,
  width,
  moreTitle,
  websitesTitle,
  action,
  onPressMore,
  onPressWebsites,
  categoryBarStyle,
  categoryBarContentStyle,
  categoryIndicatorStyle,
  categoryTabStyle,
}: HomeDrawerTabBarProps) {
  const { styles } = useThemeTurbo({ getStyle });

  // The category strip is the same pager minus its first page, so its tabs,
  // index and position are all shifted by one.
  const categoryNames = useMemo(() => tabNames.slice(1), [tabNames]);
  const categoryTabProps = useMemo(() => {
    const result: typeof tabProps = new Map();
    categoryNames.forEach((name, categoryIndex) => {
      const props = tabProps.get(name);
      if (props) {
        result.set(name, { ...props, index: categoryIndex });
      }
    });
    return result;
  }, [categoryNames, tabProps]);
  const categoryIndex = useDerivedValue(() => Math.max(0, index.value - 1));
  const categoryIndexDecimal = useDerivedValue(() => indexDecimal.value - 1);

  useAnimatedReaction(
    () => indexDecimal.value,
    position => {
      drawerTabPosition.value = position;
    },
  );

  const slotWidth = Math.max(
    0,
    ((width ?? 0) - INDICATOR_PADDING_X * 2 - INDICATOR_GAP) / 2,
  );
  // One bar that travels from slot to slot and is seen crossing the gap
  // between them. Two plates, each clipped by its own slot, read as the bar
  // passing underneath the strip. The offset is snapped to device pixels so
  // the bar does not shimmer while it travels.
  const barStyle = useAnimatedStyle(() => {
    const progress = Math.min(Math.max(indexDecimal.value, 0), 1);
    const offset =
      Math.round(progress * (slotWidth + INDICATOR_GAP) * PIXEL_RATIO) /
      PIXEL_RATIO;
    return { width: slotWidth, transform: [{ translateX: offset }] };
  }, [slotWidth]);

  const moreTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      indexDecimal.value,
      [0.38, 0.62],
      [1, 0],
      Extrapolate.CLAMP,
    ),
  }));
  const websitesTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      indexDecimal.value,
      [0.38, 0.62],
      [0, 1],
      Extrapolate.CLAMP,
    ),
  }));
  const categoryBarAnimatedStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      indexDecimal.value,
      [0.38, 0.62],
      [0, 1],
      Extrapolate.CLAMP,
    );
    return {
      opacity,
      pointerEvents: opacity > 0.5 ? 'auto' : 'none',
    };
  });

  // The title row takes taps like the first floor's header does: its left
  // half goes to "More Features" and its right half to the website pages,
  // the same as the rail under it, which is only 4pt tall. The action on the
  // right is drawn over its half and keeps its own tap. Not while the pager
  // is between the two: the finger has it then.
  const isBetweenTabs = useCallback(() => {
    const position = indexDecimal.value;
    return position > 0.05 && position < 0.95;
  }, [indexDecimal]);
  const handlePressMoreHalf = useCallback(() => {
    if (!isBetweenTabs()) {
      onPressMore();
    }
  }, [isBetweenTabs, onPressMore]);
  const handlePressWebsitesHalf = useCallback(() => {
    if (!isBetweenTabs()) {
      onPressWebsites();
    }
  }, [isBetweenTabs, onPressWebsites]);

  // Android only: claim sideways drags that start on the title row, so the
  // Home pager underneath cannot take them. Vertical drags still fall through
  // to the drawer.
  const headerGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(IS_ANDROID)
        .activeOffsetX([-6, 6])
        .failOffsetY([-8, 8]),
    [],
  );

  return (
    <View pointerEvents="box-none" style={styles.container}>
      <GestureDetector gesture={headerGesture}>
        <View pointerEvents="box-none" style={styles.header}>
          {/* First in the row, so the title, the action and the rails are
              all drawn over them. */}
          <Pressable
            testID="home-drawer-tab-more-title"
            style={[styles.titleHalf, styles.titleHalfLeft]}
            onPress={handlePressMoreHalf}
          />
          <Pressable
            testID="home-drawer-tab-websites-title"
            style={[styles.titleHalf, styles.titleHalfRight]}
            onPress={handlePressWebsitesHalf}
          />
          <View pointerEvents="none" style={styles.titleBox}>
            <Animated.View style={[styles.titleSlot, moreTitleStyle]}>
              <Text style={styles.title} numberOfLines={1}>
                {moreTitle}
              </Text>
            </Animated.View>
            <Animated.View style={[styles.titleSlot, websitesTitleStyle]}>
              <Text style={styles.title} numberOfLines={1}>
                {websitesTitle}
              </Text>
            </Animated.View>
          </View>
          {action ? (
            <TouchableOpacity
              testID="home-drawer-tab-action"
              hitSlop={ACTION_HIT_SLOP}
              onPress={action.onPress}>
              <Text style={styles.action}>{action.label}</Text>
            </TouchableOpacity>
          ) : null}
          <View pointerEvents="box-none" style={styles.indicatorRow}>
            <Pressable
              testID="home-drawer-tab-more"
              style={styles.indicatorSlot}
              hitSlop={INDICATOR_HIT_SLOP}
              onPress={onPressMore}
            />
            <Pressable
              testID="home-drawer-tab-websites"
              style={styles.indicatorSlot}
              hitSlop={INDICATOR_HIT_SLOP}
              onPress={onPressWebsites}
            />
            <Animated.View
              pointerEvents="none"
              style={[styles.indicatorBar, barStyle]}
            />
          </View>
        </View>
      </GestureDetector>
      <Animated.View style={[styles.categoryBar, categoryBarAnimatedStyle]}>
        <MaterialTabBar
          containerRef={containerRef}
          focusedTab={focusedTab}
          onTabPress={onTabPress}
          width={width}
          tabNames={categoryNames}
          tabProps={categoryTabProps}
          index={categoryIndex as SharedValue<number>}
          indexDecimal={categoryIndexDecimal as SharedValue<number>}
          scrollEnabled={true}
          keepActiveTabCentered
          style={categoryBarStyle}
          contentContainerStyle={categoryBarContentStyle}
          indicatorStyle={categoryIndicatorStyle}
          tabStyle={categoryTabStyle}
        />
      </Animated.View>
    </View>
  );
}

const ACTION_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    height:
      DRAWER_TOP_BAR_HEIGHT +
      DRAWER_CATEGORY_BAR_GAP +
      DRAWER_CATEGORY_BAR_HEIGHT,
  },
  // Title row and indicator share one box, laid out like the first floor's
  // header, so the two floors line up when one replaces the other.
  header: {
    height: DRAWER_TOP_BAR_HEIGHT,
    paddingTop: HOME_TOP_HEADER_SIZES.headerTitlePaddingTop,
    paddingHorizontal: INDICATOR_PADDING_X,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // The row above the rails, split in the middle of the gap between them.
  // An offset counts from the header's edge, but a percentage is taken of
  // the width inside its padding: the margin makes up for that, so the two
  // halves meet at the centre.
  titleHalf: {
    position: 'absolute',
    top: 0,
    height: HOME_TOP_HEADER_SIZES.headerHeight,
  },
  titleHalfLeft: {
    left: 0,
    right: '50%',
    marginRight: INDICATOR_PADDING_X,
  },
  titleHalfRight: {
    left: '50%',
    right: 0,
    marginLeft: INDICATOR_PADDING_X,
  },
  titleBox: {
    flex: 1,
    height: '100%',
  },
  titleSlot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
  },
  action: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  indicatorRow: {
    position: 'absolute',
    left: INDICATOR_PADDING_X,
    right: INDICATOR_PADDING_X,
    top: HOME_TOP_HEADER_SIZES.headerHeight,
    height: HOME_TOP_HEADER_SIZES.headerIndicatorHeight,
    flexDirection: 'row',
    gap: INDICATOR_GAP,
  },
  indicatorSlot: {
    flex: 1,
    height: '100%',
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-line'],
  },
  // Out of the row's flow: it rests on the first slot and is moved from there.
  indicatorBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? 'rgba(0, 0, 0, 1)'
      : colorsTurbo['brand-default'],
  },
  categoryBar: {
    marginTop: DRAWER_CATEGORY_BAR_GAP,
    height: DRAWER_CATEGORY_BAR_HEIGHT,
  },
}));
