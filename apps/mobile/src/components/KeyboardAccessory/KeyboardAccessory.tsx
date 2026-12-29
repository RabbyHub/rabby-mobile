import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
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

/** Legacy Android: adjustPan moves the host relative to the screen. */
export const KeyboardAccessoryOverlay = ({
  keyboardFrame,
}: {
  keyboardFrame: KeyboardMetrics;
}) => {
  const dimensions = useWindowDimensions();
  const overlayRef = useRef<View>(null);
  const [top, setTop] = useState<number | null>(null);

  const measure = useCallback(() => {
    const host = overlayRef.current;
    if (!host) {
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

  useLayoutEffect(measure, [measure]);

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
