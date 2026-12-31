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
 * Only until the sheet is up. Closing it, which forgets the pages, and opening
 * it again later slide as usual.
 */
export function useShowAtOnceOnReturn() {
  const pages = useBrowserHistoryPages();
  const [shownPages, setShownPages] = useState<BrowserHistoryPages>();

  return {
    animationConfigs: pages && pages !== shownPages ? AT_ONCE : undefined,
    onSheetUp: useCallback(() => setShownPages(pages), [pages]),
  };
}
