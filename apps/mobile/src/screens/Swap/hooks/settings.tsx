import { DEX } from '@/constant/swap';
import { openapi } from '@/core/request';
import { swapServiceApi } from '@/core/serviceApi/swap';
import type { SwapServiceStore } from '@/core/services/swap';
import type { SwapService } from '@/core/services/swap';
import { atom, getDefaultStore, useAtom } from 'jotai';
import { useMemo } from 'react';

const swapSupportedDexList = atom<string[]>(Object.keys(DEX));

swapSupportedDexList.onMount = setAtom => {
  openapi.getSupportedDEXList().then(s => {
    setAtom(s.dex_list?.filter(e => DEX[e]));
  });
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

export function prepareSwapSettingsFromService(service: SwapService) {
  getDefaultStore().set(settingSwapAtom, getSettingsFromService(service));
}

settingSwapAtom.onMount = setAtom => {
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
