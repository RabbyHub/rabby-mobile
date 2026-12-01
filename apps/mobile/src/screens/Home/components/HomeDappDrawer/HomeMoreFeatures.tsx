import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeGesture } from 'react-native-gesture-handler';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnUI,
  scrollTo,
  useAnimatedProps,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import RcImgMoreFeaturesEmpty from '@/assets2024/icons/home/more-features-empty.svg';
import RcImgMoreFeaturesEmptyDark from '@/assets2024/icons/home/more-features-empty-dark.svg';
import RcIconDoubleArrowCC from '@/assets2024/icons/common/double-arrow-cc.svg';
import { Text } from '@/components/Typography';
import { ITEM_LAYOUT_PADDING_HORIZONTAL } from '@/constant/home';
import { useWindowDimensions } from '@/core/dimensions';
import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { createGetStyles2024 } from '@/utils/styles';
import {
  useHasMoreHomeFeatures,
  useIsHomeFeatureEditing,
} from '../../hooks/homeFeatureLayout';
import {
  SCROLLABLE_DECELERATION_RATE_MAPPER,
  SCROLLABLE_STATUS,
} from '../../hooks/useHomeDrawerAnimate';
import {
  HOME_FEATURE_AUTO_MOVE_DURATION,
  HOME_FEATURE_EDIT_FOOTER_HEIGHT,
} from '../HomeFeatures/constants';
import { HomeFeatureGrid } from '../HomeFeatures/HomeFeatureGrid';
import { DRAWER_MORE_CONTENT_GAP, DRAWER_TOP_BAR_HEIGHT } from './constants';

type HomeMoreFeaturesProps = {
  drawerScrollableGesture: NativeGesture;
  drawerScrollOffsetY: SharedValue<number>;
  scrollableStatus: SharedValue<SCROLLABLE_STATUS>;
  isActive: boolean;
};

/**
 * First page of the second floor: the feature cards the user keeps off the
 * Home, with a hint back to it while they are edited, or an empty state once
 * every card lives on the Home.
 *
 * It is a scroll view tied to the drawer gesture exactly like the website
 * lists, even though its content rarely scrolls: a page with no vertical
 * scroll view of its own leaves a vertical drag to the pager's recognizer on
 * iOS, and the drawer could then not be pulled down from it.
 *
 * The scroll view starts under the floating title row and indicator, like
 * the Home's own list under its header: cards scrolled up are clipped at
 * that edge instead of showing through the title.
 */
export const HomeMoreFeatures = React.memo(function HomeMoreFeatures({
  drawerScrollableGesture,
  drawerScrollOffsetY,
  scrollableStatus,
  isActive,
}: HomeMoreFeaturesProps) {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const hasFeatures = useHasMoreHomeFeatures();
  const isEditing = useIsHomeFeatureEditing();
  const { height: windowHeight } = useWindowDimensions();
  const { safeHeaderTop } = useSafeSizes();
  // The design centres the empty state on the screen, not on what the title
  // row leaves of this page. The scroll view starts at
  // `safeHeaderTop + DRAWER_TOP_BAR_HEIGHT` on the open second floor.
  const emptyPositionStyle = useMemo(
    () => ({
      top: windowHeight / 2 - safeHeaderTop - DRAWER_TOP_BAR_HEIGHT,
    }),
    [safeHeaderTop, windowHeight],
  );

  // The page empties when its last card is sent to the Home, and the floors
  // then go back to the Home by themselves. The empty state waits for that
  // trip to be over, so it does not flash by on the way out.
  const hadFeaturesRef = useRef(hasFeatures);
  const emptyOpacity = useSharedValue(hasFeatures ? 0 : 1);
  useEffect(() => {
    const hadFeatures = hadFeaturesRef.current;
    hadFeaturesRef.current = hasFeatures;
    if (hasFeatures) {
      emptyOpacity.value = 0;
    } else if (hadFeatures) {
      emptyOpacity.value = withDelay(
        HOME_FEATURE_AUTO_MOVE_DURATION,
        withTiming(1, { duration: 200 }),
      );
    }
  }, [emptyOpacity, hasFeatures]);
  const emptyStyle = useAnimatedStyle(() => ({ opacity: emptyOpacity.value }));

  const scrollableRef = useAnimatedRef<Animated.ScrollView>();
  const localScrollOffsetY = useSharedValue(0);
  const isActiveShared = useSharedValue(isActive);

  useEffect(() => {
    isActiveShared.value = isActive;

    if (isActive) {
      runOnUI(() => {
        'worklet';

        drawerScrollOffsetY.value = localScrollOffsetY.value;
      })();
    }
  }, [drawerScrollOffsetY, isActive, isActiveShared, localScrollOffsetY]);

  const animatedProps = useAnimatedProps(() => ({
    decelerationRate:
      SCROLLABLE_DECELERATION_RATE_MAPPER[scrollableStatus.value],
  }));

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: event => {
      'worklet';

      if (scrollableStatus.value === SCROLLABLE_STATUS.LOCKED) {
        const lockPosition = 0;
        scrollTo(scrollableRef, 0, lockPosition, false);
        localScrollOffsetY.value = lockPosition;
        if (isActiveShared.value) {
          drawerScrollOffsetY.value = lockPosition;
        }
        return;
      }
      localScrollOffsetY.value = event.contentOffset.y;
      if (isActiveShared.value) {
        drawerScrollOffsetY.value = event.contentOffset.y;
      }
    },
  });

  return (
    <View style={styles.page}>
      <GestureDetector gesture={drawerScrollableGesture}>
        <Animated.ScrollView
          ref={scrollableRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.content,
            isEditing && styles.editingContent,
          ]}
          showsVerticalScrollIndicator={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          animatedProps={animatedProps}>
          {hasFeatures ? (
            <>
              <HomeFeatureGrid place="more" />
              {isEditing ? (
                <View style={styles.swipeDownHint}>
                  <RcIconDoubleArrowCC
                    style={styles.swipeDownIcon}
                    color={colors2024['neutral-secondary']}
                  />
                  <Text style={styles.swipeDownHintText}>
                    {t('page.home.moreFeatures.swipeDownEdit')}
                  </Text>
                </View>
              ) : null}
            </>
          ) : (
            <Animated.View
              style={[styles.empty, emptyPositionStyle, emptyStyle]}>
              {/* The same box as the favorites and history empty states, and
                  like them one drawing per theme: the light one has white
                  sheets, which glare on the dark background. */}
              {isLight ? (
                <RcImgMoreFeaturesEmpty width={163} height={126} />
              ) : (
                <RcImgMoreFeaturesEmptyDark width={163} height={126} />
              )}
              <Text style={styles.emptyText}>
                {t('page.home.moreFeatures.empty')}
              </Text>
            </Animated.View>
          )}
        </Animated.ScrollView>
      </GestureDetector>
    </View>
  );
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  page: {
    flex: 1,
    paddingTop: DRAWER_TOP_BAR_HEIGHT,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingTop: DRAWER_MORE_CONTENT_GAP,
    paddingBottom: 24,
    paddingHorizontal: ITEM_LAYOUT_PADDING_HORIZONTAL,
  },
  // Out of the flow, so the group is centred on `emptyPositionStyle.top`
  // whatever paddings the page has.
  empty: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 4,
    transform: [{ translateY: '-50%' }],
  },
  // Room for the edit footer pinned over the bottom of this page.
  editingContent: {
    paddingBottom: HOME_FEATURE_EDIT_FOOTER_HEIGHT,
  },
  emptyText: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
    color: colors2024['neutral-secondary'],
  },
  swipeDownHint: {
    marginTop: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeDownIcon: {
    transform: [{ rotate: '180deg' }],
  },
  swipeDownHintText: {
    marginTop: 4,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
    color: colors2024['neutral-secondary'],
  },
}));
