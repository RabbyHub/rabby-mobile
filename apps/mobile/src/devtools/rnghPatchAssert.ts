import { Gesture } from 'react-native-gesture-handler';

import { isNonPublicProductionEnv } from '@/constant';

/**
 * Verifies the Yarn patch for `react-native-gesture-handler` is active.
 *
 * The patch keeps per-detector handler tags so a shared Gesture object cannot
 * leak handler tags. On an RNGH upgrade the patched internals (or the marker
 * below) may disappear; fail loudly in non-production builds so the patch is
 * re-adapted instead of silently regressing to the leak.
 */
export function assertRNGHSharedGesturePatch() {
  if (!isNonPublicProductionEnv) {
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const patchedTypes = require('react-native-gesture-handler/src/handlers/gestures/GestureDetector/types');
  if (patchedTypes?.RABBY_RNGH_SHARED_GESTURE_PATCH !== true) {
    throw new Error(
      '[RNGH patch missing] react-native-gesture-handler no longer carries the shared-gesture handler-tag patch. Re-adapt .yarn/patches/react-native-gesture-handler-npm-2.30.0-rabby.patch before running.',
    );
  }
  let proto = Object.getPrototypeOf(Gesture.Native());
  let hasInitialize = false;
  while (proto && proto !== Object.prototype) {
    if (Object.prototype.hasOwnProperty.call(proto, 'initialize')) {
      hasInitialize = true;
      break;
    }
    proto = Object.getPrototypeOf(proto);
  }
  if (!hasInitialize) {
    throw new Error(
      '[RNGH patch missing] BaseGesture.initialize() was not found; the patch contract needs updating.',
    );
  }
}
