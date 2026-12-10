import React, {
  createContext,
  forwardRef,
  useContext,
  useImperativeHandle,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Animated, StyleSheet, type LayoutChangeEvent } from 'react-native';
import Reanimated, {
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

import { PERPS_PRO_INFO_TABS_HEIGHT } from './perpsProInfoTabsSticky';

/**
 * Where the tabs overlay is drawn. iOS moves it with native-driven Animated
 * scroll values; Android derives it on the UI runtime.
 */
export type PerpsProInfoStickyHeaderContextValue =
  | { platform: 'ios'; tabsTop: Animated.Animated }
  | {
      platform: 'android';
      tabsTop: SharedValue<number>;
    };

export const PerpsProInfoStickyHeaderContext =
  createContext<PerpsProInfoStickyHeaderContextValue | null>(null);

const UNMEASURED_ROW_Y = 1_000_000;

type StickyHeaderProps = PropsWithChildren<{
  onLayout: (event: LayoutChangeEvent) => void;
  scrollAnimatedValue: Animated.Value;
}>;

const IosStickyHeader: React.FC<
  StickyHeaderProps & { rowY: number; tabsTop: Animated.Animated }
> = ({ children, onLayout, rowY, scrollAnimatedValue, tabsTop }) => {
  // The list's own native scroll value keeps the row in the frame UIKit draws
  // it, for both the active page and a page revealed by a swipe.
  const translateY = useMemo(
    () =>
      Animated.add(
        Animated.add(tabsTop, scrollAnimatedValue),
        PERPS_PRO_INFO_TABS_HEIGHT - rowY,
      ).interpolate({
        extrapolateLeft: 'clamp',
        extrapolateRight: 'extend',
        inputRange: [0, 1],
        outputRange: [0, 1],
      }),
    [rowY, scrollAnimatedValue, tabsTop],
  );
  return (
    <Animated.View
      collapsable={false}
      onLayout={onLayout}
      style={[styles.sticky, { transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

const AndroidControlsOverlay: React.FC<
  PropsWithChildren<{
    backgroundColor: string;
    tabsTop: SharedValue<number>;
  }>
> = ({ backgroundColor, children, tabsTop }) => {
  const overlayStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: tabsTop.value }],
  }));
  return (
    <Reanimated.View
      collapsable={false}
      pointerEvents="box-none"
      testID="perps-pro-info-controls-overlay"
      style={[styles.controlsOverlay, { backgroundColor }, overlayStyle]}>
      {children}
    </Reanimated.View>
  );
};

/**
 * A sibling of the Android list, inside its pager page. Sharing the tabs'
 * translation keeps their edges together without counter-scrolling a native
 * list child through a separate Fabric animation commit.
 */
export const PerpsProInfoControlsOverlay: React.FC<
  PropsWithChildren<{ backgroundColor: string }>
> = ({ backgroundColor, children }) => {
  const context = useContext(PerpsProInfoStickyHeaderContext);
  return context?.platform === 'android' ? (
    <AndroidControlsOverlay
      backgroundColor={backgroundColor}
      tabsTop={context.tabsTop}>
      {children}
    </AndroidControlsOverlay>
  ) : null;
};

/**
 * iOS `StickyHeaderComponent`. Its controls remain a row inside each list.
 */
export const PerpsProInfoStickyHeader = forwardRef<
  { setNextHeaderY: (y: number) => void },
  StickyHeaderProps
>(({ children, onLayout, scrollAnimatedValue }, ref) => {
  // Only one sticky row per list, so the next-header push-off never applies.
  useImperativeHandle(ref, () => ({ setNextHeaderY: () => {} }), []);
  const context = useContext(PerpsProInfoStickyHeaderContext);
  // Until measured, the row is treated as far below the tabs (no offset).
  const [rowY, setRowY] = useState(UNMEASURED_ROW_Y);
  const handleLayout = (event: LayoutChangeEvent) => {
    const { y } = event.nativeEvent.layout;
    setRowY(y);
    onLayout(event);
  };

  if (context?.platform === 'ios') {
    return (
      <IosStickyHeader
        onLayout={handleLayout}
        rowY={rowY}
        scrollAnimatedValue={scrollAnimatedValue}
        tabsTop={context.tabsTop}>
        {children}
      </IosStickyHeader>
    );
  }
  return (
    <Animated.View
      collapsable={false}
      onLayout={handleLayout}
      style={styles.sticky}>
      {children}
    </Animated.View>
  );
});

PerpsProInfoStickyHeader.displayName = 'PerpsProInfoStickyHeader';

const styles = StyleSheet.create({
  // Above the following cells, as RN's own sticky header.
  sticky: { zIndex: 10 },
  controlsOverlay: {
    left: 0,
    // Paint continuously behind the tabs and controls. Their independent
    // native layers must not rely on an exactly matching rasterized edge.
    paddingTop: PERPS_PRO_INFO_TABS_HEIGHT,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 10,
  },
});
