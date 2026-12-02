import { useBrowser } from '@/hooks/browser/useBrowser';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024, makeDebugBorder } from '@/utils/styles';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { FlatListProps } from 'react-native';
import {
  Platform,
  FlatList as RNFlatList,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolate,
  interpolate,
  runOnJS,
  runOnUI,
  scrollTo,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { RcNextSearchCC } from '@/assets/icons/common';
import { ReactIconHome } from '@/assets2024/icons/browser';
import RcIconDelete from '@/assets2024/icons/common/delete-cc.svg';
import { IS_ANDROID } from '@/core/native/utils';
import type { DappInfo } from '@/core/services/dappService';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { BrowserSiteCard } from '@/screens/Browser/components/BrowserSiteCard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getHomeFloorTravel,
  getPullThreshold,
  SCROLLABLE_DECELERATION_RATE_MAPPER,
  SCROLLABLE_STATUS,
  homeDrawerAnimateMutable,
  getScrollContainerPb,
  impactOnFloorSwitch,
} from '../../hooks/useHomeDrawerAnimate';
import { triggerImpact } from '@/utils/common';
import RcIconEmpty from '@/assets/icons/dapp/dapp-favorite-empty.svg';
import RcIconEmptyDark from '@/assets/icons/dapp/dapp-favorite-empty-dark.svg';
import { Button } from '@/components2024/Button';
import type { WorkletFunction } from 'react-native-reanimated/lib/typescript/commonTypes';
import { safeGetOrigin } from '@rabby-wallet/base-utils/dist/isomorphic/url';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { Text } from '@/components/Typography';
import MarketScreen from '@/screens/Market';
import {
  HomeDappDrawerContent,
  type HomeDappDrawerContentHandle,
} from './HomeDappDrawerContent';
import {
  DAPP_DRAWER_TABS_BUTTON_WIDTH,
  DappDrawerTabsButton,
} from './DappDrawerTabsButton';
import {
  DRAWER_FOOTER_MIN_PADDING_BOTTOM,
  DRAWER_FOOTER_PADDING_TOP,
  DRAWER_FOOTER_SEARCH_HEIGHT,
} from './constants';
import {
  HOME_GESTURE_AXIS,
  beginHomeGesture,
  resolveHomeGestureAxis,
} from '@/screens/Home/gesture/homeGestureAuthority';

const AnimatedFlatList =
  Animated.createAnimatedComponent<FlatListProps<DappInfo>>(RNFlatList);

const DRAWER_GESTURE_ACTIVE_OFFSET_Y = 8;
const DRAWER_GESTURE_FAIL_OFFSET_X = 12;
const DRAWER_CONTENT_IDLE_MOUNT_DELAY_MS = 3000;
/**
 * While the feature cards are edited the panel starts its trip on screen,
 * right under the Home's hint, so it fades in over this first stretch of the
 * pull instead of popping in.
 */
const EDITING_PANEL_FADE_PERCENT = 6;

const {
  pullPercent,
  isExpanded,
  translateY,
  swipeUpHintHeight,
  panelReveal,
  drawerTabPosition,
  editingFloorTravel,
} = homeDrawerAnimateMutable;

/**
 * On "More Features" the open-tab count is out of the search bar, and the
 * search takes a press on the room it leaves at the bar's right end.
 */
const SEARCH_HIT_SLOP = { right: DAPP_DRAWER_TABS_BUTTON_WIDTH };

/**
 * A drag distance on screen, expressed on the full-screen span `translateY`
 * uses. The two are the same unless the floors travel less than a screen.
 */
function toDrawerTravel(dragDistance: number, screenHeight: number) {
  'worklet';
  const travel = getHomeFloorTravel(screenHeight, editingFloorTravel.value);
  return travel > 0 ? (dragDistance * screenHeight) / travel : dragDistance;
}

/** Whether the drawer was dragged far enough down to go back to the Home. */
function hasPulledDrawerBack(screenHeight: number) {
  'worklet';
  const pulledOnScreen =
    ((screenHeight + translateY.value) *
      getHomeFloorTravel(screenHeight, editingFloorTravel.value)) /
    screenHeight;
  return pulledOnScreen > getPullThreshold(screenHeight);
}

export const HomeDappDrawer: React.FC<{
  onScrollBack?: WorkletFunction;
}> = ({ onScrollBack }) => {
  const { styles, colors2024, isLight } = useTheme2024({
    getStyle,
  });
  const { t } = useTranslation();
  const height = getDimensionsSnapshot('screen').height;

  const { setPartialBrowserState } = useBrowser();
  const [shouldMountContent, setShouldMountContent] = React.useState(false);
  const mountContent = useCallback(() => setShouldMountContent(true), []);

  // The content is mounted on the first sign that the second floor is
  // wanted: a pull up starting, or edit mode bringing the floor under the
  // Home's cards. Mounting it once the floor was fully open left a quick
  // first swipe after launch on an empty page for as long as the mount took
  // (about 0.8 s on a phone). Otherwise it waits for the idle delay below.
  useAnimatedReaction(
    () =>
      translateY.value < 0 || isExpanded.value || editingFloorTravel.value > 0,
    (wanted, wasWanted) => {
      if (wanted && !wasWanted) {
        runOnJS(mountContent)();
      }
    },
    [mountContent],
  );

  useEffect(() => {
    if (shouldMountContent) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setShouldMountContent(true);
    }, DRAWER_CONTENT_IDLE_MOUNT_DELAY_MS);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [shouldMountContent]);

  const handleScrollBack = useCallback(() => {
    'worklet';
    if (onScrollBack) {
      onScrollBack();
    }
  }, [onScrollBack]);

  const footerGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(IS_ANDROID)
        .activeOffsetX([-6, 6])
        .failOffsetY([-8, 8]),
    [],
  );

  const scrollableStatus = useSharedValue<SCROLLABLE_STATUS>(
    SCROLLABLE_STATUS.UNLOCKED,
  );
  const onPressHome = useCallback(() => {
    translateY.value = withTiming(0, undefined, () => {
      scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
    });
    // Start the first floor's trip back to the top together with the close
    // animation, on both platforms: the dismissal and the scroll-back read as
    // one gesture instead of two consecutive ones. `handleScrollBack` is a
    // worklet that drives the UI-thread scroll, so it has to be scheduled
    // there: calling it from this JS touch handler would make the native
    // `scrollTo` dispatch return immediately.
    runOnUI(handleScrollBack)();

    triggerImpact();
  }, [scrollableStatus, handleScrollBack]);
  const drawerScrollOffsetY = useSharedValue(0);
  const drawerGestureStartX = useSharedValue(0);
  const drawerGestureStartY = useSharedValue(0);
  const drawerGestureActivationY = useSharedValue(0);

  // const scrollHandler = useAnimatedScrollHandler({
  //   onScroll: (event, context) => {
  //     'worklet';

  //     if (scrollableStatus.value === SCROLLABLE_STATUS.LOCKED) {
  //       const lockPosition = 0;
  //       scrollTo(scrollableRef, 0, lockPosition, false);
  //       drawerScrollOffsetY.value = lockPosition;
  //       return;
  //     }
  //     drawerScrollOffsetY.value = event.contentOffset.y;
  //   },
  // });

  const drawerGesture = useMemo(
    () =>
      IS_ANDROID
        ? Gesture.Pan()
            .manualActivation(true)
            .maxPointers(1)
            .shouldCancelWhenOutside(false)
            .onTouchesDown(event => {
              'worklet';

              const touch = event.allTouches[0];
              if (!touch) {
                return;
              }

              drawerGestureStartX.value = touch.absoluteX;
              drawerGestureStartY.value = touch.absoluteY;
              beginHomeGesture(touch.absoluteX, touch.absoluteY);
            })
            .onTouchesMove((event, stateManager) => {
              'worklet';

              const touch = event.allTouches[0];
              if (!touch) {
                stateManager.fail();
                return;
              }

              const diffX = touch.absoluteX - drawerGestureStartX.value;
              const diffY = touch.absoluteY - drawerGestureStartY.value;
              const absX = Math.abs(diffX);
              const absY = Math.abs(diffY);

              // The shared verdict decides the axis once per touch sequence; a
              // horizontal drag belongs to the pager / tab strip, never here.
              if (
                resolveHomeGestureAxis(touch.absoluteX, touch.absoluteY) ===
                HOME_GESTURE_AXIS.HORIZONTAL
              ) {
                stateManager.fail();
                return;
              }

              if (absX > DRAWER_GESTURE_FAIL_OFFSET_X && absX > absY) {
                stateManager.fail();
                return;
              }

              if (absY < DRAWER_GESTURE_ACTIVE_OFFSET_Y || absY < absX * 1.2) {
                return;
              }

              const isDraggingDown = diffY > 0;
              const isDraggingUp = diffY < 0;

              if (drawerScrollOffsetY.value > 0) {
                if (isExpanded.value && isDraggingDown) {
                  return;
                }

                stateManager.fail();
                return;
              }

              if (isExpanded.value && isDraggingUp) {
                stateManager.fail();
                return;
              }

              if (!isExpanded.value && isDraggingDown) {
                stateManager.fail();
                return;
              }

              stateManager.activate();
            })
            .onStart(event => {
              'worklet';

              drawerGestureActivationY.value = event.translationY;
            })
            .onChange(event => {
              'worklet';

              if (drawerScrollOffsetY.value > 0) {
                return;
              }

              if (Math.abs(pullPercent.value) >= 100) {
                scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
              } else {
                scrollableStatus.value = SCROLLABLE_STATUS.LOCKED;
              }
              const gestureTranslationY =
                event.translationY - drawerGestureActivationY.value;
              translateY.value =
                (height - toDrawerTravel(gestureTranslationY, height)) * -1;
            })
            .onEnd(() => {
              'worklet';

              if (hasPulledDrawerBack(height)) {
                translateY.value = withTiming(0, undefined, () => {
                  scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
                  // runOnJS(resetEditing)();
                });
                handleScrollBack();

                impactOnFloorSwitch();
              } else {
                translateY.value = withTiming(-height, undefined, () => {
                  scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
                });
              }
            })
        : Gesture.Pan()
            .onChange(event => {
              'worklet';

              if (drawerScrollOffsetY.value > 0) {
                return;
              }

              if (Math.abs(pullPercent.value) >= 100) {
                scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
              } else {
                scrollableStatus.value = SCROLLABLE_STATUS.LOCKED;
              }
              translateY.value =
                (height - toDrawerTravel(event.translationY, height)) * -1;
            })
            .onEnd(() => {
              'worklet';

              if (hasPulledDrawerBack(height)) {
                translateY.value = withTiming(0, undefined, () => {
                  scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
                  // runOnJS(resetEditing)();
                });
                handleScrollBack();

                impactOnFloorSwitch();
              } else {
                translateY.value = withTiming(-height, undefined, () => {
                  scrollableStatus.value = SCROLLABLE_STATUS.UNLOCKED;
                });
              }
            }),
    [
      drawerGestureStartX,
      drawerGestureStartY,
      drawerGestureActivationY,
      drawerScrollOffsetY,
      height,
      handleScrollBack,
      scrollableStatus,
    ],
  );

  const drawerScrollableGesture = useMemo(
    () =>
      Gesture.Native()
        .simultaneousWithExternalGesture(drawerGesture)
        .shouldCancelWhenOutside(false),
    [drawerGesture],
  );

  const drawerTranslateYStyle = useAnimatedStyle(() => {
    const percent = pullPercent.value;
    const editingTravel = editingFloorTravel.value;
    const result = {
      height: height,
      transform: [
        {
          // At rest the panel is always a full screen away. In edit mode its
          // trip starts on screen, where it would otherwise sit over the
          // bottom of the Home and take its touches.
          translateY:
            percent >= 0
              ? height
              : interpolate(
                  percent,
                  [-100, 0],
                  [0, getHomeFloorTravel(height, editingTravel)],
                  Extrapolate.CLAMP,
                ),
        },
      ],
      opacity:
        editingTravel > 0
          ? interpolate(
              percent,
              [-EDITING_PANEL_FADE_PERCENT, 0],
              [1, 0],
              Extrapolate.CLAMP,
            )
          : 1,
      paddingTop: interpolate(
        pullPercent.value,
        [-100, 0],
        [0, 0],
        Extrapolate.CLAMP,
      ),
    };
    return result;
  });

  const safeAreaInsets = useSafeAreaInsets();
  // The panel reveal only tracks the drag while the drawer is opening. Once it
  // is on its way back it keeps its size and purely translates down, exactly
  // like the first floor does, so both layers leave the screen at the same
  // apparent speed. The 0.75 snap at the end happens while the panel is
  // already fully off-screen.
  useAnimatedReaction(
    () => pullPercent.value,
    (percent, previousPercent) => {
      if (percent === 0) {
        panelReveal.value = 0;
        return;
      }

      const revealed = Math.min(1, Math.max(0, -percent / 100));
      const isOpening = previousPercent === null || percent < previousPercent;
      if (isOpening || revealed >= panelReveal.value) {
        panelReveal.value = revealed;
      }
    },
  );

  // On the Duo outer screen `safeAreaInsets.top` is 0, but the expanded panel
  // still has to clear the system column/status strip; `safeHeaderTop` carries
  // the same foldable compensation used by the JS headers (QA 1431).
  const { safeHeaderTop } = useSafeSizes();
  const panelScaleStyle = useAnimatedStyle(() => {
    // Editing the feature cards treats both floors as one page: the panel
    // keeps its final size and inset all the way and only translates.
    const reveal = editingFloorTravel.value > 0 ? 1 : panelReveal.value;
    return {
      transformOrigin: 'top',
      transform: [
        {
          scale: 0.75 + 0.25 * reveal,
        },
      ],
      paddingTop: safeHeaderTop * reveal,
    };
  });

  const overlayOpacityStyle = useAnimatedStyle(() => {
    const topValue = -(
      // HOME_TOP_HEADER_SIZES.scrollableListTopOffset +
      (swipeUpHintHeight.value + getScrollContainerPb(safeAreaInsets.bottom))
    );

    return {
      top: IS_ANDROID ? topValue : topValue,
      // No backdrop while the feature cards are edited: the second floor is
      // the continuation of the Home there, not a layer rising over it.
      opacity:
        isExpanded.value || editingFloorTravel.value > 0
          ? 0
          : interpolate(
              pullPercent.value,
              [-100, -100 * 0.3, 0],
              [0, 0.75, 0],
              Extrapolate.CLAMP,
            ),
    };
  });

  // Home and search sit under both pages of the second floor. While the
  // feature cards are edited the edit footer is drawn over this place, so the
  // bar steps aside with the same fade: it keeps its room in the layout but
  // is neither visible nor touchable.
  const footerStyle = useAnimatedStyle(() => {
    const isEditing = editingFloorTravel.value > 0;
    return {
      opacity: withTiming(isEditing ? 0 : 1, { duration: 200 }),
      pointerEvents: isEditing ? 'none' : 'auto',
    };
  });

  // The open tabs are websites: their count shows in the bar on the website
  // pages only and cross-fades with the swipe from "More Features". It keeps
  // its room either way, so the placeholder stays centred in the bar.
  const tabsButtonStyle = useAnimatedStyle(() => {
    const opacity = Math.min(Math.max(drawerTabPosition.value, 0), 1);
    return {
      opacity,
      pointerEvents: opacity > 0.5 ? 'auto' : 'none',
    };
  });

  const contentRef = useRef<HomeDappDrawerContentHandle>(null);
  const handlePressSearch = useCallback(() => {
    const openSearch = () => {
      setPartialBrowserState({
        isShowBrowser: true,
        isShowSearch: true,
        searchText: '',
        searchTabId: '',
        trigger: 'home',
      });
    };
    // Searching is about the websites: from "More Features", their page
    // slides in first and the search opens once it is there. Mounting the
    // search during the slide held the slide still for about 0.25 s on an
    // Android phone.
    const content = contentRef.current;
    if (content) {
      content.showWebsites(openSearch);
    } else {
      openSearch();
    }
  }, [setPartialBrowserState]);

  return (
    <GestureDetector gesture={drawerGesture}>
      <Animated.View
        pointerEvents="auto"
        style={[styles.pullUpPanel, drawerTranslateYStyle]}>
        <Animated.View style={[styles.pullOverlay, overlayOpacityStyle]} />
        <Animated.View style={[styles.panel, panelScaleStyle]}>
          <View style={styles.page}>
            <View style={styles.favoritesList}>
              <View style={styles.container}>
                {/* <View style={styles.header}>
                  <Text style={styles.title}>
                    {t('page.home.DappDrawer.favorite')}
                  </Text>
                  <TouchableOpacity
                    disabled={!hasData}
                    onPress={handle}
                    style={[!hasData && { opacity: 0.5 }]}>
                    <Text style={styles.edit}>
                      {isEditing ? t('global.Done') : t('global.Edit')}
                    </Text>
                  </TouchableOpacity>
                </View> */}
                {shouldMountContent ? (
                  <HomeDappDrawerContent
                    ref={contentRef}
                    drawerScrollableGesture={drawerScrollableGesture}
                    drawerScrollOffsetY={drawerScrollOffsetY}
                    scrollableStatus={scrollableStatus}
                  />
                ) : null}
                {/* <GestureDetector gesture={drawerScrollableGesture}>
                  <AnimatedFlatList
                    data={list}
                    style={[styles.list]}
                    keyExtractor={item => item.url || item.origin}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[
                      { flexGrow: 1 },
                      list.length ? null : { justifyContent: 'center' },
                    ]}
                    ref={scrollableRef}
                    onScroll={scrollHandler}
                    scrollEventThrottle={16}
                    animatedProps={animatedProps}
                    renderItem={({ item }) => {
                      return (
                        <View style={styles.listItem}>
                          {isEditing ? (
                            <TouchableOpacity
                              onPress={() => {
                                handleRemoveLocal(item.origin);
                              }}>
                              <RcIconDelete width={20} height={20} />
                            </TouchableOpacity>
                          ) : null}
                          <View style={styles.listItemContent}>
                            <BrowserSiteCard
                              data={item}
                              onPress={() => {
                                if (isEditing) {
                                  return;
                                }
                                openTab(item.url || item.origin);
                              }}
                            />
                          </View>
                        </View>
                      );
                    }}
                    ListEmptyComponent={
                      <View style={styles.empty}>
                        {isLight ? (
                          <RcIconEmpty style={styles.emptyIcon} />
                        ) : (
                          <RcIconEmptyDark style={styles.emptyIcon} />
                        )}
                        <Text style={styles.emptyText}>
                          {IS_ANDROID
                            ? t('page.home.DappDrawer.emptyAndroid')
                            : t('page.home.DappDrawer.empty')}
                        </Text>
                        <Button
                          title={t('page.home.DappDrawer.search')}
                          buttonStyle={styles.searchButton}
                          titleStyle={styles.searchButtonText}
                          onPress={() => {
                            setPartialBrowserState({
                              isShowBrowser: true,
                              isShowSearch: true,
                              searchText: '',
                              searchTabId: '',
                              trigger: 'home',
                            });
                          }}
                        />
                      </View>
                    }
                  />
                </GestureDetector> */}
              </View>
            </View>

            <GestureDetector gesture={footerGesture}>
              <Animated.View style={[styles.footer, footerStyle]}>
                <TouchableOpacity onPress={onPressHome}>
                  <ReactIconHome
                    width={44}
                    height={44}
                    color={colors2024['neutral-title-1']}
                    backgroundColor={colors2024['neutral-bg-5']}
                  />
                </TouchableOpacity>

                <View style={styles.searchBar}>
                  <TouchableOpacity
                    testID="home-dapp-drawer-search"
                    style={styles.searchBarButton}
                    hitSlop={SEARCH_HIT_SLOP}
                    onPress={handlePressSearch}>
                    <RcNextSearchCC
                      width={20}
                      height={20}
                      style={styles.icon}
                      color={colors2024['neutral-secondary']}
                    />
                    <Text style={styles.text}>
                      {t('page.browser.BrowserSearchEntry.searchWebsite')}
                    </Text>
                  </TouchableOpacity>

                  <Animated.View style={[styles.tabsButton, tabsButtonStyle]}>
                    <DappDrawerTabsButton />
                  </Animated.View>
                </View>
              </Animated.View>
            </GestureDetector>
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
};

const getStyle = createGetStyles2024(
  ({ colors2024, isLight, safeAreaInsets }) => ({
    pullUpPanel: {
      position: 'absolute',
      top: !IS_ANDROID ? 'auto' : 'auto',
      // top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      // height: '100%',
      // ...makeDebugBorder(),
    },
    pullOverlay: {
      position: 'absolute',
      // top: IS_ANDROID ? -70 : -90,
      top: 0,
      transform: [{ translateX: -501 }],
      left: '50%',
      height: 1002,
      width: 1002,
      borderRadius: 10000,
      borderCurve: 'continuous',
      backgroundColor: colors2024['brand-light-1'],
      zIndex: 10,
      pointerEvents: 'none',
      // ...makeDebugBorder('yellow'),
    },

    panel: {
      paddingTop: 0,
      display: 'flex',
      flexDirection: 'column',
    },

    page: {
      // ...makeDevOnlyStyle({
      //   backgroundColor: 'gray'
      // }),
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      maxHeight: getDimensionsSnapshot('screen').height - safeAreaInsets.top,
    },
    favoritesList: {
      flex: 1,
    },

    searchBar: {
      flex: 1,
      flexDirection: 'row',
      height: DRAWER_FOOTER_SEARCH_HEIGHT,
      borderRadius: 12,
      borderCurve: 'continuous',
      backgroundColor: colors2024['neutral-bg-5'],
    },
    searchBarButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingLeft: 12,
    },
    // A row, so the button inside keeps the bar's full height to press.
    tabsButton: {
      flexDirection: 'row',
    },
    gradient: {
      padding: 12,
      borderRadius: 20,
      borderCurve: 'continuous',
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: isLight
        ? colors2024['neutral-bg-1']
        : colors2024['neutral-bg-5'],
    },
    icon: {},
    text: {
      fontSize: 16,
      fontWeight: '500',
      fontFamily: 'SF Pro Rounded',
      flex: 1,
      textAlign: 'center',
      color: colors2024['neutral-foot'],
    },
    navControlItem: {
      flexShrink: 0,
    },

    browserSearch: {
      paddingTop: 18,
    },

    footer: {
      backgroundColor: colors2024['neutral-bg-1'],
      paddingHorizontal: 16,
      paddingTop: DRAWER_FOOTER_PADDING_TOP,
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      width: '100%',
      paddingBottom: Math.max(
        safeAreaInsets.bottom,
        DRAWER_FOOTER_MIN_PADDING_BOTTOM,
      ),
    },

    container: {
      flex: 1,
      minHeight: 0,
    },
    list: {
      paddingHorizontal: 20,
    },
    header: {
      paddingHorizontal: 8 + 20,
      paddingVertical: 14,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    title: {
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 18,
      lineHeight: 20,
      fontWeight: '800',
    },
    edit: {
      color: colors2024['neutral-body'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontStyle: 'normal',
      fontWeight: '700',
      lineHeight: 18,
    },

    grid: {
      gap: 8,
    },

    itemWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },

    listItem: {
      marginBottom: 12,
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },
    listItemContent: {
      width: '100%',
    },

    empty: {
      paddingVertical: 20,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 6,

      marginHorizontal: 4,

      marginTop: -100,
    },
    emptyIcon: {
      width: 163,
      height: 126,
    },
    emptyText: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '400',
      fontFamily: 'SF Pro Rounded',
      color: colors2024['neutral-secondary'],
      textAlign: 'center',
    },
    searchButton: {
      marginTop: 16,
      height: 42,
      width: 143,
      borderRadius: 6,
      borderCurve: 'continuous',
    },
    searchButtonText: {
      fontSize: 18,
      lineHeight: 22,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },
  }),
);
