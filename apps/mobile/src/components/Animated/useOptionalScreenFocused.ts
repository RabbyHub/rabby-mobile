import { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';

/**
 * Mirrors ScreenStoreActivityProvider's focus tracking while safely returning
 * `true` when rendered outside a React Navigation screen (e.g. unit tests).
 */
export const useOptionalScreenFocused = () => {
  const navigation = useContext(NavigationContext);
  const [isFocused, setIsFocused] = useState(
    () => navigation?.isFocused?.() ?? true,
  );

  useEffect(() => {
    if (!navigation) {
      setIsFocused(true);
      return;
    }

    setIsFocused(navigation.isFocused?.() ?? true);
    const unsubscribeFocus = navigation.addListener?.('focus', () =>
      setIsFocused(true),
    );
    const unsubscribeBlur = navigation.addListener?.('blur', () =>
      setIsFocused(false),
    );

    return () => {
      unsubscribeFocus?.();
      unsubscribeBlur?.();
    };
  }, [navigation]);

  return isFocused;
};
