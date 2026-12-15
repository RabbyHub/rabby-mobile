import { refreshPerpPermissionIfRestricted } from '@/hooks/perps/usePerpsStore';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { AppState } from 'react-native';

/**
 * While a Perps screen is focused, re-check a restricted (or unknown) region
 * permission on focus and whenever the app returns to the foreground.
 */
export const usePerpsPermissionRefresh = () => {
  useFocusEffect(
    useCallback(() => {
      refreshPerpPermissionIfRestricted();
      const subscription = AppState.addEventListener('change', status => {
        if (status === 'active') {
          refreshPerpPermissionIfRestricted();
        }
      });
      return () => subscription.remove();
    }, []),
  );
};
