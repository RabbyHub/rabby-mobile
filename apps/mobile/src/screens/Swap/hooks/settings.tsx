import { DEX } from '@/constant/swap';
import { openapi } from '@/core/request';
import { swapServiceApi } from '@/core/serviceApi/swap';
import type { SwapServiceStore } from '@/core/services/swap';
import type { SwapService } from '@/core/services/swap';
import { atom, getDefaultStore, useAtom } from 'jotai';
import { useMemo } from 'react';

const SWAP_SUPPORTED_DEX_CACHE_TTL_MS = 5 * 60 * 1000;

const swapSupportedDexList = atom<string[]>(Object.keys(DEX));

const getSwapSupportedDexHost = () =>
  typeof openapi.getHost === 'function'
    ? openapi.getHost() || 'default'
    : 'default';

let cachedSupportedDexEntry: {
  host: string;
  list: string[];
  updatedAt: number;
} | null = null;
let supportedDexListRequest: {
  host: string;
  promise: Promise<string[]>;
} | null = null;

const isSameStringList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, idx) => item === b[idx]);

const getFreshCachedSupportedDexList = (host: string) => {
  if (
    cachedSupportedDexEntry &&
    cachedSupportedDexEntry.host === host &&
    cachedSupportedDexEntry.list.length > 0 &&
    Date.now() - cachedSupportedDexEntry.updatedAt <
      SWAP_SUPPORTED_DEX_CACHE_TTL_MS
  ) {
    return cachedSupportedDexEntry.list;
  }
  return null;
};

const fetchSupportedDexList = (host: string) => {
  const cached = getFreshCachedSupportedDexList(host);
  if (cached) {
    return Promise.resolve(cached);
  }
  if (!supportedDexListRequest || supportedDexListRequest.host !== host) {
    const request = openapi
      .getSupportedDEXList()
      .then(s => {
        const filtered = s?.dex_list?.filter(e => DEX[e]) || [];
        if (filtered.length > 0 && getSwapSupportedDexHost() === host) {
          cachedSupportedDexEntry = {
            host,
            list: filtered,
            updatedAt: Date.now(),
          };
        }
        return filtered;
      })
      .finally(() => {
        if (supportedDexListRequest?.promise === request) {
          supportedDexListRequest = null;
        }
      });
    supportedDexListRequest = { host, promise: request };
  }
  return supportedDexListRequest.promise;
};

swapSupportedDexList.onMount = setAtom => {
  const host = getSwapSupportedDexHost();
  const cached = getFreshCachedSupportedDexList(host);
  if (cached) {
    setAtom(prev => (isSameStringList(prev, cached) ? prev : cached));
    return;
  }
  let cancelled = false;
  fetchSupportedDexList(host)
    .then(list => {
      if (
        !cancelled &&
        Array.isArray(list) &&
        getSwapSupportedDexHost() === host
      ) {
        setAtom(prev => (isSameStringList(prev, list) ? prev : list));
      }
    })
    .catch(() => {
      // Keep default/existing DEX list on transient error so next mount retries.
    });
  return () => {
    cancelled = true;
  };
};

type SwapSettingsState = {
  swapViewList: SwapServiceStore['viewList'];
  sortIncludeGasFee: boolean;
};

const defaultSettings: SwapSettingsState = {
  swapViewList: {} as SwapServiceStore['viewList'],
  sortIncludeGasFee: true,
};

const getSettings = async (): Promise<SwapSettingsState> => ({
  swapViewList: await swapServiceApi.getSwapViewList(),
  sortIncludeGasFee: await swapServiceApi.getSwapSortIncludeGasFee(),
});

const getSettingsFromService = (service: SwapService): SwapSettingsState => ({
  swapViewList: service.getSwapViewList(),
  sortIncludeGasFee: service.getSwapSortIncludeGasFee(),
});

const settingSwapAtom = atom(defaultSettings);
let swapSettingsMutationRevision = 0;
let swapSettingsRefreshRevision = 0;
let hasPreparedSwapSettings = false;

export function prepareSwapSettingsFromService(service: SwapService) {
  hasPreparedSwapSettings = true;
  getDefaultStore().set(settingSwapAtom, getSettingsFromService(service));
}

export function resetSwapSettingsPreparedForTest() {
  hasPreparedSwapSettings = false;
}

export function resetSwapSupportedDexListCacheForTest() {
  cachedSupportedDexEntry = null;
  supportedDexListRequest = null;
}

settingSwapAtom.onMount = setAtom => {
  if (hasPreparedSwapSettings) {
    return;
  }
  const revision = swapSettingsMutationRevision;
  getSettings()
    .then(settings => {
      if (revision === swapSettingsMutationRevision) {
        setAtom(settings);
      }
    })
    .catch(console.error);
};

function wrapSwapSettingsMethod<
  T extends Record<string, (...args: any[]) => Promise<unknown>>,
>(
  obj: T,
  readSettings: () => Promise<SwapSettingsState>,
  applySettings: (settings: SwapSettingsState) => void,
): { [K in keyof T]: (...args: Parameters<T[K]>) => Promise<void> } {
  const refreshSettings = async () => {
    const refreshRevision = ++swapSettingsRefreshRevision;
    const settings = await readSettings();
    if (refreshRevision === swapSettingsRefreshRevision) {
      applySettings(settings);
    }
  };

  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [
      k,
      async (...args: Parameters<T[typeof k]>) => {
        ++swapSettingsMutationRevision;
        try {
          await v(...args);
        } catch (error) {
          await refreshSettings().catch(console.error);
          throw error;
        }
        await refreshSettings();
      },
    ]),
  ) as { [K in keyof T]: (...args: Parameters<T[K]>) => Promise<void> };
}

export const useSwapSettings = () => {
  const [settings, setSettings] = useAtom(settingSwapAtom);

  const methods = useMemo(() => {
    return wrapSwapSettingsMethod(
      {
        setSwapSortIncludeGasFee: (bool: boolean) =>
          swapServiceApi.setSwapSortIncludeGasFee(bool),
      },
      getSettings,
      setSettings,
    );
  }, [setSettings]);

  return {
    ...settings,
    ...methods,
  };
};

export const useSwapSupportedDexList = () => useAtom(swapSupportedDexList);

export const useSwapViewDexIdList = () => {
  const viewList = useAtom(settingSwapAtom)[0].swapViewList;
  const [dexList] = useAtom(swapSupportedDexList);
  return dexList.filter(e => viewList[e] !== false);
};
