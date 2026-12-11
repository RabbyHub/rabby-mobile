import DialogPoint from '@/assets2024/icons/perps/PerpsProDialogSliderPoint.svg';
import { resolvePerpsProDialogCardBackground } from './perpsProDialogVisual';
import LeverageThumb from '@/assets2024/icons/perps/PerpsProLeverageThumb.svg';
import OrderThumb from '@/assets2024/icons/perps/PerpsProTradeAmountSliderThumb.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { PerpsGestureSlider as Slider } from '@/components/perps/PerpsGestureSlider';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

/**
 * Rail geometry for the neutral (thumbs-artwork) appearance. `left`/`right`
 * are the insets of the thumb rail inside the slider container; the rail is
 * also the touch track of the native slider underneath, so both the artwork
 * and the native thumb centre travel `containerWidth - left - right`.
 */
export const PERPS_PRO_NEUTRAL_RAIL = {
  default: { left: 0, right: 16 },
  leverage: { left: 3, right: 23 },
  order: { left: -2, right: 10 },
} as const;

export const PerpsProSlider: React.FC<{
  disabled?: boolean;
  dimWhenDisabled?: boolean;
  hideMinimumPoint?: boolean;
  maximumValue?: number;
  minimumValue?: number;
  onSlidingComplete?: (value: number) => void;
  onSlidingStart?: (value: number) => void;
  onValueChange?: (value: number) => void;
  pointCount?: number;
  showPoints?: boolean;
  step?: number;
  tone?: 'brand' | 'neutral';
  appearance?: 'default' | 'leverage-dialog' | 'order-dialog';
  value: number;
}> = React.memo(
  ({
    disabled = false,
    dimWhenDisabled = true,
    hideMinimumPoint = false,
    maximumValue = 100,
    minimumValue = 0,
    onSlidingComplete,
    onSlidingStart,
    onValueChange,
    pointCount = 7,
    showPoints = true,
    step = 1,
    tone = 'brand',
    appearance = 'default',
    value,
  }) => {
    const { colorsTurbo, styles, isLight } = useThemeTurbo({ getStyle });
    const isLeverageDialog =
      tone === 'neutral' && appearance === 'leverage-dialog';
    const isOrderDialog = tone === 'neutral' && appearance === 'order-dialog';
    const showDisabledAppearance = disabled && dimWhenDisabled;
    const isThumbArtwork = isLeverageDialog || isOrderDialog;
    // Neutral rails are inset by the thumb artwork so that the artwork's centre
    // travels the same track as the native thumb underneath.
    const neutralRail = isLeverageDialog
      ? PERPS_PRO_NEUTRAL_RAIL.leverage
      : isOrderDialog
      ? PERPS_PRO_NEUTRAL_RAIL.order
      : PERPS_PRO_NEUTRAL_RAIL.default;
    const neutralRailLeft = neutralRail.left;
    const neutralRailRight = neutralRail.right;
    const neutralRange = maximumValue - minimumValue;
    // Raw slider value (not a 0..1 fraction), seeded with the controlled value.
    // Afterwards the gesture owns it on the UI thread, so the artwork never
    // waits for a JS render mid-drag.
    const neutralProgressValue = useSharedValue(
      Number.isFinite(value) ? value : minimumValue,
    );
    const neutralWidthValue = useSharedValue(0);
    const getNeutralFraction = () => {
      'worklet';
      if (!Number.isFinite(neutralRange) || neutralRange <= 0) {
        return 0;
      }
      const raw = (neutralProgressValue.value - minimumValue) / neutralRange;
      return Math.max(0, Math.min(1, Number.isFinite(raw) ? raw : 0));
    };
    const neutralProgressStyle = useAnimatedStyle(() => ({
      width:
        Math.max(
          0,
          neutralWidthValue.value - neutralRailLeft - neutralRailRight,
        ) * getNeutralFraction(),
    }));
    const neutralThumbStyle = useAnimatedStyle(() => ({
      transform: [
        {
          translateX:
            Math.max(
              0,
              neutralWidthValue.value - neutralRailLeft - neutralRailRight,
            ) * getNeutralFraction(),
        },
      ],
    }));
    const points = useMemo(
      () =>
        Array.from({ length: Math.max(2, pointCount) }, (_, index) => index),
      [pointCount],
    );
    const neutralProgress = useMemo(() => {
      const range = maximumValue - minimumValue;
      if (!Number.isFinite(range) || range <= 0) {
        return 0;
      }
      return Math.max(0, Math.min(1, (value - minimumValue) / range));
    }, [maximumValue, minimumValue, value]);

    return (
      <View
        onLayout={event => {
          const { width } = event.nativeEvent.layout;
          neutralWidthValue.value = width;
        }}
        style={[
          styles.container,
          tone === 'neutral' && styles.neutralContainer,
          isLeverageDialog && styles.leverageContainer,
          isOrderDialog && styles.orderContainer,
        ]}>
        <Slider
          allowTouchTrack={!disabled}
          disabled={disabled}
          maximumTrackTintColor={
            tone === 'neutral' ? 'transparent' : colorsTurbo['neutral-line']
          }
          maximumValue={maximumValue}
          minimumTrackTintColor={
            tone === 'neutral'
              ? 'transparent'
              : showDisabledAppearance
              ? colorsTurbo['neutral-secondary']
              : colorsTurbo['brand-default']
          }
          minimumValue={minimumValue}
          onSlidingComplete={onSlidingComplete}
          onSlidingStart={onSlidingStart}
          onValueChange={onValueChange}
          progressValue={tone === 'neutral' ? neutralProgressValue : undefined}
          step={step}
          style={[
            styles.slider,
            tone === 'neutral' && styles.neutralSlider,
            isLeverageDialog && styles.leverageSlider,
            isOrderDialog && styles.orderSlider,
          ]}
          thumbStyle={
            tone === 'neutral'
              ? [
                  styles.invisibleThumb,
                  (isLeverageDialog || isOrderDialog) &&
                    styles.leverageInvisibleThumb,
                ]
              : showDisabledAppearance
              ? styles.disabledThumb
              : styles.thumb
          }
          trackStyle={
            tone === 'neutral' ? styles.neutralInputTrack : styles.track
          }
          value={value}
        />
        {tone === 'neutral' ? (
          <>
            <View
              pointerEvents="none"
              style={[
                styles.neutralTrack,
                isLeverageDialog && styles.leverageTrack,
                isOrderDialog && styles.orderTrack,
                showDisabledAppearance && styles.neutralTrackDisabled,
              ]}
              testID="perps-pro-slider-neutral-track"
            />
            <View
              pointerEvents="none"
              style={[
                styles.neutralTrackProgressStart,
                isLeverageDialog && styles.leverageProgressStart,
                isOrderDialog && styles.orderProgressStart,
                showDisabledAppearance && styles.neutralTrackProgressDisabled,
              ]}
              testID="perps-pro-slider-neutral-track-progress-start"
            />
            <View
              pointerEvents="none"
              style={[
                styles.neutralTrackProgressRail,
                isLeverageDialog && styles.leverageProgressRail,
                isOrderDialog && styles.orderProgressRail,
              ]}
              testID="perps-pro-slider-neutral-track-progress-rail">
              <Animated.View
                style={[
                  styles.neutralTrackProgress,
                  isLeverageDialog && styles.leverageProgress,
                  isOrderDialog && styles.orderProgress,
                  showDisabledAppearance && styles.neutralTrackProgressDisabled,
                  neutralProgressStyle,
                ]}
                testID="perps-pro-slider-neutral-track-progress"
              />
            </View>
            <View
              pointerEvents="none"
              style={[
                styles.neutralThumbRail,
                isLeverageDialog && styles.leverageThumbRail,
                isOrderDialog && styles.orderThumbRail,
              ]}
              testID="perps-pro-slider-neutral-thumb-rail">
              <Animated.View
                style={[
                  styles.neutralThumb,
                  isThumbArtwork && styles.leverageThumb,
                  isOrderDialog && styles.orderThumb,
                  showDisabledAppearance && styles.neutralThumbDisabled,
                  neutralThumbStyle,
                ]}
                testID="perps-pro-slider-neutral-thumb">
                {isOrderDialog ? (
                  <OrderThumb
                    width={12}
                    height={12}
                    fill={resolvePerpsProDialogCardBackground(
                      colorsTurbo,
                      isLight,
                    )}
                    stroke={
                      showDisabledAppearance
                        ? colorsTurbo['neutral-secondary']
                        : colorsTurbo['neutral-title-1']
                    }
                  />
                ) : isLeverageDialog ? (
                  <LeverageThumb
                    width={20}
                    height={20}
                    fill={colorsTurbo['neutral-bg-0']}
                    color={
                      showDisabledAppearance
                        ? colorsTurbo['neutral-secondary']
                        : colorsTurbo['neutral-title-1']
                    }
                  />
                ) : null}
              </Animated.View>
            </View>
          </>
        ) : null}
        {tone !== 'neutral' || showPoints ? (
          <View
            pointerEvents="none"
            testID="perps-pro-slider-points"
            style={[
              styles.points,
              tone === 'neutral' && styles.neutralPoints,
              isOrderDialog && styles.orderPoints,
            ]}>
            {points.map((point, index) =>
              hideMinimumPoint && index === 0 ? null : isOrderDialog ? (
                <View
                  key={point}
                  style={{
                    position: 'absolute',
                    left: `${(index * 100) / (points.length - 1)}%`,
                  }}
                  testID="perps-pro-slider-neutral-point">
                  <DialogPoint
                    width={8}
                    height={8}
                    fill={resolvePerpsProDialogCardBackground(
                      colorsTurbo,
                      isLight,
                    )}
                    color={
                      index / (points.length - 1) <= neutralProgress
                        ? colorsTurbo['neutral-title-1']
                        : colorsTurbo['neutral-line']
                    }
                  />
                </View>
              ) : (
                <View
                  key={point}
                  style={[
                    styles.point,
                    tone === 'neutral' && styles.neutralPoint,
                    tone === 'neutral' &&
                      index / (points.length - 1) <= neutralProgress &&
                      styles.neutralPointActive,
                    tone === 'neutral' && {
                      left: `${(index * 100) / (points.length - 1)}%`,
                      position: 'absolute',
                    },
                  ]}
                  testID={
                    tone === 'neutral'
                      ? 'perps-pro-slider-neutral-point'
                      : undefined
                  }
                />
              ),
            )}
          </View>
        ) : null}
      </View>
    );
  },
);

PerpsProSlider.displayName = 'PerpsProSlider';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    height: 24,
    justifyContent: 'center',
    position: 'relative',
  },
  slider: {
    height: 24,
    zIndex: 2,
  },
  leverageContainer: { height: 48 },
  leverageSlider: { height: 48, marginHorizontal: 3 },
  leverageInvisibleThumb: { height: 20, width: 20 },
  leverageTrack: {
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
    left: 13,
    right: 13,
    top: 22,
  },
  leverageProgressStart: { width: 0 },
  leverageProgressRail: {
    height: 4,
    left: 13,
    right: 13,
    top: 22,
    borderRadius: 2,
    borderCurve: 'continuous',
  },
  leverageProgress: { height: 4, borderRadius: 2, borderCurve: 'continuous' },
  leverageThumbRail: { height: 20, left: 3, right: 23, top: 14 },
  leverageThumb: {
    height: 20,
    width: 20,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  // RNEUI travels containerWidth - thumbWidth. The -6 outer margin with
  // a 20px native thumb makes its center travel 4 .. width-4, exactly the
  // same rail as the five 8px points and the visible 12px thumb
  // (Figma 87936:196187). The 40pt box keeps the touch target.
  orderContainer: { height: 40 },
  orderSlider: { height: 40, marginHorizontal: -6 },
  orderTrack: {
    backgroundColor: colorsTurbo['neutral-bg-5'],
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
    top: 18,
  },
  orderProgressStart: {
    width: 4,
    height: 4,
    top: 18,
    borderRadius: 2,
    borderCurve: 'continuous',
  },
  orderProgressRail: { height: 4, left: 4, right: 4, top: 18 },
  orderProgress: { height: 4, borderRadius: 2, borderCurve: 'continuous' },
  orderThumbRail: { height: 12, left: -2, right: 10, top: 14 },
  orderThumb: { height: 12, width: 12 },
  orderPoints: { top: 16 },
  neutralContainer: {
    height: 32,
  },
  neutralSlider: {
    height: 32,
  },
  track: {
    borderRadius: 1,
    borderCurve: 'continuous',
    height: 1,
  },
  thumb: {
    backgroundColor: colorsTurbo['brand-default'],
    borderColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 7,
    borderCurve: 'continuous',
    borderWidth: 2,
    height: 13,
    width: 13,
  },
  disabledThumb: {
    backgroundColor: colorsTurbo['neutral-secondary'],
    borderColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 7,
    borderCurve: 'continuous',
    borderWidth: 2,
    height: 13,
    width: 13,
  },
  neutralThumb: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderColor: colorsTurbo['neutral-title-1'],
    borderRadius: 8,
    borderCurve: 'continuous',
    borderWidth: 1,
    height: 16,
    position: 'absolute',
    width: 16,
    zIndex: 3,
  },
  neutralThumbRail: {
    height: 16,
    left: 0,
    position: 'absolute',
    right: 16,
    top: 8,
    zIndex: 3,
  },
  neutralThumbDisabled: {
    borderColor: colorsTurbo['neutral-secondary'],
  },
  invisibleThumb: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    height: 16,
    width: 16,
  },
  neutralInputTrack: {
    borderRadius: 1,
    borderCurve: 'continuous',
    height: 2,
  },
  neutralTrack: {
    backgroundColor: colorsTurbo['neutral-line'],
    borderRadius: 1,
    borderCurve: 'continuous',
    height: 2,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 15,
    zIndex: 1,
  },
  neutralTrackDisabled: {
    backgroundColor: colorsTurbo['neutral-secondary'],
  },
  neutralTrackProgress: {
    backgroundColor: colorsTurbo['neutral-title-1'],
    height: 2,
  },
  neutralTrackProgressStart: {
    backgroundColor: colorsTurbo['neutral-title-1'],
    height: 2,
    left: 0,
    position: 'absolute',
    top: 15,
    width: 8,
    zIndex: 1,
  },
  neutralTrackProgressRail: {
    height: 2,
    left: 8,
    overflow: 'hidden',
    position: 'absolute',
    right: 8,
    top: 15,
    zIndex: 1,
  },
  neutralTrackProgressDisabled: {
    backgroundColor: colorsTurbo['neutral-secondary'],
  },
  points: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 1,
  },
  point: {
    backgroundColor: colorsTurbo['neutral-line'],
    borderColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 2,
    borderCurve: 'continuous',
    borderWidth: 1,
    height: 4,
    width: 4,
  },
  neutralPoint: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 4,
    borderCurve: 'continuous',
    height: 8,
    width: 8,
  },
  neutralPointActive: {
    borderColor: colorsTurbo['neutral-title-1'],
  },
  neutralPoints: {
    height: 8,
    left: 0,
    right: 8,
    top: 12,
  },
}));
