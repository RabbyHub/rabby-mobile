import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colord } from 'colord';
import { useTranslation } from 'react-i18next';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Extrapolate,
  interpolate,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import RcIconEditDoneCC from '@/assets2024/icons/home/IconEditDoneCC.svg';
import { Text } from '@/components/Typography';
import { getBottomButtonBottomOffset } from '@/constant/layout';
import { useHomeTabIndex } from '@/hooks/navigation';
import { useStyleSafeAreaInsets, useThemeTurbo } from '@/hooks/theme';
import { triggerImpact } from '@/utils/common';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  homeFeatureLayoutApi,
  useHasHomeFeatures,
  useHasMoreHomeFeatures,
  useIsHomeFeatureEditing,
} from '../../hooks/homeFeatureLayout';
import { homeDrawerAnimateMutable } from '../../hooks/useHomeDrawerAnimate';
import {
  getHomeFeatureEditFloorSwitch,
  type HomeFeatureEditState,
} from '../../utils/homeFeatureLayout';
import {
  HOME_FEATURE_AUTO_MOVE_DURATION,
  getHomeFeatureEditFooterHeight,
} from './constants';

/** Stands in for the "Card" chip inside the translated hint sentence. */
const CARD_SLOT = '￼';
/** The gradient starts fading this far above the footer's own box. */
const GRADIENT_OVERHANG = 25;
/**
 * From the top of the gradient: clear down to the first, solid from the
 * second, as in the design (on a 147pt footer, 2% and 29% of the gradient).
 * In points rather than shares, so a taller footer (Android adds its bottom
 * inset) turns solid at the same place, over the swipe hint resting under
 * it (`HOME_FEATURE_EDIT_HINT_UNDER_FOOTER`).
 */
const GRADIENT_CLEAR_TO = 3.5;
const GRADIENT_SOLID_FROM = 50;
/** The floors going back to the Home by themselves. */
const AUTO_SWITCH_TIMING = { duration: HOME_FEATURE_AUTO_MOVE_DURATION };

const { pullPercent, translateY, secondFloorAutoOpen } =
  homeDrawerAnimateMutable;

/** The words of one side of the sentence, in order. */
function toWords(part: string) {
  return part.split(/\s+/).filter(Boolean);
}

function HintLine({
  text,
  style,
}: {
  /** The sentence with `CARD_SLOT` where the "Card" chip belongs. */
  text: string;
  style: React.ComponentProps<typeof Animated.View>['style'];
}) {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const [before = '', after = ''] = text.split(CARD_SLOT);
  const card = t('page.home.featureEdit.card');

  // Word by word, with the chip as one more word: a translation that does
  // not fit on one line wraps between words, and each line is centred. A
  // view inside a text is placed differently on the two platforms (off by a
  // few points on Android), so the chip is not put inside a text.
  return (
    <Animated.View
      style={[styles.hintLine, style]}
      // Read as one sentence, not word by word.
      accessible
      accessibilityLabel={[...toWords(before), card, ...toWords(after)].join(
        ' ',
      )}>
      {toWords(before).map((word, index) => (
        <Text key={`before-${index}`} style={styles.hintText}>
          {word}
        </Text>
      ))}
      {/* The dashed outline the cards wear while they are edited. */}
      <View style={styles.cardChip}>
        <Text style={styles.hintText}>{card}</Text>
      </View>
      {toWords(after).map((word, index) => (
        <Text key={`after-${index}`} style={styles.hintText}>
          {word}
        </Text>
      ))}
    </Animated.View>
  );
}

function HomeFeatureEditFooterContent({
  editing,
  onHidden,
}: {
  editing: boolean;
  onHidden: () => void;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { safeAreaInsets } = useStyleSafeAreaInsets();
  const { t } = useTranslation();
  const { tabIndex } = useHomeTabIndex();
  const visible = useSharedValue(0);

  useEffect(() => {
    visible.value = withTiming(editing ? 1 : 0, { duration: 200 }, finished => {
      if (finished && !editing) {
        runOnJS(onHidden)();
      }
    });
  }, [editing, onHidden, visible]);

  // Editing is about the two floors of the overview only: leaving them by
  // any route ends it instead of leaving a mode on that nothing shows. Only
  // the check button keeps the session's moves, so these ways out drop them.
  useEffect(() => {
    if (tabIndex !== 0) {
      homeFeatureLayoutApi.cancelEditing();
    }
  }, [tabIndex]);

  useFocusEffect(
    useCallback(() => {
      return () => {
        homeFeatureLayoutApi.cancelEditing();
      };
    }, []),
  );

  useEffect(() => {
    if (!editing) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        homeFeatureLayoutApi.cancelEditing();
        return true;
      },
    );
    return () => subscription.remove();
  }, [editing]);

  // Editing goes on where there is a card to edit, and the floors follow it
  // there by themselves (`getHomeFeatureEditFloorSwitch`).
  const hasHomeCards = useHasHomeFeatures();
  const hasMoreCards = useHasMoreHomeFeatures();
  const editStateRef = useRef<HomeFeatureEditState>({
    editing: false,
    hasHomeCards,
    hasMoreCards,
  });
  useEffect(() => {
    const prev = editStateRef.current;
    const next = { editing, hasHomeCards, hasMoreCards };
    editStateRef.current = next;

    const floor = getHomeFeatureEditFloorSwitch(prev, next);
    if (floor === 'home') {
      // The Home is already held at its end under the second floor. Editing
      // started on the Home asks for nothing new: the Home is in place.
      runOnUI(() => {
        'worklet';
        if (translateY.value !== 0) {
          translateY.value = withTiming(0, AUTO_SWITCH_TIMING);
        }
      })();
      return;
    }
    if (floor === 'more') {
      // The two floors only line up with the Home at its end, so the Home
      // goes there and the second floor comes up from there: one move, made
      // by whoever owns the Home's list. Leaving edit mode before the floors
      // have moved calls it off. Editing started on the second floor asks
      // for nothing new: the floor is already up.
      secondFloorAutoOpen.value = true;
    }
  }, [editing, hasHomeCards, hasMoreCards]);

  const handleDone = useCallback(() => {
    triggerImpact();
    homeFeatureLayoutApi.confirmEditing();
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: visible.value,
    transform: [{ translateY: (1 - visible.value) * 24 }],
  }));
  // The hint follows the floor on screen: it turns while the drawer travels.
  const homeHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      pullPercent.value,
      [-60, -40],
      [0, 1],
      Extrapolate.CLAMP,
    ),
  }));
  const moreHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      pullPercent.value,
      [-60, -40],
      [1, 0],
      Extrapolate.CLAMP,
    ),
  }));

  const gradientColors = useMemo(() => {
    const solid = colorsTurbo['neutral-bg-1'];
    return [colord(solid).alpha(0).toRgbString(), solid];
  }, [colorsTurbo]);
  const gradientLocations = useMemo(() => {
    const gradientHeight =
      getHomeFeatureEditFooterHeight(safeAreaInsets.bottom) + GRADIENT_OVERHANG;
    return [
      GRADIENT_CLEAR_TO / gradientHeight,
      GRADIENT_SOLID_FROM / gradientHeight,
    ];
  }, [safeAreaInsets.bottom]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.container, containerStyle]}>
      <LinearGradient
        pointerEvents="none"
        colors={gradientColors}
        locations={gradientLocations}
        style={styles.gradient}
      />
      <View pointerEvents="none" style={styles.hintBox}>
        <HintLine
          text={t('page.home.featureEdit.removeHint', { card: CARD_SLOT })}
          style={homeHintStyle}
        />
        <HintLine
          text={t('page.home.featureEdit.addHint', { card: CARD_SLOT })}
          style={[styles.hintLineOverlay, moreHintStyle]}
        />
      </View>
      <TouchableOpacity
        testID="home-feature-edit-done"
        accessibilityRole="button"
        accessibilityLabel={t('global.Done')}
        activeOpacity={0.8}
        disabled={!editing}
        style={styles.doneButton}
        onPress={handleDone}>
        <RcIconEditDoneCC
          width={24}
          height={24}
          color={colorsTurbo['neutral-InvertHighlight']}
        />
      </TouchableOpacity>
    </Animated.View>
  );
}

/**
 * The bar pinned to the bottom of both floors while the feature cards are
 * being edited. Nothing is mounted outside edit mode.
 */
export function HomeFeatureEditFooter() {
  const editing = useIsHomeFeatureEditing();
  const [mounted, setMounted] = useState(editing);
  // Mount with the edit state, unmount only after the exit fade has run.
  if (editing && !mounted) {
    setMounted(true);
  }
  const handleHidden = useCallback(() => {
    setMounted(false);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <HomeFeatureEditFooterContent editing={editing} onHidden={handleHidden} />
  );
}

/** Between two words of the hint. */
const WORD_GAP = 5;
/** The hint's line: the chip, 20 of text with 2 of padding and 1 of border. */
const HINT_ROW_HEIGHT = 26;

const getStyle = createGetStylesTurbo(({ colorsTurbo, safeAreaInsets }) => {
  const bottomOffset = getBottomButtonBottomOffset(safeAreaInsets.bottom);

  return {
    container: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      minHeight: getHomeFeatureEditFooterHeight(safeAreaInsets.bottom),
      paddingTop: 29,
      paddingBottom: bottomOffset,
      paddingHorizontal: 16,
      alignItems: 'center',
      zIndex: 20,
    },
    gradient: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      top: -GRADIENT_OVERHANG,
    },
    hintBox: {
      minHeight: HINT_ROW_HEIGHT,
      alignSelf: 'stretch',
      justifyContent: 'center',
    },
    hintLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      columnGap: WORD_GAP,
    },
    hintLineOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    hintText: {
      flexShrink: 1,
      fontFamily: 'SF Pro Rounded',
      fontWeight: '500',
      fontSize: 16,
      lineHeight: 20,
      textAlign: 'center',
      color: colorsTurbo['brand-default-light'],
    },
    // 8 from the words on either side, as in the design.
    cardChip: {
      marginHorizontal: 8 - WORD_GAP,
      paddingHorizontal: 4,
      paddingVertical: 2,
      borderRadius: 6,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colorsTurbo['brand-default-light'],
      backgroundColor: colorsTurbo['neutral-bg-1'],
    },
    // The chip row is 6 taller than a line of text, so the button sits 6
    // closer: it stays where the design puts it.
    doneButton: {
      marginTop: 14 - (HINT_ROW_HEIGHT - 20),
      width: 48,
      height: 48,
      borderRadius: 12,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colorsTurbo['brand-default'],
      shadowColor: 'rgb(112, 132, 255)',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
    },
  };
});
