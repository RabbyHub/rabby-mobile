import React, { useState } from 'react';

import { useIsBrowserHistoryShown } from '@/hooks/browser/useBrowser';
import { BrowserHistoryPopup } from '@/perfs/loadables/appNavigationGlobals';

/** Loads nothing until the history entry in the browser is used once. */
export function BrowserHistoryLayer() {
  const isShown = useIsBrowserHistoryShown();
  const [isLoaded, setIsLoaded] = useState(isShown);
  if (isShown && !isLoaded) {
    setIsLoaded(true);
  }

  return isLoaded ? <BrowserHistoryPopup /> : null;
}
