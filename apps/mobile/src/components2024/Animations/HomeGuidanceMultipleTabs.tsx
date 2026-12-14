import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type Ref,
} from 'react';
import {
  LayoutRectangle,
  View,
  Animated as RNAnimated,
  Easing as RNEasing,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { getDimensionsSnapshot } from '@/core/dimensions';
import { atom, useAtom } from 'jotai';

import LottieView from 'lottie-react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo, makeDevOnlyStyle } from '@/utils/styles';
import { IS_IOS } from '@/core/native/utils';

import RcIconMultiTabGestureCC from './icons/MultiTabGesture-cc.svg';
import RcIconMultiTabArrow from './icons/MultiTabArrow.svg';
import {
  Gesture,
  GestureDetector,
  Pressable,
} from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';
import usePrevious from 'react-use/lib/usePrevious';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  makeMutable,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  guidancePersistedStore,
  toggleViewedGuidance,
  useGuidanceShown,
} from './hooks';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { getLottieAnimationDurationInMS } from '@/utils/time';
import { isEqual } from 'lodash';

import AnimSwipeRightToViewAllAssets from './animations/swipe-right-to-view-all-assets.json';
import { zCreate } from '@/core/utils/reexports';
import { UpdaterOrPartials } from '@/core/utils/store';
import { HOME_TOP_HEADER_SIZES } from '@/constant/home';
import { ThemeColorsTurbo } from '@/constant/theme';
import { useValueFromSharedValue } from '@/hooks/reanimated';
import { Text } from '@/components/Typography';
const MS_PLAY_ONCE = getLottieAnimationDurationInMS(
  AnimSwipeRightToViewAllAssets,
  {},
);
const ANIM_W_H_RATIO = 800 / 600;

type AbsLayout = {
  width: number;
  height: number;
  pageX: number;
  pageY: number;
};
type GuidanceState = {
  visible: boolean;
  // secondaryIndicatorAbsLayout: AbsLayout | null;
};

const svSecondaryIndicatorAbsLayout = makeMutable<AbsLayout | null>(null);

const guidanceStore = zCreate<GuidanceState>(() => ({
  visible: false,
  // secondaryIndicatorAbsLayout: null,
}));
function setGuidanceStore(valOrFunc: UpdaterOrPartials<GuidanceState>) {
  guidanceStore.setState(prev => {
    const updateVal =
      typeof valOrFunc === 'function' ? valOrFunc(prev) : valOrFunc;
    return {
      ...prev,
      ...updateVal,
    };
  });
}

export function useMeasureLayoutForHomeGuidanceMultipleTabs<
  T extends View = View,
>() {
  const viewRef = React.useRef<T>(null);

  const measureTabBarWrapper = React.useCallback(() => {
    if (viewRef.current) {
      viewRef.current.measure((x, y, width, height, pageX, pageY) => {
        // // leave here for debug
        // console.debug('HomeGuidanceMultipleTabs measured layout:', {
        //   pageX,
        //   pageY,
        // });
        setGuidanceStore(prev => ({
          ...prev,
          layout: { x, y, width, height, pageX, pageY },
        }));
      });
    }
  }, []);

  const secondaryIndicatorViewRef = React.useRef<View>(null);
  const measureSecondaryIndicator = useCallback(() => {
    if (secondaryIndicatorViewRef.current) {
      secondaryIndicatorViewRef.current.measure(
        (x, y, width, height, pageX, pageY) => {
          const newValue = {
            x,
            y,
            width,
            height,
            pageX,
            pageY,
          };
          if (isEqual(svSecondaryIndicatorAbsLayout.value, newValue)) {
            return;
          }

          svSecondaryIndicatorAbsLayout.value = newValue;
        },
      );
    }
  }, []);

  return {
    measureTabBarWrapper,
    homeGuidanceMultipleTabsTargetViewRef: viewRef,
    secondaryIndicatorViewRef,
    measureSecondaryIndicator,
  };
}

// function useMeasuredLayoutForHomeGuidanceMultipleTabs() {
//   const secondaryIndicatorAbsLayout = guidanceStore(
//     state => state.secondaryIndicatorAbsLayout,
//   );

//   return {
//     secondaryIndicatorAbsLayout: secondaryIndicatorAbsLayout,
//   };
// }

const toggleGuidanceVisible = (visible: boolean) => {
  setGuidanceStore(prev => ({
    ...prev,
    visible,
  }));
};

function useGuidanceMultipleTabsVisible() {
  const visible = guidanceStore(state => state.visible);

  const { multiTabs20251205Viewed } = useGuidanceShown();

  return {
    guidanceVisible: !multiTabs20251205Viewed && visible,
    // ...(__DEV__ && {
    //   guidanceVisible: true,
    // }),
  };
}

const isomorphicOnCloseAnim = () => {
  toggleGuidanceVisible(false);
  toggleViewedGuidance('multiTabs20251205Viewed', true);
  // // leave here for debug
  // !__DEV__ && toggleViewedGuidance('multiTabs20251205Viewed', true);
};

const animTimerRef = {
  current: null as ReturnType<typeof setTimeout> | null,
};
const animationRef = React.createRef<LottieView>();

const toggleLottieAnimation = (play: boolean) => {
  if (play) {
    animationRef.current?.play();
  } else {
    animationRef.current?.reset();
  }
};

const showAndPlayAnimationOnJs = () => {
  if (guidancePersistedStore.getState().multiTabs20251205Viewed) {
    return;
  }

  toggleGuidanceVisible(true);
  animTimerRef.current && clearTimeout(animTimerRef.current);
  animTimerRef.current = setTimeout(() => {
    toggleLottieAnimation(true);

    setTimeout(() => {
      isomorphicOnCloseAnim();
    }, Math.floor((MS_PLAY_ONCE * 50) / 70));
  }, 300);
};

function getAnimationLayoutDefaultWidth() {
  return getDimensionsSnapshot('window').width - 16 * 2;
}

export type HomeGuidanceMultipleTabs = {
  play(): void;
};
export const HomeGuidanceMultipleTabs = ({
  ref,
  beforeContentNode: prop_beforeContentNode,
}: {
  ref?: Ref<HomeGuidanceMultipleTabs>;
  beforeContentNode?:
    | React.ReactNode
    | ((ctx: {
        // absLayout: AbsLayout;
        secondaryIndicatorAbsLayout: AbsLayout;
      }) => React.ReactNode);
}) => {
  const { styles, reanimatedStyles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  const { guidanceVisible } = useGuidanceMultipleTabsVisible();

  const gestureAnimValue = useRef(new RNAnimated.Value(0)).current;
  // const gestureRotateProp = gestureAnimValue.interpolate({
  //   inputRange: [0, 1],
  //   outputRange: ['30deg', '0deg'],
  // });
  // const gestureTranslateXProp = gestureAnimValue.interpolate({
  //   inputRange: [0, 1],
  //   outputRange: [30, 0],
  // });

  const toggleRNGestureAnimation = useCallback(
    (
      play: boolean,
      options?: {
        __resetValueFirst__?: boolean;
        delay?: number;
        onFinished?: () => void;
      },
    ) => {
      const {
        __resetValueFirst__ = false,
        delay = 0,
        onFinished,
      } = options || {};
      if (play) {
        if (__resetValueFirst__) {
          gestureAnimValue.setValue(0);
        }

        const anim = RNAnimated.timing(gestureAnimValue, {
          toValue: 1,
          duration: 500,
          easing: RNEasing.linear,
          useNativeDriver: true,
          delay,
        });
        RNAnimated.loop(RNAnimated.sequence([anim, RNAnimated.delay(300)]), {
          iterations: 2,
          resetBeforeIteration: true,
        }).start(event => {
          if (event.finished) {
            onFinished?.();
            // gestureAnimValue.setValue(0);
          }
        });
      } else {
        gestureAnimValue.resetAnimation();
      }
    },
    [gestureAnimValue],
  );

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        toggleRNGestureAnimation(true);
      },
    }),
    [toggleRNGestureAnimation],
  );

  useAnimatedReaction(
    () => {
      return svSecondaryIndicatorAbsLayout.value;
    },
    (secondaryIndicatorAbsLayout, previousIndicatorWrapperLayout) => {
      if (!secondaryIndicatorAbsLayout) {
        return;
      }

      const pageY = secondaryIndicatorAbsLayout
        ? secondaryIndicatorAbsLayout.pageY
        : 0;

      if (
        (!previousIndicatorWrapperLayout && secondaryIndicatorAbsLayout) ||
        pageY > 50
      ) {
        runOnJS(showAndPlayAnimationOnJs)();
      }
    },
  );

  const secondaryIndicatorAbsLayout = useValueFromSharedValue(
    svSecondaryIndicatorAbsLayout,
  );
  const beforeContentNode = useMemo(() => {
    if (!secondaryIndicatorAbsLayout) {
      return null;
    }

    if (typeof prop_beforeContentNode === 'function') {
      return prop_beforeContentNode({
        secondaryIndicatorAbsLayout,
      });
    }
    // The default highlight is drawn by the mask itself (see below), so this
    // node only keeps the tab-row slot that spaces the Lottie animation.
    return prop_beforeContentNode || <DefaultBeforeNode />;
  }, [prop_beforeContentNode, secondaryIndicatorAbsLayout]);

  const wrapperOpacity = useSharedValue(guidanceVisible ? 1 : 0);
  const animatedStyle = useAnimatedStyle(() => {
    return {
      opacity: wrapperOpacity.value,
    };
  });

  const previousVisible = usePrevious(guidanceVisible);
  const debouncedVisible = useDebouncedValue(guidanceVisible, 100);
  useEffect(() => {
    if (!guidanceVisible) {
      wrapperOpacity.value = withTiming(0, {
        duration: 250,
        easing: Easing.inOut(Easing.quad),
      });
    } else if (!previousVisible && guidanceVisible) {
      wrapperOpacity.value = withTiming(1, {
        duration: 250,
        easing: Easing.inOut(Easing.quad),
      });
    }
  }, [previousVisible, guidanceVisible, wrapperOpacity]);

  const rStyles = {
    content: useAnimatedStyle(reanimatedStyles.content),
  };
  // Plain object (not an inline literal) so the linter does not treat the
  // measured rect as a hard-coded style.
  const highlightRectStyle = useMemo(
    () => ({
      left: secondaryIndicatorAbsLayout?.pageX ?? 0,
      top: secondaryIndicatorAbsLayout?.pageY ?? 0,
      width: secondaryIndicatorAbsLayout?.width ?? 0,
      height: secondaryIndicatorAbsLayout?.height ?? 0,
    }),
    [secondaryIndicatorAbsLayout],
  );

  if (!secondaryIndicatorAbsLayout) {
    return null;
  }
  if (IS_IOS && !debouncedVisible) {
    return null;
  }

  return (
    // <GestureDetector gesture={panRightToLeftGesture} />
    <Animated.View
      pointerEvents={'none'}
      entering={guidanceVisible ? FadeIn.duration(250) : undefined}
      // FadeOut starts at opacity 1 even when this Android mask is hidden.
      // Do not reveal it again when navigation removes the old Home tree.
      exiting={guidanceVisible ? FadeOut.duration(250) : undefined}
      style={[
        styles.container,
        styles.containerMask,
        animatedStyle,
        // !debouncedVisible && { zIndex: -1 },
      ]}>
      <Animated.View style={[rStyles.content]}>
        {beforeContentNode || null}

        <View style={styles.gestureAnimContainer}>
          <LottieView
            ref={animationRef}
            source={AnimSwipeRightToViewAllAssets}
            style={StyleSheet.flatten([
              styles.animationLottie,
              {
                width: getAnimationLayoutDefaultWidth(),
                height: getAnimationLayoutDefaultWidth() / ANIM_W_H_RATIO,
                ...makeDevOnlyStyle({
                  backgroundColor: 'rgba(255, 255, 255, 0.7)',
                }),
              },
            ])}
            onAnimationFinish={() => {
              isomorphicOnCloseAnim();
            }}
            loop={false}
            duration={MS_PLAY_ONCE}
            autoPlay={false}
            // {...(__DEV__ && {
            //   loop: true,
            //   autoPlay: true,
            // })}
          />
          {/* <RNAnimated.View
            style={[
              {
                marginBottom: 4,
                transform: [
                  {
                    translateX: gestureTranslateXProp,
                  },
                ],
              },
            ]}>
            <RcIconMultiTabArrow
              color={colorsTurbo['neutral-InvertHighlight']}
            />
          </RNAnimated.View>
          <RNAnimated.View
            style={{
              transform: [{ rotate: gestureRotateProp }],
            }}>
            <TouchableOpacity
              disabled={!__DEV__}
              activeOpacity={1}
              onPress={evt => {
                evt.stopPropagation();
                toggleRNGestureAnimation(true, {
                  __resetValueFirst__: true,
                  delay: 0,
                });
              }}>
              <RcIconMultiTabGestureCC
                color={colorsTurbo['neutral-InvertHighlight']}
              />
            </TouchableOpacity>
          </RNAnimated.View>
          <Text style={styles.swipeText}>
            {t(
              'page.nextComponent.homeGuidanceMultipleTabs.swipeToViewAllAssets',
            )}
          </Text> */}
        </View>
      </Animated.View>
      {/*
        The highlight must sit exactly on the tab bar's drawn indicator. It is
        anchored to the measured screen rect (the tab bar measures the bar
        itself, not its padded touch area), so no offset has to be re-derived
        here and nothing can drift if the header spacing changes.
      */}
      {!prop_beforeContentNode ? (
        <View
          pointerEvents="none"
          style={[styles.indicatorHighlight, highlightRectStyle]}
        />
      ) : null}
    </Animated.View>
  );
};

const getStyle = createGetStylesTurbo(
  {
    reanimatedStyles: {
      content: ({ colorsTurbo, safeAreaInsets }) => {
        'worklet';

        return {
          position: 'absolute',
          width: '100%',
          paddingTop: 0,
          justifyContent: 'center',
          alignItems: 'center',
          top: safeAreaInsets.value.top + HOME_TOP_HEADER_SIZES.headerHeight,
        };
      },
    },
  },
  ({ colorsTurbo, isLight }) => {
    return {
      container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: IS_IOS ? 1 : 1,
        // ...makeDebugBorder(),
      },
      absEle: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
      },
      containerMask: {
        backgroundColor: isLight ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.6)',
      },
      indicatorHighlight: {
        position: 'absolute',
        borderRadius: 12,
        borderCurve: 'continuous',
        backgroundColor: ThemeColorsTurbo.light['neutral-InvertHighlight'],
      },
      // content: {
      //   position: 'absolute',
      //   width: '100%',
      //   paddingTop: 0,
      //   justifyContent: 'center',
      //   alignItems: 'center',
      //   // ...makeDebugBorder(),
      // },
      gestureAnimContainer: {
        marginTop: 24,
        alignItems: 'center',
        justifyContent: 'center',
      },
      swipeText: {
        color: colorsTurbo['neutral-InvertHighlight'],
        fontFamily: 'SF Pro Rounded',
        fontSize: 16,
        fontStyle: 'normal',
        fontWeight: 700,
        lineHeight: 20,

        marginTop: 16,
      },
      animationLottie: {
        width: '100%',
        height: '100%',
        flex: 1,
      },
    };
  },
);

/**
 * Keeps the tab-row slot so the Lottie animation below stays at the same
 * offset. The highlight itself is drawn by the mask, anchored to the measured
 * indicator rect.
 */
function DefaultBeforeNode() {
  return <View style={defaultBeforeNodeStyles.slot} />;
}

const defaultBeforeNodeStyles = StyleSheet.create({
  slot: {
    height: HOME_TOP_HEADER_SIZES.headerIndicatorHeight,
    width: '100%',
  },
});
