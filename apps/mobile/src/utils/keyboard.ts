import { Keyboard, Platform } from 'react-native';

const KEYBOARD_HIDE_TIMEOUT_MS = 500;
/** iOS reports `keyboardWillHide` before the frame settles. */
const IOS_HIDE_SETTLE_MS = 350;

/**
 * Dismiss the keyboard and wait until it is gone.
 *
 * A bottom sheet presented while another input still owns the keyboard never
 * receives its own keyboard show event, so it stays under that keyboard.
 */
export function dismissKeyboard(): Promise<void> {
  if (!Keyboard.isVisible()) {
    return Promise.resolve();
  }

  return new Promise<void>(resolve => {
    let subscription: { remove(): void } | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;

    const done = () => {
      clearTimeout(settleTimer);
      clearTimeout(timeoutTimer);
      subscription?.remove();
      subscription = null;
      resolve();
    };

    subscription = Keyboard.addListener(
      Platform.OS === 'android' ? 'keyboardDidHide' : 'keyboardWillHide',
      () => {
        if (Platform.OS === 'android') {
          done();
          return;
        }
        settleTimer = setTimeout(done, IOS_HIDE_SETTLE_MS);
      },
    );
    // Never hold the caller forever if the hide event is missed (a rotation can
    // drop it); the caller only needs the keyboard to be on its way out.
    timeoutTimer = setTimeout(done, KEYBOARD_HIDE_TIMEOUT_MS);

    Keyboard.dismiss();
  });
}
