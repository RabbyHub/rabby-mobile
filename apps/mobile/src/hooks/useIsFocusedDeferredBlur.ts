import { startTransition, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';

/**
 * How long a screen keeps reporting focus after it blurs. Long enough for the
 * screen that covers it to finish its first renders.
 */
export const DEFERRED_BLUR_DELAY_MS = 500;

/**
 * `useIsFocused` for a screen that stays mounted under the screens it pushes.
 *
 * Focus is reported at once. Blur is reported `DEFERRED_BLUR_DELAY_MS` later,
 * as a transition, so the re-render it causes here does not run ahead of the
 * pushed screen's first render on the JS thread.
 *
 * Use it to gate rendering, subscriptions, and refreshes. Keep `useIsFocused`
 * where something must stop in the same frame as the blur.
 */
export function useIsFocusedDeferredBlur(): boolean {
  const navigation = useNavigation();
  const [isFocused, setIsFocused] = useState(() => navigation.isFocused());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cancelPendingBlur = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const handleFocus = () => {
      cancelPendingBlur();
      setIsFocused(true);
    };
    const handleBlur = () => {
      cancelPendingBlur();
      timer = setTimeout(() => {
        timer = null;
        startTransition(() => setIsFocused(false));
      }, DEFERRED_BLUR_DELAY_MS);
    };

    const unsubscribeFocus = navigation.addListener('focus', handleFocus);
    const unsubscribeBlur = navigation.addListener('blur', handleBlur);

    // Focus may have changed between the render and this effect.
    setIsFocused(navigation.isFocused());

    return () => {
      unsubscribeFocus();
      unsubscribeBlur();
      cancelPendingBlur();
    };
  }, [navigation]);

  return isFocused;
}
