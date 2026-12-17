import { RoundedFontStyles } from '@/core/utils/fonts';
import React, { useCallback, useEffect, useMemo } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { BlurView } from '@react-native-community/blur';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Typography';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { MarkdownNative } from '@/components/Markdown/MarkdownNative';
import { parseMarkdown } from '@/components/Markdown/parseMarkdown';
import RcUpgradeClose from '@/assets/icons/upgrade/close.svg';
import RcUpgradeSliderThumbLight from '@/assets/icons/upgrade/slider-thumb-light.svg';
import RcUpgradeSliderThumbDark from '@/assets/icons/upgrade/slider-thumb-dark.svg';
import { useGetBinaryMode } from '@/hooks/theme';
import { MODAL_GATE_IDS, type ModalGateId } from '@/utils/modalGate';

const CARD_WIDTH = 313;
const CARD_HEIGHT = 426;
const CARD_HORIZONTAL_MARGIN = 20;
const CONTENT_HORIZONTAL_PADDING = 23;
const SLIDER_HEIGHT = 56;
const SLIDER_THUMB_SIZE = 48;
const SLIDER_INSET = 4;
const SLIDER_COMPLETE_THRESHOLD = 0.82;
const SLIDER_GRADIENT = ['#4056DD', '#2EECD3'];
const LIGHT_GLASS_COLOR =
  Platform.OS === 'android'
    ? 'rgba(240, 240, 240, 0.6)'
    : 'rgba(255, 255, 255, 0.6)';
const DARK_GLASS_COLOR = 'rgba(56, 59, 65, 0.5)';

function SlideToUpdate({
  onComplete,
  resetKey,
  isDark,
}: {
  onComplete: () => void;
  resetKey: string;
  isDark: boolean;
}) {
  const { t } = useTranslation();
  const translateX = useSharedValue(0);
  const maxTranslateX = useSharedValue(0);
  const completed = useSharedValue(false);

  const resetSlider = useCallback(() => {
    translateX.value = 0;
    completed.value = false;
  }, [completed, translateX]);

  useEffect(() => resetSlider(), [resetKey, resetSlider]);

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const width = event.nativeEvent.layout.width;
      maxTranslateX.value = Math.max(
        0,
        width - SLIDER_THUMB_SIZE - SLIDER_INSET * 2,
      );
    },
    [maxTranslateX],
  );

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate(event => {
          if (completed.value) {
            return;
          }
          translateX.value = Math.max(
            0,
            Math.min(event.translationX, maxTranslateX.value),
          );
        })
        .onEnd(() => {
          if (
            maxTranslateX.value > 0 &&
            translateX.value >= maxTranslateX.value * SLIDER_COMPLETE_THRESHOLD
          ) {
            completed.value = true;
            translateX.value = withTiming(
              maxTranslateX.value,
              { duration: 160 },
              finished => {
                if (finished) {
                  runOnJS(onComplete)();
                }
              },
            );
            return;
          }

          translateX.value = withSpring(0, {
            damping: 18,
            stiffness: 180,
          });
        }),
    [completed, maxTranslateX, onComplete, translateX],
  );

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const progressStyle = useAnimatedStyle(() => ({
    width: translateX.value + SLIDER_THUMB_SIZE,
  }));

  return (
    <View
      style={[styles.sliderTrack, isDark && styles.sliderTrackDark]}
      onLayout={handleLayout}>
      <Text
        style={[styles.sliderLabel, isDark && styles.sliderLabelDark]}
        selectable={false}>
        {t('page.nextComponent.upgradeModal.slideToUpdate')}
      </Text>
      <Animated.View style={[styles.sliderProgressClip, progressStyle]}>
        <LinearGradient
          colors={SLIDER_GRADIENT}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.sliderGradient}
        />
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.sliderThumb, thumbStyle]}>
          {isDark ? (
            <RcUpgradeSliderThumbDark width={48} height={48} />
          ) : (
            <RcUpgradeSliderThumbLight width={48} height={48} />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export function UpgradePromptDialog({
  visible,
  remoteVersion,
  onClose,
  onUpdate,
  modalId = MODAL_GATE_IDS.upgradePrompt,
}: {
  visible: boolean;
  remoteVersion: { version: string; changelog: string };
  onClose: () => void;
  onUpdate: () => void;
  modalId?: ModalGateId;
}) {
  const { t } = useTranslation();
  const isDark = useGetBinaryMode() === 'dark';
  const columnInset = useSystemColumnInset();
  const parsedMarkdown = useMemo(
    () => parseMarkdown(remoteVersion.changelog),
    [remoteVersion.changelog],
  );

  useEffect(() => {
    if (visible && !parsedMarkdown.success) {
      onClose();
    }
  }, [visible, parsedMarkdown.success, onClose]);

  return (
    <TrackedModal
      modalId={modalId}
      visible={visible && parsedMarkdown.success}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <GestureHandlerRootView
        style={[
          styles.overlay,
          // Centre on the content column, not the full window: the foldable
          // system column is not part of the app's layout.
          (columnInset.left > 0 || columnInset.right > 0) && {
            paddingLeft: CARD_HORIZONTAL_MARGIN + columnInset.left,
            paddingRight: CARD_HORIZONTAL_MARGIN + columnInset.right,
          },
        ]}>
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.card, isDark && styles.cardDark]}>
          <BlurView
            blurAmount={12}
            blurType={isDark ? 'dark' : 'light'}
            reducedTransparencyFallbackColor={
              isDark ? DARK_GLASS_COLOR : LIGHT_GLASS_COLOR
            }
            style={StyleSheet.absoluteFill}
          />
          <View
            pointerEvents="none"
            style={[styles.cardFill, isDark && styles.cardFillDark]}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('page.nextComponent.upgradeModal.close')}
            hitSlop={10}
            onPress={onClose}
            style={styles.closeButton}>
            <RcUpgradeClose
              width={13}
              height={13}
              color={isDark ? '#717380' : '#6A7587'}
            />
          </Pressable>

          <Text
            style={[styles.title, isDark && styles.titleDark]}
            selectable={false}>
            {t('page.nextComponent.upgradeModal.title')}
          </Text>

          <View style={styles.changelogContainer}>
            <MarkdownNative
              markdown={remoteVersion.changelog}
              parsedMarkdown={parsedMarkdown}
              style={styles.markdownView}
              textColor={isDark ? '#FFF' : undefined}
              headingColor={isDark ? '#FFF' : undefined}
              fontFamily="SF Pro Rounded"
            />
          </View>

          <View style={styles.sliderContainer}>
            <SlideToUpdate
              onComplete={onUpdate}
              resetKey={`${remoteVersion.version}:${visible}`}
              isDark={isDark}
            />
          </View>

          <Text
            style={[styles.versionText, isDark && styles.versionTextDark]}
            selectable={false}>
            v{remoteVersion.version}
          </Text>
        </View>
      </GestureHandlerRootView>
    </TrackedModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(25, 41, 69, 0.12)',
    paddingHorizontal: CARD_HORIZONTAL_MARGIN,
  },
  card: {
    width: CARD_WIDTH,
    maxWidth: '100%',
    height: CARD_HEIGHT,
    overflow: 'hidden',
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  cardDark: {
    borderColor: '#383B41',
  },
  cardFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: LIGHT_GLASS_COLOR,
  },
  cardFillDark: {
    backgroundColor: DARK_GLASS_COLOR,
  },
  closeButton: {
    position: 'absolute',
    right: 15,
    top: 15,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  title: {
    marginTop: 39,
    marginHorizontal: CONTENT_HORIZONTAL_PADDING,
    height: 45,
    color: '#192945',
    ...RoundedFontStyles.bold,
    fontSize: 36,
    lineHeight: 42,
  },
  titleDark: {
    color: '#FFF',
  },
  changelogContainer: {
    height: 222,
    marginTop: 6,
    marginHorizontal: CONTENT_HORIZONTAL_PADDING,
    overflow: 'hidden',
  },
  markdownView: {
    backgroundColor: 'transparent',
  },
  sliderContainer: {
    position: 'absolute',
    left: 23,
    right: 23,
    bottom: 40,
    height: SLIDER_HEIGHT,
  },
  versionText: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 10,
    color: '#C5C5CF',
    ...RoundedFontStyles.regular,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  versionTextDark: {
    color: '#56575F',
  },
  sliderTrack: {
    width: '100%',
    height: SLIDER_HEIGHT,
    overflow: 'hidden',
    borderRadius: 200,
    borderCurve: 'continuous',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  sliderTrackDark: {
    backgroundColor: '#000000',
  },
  sliderProgressClip: {
    position: 'absolute',
    left: SLIDER_INSET,
    top: SLIDER_INSET,
    height: SLIDER_THUMB_SIZE,
    overflow: 'hidden',
    borderRadius: 200,
    borderCurve: 'continuous',
  },
  sliderGradient: {
    width: '100%',
    height: '100%',
  },
  sliderLabel: {
    paddingLeft: 64,
    color: '#192945',
    ...RoundedFontStyles.bold,
    fontSize: 20,
    lineHeight: 24,
  },
  sliderLabelDark: {
    color: '#FFF',
  },
  sliderThumb: {
    position: 'absolute',
    left: SLIDER_INSET,
    top: SLIDER_INSET,
    width: SLIDER_THUMB_SIZE,
    height: SLIDER_THUMB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: SLIDER_THUMB_SIZE / 2,
    borderCurve: 'continuous',
  },
});
