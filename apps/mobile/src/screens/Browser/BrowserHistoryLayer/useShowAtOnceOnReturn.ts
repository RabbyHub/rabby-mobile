import { useCallback, useState } from 'react';

import {
  useBrowserHistoryPages,
  type BrowserHistoryPages,
} from '@/hooks/browser/useBrowser';

/** `animationConfigs` of a sheet that moves without a slide. */
export const AT_ONCE = { duration: 0 };

/**
 * Going back to the browser and its history layer is not opening them: their
 * sheets cover the page below at once instead of sliding up over it one after
 * the other. (gorhom's `animateOnMount={false}` still slides.)
 *
 * Only until the sheet is up, so closing it slides as usual.
 */
export function useShowAtOnceOnReturn() {
  const pages = useBrowserHistoryPages();
  const [shownPages, setShownPages] = useState<BrowserHistoryPages>();

  return {
    animationConfigs: pages === shownPages ? undefined : AT_ONCE,
    onSheetUp: useCallback(() => setShownPages(pages), [pages]),
  };
}
