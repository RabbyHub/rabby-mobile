import { openapi } from '@/core/request';
import { bindKeyringEvent, keyringServiceApi } from '@/core/serviceApi/keyring';
import { MMKV_FILE_NAMES } from '@/core/storage/mmkvConstants';
import { dayCurveMMKV } from '@/core/storage/mmkvInstances';
import { makeSWRKeyAsyncFunc } from '@/core/utils/concurrency';
import { CurveDayType } from '@/utils/curveDayType';
import type { ITIME_STEP_ITEM } from '@/utils/24balanceCurveCache';
import { getCurveCache, setCurveCache } from '@/utils/24balanceCurveCache';
import { patchCurveData } from '@/utils/curve';
import { debounce } from 'lodash';
import dayjs from 'dayjs';
import PQueue from 'p-queue';
import { useMemo } from 'react';
import addressBalanceStore, {
  type AddressBalanceSnapshot,
  accountsBalanceEvents,
  balanceAccountsStore,
} from '@/store/balance';
import { getHomeEffectiveAddressSnapshot } from '@/store/homeActiveAddress';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { BaseStore } from './_base';
import { ResourceBaseStore } from './_resourceBase';
import type { ResourceLocalTarget } from './_resourceFlowDebug';
import type { CurveList } from './curveShared';
import { combineMultiCurve, formChartData } from './curveShared';
import type { Account } from '@/types/account';

export type AddressCurveValue = CurveList;
export type AddressCurveTraceContext = {
  scene?: string;
  requester?: string;
  endpoint?: string;
};

type CurveScene = 'Home';

type SceneCurveState = {
  addresses: Record<CurveScene, string[]>;
  combinedData: Record<CurveScene, ReturnType<typeof formChartData>>;
  sceneLoading: Record<CurveScene, boolean>;
  sceneComputing: Record<CurveScene, boolean>;
  homeCurveExpanded: boolean;
};

const buildCurveLocalTargets = (address: string): ResourceLocalTarget[] => [
  {
    kind: 'mmkv',
    file: MMKV_FILE_NAMES.DAYCURVE,
    key: address,
  },
];

const buildCurveTraceDetail = (
  detail: Record<string, unknown>,
  trace?: AddressCurveTraceContext,
) => {
  return {
    ...detail,
    scene: trace?.scene,
    requester: trace?.requester,
    endpoint: trace?.endpoint,
  };
};

const normalizeAddress = (address?: string) => address?.toLowerCase() || '';

const normalizeAddresses = (addresses: string[]) =>
  Array.from(new Set(addresses.map(address => address.toLowerCase())));

const buildCombinedDayCurveData = ({
  addresses,
  curveMap,
  balanceMap,
}: {
  addresses: string[];
  curveMap: Record<string, AddressCurveValue | undefined>;
  balanceMap: Record<
    string,
    {
      evmBalance: number;
      totalBalance: number;
    }
  >;
}) => {
  const curveList = addresses
    .map(address => curveMap[address.toLowerCase()])
    .filter((curve): curve is CurveList => !!curve?.length);
  const hasAllCurves =
    addresses.length > 0 &&
    addresses.every(address => !!curveMap[address.toLowerCase()]?.length);
  const totals = addresses.reduce(
    (acc, address) => {
      const balance = balanceMap[address.toLowerCase()];
      acc.total += balance?.totalBalance || 0;
      acc.totalEvm += balance?.evmBalance || 0;
      return acc;
    },
    { total: 0, totalEvm: 0 },
  );

  return formChartData(combineMultiCurve(curveList), {
    realtimeNetWorth: hasAllCurves ? totals.totalEvm : 0,
    realtimeTimestamp: hasAllCurves ? Date.now() : 0,
    type: CurveDayType.DAY,
    staticBalance: hasAllCurves ? totals.total : 0,
  });
};

function buildCurveMapFromSnapshots(
  snapshots: Array<{
    resourceKey: string;
    value?: AddressCurveValue;
  }>,
) {
  return snapshots.reduce((acc, snapshot) => {
    acc[snapshot.resourceKey] = snapshot.value;
    return acc;
  }, {} as Record<string, AddressCurveValue | undefined>);
}

function buildBalanceMapFromSnapshots(snapshots: AddressBalanceSnapshot[]) {
  return snapshots.reduce(
    (acc, snapshot) => {
      if (snapshot.value) {
        acc[snapshot.address] = {
          evmBalance: snapshot.value.evmBalance,
          totalBalance: snapshot.value.totalBalance,
        };
      }

      return acc;
    },
    {} as Record<
      string,
      {
        evmBalance: number;
        totalBalance: number;
      }
    >,
  );
}

function normalizeCurveData(curve: ITIME_STEP_ITEM[]) {
  const start = dayjs().add(-24, 'hours').add(10, 'minutes').valueOf();
  const step = 5 * 60 * 1000;
  const result = patchCurveData(
    curve.map(item => {
      return {
        timestamp: item.timestamp * 1000,
        price: item.usd_value,
      };
    }),
    start,
    step,
  );

  return result.map(item => {
    return {
      timestamp: Math.floor(item.timestamp / 1000),
      usd_value: item.price,
    };
  });
}

class AddressCurve24hStore extends ResourceBaseStore<AddressCurveValue> {
  constructor() {
    super('addressCurve24h');
  }

  removeAddressCurve = (address: string, detail?: Record<string, unknown>) => {
    const lowerAddress = normalizeAddress(address);
    if (!lowerAddress) {
      return false;
    }

    return this.removeResource(lowerAddress, {
      localTargets: buildCurveLocalTargets(lowerAddress),
      detail,
    });
  };

  getAddressCurve = (address?: string) => {
    return this.getValue(normalizeAddress(address));
  };

  getAddressCurveMap = () => this.getValueMap();

  getAddressResourceState = (address?: string) => {
    return this.getMeta(normalizeAddress(address));
  };

  getAddressCurveFlowState = (address?: string) => {
    return this.getFlowState(normalizeAddress(address));
  };

  useAddressCurve = (address?: string) => {
    return this.useValue(normalizeAddress(address));
  };

  useAddressResourceState = (address?: string) => {
    return this.useMeta(normalizeAddress(address));
  };

  useAddressCurveFlowState = (address?: string) => {
    return this.useFlowState(normalizeAddress(address));
  };

  initStore = async () => {
    dayCurveMMKV.getAllKeys().forEach(key => {
      const lowerAddress = normalizeAddress(key);
      const cacheData = getCurveCache(lowerAddress);
      if (!Array.isArray(cacheData?.data)) {
        return;
      }

      const localTargets = buildCurveLocalTargets(lowerAddress);
      this.markHydrateStarted(lowerAddress, {
        localTargets,
        detail: {
          source: 'initStore',
          updateTime: cacheData.updateTime,
          isExpired: cacheData.isExpired,
        },
      });
      this.applyHydratedValue(
        lowerAddress,
        normalizeCurveData(cacheData.data),
        {
          localTargets,
          detail: {
            source: 'initStore',
            updateTime: cacheData.updateTime,
            isExpired: cacheData.isExpired,
          },
        },
      );
    });
  };

  hydrateAddressCurveFromCache = (address: string) => {
    const lowerAddress = normalizeAddress(address);
    if (!lowerAddress) {
      return null;
    }

    const localTargets = buildCurveLocalTargets(lowerAddress);
    const cacheData = getCurveCache(lowerAddress);
    const existedData = this.getAddressCurve(lowerAddress);
    const hasCachedCurve = Array.isArray(cacheData?.data);
    const hasMemoryValue = existedData !== undefined;
    const shouldHydrate =
      hasCachedCurve && (!hasMemoryValue || !cacheData.isExpired);

    this.markHydrateStarted(lowerAddress, {
      localTargets,
      detail: {
        source: 'hydrateAddressCurveFromCache',
        hasMemoryValue,
        hasCache: hasCachedCurve,
        isExpired: !!cacheData?.isExpired,
      },
    });

    if (shouldHydrate && cacheData?.data) {
      this.applyHydratedValue(
        lowerAddress,
        normalizeCurveData(cacheData.data),
        {
          localTargets,
          detail: {
            source: 'hydrateAddressCurveFromCache',
            updateTime: cacheData.updateTime,
          },
        },
      );
    } else {
      this.markHydrateSkipped(lowerAddress, {
        localTargets,
        detail: {
          source: 'hydrateAddressCurveFromCache',
          hasMemoryValue,
          hasCache: hasCachedCurve,
          isExpired: !!cacheData?.isExpired,
        },
      });
    }

    return cacheData;
  };

  refreshAddressCurve = makeSWRKeyAsyncFunc(
    async (
      address: string,
      force = false,
      trace?: AddressCurveTraceContext,
      options?: {
        cacheAlreadyHydrated?: boolean;
      },
    ) => {
      const lowerAddress = normalizeAddress(address);
      if (!lowerAddress) {
        return undefined;
      }

      const localTargets = buildCurveLocalTargets(lowerAddress);
      let requestId: string | undefined;

      try {
        const cacheData = options?.cacheAlreadyHydrated
          ? getCurveCache(lowerAddress)
          : this.hydrateAddressCurveFromCache(lowerAddress);

        if (Array.isArray(cacheData?.data) && !force && !cacheData.isExpired) {
          return normalizeCurveData(cacheData.data);
        }

        requestId = this.startRemoteFetch(lowerAddress, {
          localTargets,
          detail: buildCurveTraceDetail(
            {
              source: 'refreshAddressCurve',
              force,
            },
            trace,
          ),
        });

        const curve = await openapi.getNetCurve(lowerAddress, 1);
        const normalizedCurve = normalizeCurveData(curve);
        const updateTime = Date.now();
        const applied = this.applyRemoteValue(
          lowerAddress,
          requestId,
          normalizedCurve,
          {
            localTargets,
            detail: buildCurveTraceDetail(
              {
                source: 'refreshAddressCurve',
                force,
                pointCount: curve.length,
              },
              trace,
            ),
          },
        );

        if (!applied) {
          return normalizedCurve;
        }

        this.persistInBackground(
          lowerAddress,
          () =>
            setCurveCache(lowerAddress, {
              data: curve,
              updateTime,
            }),
          {
            requestId,
            localTargets,
            detail: buildCurveTraceDetail(
              {
                source: 'refreshAddressCurve',
                force,
                pointCount: curve.length,
              },
              trace,
            ),
          },
        );

        return normalizedCurve;
      } catch (error) {
        this.markError(lowerAddress, requestId ? 'remote' : 'hydrate', error, {
          requestId,
          localTargets,
          detail: buildCurveTraceDetail(
            {
              source: 'refreshAddressCurve',
              force,
            },
            trace,
          ),
        });
        throw error;
      }
    },
    ctx => {
      const address = normalizeAddress(ctx.args[0]);
      const force = !!ctx.args[1];
      return `refreshAddressCurve-${address}-${force ? 'force' : 'noforce'}`;
    },
  );

  warmupAddressCurve = (
    address: string,
    options?: {
      force?: boolean;
      trace?: AddressCurveTraceContext;
    },
  ) => {
    return this.refreshAddressCurve(
      address,
      options?.force ?? true,
      options?.trace,
    );
  };
}

const sceneQueues: Record<CurveScene, PQueue> = {
  Home: new PQueue({ intervalCap: 10, concurrency: 10, interval: 1000 }),
};

const getDefaultCombinedCurveData = () =>
  formChartData([], {
    realtimeNetWorth: 0,
    realtimeTimestamp: 0,
    type: CurveDayType.DAY,
    staticBalance: 0,
  });

class SceneCurve24hStore extends BaseStore<SceneCurveState> {
  private hasStartedLifecycle = false;
  private readonly sceneRefreshVersion: Record<CurveScene, number> = {
    Home: 0,
  };
  private readonly cancelPendingSceneRefresh: Record<
    CurveScene,
    (() => void) | null
  > = {
    Home: null,
  };

  getHomeCurveExpanded = () => this.getState().homeCurveExpanded;

  setHomeCurveExpanded = (expanded: boolean) => {
    this.setState(prev =>
      prev.homeCurveExpanded === expanded
        ? prev
        : { homeCurveExpanded: expanded },
    );
  };

  useHomeCurveExpanded = () =>
    useActivityStore(this.useStore, s => s.homeCurveExpanded, Object.is, {
      storeLabel: 'home-curve-expanded',
    });

  private readonly debouncedCommitters: Record<
    CurveScene,
    ReturnType<typeof debounce>
  > = {
    Home: debounce(() => {
      this.commitSceneCombinedData('Home');
    }, 200),
  };

  constructor() {
    super({
      addresses: {
        Home: [],
      },
      combinedData: {
        Home: getDefaultCombinedCurveData(),
      },
      sceneLoading: {
        Home: false,
      },
      sceneComputing: {
        Home: false,
      },
      homeCurveExpanded: false,
    });
  }

  private setSceneAddresses(scene: CurveScene, addresses: string[]) {
    const normalized = normalizeAddresses(addresses);
    this.setState(prev => {
      const prevAddresses = prev.addresses[scene] || [];
      const isSame =
        prevAddresses.length === normalized.length &&
        prevAddresses.every((item, index) => item === normalized[index]);

      if (isSame) {
        return prev;
      }

      return {
        addresses: {
          ...prev.addresses,
          [scene]: normalized,
        },
        // 地址作用域变化时同步清空旧合并曲线，避免 200ms 防抖窗口内把旧账户曲线透给新账户
        combinedData: {
          ...prev.combinedData,
          [scene]: getDefaultCombinedCurveData(),
        },
      };
    });
  }

  private setSceneLoading(scene: CurveScene, loading: boolean) {
    this.setState(prev => {
      if (prev.sceneLoading[scene] === loading) {
        return prev;
      }

      return {
        sceneLoading: {
          ...prev.sceneLoading,
          [scene]: loading,
        },
      };
    });
  }

  private setSceneComputing(scene: CurveScene, computing: boolean) {
    this.setState(prev => {
      if (prev.sceneComputing[scene] === computing) {
        return prev;
      }

      return {
        sceneComputing: {
          ...prev.sceneComputing,
          [scene]: computing,
        },
      };
    });
  }

  private commitSceneCombinedData(scene: CurveScene) {
    const addresses = this.getState().addresses[scene];
    const curveMap = addressCurve24hStore.getAddressCurveMap();
    const balanceMap = addressBalanceStore.getAddressValueMap();
    const combinedData = buildCombinedDayCurveData({
      addresses,
      curveMap,
      balanceMap,
    });

    this.setState(prev => ({
      combinedData: {
        ...prev.combinedData,
        [scene]: combinedData,
      },
    }));
    this.setSceneComputing(scene, false);
  }

  private scheduleCommit(scene: CurveScene) {
    this.setSceneComputing(scene, true);
    this.debouncedCommitters[scene]();
  }

  private abortPendingSceneRefresh(
    scene: CurveScene,
    options?: { bumpVersion?: boolean; resetLoading?: boolean },
  ) {
    if (options?.bumpVersion) {
      ++this.sceneRefreshVersion[scene];
    }
    this.cancelPendingSceneRefresh[scene]?.();
    this.cancelPendingSceneRefresh[scene] = null;
    sceneQueues[scene].clear();
    if (options?.resetLoading) {
      this.debouncedCommitters[scene].cancel();
      this.setSceneLoading(scene, false);
      this.setSceneComputing(scene, false);
    }
  }

  hydrateSceneDayCurveFromCache = (scene: CurveScene, addresses: string[]) => {
    const normalized = normalizeAddresses(addresses);
    if (!normalized.length || this.getState().sceneLoading[scene]) {
      return;
    }

    this.setSceneAddresses(scene, normalized);
    this.scheduleCommit(scene);
  };

  // 不将整个场景方法包在 SWR 去重里，避免 A -> B -> A 快速切回时命中在途 A 的旧 Promise 而跳过 setSceneAddresses；
  // 真实网络去重由单地址层 addressCurve24hStore.refreshAddressCurve 的 SWR 负责。
  refreshSceneDayCurve = async (
    scene: CurveScene,
    {
      addresses = [],
      force = false,
      reason,
    }: {
      addresses?: string[];
      force?: boolean;
      reason?: 'selection_changed' | 'balance_changed' | 'manual_refresh';
    } = {},
  ) => {
    const normalized = normalizeAddresses(addresses);
    this.setSceneAddresses(scene, normalized);

    if (!normalized.length) {
      this.abortPendingSceneRefresh(scene, {
        bumpVersion: true,
        resetLoading: true,
      });
      return;
    }

    if (reason === 'balance_changed' && !force) {
      // 仅重算组合曲线时不递增 sceneRefreshVersion，避免令在途全量刷新跳过 setSceneLoading(false)
      this.scheduleCommit(scene);
      return;
    }

    const currentVersion = ++this.sceneRefreshVersion[scene];
    this.setSceneLoading(scene, true);

    normalized.forEach(address => {
      addressCurve24hStore.hydrateAddressCurveFromCache(address);
    });
    const cachedCurveMap = addressCurve24hStore.getAddressCurveMap();
    const hasCachedCurve = normalized.some(
      address => !!cachedCurveMap[address]?.length,
    );
    if (hasCachedCurve) {
      // 命中本地曲线缓存时同步直出，避免切地址后白等 200ms 防抖骨架屏；后续远端回包仍走 200ms 防抖合批
      this.debouncedCommitters[scene].cancel();
      this.commitSceneCombinedData(scene);
    } else {
      this.scheduleCommit(scene);
    }

    const queue = sceneQueues[scene];
    // 先释放上一批的等待器再清空队列，避免 queue.clear() 丢弃未启动任务导致旧 Promise 永不 settle，
    // 同时只等待本批次地址完成，不被已废弃的在途慢请求拖住 sceneLoading。
    this.abortPendingSceneRefresh(scene);

    await new Promise<void>(resolve => {
      let remaining = normalized.length;
      let settled = false;
      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.cancelPendingSceneRefresh[scene] === finish) {
          this.cancelPendingSceneRefresh[scene] = null;
        }
        resolve();
      };
      this.cancelPendingSceneRefresh[scene] = finish;

      normalized.forEach(address => {
        queue.add(async () => {
          if (currentVersion !== this.sceneRefreshVersion[scene]) {
            return;
          }
          try {
            await addressCurve24hStore.refreshAddressCurve(
              address,
              force,
              {
                scene,
                requester: 'SceneCurve24hStore.refreshSceneDayCurve',
                endpoint: 'openapi.getNetCurve',
              },
              {
                cacheAlreadyHydrated: true,
              },
            );
          } catch (error) {
            console.error('refreshSceneDayCurve error', error);
          } finally {
            remaining -= 1;
            if (remaining <= 0) {
              finish();
            }
          }
        });
      });
    });

    if (currentVersion !== this.sceneRefreshVersion[scene]) {
      return;
    }
    this.setSceneLoading(scene, false);
    this.scheduleCommit(scene);
  };

  useSceneDayCurveData = (scene: CurveScene) => {
    const dayCurveData = this.useStore(s => s.combinedData[scene]);

    return { dayCurveData };
  };

  useSceneIsAnyAddrLoading = (scene: CurveScene, addresses: string[]) => {
    const normalized = useMemo(
      () => normalizeAddresses(addresses),
      [addresses],
    );
    const flow = addressCurve24hStore.useFamilyFlowState(normalized);
    const sceneLoading = this.useStore(s => s.sceneLoading[scene]);

    return useMemo(
      () => ({
        isAnyAddrLoading: flow.isAnyLoading || sceneLoading,
      }),
      [flow.isAnyLoading, sceneLoading],
    );
  };

  startLifecycle = () => {
    if (this.hasStartedLifecycle) {
      return;
    }
    this.hasStartedLifecycle = true;

    bindKeyringEvent('lock', () => {
      this.abortPendingSceneRefresh('Home', {
        bumpVersion: true,
        resetLoading: true,
      });
      this.setHomeCurveExpanded(false);
    }).catch(console.error);

    bindKeyringEvent('removedAccount', async account => {
      const removedAccount = account as Account;
      const lowerAddress = normalizeAddress(removedAccount.address);
      const addresses = await keyringServiceApi.getAllAddresses();
      const stillExists = addresses.some(item => {
        return normalizeAddress(item.address) === lowerAddress;
      });

      if (stillExists) {
        return;
      }

      addressCurve24hStore.removeAddressCurve(lowerAddress, {
        source: 'keyringService.removedAccount',
        reason: 'address_deleted',
      });
    }).catch(console.error);

    addressCurve24hStore.subscribe(() => {
      const addresses = this.getState().addresses.Home;
      if (!addresses.length) {
        return;
      }
      this.scheduleCommit('Home');
    });

    accountsBalanceEvents.on('SELECTION_CHANGED', ({ nextAddresses }) => {
      refreshDayCurve({
        addresses: nextAddresses,
        reason: 'selection_changed',
      });
    });

    accountsBalanceEvents.on('BALANCE_CHANGED', () => {
      if (!this.getState().addresses.Home.length) {
        return;
      }

      this.scheduleCommit('Home');
    });
  };
}

export const addressCurve24hStore = new AddressCurve24hStore();
export const sceneCurve24hStore = new SceneCurve24hStore();

const curve24hInitStateRef = {
  promise: null as Promise<void> | null,
};

export async function initCurve24hStore() {
  if (curve24hInitStateRef.promise) {
    return curve24hInitStateRef.promise;
  }

  const promise = addressCurve24hStore.initStore();
  curve24hInitStateRef.promise = promise;
  await promise;
}

export const refreshDayCurve = async ({
  addresses,
  force = false,
  balanceAccounts,
  reason,
}: {
  addresses?: string[];
  force?: boolean;
  balanceAccounts?: Record<string, unknown>;
  reason?: 'selection_changed' | 'balance_changed' | 'manual_refresh';
} = {}) => {
  const effectiveHome = getHomeEffectiveAddressSnapshot();
  const isSingleMode = !effectiveHome.isUsingAllMode;
  // 仅在「展开完整曲线」或「单地址模式（展示右侧真实迷你曲线）」时放行；
  // All Wallets 收起态展示静态 PNG，严禁提前请求 Top 10 曲线。
  if (!sceneCurve24hStore.getHomeCurveExpanded() && !isSingleMode) {
    return;
  }

  const finalAddresses =
    addresses ||
    (balanceAccounts ? Object.keys(balanceAccounts) : undefined) ||
    (isSingleMode && effectiveHome.singleAccount?.address
      ? [effectiveHome.singleAccount.address.toLowerCase()]
      : balanceAccountsStore.getState().selectedAddresses || []);

  return sceneCurve24hStore.refreshSceneDayCurve('Home', {
    addresses: finalAddresses,
    force,
    reason,
  });
};

export function hydrateCachedHomeDayCurve() {
  const cachedAddresses = balanceAccountsStore.getState().selectedAddresses;

  sceneCurve24hStore.hydrateSceneDayCurveFromCache('Home', cachedAddresses);
}

export function startProcessMultiCurveEvents() {
  sceneCurve24hStore.startLifecycle();

  const cachedAddresses = balanceAccountsStore.getState().selectedAddresses;
  if (cachedAddresses.length) {
    sceneCurve24hStore.hydrateSceneDayCurveFromCache('Home', cachedAddresses);
  }
}

export const useAddressesDayCurve = (addresses: string[]) => {
  const normalizedAddresses = useMemo(
    () => normalizeAddresses(addresses),
    [addresses],
  );
  const curveSnapshots = addressCurve24hStore.useSnapshots(normalizedAddresses);
  const balanceSnapshots =
    addressBalanceStore.useAddressesSnapshot(normalizedAddresses);
  const flow = addressCurve24hStore.useFamilyFlowState(normalizedAddresses);

  const dayCurveData = useMemo(() => {
    return buildCombinedDayCurveData({
      addresses: normalizedAddresses,
      curveMap: buildCurveMapFromSnapshots(curveSnapshots),
      balanceMap: buildBalanceMapFromSnapshots(balanceSnapshots),
    });
  }, [balanceSnapshots, curveSnapshots, normalizedAddresses]);

  return useMemo(
    () => ({
      dayCurveData,
      isAnyAddrLoading: flow.isAnyLoading,
    }),
    [dayCurveData, flow.isAnyLoading],
  );
};

export const useMultiDayCurve = (addresses: string[]) => {
  return useAddressesDayCurve(addresses);
};

export const useMultiCurveIsAnyAddrLoading = (addresses: string[]) => {
  const { isAnyAddrLoading } = useAddressesDayCurve(addresses);

  return {
    isAnyAddrLoading,
  };
};
