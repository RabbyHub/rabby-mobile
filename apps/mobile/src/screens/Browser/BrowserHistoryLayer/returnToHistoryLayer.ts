import { RootNames } from '@/constant/layout';
import {
  browserApis,
  getBrowserStateSnapshot,
  getBrowserTabsSnapshot,
  type BrowserHistoryPages,
} from '@/hooks/browser/useBrowser';
import { navigationRef } from '@/utils/navigation';

let stopWaiting: (() => void) | undefined;

/** Key of the root page the browser is shown over. */
export function getCoveredRootPageKey() {
  const state = navigationRef.getRootState();
  return state?.routes[state.index]?.key;
}

/**
 * The layer gave way to a page on the root navigation (send, swap, bridge,
 * receive). Once the user has gone all the way back to `coveredPageKey`, shows
 * the browser and the layer again, on the page they left.
 *
 * Only going back counts: a flow that ends by itself opens a fresh Home above
 * the covered page or resets the navigation, as locking the app does.
 */
export function reopenHistoryLayerOnReturn({
  coveredPageKey,
  pages,
}: {
  coveredPageKey: string | undefined;
  pages: BrowserHistoryPages;
}) {
  stopWaiting?.();

  const { activeTabId } = getBrowserTabsSnapshot();
  if (!coveredPageKey || getCoveredRootPageKey() === coveredPageKey) {
    return;
  }

  const unsubscribe = navigationRef.addListener('state', () => {
    const state = navigationRef.getRootState();
    const coveredIndex =
      state?.routes.findIndex(route => route.key === coveredPageKey) ?? -1;
    const pagesAbove = state?.routes.slice(coveredIndex + 1) ?? [];

    if (
      coveredIndex < 0 ||
      pagesAbove.some(route => route.name === RootNames.StackRoot)
    ) {
      stopWaiting?.();
      return;
    }
    if (pagesAbove.length) {
      return;
    }

    stopWaiting?.();
    // Closing the tab makes another one active, too.
    if (
      getBrowserTabsSnapshot().activeTabId !== activeTabId ||
      getBrowserStateSnapshot().isShowBrowser
    ) {
      return;
    }
    browserApis.setPartialBrowserState({
      isShowBrowser: true,
      isShowSearch: false,
      isShowManage: false,
      isShowHistory: true,
      historyPages: pages,
    });
  });

  stopWaiting = () => {
    unsubscribe();
    stopWaiting = undefined;
  };
}
