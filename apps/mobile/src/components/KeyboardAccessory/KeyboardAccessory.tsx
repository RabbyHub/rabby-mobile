import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
  type KeyboardMetrics,
} from 'react-native';

import { KeyboardAccessoryBar } from './KeyboardAccessoryBar';
import { KEYBOARD_ACCESSORY_BAR_HEIGHT } from './constants';
import { blurKeyboardAccessoryInputs } from './useKeyboardAccessoryInput';

/** Android-only keyboard frame; iOS gets it from the keyboard itself. */
const useAndroidKeyboardFrame = (): KeyboardMetrics | null => {
  const [frame, setFrame] = useState<KeyboardMetrics | null>(() => {
    if (Platform.OS !== 'android') {
      return null;
    }
    const metrics = Keyboard.metrics();
    return metrics && metrics.height > 0 ? metrics : null;
  });

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    const show = (event: { endCoordinates: KeyboardMetrics }) =>
      setFrame(event.endCoordinates.height > 0 ? event.endCoordinates : null);
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardDidHide', () => setFrame(null)),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, []);

  return frame;
};

/** iOS host: must render right after its input, because Fabric resolves the
 * pairing once, when the host enters the window. */
export const KeyboardAccessoryHost = ({
  nativeID,
  onDone,
}: {
  nativeID?: string;
  onDone?: () => void;
}) => {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'ios' || !nativeID) {
    return null;
  }
  // `KeyboardAccessoryBar` owns the `InputAccessoryView` wrapper; nesting another
  // one here would leave it without children and hide the bar.
  return (
    <KeyboardAccessoryBar nativeID={nativeID} onDone={onDone} width={width} />
  );
};

/** Android host: render below the scroll view so it paints on top, and reserve
 * `useKeyboardAccessoryInset` on the page so the bar does not cover content. */
export const KeyboardAccessoryOverlay = () => {
  const dimensions = useWindowDimensions();
  const keyboardFrame = useAndroidKeyboardFrame();
  const overlayRef = useRef<View>(null);
  const [top, setTop] = useState<number | null>(null);

  const measure = useCallback(() => {
    const host = overlayRef.current;
    if (!host || !keyboardFrame) {
      return;
    }
    host.measureInWindow((_x, y) => {
      // `endCoordinates` are screen coordinates while `measureInWindow` returns
      // window coordinates, so convert the host origin before subtracting.
      const hostScreenY = y + (StatusBar.currentHeight ?? 0);
      setTop(
        Math.max(
          0,
          keyboardFrame.screenY - hostScreenY - KEYBOARD_ACCESSORY_BAR_HEIGHT,
        ),
      );
    });
  }, [keyboardFrame]);

  useLayoutEffect(() => {
    if (!keyboardFrame) {
      setTop(null);
      return;
    }
    measure();
  }, [keyboardFrame, measure]);

  if (Platform.OS !== 'android' || !keyboardFrame) {
    return null;
  }

  return (
    <View
      ref={overlayRef}
      onLayout={measure}
      pointerEvents="box-none"
      style={stylesOverlay.overlay}>
      <View
        style={[
          stylesOverlay.position,
          top == null ? stylesOverlay.hidden : { top },
        ]}>
        <KeyboardAccessoryBar
          onDone={blurKeyboardAccessoryInputs}
          width={dimensions.width}
        />
      </View>
    </View>
  );
};

const stylesOverlay = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 1 },
  hidden: { opacity: 0, top: 0 },
  position: { position: 'absolute', left: 0, right: 0 },
});

/** Extra inset the page must reserve on Android, where the bar floats above the
 * keyboard without shrinking its metrics. iOS already includes it. */
export const useKeyboardAccessoryInset = () => {
  const keyboardFrame = useAndroidKeyboardFrame();
  return Platform.OS === 'android' && keyboardFrame
    ? KEYBOARD_ACCESSORY_BAR_HEIGHT
    : 0;
};
