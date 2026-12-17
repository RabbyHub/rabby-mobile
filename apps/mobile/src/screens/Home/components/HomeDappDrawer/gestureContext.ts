import { createContext } from 'react';
import type { GestureType } from 'react-native-gesture-handler';

/**
 * The Android pager's horizontal Pan, so the RNGH ScrollViews inside it can
 * list it in `simultaneousHandlers`.
 */
export const DrawerPagerGestureContext = createContext<GestureType | null>(
  null,
);

export type DrawerGestureRef = { current: GestureType | null };
