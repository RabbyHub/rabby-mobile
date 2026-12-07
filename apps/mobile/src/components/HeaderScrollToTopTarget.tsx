import React, { useCallback, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';

import {
  getHeaderTapPolicy,
  scrollSceneToTop,
  type ScrollToTopScene,
} from '@/constant/scrollToTopPolicy';

const DOUBLE_TAP_WINDOW_MS = 300;

/**
 * The intentional "tap the header to scroll back to top" target.
 *
 * Wrap the header's middle column with this. Behaviour comes from
 * `SCROLL_TO_TOP_POLICY[scene].headerTap`; when the scene has it disabled the
 * children render untouched, so enabling it is the only thing that changes the
 * layout.
 */
export function HeaderScrollToTopTarget({
  scene,
  children,
  style,
}: {
  scene: ScrollToTopScene;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const policy = getHeaderTapPolicy(scene);
  const lastTapRef = useRef(0);

  const trigger = useCallback(() => {
    if (policy.feedback === 'haptic') {
      ReactNativeHapticFeedback.trigger('selection');
    }
    scrollSceneToTop(scene, { animated: policy.animated });
  }, [policy.animated, policy.feedback, scene]);

  const handlePress = useCallback(() => {
    if (policy.taps === 1) {
      trigger();
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current <= DOUBLE_TAP_WINDOW_MS) {
      lastTapRef.current = 0;
      trigger();
      return;
    }
    lastTapRef.current = now;
  }, [policy.taps, trigger]);

  if (!policy.enabled) {
    return <>{children}</>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={handlePress}
      style={[styles.target, style]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
