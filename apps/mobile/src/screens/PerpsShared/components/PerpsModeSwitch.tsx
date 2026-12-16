import RcModePro from '@/assets2024/icons/perps/PerpsModeProCC.svg';
import { Text } from '@/components/Typography';
import type { PerpsViewMode } from '@/core/services/perpsService';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { colord } from 'colord';
import React, { useMemo, useState } from 'react';
import {
  PixelRatio,
  Pressable,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { usePerpsModeProgress } from '../perpsModeTransition';
import { PERPS_HEADER_CAPSULE_HEIGHT } from './PerpsHeaderCapsule';

export type PerpsModeSwitchProps = {
  activeMode: PerpsViewMode;
  disabled?: boolean;
  onPressInMode?: (viewMode: PerpsViewMode) => void;
  onPressOutMode?: (viewMode: PerpsViewMode) => void;
  onSelectMode: (viewMode: PerpsViewMode) => void;
  showProNewBadge?: boolean;
};

const MODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: PerpsViewMode;
}> = [
  { label: 'Simple', value: 'simple' },
  { label: 'Pro', value: 'pro' },
];

const PADDING = 4;
const PILL_HEIGHT = PERPS_HEADER_CAPSULE_HEIGHT - PADDING * 2;
const PILL_PADDING = 8;
const ICON_SIZE = 24;
const ICON_LABEL_GAP = 4;
const INACTIVE_WIDTH = 46;
const INACTIVE_ICON_INSET = (INACTIVE_WIDTH - ICON_SIZE) / 2;

/**
 * Label widths start from an estimate and are corrected by the first layout.
 * Kept at module scope so the header mounted by the other mode starts exact.
 */
let measuredLabelWidths: Record<PerpsViewMode, number> = {
  simple: 43,
  pro: 22,
};

/** Resting positions of every moving part inside the fixed-width slot. */
const getGeometry = (labelWidths: Record<PerpsViewMode, number>) => {
  const pillBase = PILL_PADDING * 2 + ICON_SIZE + ICON_LABEL_GAP;
  const simplePill = pillBase + labelWidths.simple;
  const proPill = pillBase + labelWidths.pro;
  const slotWidth = PADDING * 2 + simplePill + INACTIVE_WIDTH;
  const trackWidth = PADDING * 2 + proPill + INACTIVE_WIDTH;
  // The slot keeps the wider Simple width; the Pro track is right-aligned.
  const proTrackLeft = slotWidth - trackWidth;
  const proPillLeft = proTrackLeft + PADDING + INACTIVE_WIDTH;

  return {
    slotWidth,
    trackWidth,
    proTrackLeft,
    pillWidth: proPill,
    pillLeft: [PADDING, proPillLeft],
    pillTailLeft: [PADDING + simplePill - proPill, proPillLeft],
    simpleContentLeft: [
      PADDING + PILL_PADDING,
      proTrackLeft + PADDING + INACTIVE_ICON_INSET,
    ],
    proContentLeft: [
      PADDING + simplePill + INACTIVE_ICON_INSET,
      proPillLeft + PILL_PADDING,
    ],
    hitArea: {
      simple: {
        simple: { left: 0, width: PADDING + simplePill },
        pro: { left: PADDING + simplePill, right: 0 },
      },
      pro: {
        simple: {
          left: proTrackLeft,
          width: PADDING + INACTIVE_WIDTH,
        },
        pro: { left: proPillLeft, right: 0 },
      },
    },
  };
};

const PIXEL_RATIO = PixelRatio.get();

const slide = (progress: number, from: number, to: number) => {
  'worklet';
  const value = from + (to - from) * progress;
  return Math.round(value * PIXEL_RATIO) / PIXEL_RATIO;
};

const ModeIcon: React.FC<{
  color: string;
  mode: PerpsViewMode;
  style: StyleProp<TextStyle>;
}> = ({ color, mode, style }) =>
  mode === 'simple' ? (
    <Text style={[style, { color }]}>∞</Text>
  ) : (
    <RcModePro color={color} height={18} width={18} />
  );

/**
 * Segmented Simple/Pro switch (Figma 90701:430161 / 90701:431498): the active
 * option shows icon + label on a pill, the inactive option shows its icon only.
 *
 * Both modes are drawn at once and placed by the route-level progress, using
 * transform and opacity only. The track and the pill change width as the union
 * of two equal capsules sliding over each other.
 */
export const PerpsModeSwitch: React.FC<PerpsModeSwitchProps> = ({
  activeMode,
  disabled = false,
  onPressInMode,
  onPressOutMode,
  onSelectMode,
  showProNewBadge = false,
}) => {
  const { colors2024, styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const progress = usePerpsModeProgress();
  const [labelWidths, setLabelWidths] = useState(measuredLabelWidths);
  const geometry = useMemo(() => getGeometry(labelWidths), [labelWidths]);
  const {
    pillLeft,
    pillTailLeft,
    proContentLeft,
    proTrackLeft,
    simpleContentLeft,
  } = geometry;

  const measureLabel = (mode: PerpsViewMode, event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width <= 0 || Math.abs(measuredLabelWidths[mode] - width) < 0.1) {
      return;
    }
    measuredLabelWidths = { ...measuredLabelWidths, [mode]: width };
    setLabelWidths(measuredLabelWidths);
  };

  const trackHeadStyle = useAnimatedStyle(
    () => ({
      transform: [{ translateX: slide(progress.value, 0, proTrackLeft) }],
    }),
    [progress, proTrackLeft],
  );
  const pillHeadStyle = useAnimatedStyle(
    () => ({
      transform: [
        { translateX: slide(progress.value, pillLeft[0], pillLeft[1]) },
      ],
    }),
    [pillLeft, progress],
  );
  const pillTailStyle = useAnimatedStyle(
    () => ({
      transform: [
        { translateX: slide(progress.value, pillTailLeft[0], pillTailLeft[1]) },
      ],
    }),
    [pillTailLeft, progress],
  );
  const simpleContentStyle = useAnimatedStyle(
    () => ({
      transform: [
        {
          translateX: slide(
            progress.value,
            simpleContentLeft[0],
            simpleContentLeft[1],
          ),
        },
      ],
    }),
    [progress, simpleContentLeft],
  );
  const proContentStyle = useAnimatedStyle(
    () => ({
      transform: [
        {
          translateX: slide(
            progress.value,
            proContentLeft[0],
            proContentLeft[1],
          ),
        },
      ],
    }),
    [proContentLeft, progress],
  );
  const simpleIconStyle = useAnimatedStyle(
    () => ({ opacity: 1 - progress.value }),
    [progress],
  );
  const proIconStyle = useAnimatedStyle(
    () => ({ opacity: progress.value }),
    [progress],
  );
  // Labels take half of the travel each, so they never overlap the icons.
  const simpleLabelStyle = useAnimatedStyle(
    () => ({ opacity: Math.max(0, 1 - progress.value * 2) }),
    [progress],
  );
  const proLabelStyle = useAnimatedStyle(
    () => ({ opacity: Math.max(0, progress.value * 2 - 1) }),
    [progress],
  );
  const badgeStyle = useAnimatedStyle(
    () => ({ opacity: Math.max(0, 1 - progress.value * 4) }),
    [progress],
  );

  const motion = {
    simple: {
      content: simpleContentStyle,
      label: simpleLabelStyle,
      selectedColor: colors2024['perps-accent'],
      selectedIcon: simpleIconStyle,
      unselectedIcon: proIconStyle,
    },
    pro: {
      content: proContentStyle,
      label: proLabelStyle,
      selectedColor: colors2024['neutral-title-1'],
      selectedIcon: proIconStyle,
      unselectedIcon: simpleIconStyle,
    },
  };

  return (
    <View
      style={[styles.container, { width: geometry.slotWidth }]}
      testID="perps-mode-switch">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.layer}>
        {/* Translucent token: fade the merged shape, not each capsule. */}
        <View needsOffscreenAlphaCompositing style={styles.track}>
          <Animated.View
            style={[
              styles.trackCapsule,
              { width: geometry.trackWidth },
              trackHeadStyle,
            ]}
          />
          <View
            style={[
              styles.trackCapsule,
              { left: proTrackLeft, width: geometry.trackWidth },
            ]}
          />
        </View>
        <Animated.View
          style={[styles.pill, { width: geometry.pillWidth }, pillHeadStyle]}
        />
        <Animated.View
          style={[styles.pill, { width: geometry.pillWidth }, pillTailStyle]}
        />
        {MODE_OPTIONS.map(({ label, value }) => (
          <Animated.View
            key={value}
            style={[styles.content, motion[value].content]}>
            <View style={styles.iconSlot}>
              <Animated.View
                style={[styles.icon, motion[value].unselectedIcon]}>
                <ModeIcon
                  color={colors2024['neutral-secondary']}
                  mode={value}
                  style={styles.infinity}
                />
              </Animated.View>
              <Animated.View style={[styles.icon, motion[value].selectedIcon]}>
                <ModeIcon
                  color={motion[value].selectedColor}
                  mode={value}
                  style={styles.infinity}
                />
              </Animated.View>
            </View>
            <Animated.View
              onLayout={event => measureLabel(value, event)}
              style={motion[value].label}
              testID={`perps-mode-${value}-label`}>
              <Text numberOfLines={1} style={styles.label}>
                {label}
              </Text>
            </Animated.View>
          </Animated.View>
        ))}
      </View>
      {MODE_OPTIONS.map(({ label, value }) => {
        const selected = value === activeMode;
        const optionDisabled = disabled || selected;
        return (
          <Pressable
            key={value}
            accessibilityLabel={`${label} mode`}
            accessibilityRole="tab"
            accessibilityState={{ disabled: optionDisabled, selected }}
            disabled={optionDisabled}
            onPress={() => onSelectMode(value)}
            onPressIn={() => onPressInMode?.(value)}
            onPressOut={() => onPressOutMode?.(value)}
            style={[styles.hitArea, geometry.hitArea[activeMode][value]]}
            testID={`perps-mode-${value}`}
          />
        );
      })}
      {showProNewBadge && activeMode !== 'pro' ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.newBadge, badgeStyle]}
          testID="perps-pro-new-badge">
          <Text style={styles.newBadgeText}>
            {t('page.perps.pro.mode.new')}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  container: {
    height: PERPS_HEADER_CAPSULE_HEIGHT,
    position: 'relative',
  },
  layer: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  track: {
    bottom: 0,
    left: 0,
    opacity: colord(colors2024['neutral-bg-5']).alpha(),
    position: 'absolute',
    right: 0,
    top: 0,
  },
  trackCapsule: {
    backgroundColor: colord(colors2024['neutral-bg-5']).alpha(1).toRgbString(),
    borderRadius: PERPS_HEADER_CAPSULE_HEIGHT / 2,
    borderCurve: 'continuous',
    height: PERPS_HEADER_CAPSULE_HEIGHT,
    left: 0,
    position: 'absolute',
    top: 0,
  },
  pill: {
    backgroundColor: colors2024['neutral-bg-1'],
    borderRadius: PILL_HEIGHT / 2,
    borderCurve: 'continuous',
    height: PILL_HEIGHT,
    left: 0,
    position: 'absolute',
    top: PADDING,
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: ICON_LABEL_GAP,
    height: PILL_HEIGHT,
    left: 0,
    position: 'absolute',
    top: PADDING,
  },
  iconSlot: {
    height: ICON_SIZE,
    width: ICON_SIZE,
  },
  icon: {
    alignItems: 'center',
    height: ICON_SIZE,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    top: 0,
    width: ICON_SIZE,
  },
  hitArea: {
    bottom: 0,
    position: 'absolute',
    top: 0,
  },
  infinity: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '400',
    includeFontPadding: false,
    lineHeight: 24,
    textAlign: 'center',
  },
  label: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 16,
  },
  newBadge: {
    backgroundColor: colors2024['red-light-1'],
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    position: 'absolute',
    right: -4,
    top: -6,
  },
  newBadgeText: {
    color: colors2024['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 10,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 16,
  },
}));
