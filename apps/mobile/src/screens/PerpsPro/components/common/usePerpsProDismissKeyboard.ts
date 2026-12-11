import { useCallback, useEffect, useRef } from 'react';

import { dismissKeyboard } from '@/utils/keyboard';

/**
 * Dismiss the keyboard, then run `action` once it is gone.
 *
 * A bottom sheet presented while another input still owns the keyboard never
 * receives its own keyboard show event, so it would stay under that keyboard.
 * `dismissKeyboard` waits for the hide (with a timeout for a missed event — a
 * rotation can drop `keyboardDidHide`), and the frame keeps the action out of
 * the dismissal's own batch.
 *
 * The wait can outlive the owner, and the actions passed here are not all local
 * state updates (one opens the Swap flow), so every request carries a
 * generation that cleanup and newer requests invalidate.
 */
export const usePerpsProDismissKeyboard = () => {
  const requestRef = useRef(0);

  useEffect(
    () => () => {
      requestRef.current += 1;
    },
    [],
  );

  return useCallback(async (action: () => void) => {
    const request = ++requestRef.current;
    await dismissKeyboard();
    if (request !== requestRef.current) {
      return;
    }
    requestAnimationFrame(() => {
      if (request !== requestRef.current) {
        return;
      }
      action();
    });
  }, []);
};
