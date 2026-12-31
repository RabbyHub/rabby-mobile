import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  StatusBar,
  StyleSheet,
  TextInput as NativeTextInput,
  View,
  type HostInstance,
  type KeyboardMetrics,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  AndroidSoftInputModes,
  KeyboardController,
} from 'react-native-keyboard-controller';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWindowDimensions } from '@/core/dimensions';

import { KeyboardAccessoryOverlay } from './KeyboardAccessory';
import { KeyboardAccessoryBar } from './KeyboardAccessoryBar';
import {
  KEYBOARD_ACCESSORY_BAR_HEIGHT,
  KEYBOARD_ACCESSORY_INPUT_GAP,
} from './constants';
import {
  hasKeyboardAccessory,
  useBlurKeyboardAccessoryOnRouteBlur,
} from './useKeyboardAccessoryInput';

// iOS adjusts native insets. Android 11+ uses measured IME overlap; only
// older Android needs adjustPan and the library's extra scroll correction.
const USE_IME_INSETS = Platform.OS === 'android' && Platform.Version >= 30;
const LEGACY_ANDROID = Platform.OS === 'android' && !USE_IME_INSETS;
const AnimatedScrollView = Animated.createAnimatedComponent(
  KeyboardAwareScrollView,
);

type Props = React.PropsWithChildren<{
  ref?: React.RefObject<KeyboardAwareScrollView | null>;
  sceneActive?: boolean;
  scrollEnabled?: boolean;
  style?: StyleProp<AnimatedStyle<ViewStyle>>;
  contentContainerStyle?: ViewStyle & { paddingBottom?: number };
}>;

export function KeyboardAccessoryScrollView({
  ref,
  sceneActive = true,
  style,
  contentContainerStyle,
  ...props
}: Props) {
  const routeFocused = useBlurKeyboardAccessoryOnRouteBlur();
  const active = routeFocused && sceneActive;
  const enableLegacyScroll = LEGACY_ANDROID && active;
  const localRef = useRef<KeyboardAwareScrollView>(null);
  const scrollViewRef = ref ?? localRef;
  const contentRef = useRef<View>(null);
  const keyboardRef = useRef<View>(null);
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [keyboard, setKeyboard] = useState<{
    frame: KeyboardMetrics;
    input: HostInstance;
  } | null>(null);

  useEffect(() => {
    if (!active) {
      // Pager tabs share a route. Only blur an input inside this tab.
      const input = NativeTextInput.State.currentlyFocusedInput();
      if (input && contentRef.current) {
        input.measureLayout(contentRef.current, () => input.blur());
      }
      setKeyboard(null);
      return;
    }
    if (Platform.OS !== 'android') {
      return;
    }
    if (USE_IME_INSETS) {
      KeyboardController.setInputMode(
        AndroidSoftInputModes.SOFT_INPUT_ADJUST_NOTHING,
      );
    }

    // Each form currently has one editable amount. Switching inputs without
    // reopening the keyboard would need a separate focus-change listener.
    let disposed = false;
    const updateKeyboard = () => {
      const frame = Keyboard.metrics();
      const input = NativeTextInput.State.currentlyFocusedInput();
      if (!frame || frame.height <= 0 || !input || !contentRef.current) {
        setKeyboard(null);
        return;
      }
      // measureLayout only succeeds for native descendants, excluding portals.
      const apply = (inside: boolean) => {
        if (disposed || frame !== Keyboard.metrics()) {
          return;
        }
        const focused = input === NativeTextInput.State.currentlyFocusedInput();
        setKeyboard(inside && focused ? { frame, input } : null);
      };
      input.measureLayout(
        contentRef.current,
        () => apply(true),
        () => apply(false),
      );
    };
    const show = Keyboard.addListener('keyboardDidShow', updateKeyboard);
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboard(null),
    );
    updateKeyboard();
    return () => {
      disposed = true;
      show.remove();
      hide.remove();
      if (USE_IME_INSETS) {
        KeyboardController.setDefaultMode();
      }
    };
  }, [active]);

  // ReactRootView subtracts the system bar from the IME height. Treat the
  // keyboard and optional accessory as one region, as iOS does natively.
  const accessoryHeight =
    keyboard && hasKeyboardAccessory(keyboard.input)
      ? KEYBOARD_ACCESSORY_BAR_HEIGHT
      : 0;
  const keyboardHeight =
    USE_IME_INSETS && keyboard
      ? keyboard.frame.height + bottom + accessoryHeight
      : 0;
  const contentStyle = keyboardHeight
    ? {
        ...contentContainerStyle,
        paddingBottom:
          (contentContainerStyle?.paddingBottom ?? 0) +
          keyboardHeight +
          KEYBOARD_ACCESSORY_INPUT_GAP,
      }
    : contentContainerStyle;
  const legacyExtraHeight = LEGACY_ANDROID
    ? (StatusBar.currentHeight ?? 0) + KEYBOARD_ACCESSORY_INPUT_GAP
    : 0;

  // Wait for the new scroll range. Keep listening through hide so Fabric
  // dispatches another layout when the same keyboard opens again.
  function revealInput() {
    const boundary = keyboardRef.current;
    if (!keyboard || !boundary) {
      return;
    }
    const { input } = keyboard;
    boundary.measureInWindow((_, top) => {
      input.measureInWindow((_x, y, _width, height) => {
        const overlap = y + height + KEYBOARD_ACCESSORY_INPUT_GAP - top;
        if (
          overlap > 0 &&
          keyboardRef.current === boundary &&
          input === NativeTextInput.State.currentlyFocusedInput()
        ) {
          scrollViewRef.current?.scrollForExtraHeightOnAndroid(overlap);
        }
      });
    });
  }

  return (
    <>
      <AnimatedScrollView
        {...props}
        ref={scrollViewRef}
        innerViewRef={contentRef as React.RefObject<View>}
        style={
          keyboard ? StyleSheet.flatten([style, styles.keyboardOpen]) : style
        }
        contentContainerStyle={contentStyle}
        onContentSizeChange={USE_IME_INSETS ? revealInput : undefined}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios' && active}
        enableOnAndroid={LEGACY_ANDROID}
        enableAutomaticScroll={enableLegacyScroll}
        enableResetScrollToCoords={enableLegacyScroll}
        extraScrollHeight={accessoryHeight}
        extraHeight={legacyExtraHeight}
      />
      {keyboardHeight ? (
        <View
          ref={keyboardRef}
          collapsable={false}
          pointerEvents="box-none"
          style={[styles.keyboard, { height: keyboardHeight }]}>
          {accessoryHeight ? (
            <KeyboardAccessoryBar
              width={width}
              onDone={() => keyboard?.input.blur()}
            />
          ) : null}
        </View>
      ) : keyboard && accessoryHeight ? (
        <KeyboardAccessoryOverlay keyboardFrame={keyboard.frame} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  keyboardOpen: { marginBottom: 0 },
  keyboard: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 1 },
});
