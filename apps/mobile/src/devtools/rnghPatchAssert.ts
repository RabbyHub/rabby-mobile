import { Gesture } from 'react-native-gesture-handler';

import { toast } from '@/components2024/Toast';
import { isNonPublicProductionEnv } from '@/constant';
import {
  recordSharedGestureResidue,
  type SharedGestureDetails,
} from './gestureResidueStore';

export function reportRNGHSharedGesture(
  message: string,
  details?: SharedGestureDetails,
) {
  recordSharedGestureResidue(message, details);
  console.error(message);
  try {
    toast.show(message);
  } catch {
    // Toast host may not be mounted yet.
  }
}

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

  // Regression-style builds do not throw on a shared Gesture object (the
  // DEBUG build throws inside the patch); surface the message to the tester.
  (globalThis as any).__RABBY_ON_RNGH_SHARED_GESTURE__ =
    reportRNGHSharedGesture;
}
