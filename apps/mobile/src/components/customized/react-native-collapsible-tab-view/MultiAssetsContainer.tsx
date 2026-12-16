// patch from file:///./../../../../node_modules/react-native-collapsible-tab-view/src/Container.tsx

import React, { type Ref } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import PagerView from 'react-native-pager-view';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  HOME_GESTURE_AXIS,
  beginHomeGesture,
  endHomeGesture,
  resolveHomeGestureAxis,
} from '@/screens/Home/gesture/homeGestureAuthority';
import Animated, {
  dispatchCommand,
  runOnJS,
  runOnUI,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import {
  Context,
  TabNameContext,
} from 'react-native-collapsible-tab-view/src/Context';
import { Lazy } from 'react-native-collapsible-tab-view/src/Lazy';
import {
  MaterialTabBar,
  TABBAR_HEIGHT,
} from 'react-native-collapsible-tab-view/src/MaterialTabBar';
import { Tab } from 'react-native-collapsible-tab-view/src/Tab';
import {
  IS_IOS,
  ONE_FRAME_MS,
  scrollToImpl,
} from 'react-native-collapsible-tab-view/src/helpers';
import {
  useAnimatedDynamicRefs,
  useContainerRef,
  usePageScrollHandler,
  useTabProps,
} from 'react-native-collapsible-tab-view/src/hooks';
import {
  CollapsibleProps,
  ContextType,
  IndexChangeEventData,
  TabName,
} from 'react-native-collapsible-tab-view/src/types';
import { WorkletFunction } from 'react-native-reanimated/lib/typescript/commonTypes';
import type {
  HomePagerChange,
  HomeTabName,
  HomeTabScrollerRef,
} from '@/hooks/navigation';
import {
  getHomePagerFrame,
  getHomePagerJump,
  type HomePagerJump,
} from '@/screens/Home/utils/homePager';
import { useHomeBottomBarScrollPublisher } from '@/screens/Home/hooks/useHomeBottomBarScroll';

/**
 * `react-native-pager-view` ships `setScrollEnabledImperatively` in JS, but the
 * Fabric iOS component only implements it from our yarn patch (the Paper
 * manager always had it). Dispatching it into a native build without the patch
 * aborts the app with an unrecognized selector, so builds without the patch
 * must set this to false.
 */
const PAGER_VIEW_IMPERATIVE_SCROLL_SUPPORTED = true;

const AnimatedPagerView = Animated.createAnimatedComponent(PagerView);

const HomeBottomBarScrollPublisher = React.memo(
  function HomeBottomBarScrollPublisher() {
    useHomeBottomBarScrollPublisher();
    return null;
  },
);

type MultiAssetsContainerProps = CollapsibleProps & {
  workletOnIndexDecimalChange: (ctx: HomePagerChange) => void;
  ref?: Ref<HomeTabScrollerRef>;
  /** Mount these pages before their first focus. */
  eagerTabNames?: string[];
};

export const MultiAssetsContainer = React.memo(
  ({
    ref,
    initialTabName,
    workletOnIndexDecimalChange,
    headerHeight: initialHeaderHeight,
    minHeaderHeight = 0,
    tabBarHeight: initialTabBarHeight = TABBAR_HEIGHT,
    revealHeaderOnScroll = false,
    snapThreshold,
    children,
    renderHeader,
    renderTabBar = props => <MaterialTabBar {...props} />,
    headerContainerStyle,
    cancelTranslation,
    containerStyle,
    lazy,
    cancelLazyFadeIn,
    pagerProps,
    onIndexChange,
    onTabChange,
    width: customWidth,
    allowHeaderOverscroll,
    eagerTabNames,
  }: MultiAssetsContainerProps) => {
    const containerRef = useContainerRef();

    const [tabProps, tabNamesArray] = useTabProps(children, Tab);

    const [refMap, setRef] = useAnimatedDynamicRefs();

    const windowWidth = useWindowDimensions().width;
    const width = customWidth ?? windowWidth;

    const containerHeight = useSharedValue<number | undefined>(undefined);

    const tabBarHeight = useSharedValue<number | undefined>(
      initialTabBarHeight,
    );

    const headerHeight = useSharedValue<number | undefined>(
      !renderHeader ? 0 : initialHeaderHeight,
    );

    const contentInset = useDerivedValue(() => {
      if (allowHeaderOverscroll) return 0;

      // necessary for the refresh control on iOS to be positioned underneath the header
      // this also adjusts the scroll bars to clamp underneath the header area
      return IS_IOS ? (headerHeight.value || 0) + (tabBarHeight.value || 0) : 0;
    });

    const snappingTo: ContextType['snappingTo'] = useSharedValue(0);
    const offset: ContextType['offset'] = useSharedValue(0);
    const accScrollY: ContextType['accScrollY'] = useSharedValue(0);
    const oldAccScrollY: ContextType['oldAccScrollY'] = useSharedValue(0);
    const accDiffClamp: ContextType['accDiffClamp'] = useSharedValue(0);
    const scrollYCurrent: ContextType['scrollYCurrent'] = useSharedValue(0);
    const scrollY: ContextType['scrollY'] = useSharedValue(
      tabNamesArray.map(() => 0),
    );

    const contentHeights: ContextType['contentHeights'] = useSharedValue(
      tabNamesArray.map(() => 0),
    );

    const tabNames: ContextType['tabNames'] = useDerivedValue<TabName[]>(
      () => tabNamesArray,
      [tabNamesArray],
    );
    const index: ContextType['index'] = useSharedValue(
      initialTabName ? tabNames.value.findIndex(n => n === initialTabName) : 0,
    );

    const [data, setData] = React.useState(tabNamesArray);

    React.useEffect(() => {
      setData(tabNamesArray);
    }, [tabNamesArray]);

    const focusedTab: ContextType['focusedTab'] =
      useDerivedValue<TabName>(() => {
        return tabNames.value[index.value];
      }, [tabNames]);
    const calculateNextOffset = useSharedValue(index.value);
    const headerScrollDistance: ContextType['headerScrollDistance'] =
      useDerivedValue(() => {
        return headerHeight.value !== undefined
          ? headerHeight.value - minHeaderHeight
          : 0;
      }, [headerHeight, minHeaderHeight]);

    const indexDecimal: ContextType['indexDecimal'] = useSharedValue(
      index.value,
    );

    const afterRender = useSharedValue(0);
    React.useEffect(() => {
      afterRender.value = withDelay(
        ONE_FRAME_MS * 5,
        withTiming(1, { duration: 0 }),
      );
    }, [afterRender, tabNamesArray]);

    const resyncTabScroll = () => {
      'worklet';
      for (const name of tabNamesArray) {
        scrollToImpl(
          refMap[name],
          0,
          scrollYCurrent.value - contentInset.value,
          false,
        );
      }
    };

    // the purpose of this is to scroll to the proper position if dynamic tabs are changing
    useAnimatedReaction(
      () => {
        return afterRender.value === 1;
      },
      trigger => {
        if (trigger) {
          afterRender.value = 0;
          resyncTabScroll();
        }
      },
      [tabNamesArray, refMap, afterRender, contentInset],
    );

    // derived from scrollX
    // calculate the next offset and index if swiping
    // if scrollX changes from tab press,
    // the same logic must be done, but knowing
    // the next index in advance
    useAnimatedReaction(
      () => {
        const nextIndex = Math.round(indexDecimal.value);
        return nextIndex;
      },
      nextIndex => {
        if (nextIndex !== null && nextIndex !== index.value) {
          calculateNextOffset.value = nextIndex;
        }
      },
      [],
    );

    const propagateTabChange = React.useCallback(
      (change: IndexChangeEventData<TabName>) => {
        onTabChange?.(change);
        onIndexChange?.(change.index);
      },
      [onIndexChange, onTabChange],
    );

    useAnimatedReaction(
      () => {
        return calculateNextOffset.value;
      },
      i => {
        if (i !== index.value) {
          offset.value =
            scrollY.value[index.value] - scrollY.value[i] + offset.value;
          runOnJS(propagateTabChange)({
            prevIndex: index.value,
            index: i,
            prevTabName: tabNames.value[index.value],
            tabName: tabNames.value[i],
          });
          index.value = i;
          scrollYCurrent.value = scrollY.value[index.value] || 0;
        }
      },
      [],
    );

    useAnimatedReaction(
      () => headerHeight.value,
      (_current, prev) => {
        if (prev === undefined) {
          // sync scroll if we started with undefined header height
          resyncTabScroll();
        }
      },
    );

    const headerTranslateY = useDerivedValue(() => {
      return revealHeaderOnScroll
        ? -accDiffClamp.value
        : -Math.min(scrollYCurrent.value, headerScrollDistance.value);
    }, [revealHeaderOnScroll]);

    const stylez = useAnimatedStyle(() => {
      return {
        transform: [
          {
            translateY: headerTranslateY.value,
          },
        ],
      };
    }, [revealHeaderOnScroll]);

    const getHeaderHeight = React.useCallback(
      (event: LayoutChangeEvent) => {
        const height = event.nativeEvent.layout.height;
        if (headerHeight.value !== height) {
          headerHeight.value = height;
        }
      },
      [headerHeight],
    );

    const getTabBarHeight = React.useCallback(
      (event: LayoutChangeEvent) => {
        const height = event.nativeEvent.layout.height;
        if (tabBarHeight.value !== height) tabBarHeight.value = height;
      },
      [tabBarHeight],
    );

    const onLayout = React.useCallback(
      (event: LayoutChangeEvent) => {
        const height = event.nativeEvent.layout.height;
        if (containerHeight.value !== height) containerHeight.value = height;
      },
      [containerHeight],
    );

    const jump = useSharedValue<HomePagerJump | null>(null);
    const lastIndex = tabNamesArray.length - 1;
    const publishPage = React.useCallback(
      (position: number) => {
        'worklet';
        const transition = jump.value;
        const frame = getHomePagerFrame(
          position,
          lastIndex,
          transition,
          IS_IOS,
        );
        const directJump = !IS_IOS && transition !== null;
        const visible = directJump ? frame.focusedIndex : position;
        indexDecimal.value = transition ? frame.focusedIndex : position;
        workletOnIndexDecimalChange({
          indexDecimal: visible,
          tabName: tabNames.value[frame.focusedIndex] as HomeTabName,
          frame,
          directJump,
        });
      },
      [indexDecimal, jump, lastIndex, tabNames, workletOnIndexDecimalChange],
    );

    const scrollTabToTop = React.useCallback(
      (name: TabName) => {
        runOnUI(scrollToImpl)(
          refMap[name],
          0,
          headerScrollDistance.value - contentInset.value,
          true,
        );
      },
      [contentInset, headerScrollDistance, refMap],
    );

    // A new native tab tap can arrive before the previous selection callback.
    const nativeTabTarget = React.useRef<number | null>(null);
    const onTabPress = React.useCallback(
      (name: TabName) => {
        nativeTabTarget.current = null;
        const i = tabNames.value.findIndex(n => n === name);

        if (name === focusedTab.value) {
          scrollTabToTop(name);
        } else {
          const transition = getHomePagerJump(index.value, i, lastIndex);
          if (!IS_IOS && transition) {
            // Install the endpoint on UI before ViewPager2 synchronously emits
            // selection. Animating setPage here would scroll through every list.
            runOnUI((request: HomePagerJump) => {
              'worklet';
              jump.value = request;
              publishPage(request.to);
              dispatchCommand(containerRef, 'setPageWithoutAnimation', [
                request.to,
              ]);
            })(transition);
          } else {
            jump.value = transition;
            containerRef.current?.setPage(i);
          }
        }
      },
      [
        containerRef,
        scrollTabToTop,
        tabNames,
        focusedTab,
        index,
        jump,
        lastIndex,
        publishPage,
      ],
    );

    React.useEffect(() => {
      if (index.value >= tabNamesArray.length) {
        onTabPress(tabNamesArray[tabNamesArray.length - 1]);
      }
    }, [index.value, onTabPress, tabNamesArray]);

    const pageScrollHandler = usePageScrollHandler({
      onPageScroll: e => {
        'worklet';
        let position = e.position + e.offset;
        if (jump.value && Math.abs(position - jump.value.to) < 0.001) {
          position = jump.value.to;
          jump.value = null;
        }
        publishPage(position);
      },
    });

    // One arbiter for the asset pages: the first direction of a drag decides
    // who owns it. A vertical drag takes the pager out of the race (its native
    // scrolling is switched off for the rest of the gesture) so the list can
    // scroll without the pages sliding; a horizontal drag lets the pager keep
    // the gesture untouched.
    //
    // The pager itself has no arbitration API we can join, so this is a gate
    // rather than a transparent hand-off: RNGH cannot share a gesture with the
    // native pager without swallowing it (see
    // codex-rabby/plans/rabby-mobile-home-gesture-single-authority-20261115.md).
    //
    // The gate must never own the drag: activating it would cancel the asset
    // list's native recognizer, which is exactly the scroll it is meant to
    // protect. It only observes the first direction, locks the pager out on a
    // vertical verdict, and fails immediately so the list keeps the gesture.
    // `react-native-pager-view` exposes `setScrollEnabledImperatively` in JS,
    // but the Fabric iOS component only implements it from our yarn patch (the
    // Paper manager always had it). Dispatching it into a native build without
    // the patch aborts the app with an unrecognized selector, so every
    // imperative call goes through this switch.
    const canSetPagerScrollEnabledImperatively =
      PAGER_VIEW_IMPERATIVE_SCROLL_SUPPORTED;

    // Two switches sit on the pager's native scrolling: the gate below turns
    // it off for the rest of a vertical drag, and the owner can hold it off
    // through the ref (`setSwipeEnabled`). The pager scrolls only while both
    // allow it, so one never switches back on what the other holds off.
    const pagerGateOpenRef = React.useRef(true);
    const pagerSwipeEnabledRef = React.useRef(true);
    /** What the pager was last told. */
    const pagerScrollEnabledRef = React.useRef(true);
    const syncPagerScrollEnabled = React.useCallback(() => {
      const enabled = pagerGateOpenRef.current && pagerSwipeEnabledRef.current;
      if (pagerScrollEnabledRef.current === enabled) {
        return;
      }
      pagerScrollEnabledRef.current = enabled;
      if (!canSetPagerScrollEnabledImperatively) {
        return;
      }
      containerRef.current?.setScrollEnabled?.(enabled);
    }, [canSetPagerScrollEnabledImperatively, containerRef]);
    const setPagerScrollEnabled = React.useCallback(
      (enabled: boolean) => {
        pagerGateOpenRef.current = enabled;
        syncPagerScrollEnabled();
      },
      [syncPagerScrollEnabled],
    );
    const setPagerSwipeEnabled = React.useCallback(
      (enabled: boolean) => {
        pagerSwipeEnabledRef.current = enabled;
        syncPagerScrollEnabled();
      },
      [syncPagerScrollEnabled],
    );
    React.useEffect(
      () => () => {
        // Never leave the pager disabled if the screen goes away mid-gesture.
        if (canSetPagerScrollEnabledImperatively) {
          containerRef.current?.setScrollEnabled?.(true);
        }
      },
      [canSetPagerScrollEnabledImperatively, containerRef],
    );
    const pagerGateLocked = useSharedValue(false);
    const pagerGateGesture = React.useMemo(
      () =>
        Gesture.Pan()
          .manualActivation(true)
          .maxPointers(1)
          .onTouchesDown(event => {
            'worklet';
            const touch = event.allTouches[0];
            if (!touch) {
              return;
            }
            beginHomeGesture(touch.absoluteX, touch.absoluteY);
          })
          .onTouchesMove((event, stateManager) => {
            'worklet';
            const touch = event.allTouches[0];
            if (!touch) {
              stateManager.fail();
              return;
            }

            // The overview page hosts the dapp drawer, and every vertical drag
            // inside that drawer has to reach the drawer's own lists. The gate
            // exists to protect the asset pages' lists from the pager, so it
            // must stay out of anything below the first page boundary.
            if (indexDecimal.value < 0.5) {
              stateManager.fail();
              return;
            }

            const axis = resolveHomeGestureAxis(
              touch.absoluteX,
              touch.absoluteY,
            );

            if (axis === HOME_GESTURE_AXIS.VERTICAL && !pagerGateLocked.value) {
              // The list owns vertical drags. Lock the pager out without
              // activating: activating would cancel the list's own recognizer.
              pagerGateLocked.value = true;
              runOnJS(setPagerScrollEnabled)(false);
            }
            // Never take ownership: horizontal drags belong to the pager, and
            // vertical ones have to keep reaching the list underneath.
            stateManager.fail();
          })
          .onFinalize(() => {
            'worklet';
            pagerGateLocked.value = false;
            runOnJS(setPagerScrollEnabled)(true);
            endHomeGesture();
          }),
      [indexDecimal, pagerGateLocked, setPagerScrollEnabled],
    );

    React.useImperativeHandle(
      ref,
      () => ({
        setIndex: index => {
          const name = tabNames.value[index];
          onTabPress(name);
          return true;
        },
        setIndexWithoutAnimation: (page: number) => {
          const previous = nativeTabTarget.current ?? index.value;
          nativeTabTarget.current = page;
          // UIKit animates the pill. A non-animated PagerView command need not
          // emit a final scroll sample, so publish the exact header frame here.
          runOnUI((target: number) => {
            'worklet';
            jump.value = null;
            publishPage(target);
            dispatchCommand(containerRef, 'setPageWithoutAnimation', [target]);
          })(page);
          if (previous === page) {
            scrollTabToTop(tabNamesArray[page]);
          }
        },
        jumpToTab: name => {
          onTabPress(name);
          return true;
        },
        getFocusedTab: () => {
          return tabNames.value[index.value];
        },
        getCurrentIndex: () => {
          return index.value;
        },
        setSwipeEnabled: setPagerSwipeEnabled,
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [onTabPress, publishPage, scrollTabToTop, tabNamesArray],
    );

    const pages = React.Children.toArray(children);

    return (
      <Context.Provider
        value={{
          contentInset,
          tabBarHeight,
          headerHeight,
          refMap,
          tabNames,
          index,
          snapThreshold,
          revealHeaderOnScroll,
          focusedTab,
          accDiffClamp,
          indexDecimal,
          containerHeight,
          minHeaderHeight,
          scrollYCurrent,
          scrollY,
          setRef,
          headerScrollDistance,
          accScrollY,
          oldAccScrollY,
          offset,
          snappingTo,
          contentHeights,
          headerTranslateY,
          width,
          allowHeaderOverscroll,
        }}>
        <HomeBottomBarScrollPublisher />
        <Animated.View
          style={[styles.container, { width }, containerStyle]}
          onLayout={onLayout}
          pointerEvents="box-none">
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.topContainer,
              headerContainerStyle,
              !cancelTranslation && stylez,
            ]}>
            <View
              style={[styles.container, styles.headerContainer]}
              onLayout={getHeaderHeight}
              pointerEvents="box-none">
              {renderHeader &&
                renderHeader({
                  containerRef,
                  index,
                  tabNames: tabNamesArray,
                  focusedTab,
                  indexDecimal,
                  onTabPress,
                  tabProps,
                })}
            </View>
            <View
              style={[styles.container, styles.tabBarContainer]}
              onLayout={getTabBarHeight}
              pointerEvents="box-none">
              {renderTabBar &&
                renderTabBar({
                  containerRef,
                  index,
                  tabNames: tabNamesArray,
                  focusedTab,
                  indexDecimal,
                  width,
                  onTabPress,
                  tabProps,
                })}
            </View>
          </Animated.View>

          <GestureDetector gesture={pagerGateGesture}>
            <AnimatedPagerView
              ref={containerRef}
              onPageScroll={pageScrollHandler}
              initialPage={index.value}
              {...pagerProps}
              onPageSelected={event => {
                const { position } = event.nativeEvent;
                const target = nativeTabTarget.current;
                if (target !== null && position !== target) {
                  return;
                }
                // iOS setViewControllers completion can omit the final scroll sample.
                if (IS_IOS) {
                  runOnUI((selected: number, nativeTap: boolean) => {
                    'worklet';
                    if (
                      jump.value?.to === selected ||
                      (nativeTap && indexDecimal.value !== selected)
                    ) {
                      jump.value = null;
                      publishPage(selected);
                    }
                  })(position, target !== null);
                }
                pagerProps?.onPageSelected?.(event);
              }}
              onPageScrollStateChanged={event => {
                if (event.nativeEvent.pageScrollState === 'dragging') {
                  nativeTabTarget.current = null;
                  jump.value = null;
                }
                pagerProps?.onPageScrollStateChanged?.(event);
              }}
              style={[pagerProps?.style, StyleSheet.absoluteFill]}>
              {data.map((tabName, i) => {
                const pageChild = pages[i] as React.ReactElement<any>;
                const eager = eagerTabNames?.includes(tabName);

                return (
                  <View key={i}>
                    <TabNameContext.Provider value={tabName}>
                      {eager ? (
                        pageChild
                      ) : (
                        <Lazy
                          startMounted={lazy ? undefined : true}
                          cancelLazyFadeIn={!lazy ? true : !!cancelLazyFadeIn}>
                          {pageChild}
                        </Lazy>
                      )}
                    </TabNameContext.Provider>
                  </View>
                );
              })}
            </AnimatedPagerView>
          </GestureDetector>
        </Animated.View>
      </Context.Provider>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topContainer: {
    position: 'absolute',
    zIndex: 100,
    width: '100%',
    backgroundColor: 'white',
    shadowColor: '#000000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.23,
    shadowRadius: 2.62,
    elevation: 4,
  },
  tabBarContainer: {
    zIndex: 1,
  },
  headerContainer: {
    zIndex: 2,
  },
});
