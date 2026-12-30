import { useMemo } from 'react';
import { shallow } from 'zustand/shallow';
import { AppState, Platform } from 'react-native';
import type { InitialState } from '@react-navigation/native';
import { last, omit, sortBy } from 'lodash';
import { v4 as uuid } from 'uuid';
import type { ContentMode } from 'react-native-webview/lib/WebViewTypes';

import { isOrHasWithAllowedProtocol } from '@/constant/dappView';
import {
  browserServiceApi,
  removeBrowserScreenshot,
} from '@/core/serviceApi/browser';
import {
  dappServiceApi,
  getDappSnapshot,
  isDappServiceReady,
} from '@/core/serviceApi/dapp';
import type { BrowserService, Tab } from '@/core/services/browserService';
import type { DappService } from '@/core/services/dappService';
import { isGoogle } from '@/utils/browser';
import {
  EVENT_SHOW_BROWSER,
  EVENT_SHOW_BROWSER_DAPP_INFO,
  EVENT_SHOW_BROWSER_MANAGE,
  eventBus,
} from '@/utils/events';
import {
  canoicalizeDappUrl,
  safeGetOrigin,
} from '@rabby-wallet/base-utils/dist/isomorphic/url';

import { zCreate } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import { runStartupTask } from '@/core/utils/startupScheduler';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { perfEvents } from '@/core/utils/perf';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

type TabsState = {
  tabs: Tab[];
  activeTabId: string;
};

const tabsStore = zCreate<TabsState>(() => ({
  tabs: [],
  activeTabId: '',
}));

let tabsStoreRevision = 0;

function applyTabsStore(valOrFunc: UpdaterOrPartials<TabsState>) {
  tabsStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
      strict: false,
    });
    return newVal;
  });
}

function setTabsStore(valOrFunc: UpdaterOrPartials<TabsState>) {
  ++tabsStoreRevision;
  applyTabsStore(valOrFunc);
}

export function resetTabsStore() {
  setTabsStore({
    tabs: [],
    activeTabId: '',
  });
}

export async function hydrateBrowserTabs(
  loadTabs: () => Promise<TabsState> = () => browserServiceApi.getBrowserTabs(),
  mergeTabs: (current: TabsState, loaded: TabsState) => TabsState = (
    _current,
    loaded,
  ) => loaded,
) {
  const hydrationRevision = tabsStoreRevision;
  const tabs = await loadTabs();
  if (hydrationRevision === tabsStoreRevision) {
    applyTabsStore(current => mergeTabs(current, tabs));
  }
  return tabs;
}

function normalizePersistedBrowserTabs(
  tabsState: TabsState,
  dappService: DappService,
): TabsState {
  return {
    ...tabsState,
    tabs: tabsState.tabs.map(tab => {
      if (tab.isDapp) {
        return tab;
      }

      const isDapp = !!dappService.getDapp(
        safeGetOrigin(tab.url || tab.initialUrl),
      )?.isDapp;
      return isDapp ? { ...tab, isDapp } : tab;
    }),
  };
}

export function prepareBrowserTabsFromServices(
  browserService: BrowserService,
  dappService: DappService,
) {
  const loaded = normalizePersistedBrowserTabs(
    browserService.getBrowserTabs(),
    dappService,
  );
  const current = tabsStore.getState();

  if (!current.tabs.length && !current.activeTabId) {
    applyTabsStore(loaded);
    return;
  }

  const currentById = new Map(current.tabs.map(tab => [tab.id, tab]));
  const loadedIds = new Set(loaded.tabs.map(tab => tab.id));
  applyTabsStore({
    tabs: [
      ...loaded.tabs.map(tab => currentById.get(tab.id) || tab),
      ...current.tabs.filter(tab => !loadedIds.has(tab.id)),
    ],
    activeTabId: current.activeTabId || loaded.activeTabId,
  });
}

const browserExtraStore = zCreate<{
  visible: boolean;
  isShowManagePopup: boolean;
}>(() => ({
  visible: false,
  isShowManagePopup: false,
}));

function setVisible(val: boolean) {
  browserExtraStore.setState(prev => ({
    ...prev,
    visible: val,
  }));
}

function setIsShowManagePopup(val: boolean) {
  browserExtraStore.setState(prev => ({
    ...prev,
    isShowManagePopup: val,
  }));
}

/** The pages the history layer was showing, and the wallet they belong to. */
export type BrowserHistoryPages = {
  accountKey: string;
  state: InitialState;
};

type BrowserStateType = {
  isShowBrowser: boolean;
  isShowSearch: boolean;
  isShowManage: boolean;
  isShowFavorite: boolean;
  searchText: string;
  searchTabId: string;
  trigger: string;
  isEditingFavorite?: boolean;
  isShowDappInfo?: boolean;
  dappInfoUrl?: string;
  /** Transaction history layer above the dapp page. */
  isShowHistory?: boolean;
  /** Set while the layer is shown on pages it was left on, not on its list. */
  historyPages?: BrowserHistoryPages;
};

const browserStateStore = zCreate<BrowserStateType>(() => ({
  isShowBrowser: false,
  isShowSearch: false,
  isShowManage: false,
  isShowFavorite: false,
  isShowDappInfo: false,
  dappInfoUrl: '',
  searchText: '',
  searchTabId: '',
  trigger: '',
  isEditingFavorite: false,
  isShowHistory: false,
}));

export function canBrowserTabOpenExternalUrl(tabId?: string): boolean {
  if (!tabId || AppState.currentState !== 'active') return false;

  // Read current snapshots: frozen WebViews can retain callbacks from when
  // their tab was visible, including pending native dialogs and URL queries.
  const browserState = browserStateStore.getState();
  if (
    !browserState.isShowBrowser ||
    browserState.isShowSearch ||
    browserState.isShowManage ||
    browserState.isShowFavorite ||
    browserState.isShowDappInfo ||
    browserState.isShowHistory
  ) {
    return false;
  }

  const { activeTabId, tabs } = tabsStore.getState();
  return activeTabId === tabId && tabs.some(tab => tab.id === tabId);
}

export function setBrowserState(
  valOrFunc: UpdaterOrPartials<BrowserStateType>,
) {
  browserStateStore.setState(prev => {
    const { newVal, changed } = resolveValFromUpdater(prev, valOrFunc, {
      strict: true,
    });
    if (!changed) return prev;

    // The history layer belongs to the dapp page below it: whatever hides or
    // replaces that page (close, search, tab manager, lock) takes it along.
    // `newVal` holds only the changed fields when an object was passed.
    const next = { ...prev, ...newVal };
    const canShowHistory =
      next.isShowBrowser && !next.isShowSearch && !next.isShowManage;
    if (next.isShowHistory && canShowHistory) {
      return next;
    }
    return next.isShowHistory || next.historyPages
      ? { ...next, isShowHistory: false, historyPages: undefined }
      : next;
  });
}

export function useIsBrowserHistoryShown() {
  return browserStateStore(s => !!s.isShowHistory);
}

export function useBrowserHistoryPages() {
  return browserStateStore(s => s.historyPages);
}

export function getBrowserStateSnapshot() {
  return browserStateStore.getState();
}

type BrowserActiveTabStateType = {
  url: string;
  contentMode?: ContentMode;
  isConnected?: boolean;
  isBookmark?: boolean;
  isDapp?: boolean;
};

const browserActiveTabStateStore = zCreate<BrowserActiveTabStateType>(() => ({
  url: '',
  contentMode: undefined,
}));
// const browserActiveTabStateAtom = atom<{
//   url: string;
//   contentMode?: ContentMode;
//   isConnected?: boolean;
//   isBookmark?: boolean;
//   isDapp?: boolean;
// }>({
//   url: '',
//   contentMode: undefined,
// });
function setBrowserActiveTabState(
  valOrFunc: UpdaterOrPartials<BrowserActiveTabStateType>,
) {
  browserActiveTabStateStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev, valOrFunc);
    return newVal;
  });
}

const MAX_ACTIVE_TABS_COUNT = Platform.OS === 'android' ? 4 : 4;

function getDisplayedTabs(tabs?: Tab[]) {
  tabs = tabs || tabsStore.getState().tabs;

  const displayedTabs = tabs.filter(item => item.isDapp);

  return displayedTabs;
}

// Unlike the browser UI, the Ongoing page needs no sheet or search state.
export function useOngoingBrowserTabs() {
  const displayedTabs = useActivityStore(
    tabsStore,
    state => getDisplayedTabs(state.tabs),
    shallow,
    { storeLabel: 'home-ongoing-tabs' },
  );
  return { displayedTabs };
}

function useDisplayedTabs() {
  const tabs = tabsStore(s => s.tabs);
  const displayedTabs = useMemo(() => getDisplayedTabs(tabs), [tabs]);

  return { displayedTabs };
}

const selectDisplayedTabsCount = (state: TabsState) =>
  getDisplayedTabs(state.tabs).length;

/** How many tabs the tab manager lists. Re-renders only when that count changes. */
export function useDisplayedTabsCount() {
  return useActivityStore(tabsStore, selectDisplayedTabsCount, Object.is, {
    storeLabel: 'home-dapp-drawer-tabs-count',
  });
}

export const useBrowserActiveTabState = () => {
  return [
    browserActiveTabStateStore(s => s),
    setBrowserActiveTabState,
  ] as const;
};

export function getBrowserTabsSnapshot() {
  return tabsStore.getState();
}

export const browserApis = {
  setPartialBrowserState: (payload: Partial<BrowserStateType>) => {
    return setBrowserState(prev => ({
      ...prev,
      ...payload,
    }));
  },

  getBrowserTabs: () => {
    void hydrateBrowserTabs().catch(console.error);
  },

  updateBrowserTabs: (payload: Partial<TabsState>) => {
    setTabsStore(prev => ({
      ...prev,
      ...payload,
    }));
    void browserServiceApi.updateBrowserTabs(payload).catch(console.error);
  },

  navigateToBrowserScreen: () => {
    setIsShowManagePopup(false);
  },

  switchToTab: (
    tabId: string,
    options?: {
      url: string;
    },
  ) => {
    browserApis.updateTab(tabId, {
      isTerminate: false,
      openTime: Date.now(),
      ...(options?.url
        ? {
            initialUrl: options.url,
            url: options.url,
            key: uuid(),
          }
        : {}),
    });
    browserApis.updateBrowserTabs({
      activeTabId: tabId,
    });
    browserApis.setPartialBrowserState({
      isShowBrowser: true,
      isShowManage: false,
      isShowSearch: false,
      isShowHistory: false,
    });
    // terminateTabs();
  },
  closeTab: (tabId: string) => {
    const store = tabsStore.getState();
    let newTabs = store.tabs.filter(item => item.id !== tabId);
    if (tabId === store.activeTabId) {
      const index = store.tabs.findIndex(item => item.id === tabId);
      if (index === -1) {
        return;
      }
      const newActiveTab = store.tabs[index + 1] || store.tabs[index - 1];
      browserApis.updateBrowserTabs({
        activeTabId: newActiveTab?.id || '',
      });
      // The neighbour is loaded again now. Left terminated, it would unmount and
      // reload the next time the user switches away and back.
      newTabs = newTabs.map(item =>
        item.id === newActiveTab?.id && item.isTerminate
          ? { ...item, isTerminate: false }
          : item,
      );
    }
    browserApis.updateBrowserTabs({
      tabs: newTabs,
    });
    void removeBrowserScreenshot({ tabId }).catch(console.error);
  },

  closeAllTabs: () => {
    const store = tabsStore.getState();
    store.tabs.forEach(tab => {
      void removeBrowserScreenshot({ tabId: tab.id }).catch(console.error);
    });
    browserApis.updateBrowserTabs({
      tabs: [],
      activeTabId: '',
    });
  },

  terminateTabs: () => {
    setTimeout(() => {
      setTabsStore(prev => {
        const tabs = sortBy(
          prev.tabs.filter(tab => tab.isDapp),
          tab => -(tab.openTime || Number.MAX_SAFE_INTEGER),
        );

        const time = tabs[MAX_ACTIVE_TABS_COUNT - 1]?.openTime || 0;

        const finalTabs = tabs.map(tab => {
          if (tab.openTime < time && tab.id !== prev.activeTabId) {
            return {
              ...tab,
              isTerminate: true,
            };
          }
          return tab;
        });

        const activeTabId =
          finalTabs.find(tab => tab.id && tab.id === prev.activeTabId)?.id ||
          finalTabs[0]?.id ||
          '';

        const result = {
          activeTabId,
          tabs: finalTabs,
        };

        void browserServiceApi.updateBrowserTabs(result).catch(console.error);
        return result;
      });
    });
  },

  updateTab: (tabId: string, payload: Partial<Omit<Tab, 'id'>>) => {
    const _payload =
      !payload?.url || !/^https?:\/\//.test(payload.url)
        ? omit(payload, 'url')
        : payload;
    setTabsStore(prev => {
      const res = {
        ...prev,
        tabs: prev.tabs.map(item => {
          if (item.id === tabId) {
            return {
              ...item,
              ..._payload,
            };
          }
          return item;
        }),
      };
      void browserServiceApi.updateBrowserTabs(res).catch(console.error);
      return res;
    });
  },

  openTab: (
    url: string,
    options?: {
      isDapp?: boolean;
      isNewTab?: boolean;
      isRemindOpen?: boolean;
      isDirect?: boolean;
    },
  ) => {
    const { isNewTab = false } = options || {};
    if (!url?.trim() || !/^https?:\/\//.test(url)) {
      // switchToTab(emptyTab.id);
      return;
    }
    if (options?.isRemindOpen && !isDappServiceReady()) {
      void dappServiceApi
        .getDapp(safeGetOrigin(url))
        .then(() => {
          browserApis.openTab(url, options);
        })
        .catch(error => {
          console.error('[browserApis.openTab] load dapp state failed', error);
          browserApis.setPartialBrowserState({
            isShowDappInfo: true,
            dappInfoUrl: url,
          });
          browserApis.forceShowBrowserDappInfo();
        });
      return;
    }
    if (
      options?.isRemindOpen &&
      !getDappSnapshot(safeGetOrigin(url))?.isSkipRemind
    ) {
      browserApis.setPartialBrowserState({
        isShowDappInfo: true,
        dappInfoUrl: url,
      });
      browserApis.forceShowBrowserDappInfo();
      return;
    }
    const newTab: Tab = {
      url,
      initialUrl: url,
      id: uuid(),
      openTime: Date.now(),
      ...options,
    };

    const { httpOrigin: targetOrigin, urlInfo } = canoicalizeDappUrl(
      newTab.url,
    );

    const sameOriginTab = isNewTab
      ? undefined
      : getDisplayedTabs().find(
          item =>
            safeGetOrigin(item.url || item.initialUrl) ===
            targetOrigin?.toLowerCase(),
        );

    if (sameOriginTab && !isGoogle(targetOrigin)) {
      browserApis.switchToTab(
        sameOriginTab.id,
        options?.isDirect ? { url } : undefined,
      );
      return true;
    }

    if (!isOrHasWithAllowedProtocol(urlInfo?.protocol)) {
      return false;
    }

    browserApis.setPartialBrowserState({
      isShowBrowser: true,
      isShowSearch: false,
      isShowManage: false,
      isShowHistory: false,
    });

    const store = tabsStore.getState();
    browserApis.updateBrowserTabs({
      tabs: [...store.tabs, newTab],
      activeTabId: newTab.id,
    });

    // terminateTabs();

    return true;
  },

  forceShowBrowser: () => {
    eventBus.emit(EVENT_SHOW_BROWSER, true);
  },

  forceShowBrowserManage: () => {
    eventBus.emit(EVENT_SHOW_BROWSER_MANAGE, true);
  },

  forceShowBrowserDappInfo: () => {
    eventBus.emit(EVENT_SHOW_BROWSER_DAPP_INFO, true);
  },

  showBrowser: () => {
    browserApis.setPartialBrowserState({
      isShowBrowser: true,
      isShowSearch: false,
    });
  },

  hideBrowser: () => {
    browserApis.setPartialBrowserState({
      isShowBrowser: false,
      isShowSearch: false,
      isShowManage: false,
    });
  },

  onHideBrowser: () => {
    setTabsStore(pre => {
      const tabs = pre.tabs.filter(tab => tab.isDapp);
      const activeTabId = tabs.find(tab => tab.id === pre.activeTabId)
        ? pre.activeTabId
        : last(tabs)?.id || '';
      const res = {
        activeTabId,
        tabs,
      };
      void browserServiceApi.updateBrowserTabs(res).catch(console.error);
      return res;
    });
  },
};

export function useBrowser() {
  const store = tabsStore(s => s);
  const visible = browserExtraStore(s => s.visible);
  const isShowManagePopup = browserExtraStore(s => s.isShowManagePopup);
  const { displayedTabs } = useDisplayedTabs();

  return {
    activeTabId: store.activeTabId,
    tabs: store.tabs,
    displayedTabs,

    visible,
    setVisible,
    isShowManagePopup,
    setIsShowManagePopup,
    browserState: browserStateStore(s => s),
    setBrowserState,

    /* from apis */
    getBrowserTabs: browserApis.getBrowserTabs,
    switchToTab: browserApis.switchToTab,
    closeTab: browserApis.closeTab,
    updateTab: browserApis.updateTab,
    openTab: browserApis.openTab,
    closeAllTabs: browserApis.closeAllTabs,
    showBrowser: browserApis.showBrowser,
    setPartialBrowserState: browserApis.setPartialBrowserState,
    onHideBrowser: browserApis.onHideBrowser,
    forceShowBrowser: browserApis.forceShowBrowser,
    forceShowBrowserManage: browserApis.forceShowBrowserManage,
    terminateTabs: browserApis.terminateTabs,
  };
}

runStartupTask(() => {
  perfEvents.subscribe('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS', () => {
    browserApis.hideBrowser();
  });
}, STARTUP_TASKS.browserGlobalClearListener);
