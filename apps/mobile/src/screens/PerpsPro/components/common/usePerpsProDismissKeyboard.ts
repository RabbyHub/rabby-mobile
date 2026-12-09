import { useCallback } from 'react';

import { dismissKeyboard } from '@/utils/keyboard';

/**
 * Dismiss the keyboard, then run `action` once it is gone.
 *
 * A bottom sheet presented while another input still owns the keyboard never
 * receives its own keyboard show event, so it would stay under that keyboard.
 * `dismissKeyboard` waits for the hide (with a timeout for a missed event — a
 * rotation can drop `keyboardDidHide`), and the frame keeps the action out of
 * the dismissal's own batch.
 */
export const usePerpsProDismissKeyboard = () => {
  return useCallback(async (action: () => void) => {
    await dismissKeyboard();
    requestAnimationFrame(action);
  }, []);
};
