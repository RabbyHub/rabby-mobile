import { createContext } from 'react';

// The editor lives in the scroll view, separate from the fixed sheet action.
export const SlippageEditingContext = createContext<
  ((editing: boolean) => void) | null
>(null);
