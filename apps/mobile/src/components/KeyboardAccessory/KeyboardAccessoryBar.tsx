import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, {
  Defs,
  G,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { KEYBOARD_ACCESSORY_BAR_HEIGHT } from './constants';

/**
 * `nativeID` is iOS only: it must equal the addressed
 * `TextInput.inputAccessoryViewID` and be unique per input.
 */
type KeyboardAccessoryBarProps = {
  nativeID?: string;
  /** Scene-specific content on the left; the Done button stays on the right. */
  leftSlot?: React.ReactNode;
  /** Called after the keyboard is dismissed. */
  onDone?: () => void;
  /** Defaults to `brand-default`; scenes with their own palette override it. */
  doneColor?: string;
  width: number;
  testIDPrefix?: string;
};

const consumeTouch = () => true;
const SHADOW_COLOR = '#494B5B';
const TOP_RADIUS = 14;
const SHADOW_OFFSET_Y = -8;
const SHADOW_BLUR = 12;
const SHADOW_OPACITY = 0.06;
const SHADOW_TOP = SHADOW_BLUR - SHADOW_OFFSET_Y;
const SHADOW_CORNER_RADIUS = TOP_RADIUS + SHADOW_BLUR;

// Gaussian falloff for Figma's blur=12 (sigma=6), sampled from the inside
// of the 14pt corner to its outer blur edge. Radial corner gradients join
// linear edge gradients; no Android elevation or bitmap filter is needed.
const shadowStops = [
  [0, 0.990185],
  [4 / 26, 0.95221],
  [8 / 26, 0.841345],
  [12 / 26, 0.630559],
  [14 / 26, 0.5],
  [18 / 26, 0.252493],
  [22 / 26, 0.091211],
  [1, 0.02275],
].map(([offset, opacity]) => (
  <Stop
    key={offset}
    offset={offset}
    stopColor={SHADOW_COLOR}
    stopOpacity={opacity * SHADOW_OPACITY}
  />
));

const AndroidAccessoryShadow = React.memo(
  ({ width, testID }: { width: number; testID: string }) => (
    <Svg
      pointerEvents="none"
      width={width}
      height={SHADOW_TOP + TOP_RADIUS}
      style={stylesOverlay.androidShadow}
      testID={testID}>
      <Defs>
        <LinearGradient
          id="keyboard-accessory-shadow-top"
          gradientUnits="userSpaceOnUse"
          x1={0}
          y1={SHADOW_CORNER_RADIUS}
          x2={0}
          y2={0}>
          {shadowStops}
        </LinearGradient>
        <RadialGradient
          id="keyboard-accessory-shadow-corner"
          gradientUnits="userSpaceOnUse"
          cx={TOP_RADIUS}
          cy={SHADOW_CORNER_RADIUS}
          r={SHADOW_CORNER_RADIUS}>
          {shadowStops}
        </RadialGradient>
        <LinearGradient
          id="keyboard-accessory-shadow-side"
          gradientUnits="userSpaceOnUse"
          x1={TOP_RADIUS}
          y1={0}
          x2={-SHADOW_BLUR}
          y2={0}>
          {shadowStops}
        </LinearGradient>
      </Defs>
      <Rect
        x={TOP_RADIUS}
        width={Math.max(0, width - TOP_RADIUS * 2)}
        height={SHADOW_TOP + TOP_RADIUS}
        fill="url(#keyboard-accessory-shadow-top)"
      />
      {[false, true].map(right => (
        <G
          key={String(right)}
          transform={right ? `translate(${width} 0) scale(-1 1)` : undefined}>
          <Rect
            width={TOP_RADIUS}
            height={SHADOW_CORNER_RADIUS}
            fill="url(#keyboard-accessory-shadow-corner)"
          />
          <Rect
            y={SHADOW_CORNER_RADIUS}
            width={TOP_RADIUS}
            height={-SHADOW_OFFSET_Y}
            fill="url(#keyboard-accessory-shadow-side)"
          />
        </G>
      ))}
    </Svg>
  ),
);

/**
 * Bar above the keyboard: `leftSlot` on the left, Done on the right.
 *
 * iOS wraps it in `InputAccessoryView` (unique `nativeID` per input); Android
 * returns it bare and the caller positions it.
 */
export const KeyboardAccessoryBar = ({
  nativeID,
  leftSlot,
  onDone,
  doneColor,
  width,
  testIDPrefix = 'keyboard-accessory',
}: KeyboardAccessoryBarProps) => {
  const bar = (
    <AccessoryBarView
      leftSlot={leftSlot}
      onDone={onDone}
      doneColor={doneColor}
      width={width}
      testIDPrefix={testIDPrefix}
    />
  );
  if (Platform.OS !== 'ios') {
    return bar;
  }
  if (!nativeID) {
    return null;
  }
  return <InputAccessoryView nativeID={nativeID}>{bar}</InputAccessoryView>;
};

const AccessoryBarView = ({
  leftSlot,
  onDone,
  doneColor,
  width,
  testIDPrefix = 'keyboard-accessory',
}: Omit<KeyboardAccessoryBarProps, 'nativeID'>) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  // Done always dismisses the keyboard; scenes add their own bookkeeping on top.
  const handleDone = () => {
    onDone?.();
    Keyboard.dismiss();
  };
  return (
    <View style={styles.shadow} testID={`${testIDPrefix}-shadow`}>
      {Platform.OS === 'android' ? (
        <AndroidAccessoryShadow
          width={width}
          testID={`${testIDPrefix}-android-shadow`}
        />
      ) : null}
      <View
        onStartShouldSetResponder={consumeTouch}
        style={styles.bar}
        testID={`${testIDPrefix}-accessory`}>
        {leftSlot ? <View style={styles.left}>{leftSlot}</View> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('global.Done')}
          onPress={handleDone}
          style={styles.done}
          testID={`${testIDPrefix}-done`}>
          <Text
            style={[styles.doneText, doneColor ? { color: doneColor } : null]}>
            {t('global.Done')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const stylesOverlay = StyleSheet.create({
  androidShadow: { position: 'absolute', top: -SHADOW_TOP, left: 0 },
});
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  shadow: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderTopLeftRadius: TOP_RADIUS,
    borderTopRightRadius: TOP_RADIUS,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderCurve: 'continuous',
    overflow: 'visible',
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: SHADOW_COLOR,
          shadowOffset: { width: 0, height: SHADOW_OFFSET_Y },
          shadowRadius: SHADOW_BLUR / 2,
          shadowOpacity: SHADOW_OPACITY,
        }
      : {}),
  },
  bar: {
    backgroundColor: colorsTurbo['neutral-bg-1'],
    height: KEYBOARD_ACCESSORY_BAR_HEIGHT,
    borderTopLeftRadius: TOP_RADIUS,
    borderTopRightRadius: TOP_RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  left: {
    position: 'absolute',
    left: 16,
    right: 80,
    top: 15,
  },
  done: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    paddingLeft: 16,
    paddingRight: 20,
    paddingTop: 14,
  },
  doneText: {
    color: colorsTurbo['brand-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
}));
