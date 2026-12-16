import React, { useCallback, useMemo, useRef } from 'react';
import { PixelRatio, Pressable, ScrollView, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { TouchableOpacity } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolate,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { Text } from '@/components/Typography';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { IS_ANDROID } from '@/core/native/utils';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { DRAWER_TOP_BAR_HEIGHT } from './constants';
import { HomeDrawerTabLabel } from './HomeDrawerTabLabel';

/** Same left edge as the first floor's header. */
const BAR_PADDING_X = 20;
/** Each tab's own room on either side of its label: half the gap between two labels. */
const TAB_PADDING_X = 8;
/**
 * From the labels' centre line to the top of the underline. The text ends
 * about 6 under its centre line, which leaves about 8 between the text and
 * the underline, so the underline reads as the label's rather than the
 * cards' (they start 12 under it).
 */
const LABEL_CENTER_TO_UNDERLINE = 14;
/**
 * The underline sits on the first floor's indicator line, so the two floors
 * line up when one replaces the other. Tabs and the action keep a fixed
 * distance above it rather than following the first floor's title row: they
 * sit closer to the underline than the first floor's title does to its
 * indicator, and that row can be taller. They are centred in what is left of
 * the row under this padding.
 */
const ROW_PADDING_TOP = Math.max(
  0,
  HOME_TOP_HEADER_SIZES.headerHeight - LABEL_CENTER_TO_UNDERLINE * 2,
);
const ACTION_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const PIXEL_RATIO = PixelRatio.get();
/**
 * Thinner than the first floor's 4pt indicator, so it does not outweigh the
 * labels. Its top stays on the indicator line, keeping the labels' distance;
 * the cards do not move.
 */
const UNDERLINE_HEIGHT = 3;
/**
 * The underline is two round caps and a straight middle, so a swipe changes
 * no layout and its ends stay round: the caps are only moved, and only the
 * middle, which has no rounding to distort, is stretched with `scaleX` from
 * this laid-out width.
 */
const UNDERLINE_MIDDLE_BASE_WIDTH = 48;

export type HomeDrawerTabBarAction = {
  label: string;
  onPress: () => void;
};

export type HomeDrawerTab = {
  /** The pager's name for the page. */
  name: string;
  label: string;
  favorite?: boolean;
};

/** A label's place in the strip's content. */
type LabelLayout = { x: number; width: number };

/**
 * The underline's left edge and width at a pager position, between the
 * labels on either side. Both are snapped to device pixels so the bar does
 * not shimmer while it travels.
 */
function underlineSpan(layouts: LabelLayout[], position: number) {
  'worklet';
  const steps = layouts.map((_, i) => i);
  const x =
    layouts.length > 1
      ? interpolate(
          position,
          steps,
          layouts.map(layout => layout.x),
          Extrapolate.CLAMP,
        )
      : layouts[0].x;
  const width =
    layouts.length > 1
      ? interpolate(
          position,
          steps,
          layouts.map(layout => layout.width),
          Extrapolate.CLAMP,
        )
      : layouts[0].width;
  return {
    left: Math.round(x * PIXEL_RATIO) / PIXEL_RATIO,
    width: Math.max(
      UNDERLINE_HEIGHT,
      Math.round(width * PIXEL_RATIO) / PIXEL_RATIO,
    ),
  };
}

type HomeDrawerTabBarProps = {
  /** Every page of the pager, in order. */
  tabs: readonly HomeDrawerTab[];
  /** The page the pager is on. */
  index: SharedValue<number>;
  /** Where the pager is, in pages, following the finger. */
  indexDecimal: SharedValue<number>;
  onTabPress: (name: string) => void;
  /**
   * The text button at the right end, if the page on screen has one. A page
   * without one leaves the whole width to the tabs.
   */
  action?: HomeDrawerTabBarAction | null;
};

const HomeDrawerTabItem = React.memo(function HomeDrawerTabItem({
  tab,
  index,
  indexDecimal,
  onPress,
  onLayout,
}: {
  tab: HomeDrawerTab;
  index: number;
  indexDecimal: SharedValue<number>;
  onPress: (name: string) => void;
  onLayout: (index: number, event: LayoutChangeEvent) => void;
}) {
  const { styles } = useTheme2024({ getStyle });
  const handlePress = useCallback(() => onPress(tab.name), [onPress, tab.name]);
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => onLayout(index, event),
    [index, onLayout],
  );

  return (
    <Pressable
      testID={`home-drawer-tab-${tab.name}`}
      style={styles.tab}
      onLayout={handleLayout}
      onPress={handlePress}>
      <HomeDrawerTabLabel
        index={index}
        indexDecimal={indexDecimal}
        label={tab.label}
        favorite={tab.favorite}
      />
    </Pressable>
  );
});

/**
 * The second floor's tab strip: "More Features" first, then every website
 * category, one tab per page of the pager. It scrolls sideways when the tabs
 * do not fit, keeps the selected tab in view, and draws an underline that
 * follows the pager from label to label. The page's action ("Edit", "Done")
 * stays at the right end, outside the scrolling part.
 */
export function HomeDrawerTabBar({
  tabs,
  index,
  indexDecimal,
  onTabPress,
  action,
}: HomeDrawerTabBarProps) {
  const { styles } = useTheme2024({ getStyle });
  const stripRef = useRef<ScrollView>(null);
  const layoutsRef = useRef<(LabelLayout | undefined)[]>([]);
  const viewportWidthRef = useRef(0);
  const contentWidthRef = useRef(0);
  const hasPlacedRef = useRef(false);
  const labelLayouts = useSharedValue<LabelLayout[]>([]);

  // Scrolled from JS, not with the UI-thread `scrollTo`: a UI-thread command
  // sent right after a layout or content-size report can stop at the old
  // scroll range on Fabric.
  const scrollToTab = useCallback((tabIndex: number, animated: boolean) => {
    const layout = layoutsRef.current[tabIndex];
    const viewportWidth = viewportWidthRef.current;
    if (!layout || viewportWidth <= 0) {
      return;
    }
    const maxX = Math.max(0, contentWidthRef.current - viewportWidth);
    const centred = layout.x + layout.width / 2 - viewportWidth / 2;
    stripRef.current?.scrollTo({
      x: Math.min(maxX, Math.max(0, centred)),
      animated,
    });
  }, []);

  // The floor can open on any page: once the strip is measured, it shows the
  // selected tab without an animation.
  const placeSelectedTab = useCallback(() => {
    if (
      hasPlacedRef.current ||
      viewportWidthRef.current <= 0 ||
      contentWidthRef.current <= 0 ||
      tabs.some((_, tabIndex) => !layoutsRef.current[tabIndex])
    ) {
      return;
    }
    hasPlacedRef.current = true;
    const tabIndex = index.value;
    requestAnimationFrame(() => scrollToTab(tabIndex, false));
  }, [index, scrollToTab, tabs]);

  useAnimatedReaction(
    () => index.value,
    (next, previous) => {
      if (previous !== null && next !== previous) {
        runOnJS(scrollToTab)(next, true);
      }
    },
    [scrollToTab],
  );

  const handleTabLayout = useCallback(
    (tabIndex: number, event: LayoutChangeEvent) => {
      const { x, width } = event.nativeEvent.layout;
      layoutsRef.current[tabIndex] = {
        x: x + TAB_PADDING_X,
        width: Math.max(0, width - TAB_PADDING_X * 2),
      };
      const layouts = tabs.map((_, i) => layoutsRef.current[i]);
      if (layouts.every(Boolean)) {
        labelLayouts.value = layouts as LabelLayout[];
        placeSelectedTab();
      }
    },
    [labelLayouts, placeSelectedTab, tabs],
  );
  const handleStripLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportWidthRef.current = event.nativeEvent.layout.width;
      placeSelectedTab();
    },
    [placeSelectedTab],
  );
  const handleContentSizeChange = useCallback(
    (width: number) => {
      contentWidthRef.current = width;
      placeSelectedTab();
    },
    [placeSelectedTab],
  );

  // Transform only. Each piece reads the shared values itself: a value read
  // only inside a helper worklet would not make the style update.
  const underlineStyle = useAnimatedStyle(() => ({
    opacity: labelLayouts.value.length === 0 ? 0 : 1,
  }));
  const underlineStartStyle = useAnimatedStyle(() => {
    const layouts = labelLayouts.value;
    if (layouts.length === 0) {
      return {};
    }
    const { left } = underlineSpan(layouts, indexDecimal.value);
    return { transform: [{ translateX: left }] };
  });
  // From the centre of one cap to the centre of the other, under both. The
  // stretch works from the middle's centre, so the shift makes up for it.
  const underlineMiddleStyle = useAnimatedStyle(() => {
    const layouts = labelLayouts.value;
    if (layouts.length === 0) {
      return {};
    }
    const { left, width } = underlineSpan(layouts, indexDecimal.value);
    const span = width - UNDERLINE_HEIGHT;
    return {
      transform: [
        {
          translateX:
            left +
            UNDERLINE_HEIGHT / 2 +
            (span - UNDERLINE_MIDDLE_BASE_WIDTH) / 2,
        },
        { scaleX: span / UNDERLINE_MIDDLE_BASE_WIDTH },
      ],
    };
  });
  const underlineEndStyle = useAnimatedStyle(() => {
    const layouts = labelLayouts.value;
    if (layouts.length === 0) {
      return {};
    }
    const { left, width } = underlineSpan(layouts, indexDecimal.value);
    return { transform: [{ translateX: left + width - UNDERLINE_HEIGHT }] };
  });

  // Android only: claim sideways drags that start on the action, so the Home
  // pager underneath cannot take them. The strip, a scroll view, takes its
  // own. Vertical drags still fall through to the drawer.
  const actionGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(IS_ANDROID)
        .activeOffsetX([-6, 6])
        .failOffsetY([-8, 8]),
    [],
  );

  return (
    <View pointerEvents="box-none" style={styles.container}>
      <ScrollView
        ref={stripRef}
        horizontal
        style={styles.strip}
        contentContainerStyle={styles.stripContent}
        showsHorizontalScrollIndicator={false}
        bounces={false}
        alwaysBounceHorizontal={false}
        overScrollMode="never"
        scrollsToTop={false}
        keyboardShouldPersistTaps="handled"
        onLayout={handleStripLayout}
        onContentSizeChange={handleContentSizeChange}>
        {tabs.map((tab, tabIndex) => (
          <HomeDrawerTabItem
            key={tab.name}
            tab={tab}
            index={tabIndex}
            indexDecimal={indexDecimal}
            onPress={onTabPress}
            onLayout={handleTabLayout}
          />
        ))}
        <Animated.View
          testID="home-drawer-tab-underline"
          pointerEvents="none"
          style={[styles.underline, underlineStyle]}>
          <Animated.View
            testID="home-drawer-tab-underline-middle"
            style={[styles.underlineMiddle, underlineMiddleStyle]}
          />
          <Animated.View
            testID="home-drawer-tab-underline-start"
            style={[styles.underlineCap, underlineStartStyle]}
          />
          <Animated.View
            testID="home-drawer-tab-underline-end"
            style={[styles.underlineCap, underlineEndStyle]}
          />
        </Animated.View>
      </ScrollView>
      {action ? (
        <GestureDetector gesture={actionGesture}>
          <View style={styles.actionArea}>
            <View style={styles.divider} />
            <TouchableOpacity
              testID="home-drawer-tab-action"
              hitSlop={ACTION_HIT_SLOP}
              onPress={action.onPress}>
              <Text style={styles.action}>{action.label}</Text>
            </TouchableOpacity>
          </View>
        </GestureDetector>
      ) : null}
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  container: {
    height: DRAWER_TOP_BAR_HEIGHT,
    flexDirection: 'row',
  },
  strip: {
    flex: 1,
  },
  stripContent: {
    height: DRAWER_TOP_BAR_HEIGHT,
    paddingHorizontal: BAR_PADDING_X - TAB_PADDING_X,
  },
  tab: {
    height: HOME_TOP_HEADER_SIZES.headerHeight,
    paddingTop: ROW_PADDING_TOP,
    paddingHorizontal: TAB_PADDING_X,
    justifyContent: 'center',
  },
  // Out of the flow: it rests on the content's left edge and is moved from
  // there to the label of the page on screen.
  underline: {
    position: 'absolute',
    top: HOME_TOP_HEADER_SIZES.headerHeight,
    left: 0,
    right: 0,
    height: UNDERLINE_HEIGHT,
  },
  underlineCap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: UNDERLINE_HEIGHT,
    height: UNDERLINE_HEIGHT,
    borderRadius: UNDERLINE_HEIGHT / 2,
    borderCurve: 'continuous',
    backgroundColor: isLight ? 'rgba(0, 0, 0, 1)' : colors2024['brand-default'],
  },
  underlineMiddle: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: UNDERLINE_MIDDLE_BASE_WIDTH,
    height: UNDERLINE_HEIGHT,
    backgroundColor: isLight ? 'rgba(0, 0, 0, 1)' : colors2024['brand-default'],
  },
  actionArea: {
    height: HOME_TOP_HEADER_SIZES.headerHeight,
    paddingTop: ROW_PADDING_TOP,
    paddingLeft: 8,
    paddingRight: BAR_PADDING_X,
    flexDirection: 'row',
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 16,
    marginRight: 16,
    backgroundColor: colors2024['neutral-line'],
  },
  action: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
}));
