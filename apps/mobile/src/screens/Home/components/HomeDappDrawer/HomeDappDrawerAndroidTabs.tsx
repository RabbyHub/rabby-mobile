import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { TabBarProps } from 'react-native-collapsible-tab-view';
import Animated, {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  HOME_GESTURE_AXIS,
  HOME_GESTURE_HORIZONTAL_SLOP,
  beginHomeGesture,
  resolveHomeGestureAxis,
} from '@/screens/Home/gesture/homeGestureAuthority';

const clamp = (value: number, min: number, max: number) => {
  'worklet';

  return Math.min(Math.max(value, min), max);
};

export type HomeDappDrawerAndroidTab<T extends string> = {
  id: T;
};

export function HomeDappDrawerAndroidTabs<T extends string>({
  tabs,
  initialTabName,
  swipeEnabled = true,
  isShown,
  renderTabBar,
  onTabChange,
  renderTabContent,
}: {
  tabs: readonly HomeDappDrawerAndroidTab<T>[];
  initialTabName?: T;
  /** Whether a sideways drag turns the page. A tab press always does. */
  swipeEnabled?: boolean;
  /**
   * Whether the pager is on screen. When it turns false the pager is put back
   * on its initial page at once, without a slide and without waiting for the
   * JS thread, so showing it again right away never catches it on its way.
   * `onTabChange` is not called: whoever hides the pager knows.
   */
  isShown: SharedValue<boolean>;
  /** Tab bars are name-agnostic, as the iOS container hands them out. */
  renderTabBar?: (props: TabBarProps<string>) => React.ReactElement | null;
  onTabChange?: (tab: T) => void;
  renderTabContent: (tab: T) => React.ReactNode;
}) {
  const { styles } = useTheme2024({ getStyle });
  const { width } = useWindowDimensions();
  const containerRef = useRef<any>(null);
  const [isSwipingPager, setIsSwipingPager] = useState(false);
  const pageWidth = Math.max(width, 1);
  const resolvedInitialIndex = useMemo(() => {
    const index = initialTabName
      ? tabs.findIndex(tab => tab.id === initialTabName)
      : 0;
    return index >= 0 ? index : 0;
  }, [initialTabName, tabs]);
  const initialIndex = useRef(resolvedInitialIndex).current;
  const currentIndex = useSharedValue(initialIndex);
  const indexDecimal = useSharedValue(initialIndex);
  const focusedTab = useSharedValue(
    (tabs[initialIndex]?.id ?? tabs[0]?.id) as T,
  );
  // Keep the first page ready and spread the hidden FlatList mounts across
  // commits, even if the drawer opens halfway through. A tab press or a
  // horizontal drag still takes priority over the background work.
  const [mountedCount, setMountedCount] = useState(initialIndex === 0 ? 1 : 0);
  const mountAll = useCallback(
    () => setMountedCount(tabs.length),
    [tabs.length],
  );
  useEffect(() => {
    if (mountedCount >= tabs.length) {
      return;
    }
    const mountNext = () =>
      setMountedCount(count => Math.max(count, mountedCount + 1));
    if (mountedCount <= 1) {
      // Keep the immediate neighbour ready for a swipe during opening.
      const frame = requestAnimationFrame(mountNext);
      return () => cancelAnimationFrame(frame);
    }
    // Leave room for the previous FlatList's native layout and first
    // offscreen batch. A drag or a jump still mounts all pages immediately.
    const timer = setTimeout(() => React.startTransition(mountNext), 100);
    return () => clearTimeout(timer);
  }, [mountedCount, tabs.length]);

  useAnimatedReaction(
    () => isShown.value,
    (shown, wasShown) => {
      if (shown || !wasShown) {
        return;
      }
      currentIndex.value = initialIndex;
      focusedTab.value = tabs[initialIndex].id;
      // Also ends a slide still under way, which then reports no tab change.
      indexDecimal.value = initialIndex;
    },
    [currentIndex, focusedTab, indexDecimal, initialIndex, isShown, tabs],
  );
  const touchStartX = useSharedValue(0);

  const tabNames = useMemo(() => tabs.map(tab => tab.id), [tabs]);
  const tabProps = useMemo(
    () =>
      new Map(
        tabs.map((tab, index) => [
          tab.id,
          {
            index,
            name: tab.id,
          },
        ]),
      ),
    [tabs],
  );

  const notifyTabChange = useCallback(
    (index: number) => {
      const tab = tabs[index];
      if (!tab) {
        return;
      }
      // The press or gesture already moved focus. JS may receive this
      // notification after a newer press or a drawer reset.
      onTabChange?.(tab.id);
    },
    [onTabChange, tabs],
  );

  const syncTab = useCallback(
    (targetIndex: number) => {
      if (targetIndex < 0 || targetIndex >= tabs.length) {
        return;
      }

      mountAll();
      currentIndex.value = targetIndex;
      focusedTab.value = tabs[targetIndex].id;
      indexDecimal.value = withTiming(
        targetIndex,
        { duration: 180 },
        finished => {
          if (finished) {
            runOnJS(notifyTabChange)(targetIndex);
          }
        },
      );
    },
    [currentIndex, focusedTab, indexDecimal, mountAll, notifyTabChange, tabs],
  );

  const onTabPress = useCallback(
    (name: T) => {
      const targetIndex = tabs.findIndex(tab => tab.id === name);
      syncTab(targetIndex);
    },
    [syncTab, tabs],
  );

  const tabBarProps = useMemo<TabBarProps<T>>(
    () => ({
      containerRef,
      focusedTab,
      index: currentIndex,
      indexDecimal,
      onTabPress,
      tabNames,
      tabProps,
      width: pageWidth,
    }),
    [
      currentIndex,
      focusedTab,
      indexDecimal,
      onTabPress,
      pageWidth,
      tabNames,
      tabProps,
    ],
  );

  const setPagerSwipeActive = useCallback(
    (next: boolean) => {
      if (next) {
        mountAll();
      }
      setIsSwipingPager(prev => (prev === next ? prev : next));
    },
    [mountAll],
  );

  const androidSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(swipeEnabled)
        .manualActivation(true)
        .maxPointers(1)
        .shouldCancelWhenOutside(false)
        .onTouchesDown(event => {
          'worklet';

          const touch = event.allTouches[0];
          if (!touch) {
            return;
          }

          touchStartX.value = touch.absoluteX;
          beginHomeGesture(touch.absoluteX, touch.absoluteY);
        })
        .onTouchesMove((event, stateManager) => {
          'worklet';

          const touch = event.allTouches[0];
          if (!touch) {
            stateManager.fail();
            return;
          }

          const diffX = touch.absoluteX - touchStartX.value;
          const absX = Math.abs(diffX);

          // Only horizontal drags belong to the tab strip; vertical ones go to
          // the drawer / list.
          if (
            resolveHomeGestureAxis(touch.absoluteX, touch.absoluteY) ===
            HOME_GESTURE_AXIS.VERTICAL
          ) {
            stateManager.fail();
            return;
          }

          // Taking the drag cancels the list's scroll, so wait for the slop:
          // by then a drag steep enough to be a scroll has its vertical
          // verdict, and everything else turns the page.
          if (absX >= HOME_GESTURE_HORIZONTAL_SLOP) {
            stateManager.activate();
          }
        })
        .onStart(() => {
          'worklet';

          runOnJS(setPagerSwipeActive)(true);
        })
        .onUpdate(event => {
          'worklet';

          indexDecimal.value = clamp(
            currentIndex.value - event.translationX / pageWidth,
            0,
            tabs.length - 1,
          );
        })
        .onEnd(event => {
          'worklet';

          const swipeDistance = pageWidth * 0.18;
          const swipeVelocity = 600;
          const shouldSwipeLeft =
            event.translationX < -swipeDistance ||
            event.velocityX < -swipeVelocity;
          const shouldSwipeRight =
            event.translationX > swipeDistance ||
            event.velocityX > swipeVelocity;
          let targetIndex = currentIndex.value;

          if (shouldSwipeLeft) {
            targetIndex = Math.min(currentIndex.value + 1, tabs.length - 1);
          } else if (shouldSwipeRight) {
            targetIndex = Math.max(currentIndex.value - 1, 0);
          } else {
            targetIndex = Math.round(indexDecimal.value);
          }

          currentIndex.value = targetIndex;
          focusedTab.value = tabs[targetIndex].id;
          indexDecimal.value = withTiming(
            targetIndex,
            { duration: 180 },
            finished => {
              if (finished) {
                runOnJS(notifyTabChange)(targetIndex);
              }
            },
          );
        })
        .onFinalize(() => {
          'worklet';

          runOnJS(setPagerSwipeActive)(false);
        }),
    [
      currentIndex,
      focusedTab,
      indexDecimal,
      notifyTabChange,
      pageWidth,
      setPagerSwipeActive,
      swipeEnabled,
      tabs,
      touchStartX,
    ],
  );

  const pagerTrackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -pageWidth * indexDecimal.value }],
  }));

  return (
    <View style={styles.androidContent}>
      <GestureDetector gesture={androidSwipeGesture}>
        <Animated.View
          style={[
            styles.androidPagerTrack,
            { width: pageWidth * tabs.length },
            pagerTrackStyle,
          ]}>
          {tabs.map((tab, index) => (
            <View
              key={tab.id}
              collapsable={false}
              pointerEvents={isSwipingPager ? 'none' : 'box-none'}
              style={[styles.androidPagerPage, { width: pageWidth }]}>
              {index < mountedCount || index === initialIndex
                ? renderTabContent(tab.id)
                : null}
            </View>
          ))}
        </Animated.View>
      </GestureDetector>
      {/* The tab bar floats over the pager, as the iOS container lays it out,
          so each page decides how far below it its own content starts. */}
      <View pointerEvents="box-none" style={styles.androidTabBar}>
        {renderTabBar?.(tabBarProps as unknown as TabBarProps<string>)}
      </View>
    </View>
  );
}

const getStyle = createGetStyles2024(() => ({
  androidContent: {
    flex: 1,
    overflow: 'hidden',
  },
  androidTabBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  androidPagerTrack: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    height: '100%',
  },
  androidPagerPage: {
    height: '100%',
    overflow: 'hidden',
  },
}));
