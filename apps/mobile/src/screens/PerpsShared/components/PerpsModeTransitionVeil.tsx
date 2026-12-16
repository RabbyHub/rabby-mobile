import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { PERPS_HEADER_HEIGHT } from '../constants';
import type { PerpsModeTransitionValues } from '../perpsModeTransition';

/**
 * Covers the scene below the header while Simple and Pro are exchanged, so the
 * exchange happens out of sight and the new scene fades in. It takes the page
 * background of the mode the switch is at, and keeps touches away from a scene
 * that is about to leave or is not uncovered yet.
 *
 * Driven on the UI thread only: a transition renders nothing here.
 */
export const PerpsModeTransitionVeil: React.FC<PerpsModeTransitionValues> =
  React.memo(({ progress, veil }) => {
    const { isLight, styles } = useTheme2024({ getStyle });
    const { safeHeaderTop } = useSafeSizes();

    const veilStyle = useAnimatedStyle(
      () => ({
        opacity: veil.value,
        pointerEvents: veil.value > 0 ? 'auto' : 'none',
      }),
      [veil],
    );
    const simplePageStyle = useAnimatedStyle(
      () => ({ opacity: 1 - progress.value }),
      [progress],
    );

    return (
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.veil,
          { top: safeHeaderTop + PERPS_HEADER_HEIGHT },
          veilStyle,
        ]}
        testID="perps-mode-transition-veil">
        {/* Only the light theme gives Simple a page colour of its own. */}
        {isLight ? (
          <Animated.View style={[styles.simplePage, simplePageStyle]} />
        ) : null}
      </Animated.View>
    );
  });

PerpsModeTransitionVeil.displayName = 'PerpsModeTransitionVeil';

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  // A page background, so it spans the window like the scene behind it.
  veil: {
    backgroundColor: colors2024['neutral-bg-1'],
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  simplePage: {
    backgroundColor: colors2024['neutral-bg-0'],
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
}));
