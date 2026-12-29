import { DEX } from '@/constant/swap';
import { openapi } from '@/core/request';
import { swapServiceApi } from '@/core/serviceApi/swap';
import type { SwapServiceStore } from '@/core/services/swap';
import type { SwapService } from '@/core/services/swap';
import { atom, getDefaultStore, useAtom } from 'jotai';
import { useCallback } from 'react';
import { createHostTtlCache } from '@/screens/SwapBridge/utils/hostTtlCache';

const SWAP_SUPPORTED_DEX_CACHE_TTL_MS = 5 * 60 * 1000;

const swapSupportedDexList = atom<string[]>(Object.keys(DEX));

const isSameStringList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, idx) => item === b[idx]);

const supportedDexListCache = createHostTtlCache<string[]>({
  ttlMs: SWAP_SUPPORTED_DEX_CACHE_TTL_MS,
  fetcher: () =>
    openapi
      .getSupportedDEXList()
      .then(s => s?.dex_list?.filter(e => DEX[e]) || []),
  shouldCache: list => Array.isArray(list) && list.length > 0,
});

swapSupportedDexList.onMount = setAtom =>
  supportedDexListCache.mount(
    list => setAtom(prev => (isSameStringList(prev, list) ? prev : list)),
    Array.isArray,
  );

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
  supportedDexListCache.reset();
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

const refreshSwapSettings = async (
  applySettings: (settings: SwapSettingsState) => void,
) => {
  const refreshRevision = ++swapSettingsRefreshRevision;
  const settings = await getSettings();
  if (refreshRevision === swapSettingsRefreshRevision) {
    applySettings(settings);
  }
};

export const useSwapSettings = () => {
  const [settings, setSettings] = useAtom(settingSwapAtom);

  const setSwapSortIncludeGasFee = useCallback(
    async (bool: boolean) => {
      ++swapSettingsMutationRevision;
      try {
        await swapServiceApi.setSwapSortIncludeGasFee(bool);
      } catch (error) {
        await refreshSwapSettings(setSettings).catch(console.error);
        throw error;
      }
      await refreshSwapSettings(setSettings);
    },
    [setSettings],
  );

  return {
    ...settings,
    setSwapSortIncludeGasFee,
  };
};

export const useSwapSupportedDexList = () => useAtom(swapSupportedDexList);

export const useSwapViewDexIdList = () => {
  const viewList = useAtom(settingSwapAtom)[0].swapViewList;
  const [dexList] = useAtom(swapSupportedDexList);
  return dexList.filter(e => viewList[e] !== false);
};
