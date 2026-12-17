import { openapi } from '@/core/request';
import { bindKeyringEvent, keyringServiceApi } from '@/core/serviceApi/keyring';
import { makeJsEEClass } from '@/core/utils/makeJsEEClass';
import { beginAssetDataLoadDiagnostic } from '@/core/utils/assetDataLoadDiagnostics';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { ORM_TABLE_NAMES } from '@/databases/constant';
import type { EvmTotalBalanceResponse } from '@/databases/hooks/balance';
import { HOME_REFRESH_INTERVAL } from '@/constant/home';
import { appStorage } from '@/core/storage/mmkv';
import { APP_MMKV_WEAK_KEYS } from '@/core/storage/mmkvConstants';
import {
  getHomeAssetSelectionSettings,
  getHomeAssetSelectionSettingsKey,
  isHomeAssetSelectionExperimentEnabled,
} from '@/hooks/appSettings';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { KeyringTypeName } from '@rabby-wallet/keyring-utils';
import { CORE_KEYRING_TYPES } from '@rabby-wallet/keyring-utils';
import type { ChainWithBalance } from '@rabby-wallet/rabby-api/dist/types';
import PQueue from 'p-queue';
import { useCallback, useMemo, useRef } from 'react';
import type { Account } from '@/types/account';
import { perfEvents } from '@/core/utils/perf';
import { zCreate, zMutative } from '@/core/utils/reexports';
import { makeSWRKeyAsyncFunc } from '@/core/utils/concurrency';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import type { ResourceFlowState, ResourceSnapshot } from './_resourceBase';
import { ResourceBaseStore } from './_resourceBase';
import type { ResourceLocalTarget } from './_resourceFlowDebug';
import { ensureAppChainStoreInitialized, useAppChainStore } from './appchain';

export interface CURVE_STEP_ITEM {
  timestamp: number;
  usd_value: number;
}

export interface IBalanceData {
  evmBalance: number;
  totalBalance: number;
}

type AddressBalanceResourceValue = IBalanceData & {
  chainList: ChainWithBalance[];
  isCore: boolean;
};

const getTotalBalanceQueue = new PQueue({
  interval: 1000,
  intervalCap: 10,
});

let balanceEntityModulePromise: Promise<
  typeof import('@/databases/entities/balance')
> | null = null;
function loadBalanceEntityModule() {
  if (!balanceEntityModulePromise) {
    balanceEntityModulePromise = import('@/databases/entities/balance');
  }
  return balanceEntityModulePromise;
}

let balanceSyncModulePromise: Promise<
  typeof import('@/databases/sync/assets')
> | null = null;
async function syncBalanceToDb(
  address: string,
  isCore: boolean,
  balance: EvmTotalBalanceResponse,
) {
  if (!balanceSyncModulePromise) {
    balanceSyncModulePromise = import('@/databases/sync/assets');
  }
  const { syncBalance } = await balanceSyncModulePromise;
  return syncBalance(address, isCore, balance);
}

const buildBalanceLocalTargets = (address: string): ResourceLocalTarget[] => [
  {
    kind: 'sqlite',
    table: ORM_TABLE_NAMES.cache_balance,
    where: {
      owner_addr: address,
    },
  },
];

const buildPersistedBalanceValue = (
  balance: EvmTotalBalanceResponse,
  appChainUsdValue: number,
  isCore: boolean,
  options?: {
    preferPersistedTotal?: boolean;
  },
): AddressBalanceResourceValue => {
  const evmBalance = balance.evm_usd_value || 0;
  const totalBalance = options?.preferPersistedTotal
    ? Number(balance.total_usd_value) || 0
    : evmBalance + appChainUsdValue;

  return {
    evmBalance,
    totalBalance,
    chainList: balance.chain_list,
    isCore,
  };
};

const canUseStartupPersistedTotal = (balance: EvmTotalBalanceResponse) => {
  const totalBalance = Number(balance.total_usd_value) || 0;
  const evmBalance = Number(balance.evm_usd_value) || 0;

  // Older cache rows may have evm_usd_value added by migration as 0 without
  // backfill. In that ambiguous case keep the old appchain-store path.
  return totalBalance === 0 || evmBalance > 0;
};

const buildRemoteBalancePayload = (
  balance: EvmTotalBalanceResponse,
  appChainUsdValue: number,
  isCore: boolean,
) => {
  const evmUsdValue = balance.total_usd_value;
  const formatBalance: EvmTotalBalanceResponse = {
    ...balance,
    evm_usd_value: evmUsdValue,
    total_usd_value: evmUsdValue + appChainUsdValue,
  };

  return {
    formatBalance,
    value: {
      evmBalance: formatBalance.evm_usd_value || 0,
      totalBalance: formatBalance.total_usd_value,
      chainList: formatBalance.chain_list,
      isCore,
    } satisfies AddressBalanceResourceValue,
  };
};

const getAppChainUsdValue = (
  address: string,
  previousValue?: Pick<IBalanceData, 'evmBalance' | 'totalBalance'>,
) => {
  const { appChainMap, getAppChainTotalUsdValue } = useAppChainStore.getState();
  const usdValue = getAppChainTotalUsdValue(address);
  if (
    usdValue > 0 ||
    (appChainMap &&
      Object.prototype.hasOwnProperty.call(appChainMap, address.toLowerCase()))
  ) {
    return usdValue;
  }

  return previousValue
    ? Math.max(
        (Number(previousValue.totalBalance) || 0) -
          (Number(previousValue.evmBalance) || 0),
        0,
      )
    : 0;
};

const buildCoreAddressSet = <
  T extends {
    address: string;
    type: string;
  },
>(
  accounts: T[],
) =>
  new Set(
    accounts
      .filter(item => CORE_KEYRING_TYPES.includes(item.type as any))
      .map(item => item.address.toLowerCase()),
  );
export type AddressBalanceFlowState = ResourceFlowState;

export type AddressBalancesFlowState = {
  addresses: string[];
  loadingAddresses: string[];
  missingAddresses: string[];
  hasAnyValue: boolean;
  isAnyLoading: boolean;
  isAnyLoadingWithoutValue: boolean;
  hasAllValues: boolean;
};

export type AddressBalanceSnapshot = {
  address: string;
  value?: AddressBalanceResourceValue;
  flow: ResourceFlowState;
  sourceOfCurrentValue?: 'hydrate' | 'remote';
  persistStatus: ResourceFlowState['persistStatus'];
};

export type AddressBalancesSummary = {
  snapshots: AddressBalanceSnapshot[];
  flow: AddressBalancesFlowState;
  totalBalance: number;
};

export type BalanceResourceTraceContext = {
  scene?: string;
  requester?: string;
  endpoint?: string;
};

const buildBalanceTraceDetail = (
  detail: Record<string, unknown>,
  trace?: BalanceResourceTraceContext,
) => {
  return {
    ...detail,
    scene: trace?.scene,
    requester: trace?.requester,
    endpoint: trace?.endpoint,
  };
};

function normalizeBalanceAddresses(addresses: string[]) {
  return Array.from(new Set(addresses.map(address => address.toLowerCase())));
}

function buildAddressBalanceSnapshots(
  snapshots: ResourceSnapshot<AddressBalanceResourceValue>[],
) {
  return snapshots.map(snapshot => {
    return {
      address: snapshot.resourceKey,
      value: snapshot.value,
      flow: snapshot.flow,
      sourceOfCurrentValue: snapshot.sourceOfCurrentValue,
      persistStatus: snapshot.persistStatus,
    } satisfies AddressBalanceSnapshot;
  });
}

function buildAddressBalancesSummary(
  snapshots: AddressBalanceSnapshot[],
): AddressBalancesSummary {
  const summary = snapshots.reduce(
    (acc, item) => {
      acc.addresses.push(item.address);

      if (item.flow.isLoading) {
        acc.loadingAddresses.push(item.address);
      }

      if (!item.flow.hasValue) {
        acc.missingAddresses.push(item.address);
      } else {
        acc.hasAnyValue = true;
      }

      if (item.flow.isLoadingWithoutValue) {
        acc.isAnyLoadingWithoutValue = true;
      }

      acc.totalBalance += item.value?.totalBalance || 0;

      return acc;
    },
    {
      addresses: [] as string[],
      loadingAddresses: [] as string[],
      missingAddresses: [] as string[],
      hasAnyValue: false,
      isAnyLoadingWithoutValue: false,
      totalBalance: 0,
    },
  );

  return {
    snapshots,
    flow: {
      addresses: summary.addresses,
      loadingAddresses: summary.loadingAddresses,
      missingAddresses: summary.missingAddresses,
      hasAnyValue: summary.hasAnyValue,
      isAnyLoading: summary.loadingAddresses.length > 0,
      isAnyLoadingWithoutValue: summary.isAnyLoadingWithoutValue,
      hasAllValues:
        snapshots.length > 0 && summary.missingAddresses.length === 0,
    },
    totalBalance: summary.totalBalance,
  } satisfies AddressBalancesSummary;
}

class AddressBalanceStore extends ResourceBaseStore<AddressBalanceResourceValue> {
  constructor() {
    super('addressBalance');
  }

  private normalizeAddress(address?: string) {
    return address?.toLowerCase();
  }

  removeAddressBalance = (
    address: string,
    detail?: Record<string, unknown>,
  ) => {
    const lowerAddress = this.normalizeAddress(address);
    if (!lowerAddress) {
      return false;
    }

    return this.removeResource(lowerAddress, {
      localTargets: buildBalanceLocalTargets(lowerAddress),
      detail,
    });
  };

  private toAddressFlowState(addresses: string[]) {
    const flow = this.getFamilyFlowState(addresses);

    return {
      addresses: flow.resourceKeys,
      loadingAddresses: flow.loadingResourceKeys,
      missingAddresses: flow.missingResourceKeys,
      hasAnyValue: flow.hasAnyValue,
      isAnyLoading: flow.isAnyLoading,
      isAnyLoadingWithoutValue: flow.isAnyLoadingWithoutValue,
      hasAllValues: flow.hasAllValues,
    } satisfies AddressBalancesFlowState;
  }

  getAddressResourceState = (address?: string) => {
    return this.getMeta(this.normalizeAddress(address));
  };

  getAddressValue = (address?: string) => {
    return this.getValue(this.normalizeAddress(address));
  };

  getAddressValueMap = () => this.getValueMap();

  getAddressMetaMap = () => this.getMetaMap();

  getAddressChainList = (address?: string) => {
    return this.getAddressValue(address)?.chainList || [];
  };

  getAddressChainListMap = () => {
    const valueMap = this.getAddressValueMap();
    return Object.keys(valueMap).reduce((acc, address) => {
      acc[address] = valueMap[address]?.chainList || [];
      return acc;
    }, {} as Record<string, ChainWithBalance[]>);
  };

  useAddressResourceState = (address?: string) => {
    return this.useMeta(this.normalizeAddress(address) || '');
  };

  useAddressValue = (address?: string) => {
    return this.useValue(this.normalizeAddress(address) || '');
  };

  useAddressChainList = (address?: string) => {
    const value = this.useAddressValue(address);

    return value?.chainList;
  };

  getAddressFlowState = (address?: string) => {
    return this.getFlowState(this.normalizeAddress(address));
  };

  getAddressesSnapshot = (addresses: string[]) => {
    return buildAddressBalanceSnapshots(
      this.getSnapshots(normalizeBalanceAddresses(addresses)),
    );
  };

  getAddressesBalanceSummary = (addresses: string[]) => {
    return buildAddressBalancesSummary(this.getAddressesSnapshot(addresses));
  };

  useAddressFlowState = (address?: string) => {
    return this.useFlowState(this.normalizeAddress(address) || '');
  };

  useAddressesSnapshot = (addresses: string[]) => {
    const normalizedAddresses = useMemo(
      () => normalizeBalanceAddresses(addresses),
      [addresses],
    );
    const snapshots = this.useSnapshots(normalizedAddresses);

    return useMemo(() => {
      return buildAddressBalanceSnapshots(snapshots);
    }, [snapshots]);
  };

  useAddressesBalanceSummary = (
    addresses: string[],
  ): AddressBalancesSummary => {
    const snapshots = this.useAddressesSnapshot(addresses);

    return useMemo(() => {
      return buildAddressBalancesSummary(snapshots);
    }, [snapshots]);
  };

  getAddressesFlowState = (addresses: string[]) => {
    return this.toAddressFlowState(
      addresses.map(address => address.toLowerCase()),
    );
  };

  syncAppChainTotalsForAddresses = (
    addresses: string[],
    detail?: Record<string, unknown>,
  ) => {
    let hasChanged = false;

    normalizeBalanceAddresses(addresses).forEach(address => {
      const current = this.getAddressValue(address);
      if (!current) {
        return;
      }

      const appChainUsdValue = getAppChainUsdValue(address);
      const totalBalance = current.evmBalance + appChainUsdValue;
      if (current.totalBalance === totalBalance) {
        return;
      }

      hasChanged = true;
      this.applyHydratedValue(
        address,
        {
          ...current,
          totalBalance,
        },
        {
          localTargets: buildBalanceLocalTargets(address),
          detail: {
            source: 'syncAppChainTotalsForAddresses',
            ...detail,
            appChainUsdValue,
            totalBalance,
          },
        },
      );
    });

    return hasChanged;
  };

  useAddressesFlowState = (addresses: string[]) => {
    const normalizedAddresses = useMemo(
      () =>
        Array.from(new Set(addresses.map(address => address.toLowerCase()))),
      [addresses],
    );
    const flow = this.useFamilyFlowState(normalizedAddresses);

    return useMemo(() => {
      return {
        addresses: flow.resourceKeys,
        loadingAddresses: flow.loadingResourceKeys,
        missingAddresses: flow.missingResourceKeys,
        hasAnyValue: flow.hasAnyValue,
        isAnyLoading: flow.isAnyLoading,
        isAnyLoadingWithoutValue: flow.isAnyLoadingWithoutValue,
        hasAllValues: flow.hasAllValues,
      } satisfies AddressBalancesFlowState;
    }, [flow]);
  };
  initStore = async () => {
    await ensureAppChainStoreInitialized();
    const { BalanceEntity } = await loadBalanceEntityModule();
    const result = await BalanceEntity.queryAllBalance();
    const appChainMap = useAppChainStore.getState().appChainMap;

    for (const item of result) {
      const lowerAddress = item.owner_addr.toLowerCase();
      const localTargets = buildBalanceLocalTargets(lowerAddress);
      const appChains = appChainMap[lowerAddress] ?? [];
      const appChainUsdValue = appChains.reduce(
        (acc, appChain) => acc + (appChain.netWorth || 0),
        0,
      );
      const value = buildPersistedBalanceValue(
        {
          total_usd_value: item.balance || 0,
          evm_usd_value: item.evm_usd_value || 0,
          chain_list: item.chain_list,
        },
        appChainUsdValue,
        !!item.isCore,
      );

      this.markHydrateStarted(lowerAddress, {
        localTargets,
        detail: {
          source: 'initStore',
        },
      });
      this.applyHydratedValue(lowerAddress, value, {
        localTargets,
        detail: {
          source: 'initStore',
          appChainUsdValue,
          isCore: !!item.isCore,
          totalBalance: value.totalBalance,
        },
      });
    }
  };

  hydrateCachedBalancesForAccounts = async (
    accounts: Array<Pick<Account, 'address' | 'type'>>,
    options?: { startupFastPath?: boolean },
  ) => {
    if (!accounts.length) {
      return;
    }
    const useStartupFastPath = !!options?.startupFastPath;

    if (!useStartupFastPath) {
      await ensureAppChainStoreInitialized();
    }

    const lowerAddresses = Array.from(
      new Set(accounts.map(item => item.address.toLowerCase())),
    );
    const currentBalanceMap = this.getAddressValueMap();
    const hasAnyMissingBalance = lowerAddresses.some(
      address => !currentBalanceMap[address],
    );

    if (!hasAnyMissingBalance) {
      return;
    }

    const { BalanceEntity } = await loadBalanceEntityModule();
    const coreAddressSet = buildCoreAddressSet(accounts as Account[]);
    const startupBalanceCacheMap = options?.startupFastPath
      ? await BalanceEntity.queryBalanceCacheMapForStartup(
          lowerAddresses.map(address => ({
            owner_addr: address,
            isCore: coreAddressSet.has(address),
          })),
        )
      : null;
    const shouldFallbackStartupPersistedTotal =
      useStartupFastPath &&
      lowerAddresses.some(address => {
        const isCore = coreAddressSet.has(address);
        const cacheBalance =
          startupBalanceCacheMap?.[`${address}-${isCore ? 'core' : 'nocore'}`];

        return !!cacheBalance && !canUseStartupPersistedTotal(cacheBalance);
      });

    if (shouldFallbackStartupPersistedTotal) {
      await ensureAppChainStoreInitialized();
    }

    const missingAddresses = lowerAddresses.filter(address => {
      if (currentBalanceMap[address]) {
        this.markHydrateSkipped(address, {
          localTargets: buildBalanceLocalTargets(address),
          detail: {
            source: 'hydrateCachedBalancesForAccounts',
            hasMemoryValue: true,
          },
        });
        return false;
      }
      this.markHydrateStarted(address, {
        localTargets: buildBalanceLocalTargets(address),
        detail: {
          source: 'hydrateCachedBalancesForAccounts',
        },
      });
      return true;
    });

    const queriedCacheMap = startupBalanceCacheMap
      ? null
      : Object.fromEntries(
          await Promise.all(
            missingAddresses.map(async address => {
              const isCore = coreAddressSet.has(address);
              const cacheBalance = await BalanceEntity.queryBalanceCache(
                address,
                isCore,
              );
              return [address, cacheBalance] as const;
            }),
          ),
        );

    // Apply all hydrated cache entries synchronously in one JS turn so partial
    // sums do not flash intermediate $0 or partial balances.
    for (const address of missingAddresses) {
      const localTargets = buildBalanceLocalTargets(address);
      const isCore = coreAddressSet.has(address);
      const cacheBalance = startupBalanceCacheMap
        ? startupBalanceCacheMap[`${address}-${isCore ? 'core' : 'nocore'}`]
        : queriedCacheMap?.[address] || null;

      if (!cacheBalance) {
        this.markHydrateSkipped(address, {
          localTargets,
          detail: {
            source: 'hydrateCachedBalancesForAccounts',
            hasCache: false,
          },
        });
        continue;
      }

      const preferPersistedTotal =
        useStartupFastPath &&
        !shouldFallbackStartupPersistedTotal &&
        canUseStartupPersistedTotal(cacheBalance);
      const appChainUsdValue = preferPersistedTotal
        ? Math.max(
            (Number(cacheBalance.total_usd_value) || 0) -
              (Number(cacheBalance.evm_usd_value) || 0),
            0,
          )
        : getAppChainUsdValue(address);
      const value = buildPersistedBalanceValue(
        cacheBalance,
        appChainUsdValue,
        isCore,
        {
          preferPersistedTotal,
        },
      );

      this.applyHydratedValue(address, value, {
        localTargets,
        detail: {
          source: 'hydrateCachedBalancesForAccounts',
          appChainUsdValue,
          isCore,
          preferPersistedTotal,
          totalBalance: value.totalBalance,
        },
      });
    }
  };

  batchGetTotalBalance = async (
    top10Addresses: string[],
    force = false,
    trace?: BalanceResourceTraceContext,
  ) => {
    if (!top10Addresses.length) {
      return;
    }

    const lowerAddresses = Array.from(
      new Set(top10Addresses.map(item => item.toLowerCase())),
    );
    const diagnostic =
      isNonProductionDiagnosticsEnabled &&
      trace?.scene === 'Home' &&
      trace.requester === 'fetchTotalBalance'
        ? beginAssetDataLoadDiagnostic('home-balance-refresh', 'balance', {
            addressCount: lowerAddresses.length,
            force,
          })
        : null;
    const addresses = await keyringServiceApi.getAllAddresses();
    const coreAddressSet = buildCoreAddressSet(addresses as Account[]);
    diagnostic?.mark('account-scope-resolved', {
      coreAddressCount: coreAddressSet.size,
    });

    const fetchList: Array<{ address: string; isCore: boolean }> = [];
    if (!force) {
      await ensureAppChainStoreInitialized();
    }

    const balanceEntityModule = !force ? await loadBalanceEntityModule() : null;

    if (force) {
      lowerAddresses.forEach(address => {
        fetchList.push({ address, isCore: coreAddressSet.has(address) });
      });
    } else {
      const cacheEntries = lowerAddresses.map(address => ({
        address,
        isCore: coreAddressSet.has(address),
        localTargets: buildBalanceLocalTargets(address),
      }));

      cacheEntries.forEach(({ address, localTargets }) => {
        this.markHydrateStarted(address, {
          localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'batchGetTotalBalance',
              force,
            },
            trace,
          ),
        });
      });

      const cacheResults = await Promise.all(
        cacheEntries.map(async entry => {
          const isExpired = await balanceEntityModule!.BalanceEntity.isExpired(
            entry.address,
            entry.isCore,
          );
          if (isExpired) {
            return { ...entry, isExpired: true as const };
          }
          const cachedBalance =
            await balanceEntityModule!.BalanceEntity.queryBalance(
              entry.address,
              entry.isCore,
            );
          return { ...entry, isExpired: false as const, cachedBalance };
        }),
      );

      // Apply all non-expired cache reads synchronously in one JS turn so
      // Home does not project incremental partial sums across await points.
      cacheResults.forEach(entry => {
        if (!entry.isExpired) {
          const appChainUsdValue = getAppChainUsdValue(entry.address);
          const value = buildPersistedBalanceValue(
            entry.cachedBalance,
            appChainUsdValue,
            entry.isCore,
          );

          this.applyHydratedValue(entry.address, value, {
            localTargets: entry.localTargets,
            detail: buildBalanceTraceDetail(
              {
                source: 'batchGetTotalBalance',
                force,
                isCore: entry.isCore,
                appChainUsdValue,
                totalBalance: value.totalBalance,
              },
              trace,
            ),
          });
          return;
        }

        this.markHydrateSkipped(entry.address, {
          localTargets: entry.localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'batchGetTotalBalance',
              force,
              isCore: entry.isCore,
              reason: 'expired_or_missing',
            },
            trace,
          ),
        });
        fetchList.push({ address: entry.address, isCore: entry.isCore });
      });
    }

    diagnostic?.mark('fetch-targets-resolved', {
      fetchAddressCount: fetchList.length,
    });

    if (!fetchList.length) {
      diagnostic?.finish({
        path: 'local-cache-only',
      });
      return;
    }

    const fetchAddresses = fetchList.map(item => item.address);
    diagnostic?.mark('app-chain-refresh-started', {
      fetchAddressCount: fetchAddresses.length,
    });
    const appChainsReady = useAppChainStore
      .getState()
      .batchGetAppChains(fetchAddresses, force, diagnostic || undefined)
      .then(() => diagnostic?.mark('app-chain-refresh-settled'));
    // Home only waits for the EVM totals: App-Chain values land later through
    // `syncAppChainTotalsForAddresses`, so a slow App-Chain request never
    // holds the Home refresh (and its loading indicator) open.
    const isAppChainInBackground = trace?.scene === 'Home';
    if (isAppChainInBackground) {
      // Mark it handled now; the failure is reported once the EVM round ends.
      appChainsReady.catch(() => undefined);
    } else {
      await appChainsReady;
    }

    const queuedAt = Date.now();
    const queueSizeAtStart = getTotalBalanceQueue.size;
    const queuePendingAtStart = getTotalBalanceQueue.pending;
    const queueWaits: number[] = [];
    const requestDurations: number[] = [];
    diagnostic?.mark('remote-balance-requests-started', {
      queueSizeAtStart,
      queuePendingAtStart,
    });

    const results = await Promise.all(
      fetchList.map(async ({ address, isCore }) => {
        const localTargets = buildBalanceLocalTargets(address);
        const requestId = this.startRemoteFetch(address, {
          localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'batchGetTotalBalance',
              force,
              isCore,
            },
            trace,
          ),
        });

        try {
          const evmBalance = getTotalBalanceQueue.add(async () => {
            queueWaits.push(Date.now() - queuedAt);
            const requestStartedAt = Date.now();
            try {
              return await openapi.getTotalBalanceV2({
                address,
                isCore,
                included_token_uuids: [],
                excluded_token_uuids: [],
                excluded_protocol_ids: [],
                excluded_chain_ids: [],
              });
            } finally {
              requestDurations.push(Date.now() - requestStartedAt);
            }
          });
          const queuedBalance = await evmBalance;
          if (!queuedBalance) {
            throw new Error(
              'address balance remote task returned empty result',
            );
          }

          return {
            ok: true as const,
            address,
            isCore,
            requestId,
            localTargets,
            balance: queuedBalance,
          };
        } catch (error) {
          return {
            ok: false as const,
            address,
            isCore,
            requestId,
            localTargets,
            error,
          };
        }
      }),
    );

    const getAverage = (values: number[]) =>
      values.length
        ? Math.round(
            values.reduce((total, value) => total + value, 0) / values.length,
          )
        : 0;
    const succeededCount = results.filter(result => result.ok).length;
    diagnostic?.mark('remote-balance-requests-settled', {
      fetchAddressCount: fetchList.length,
      succeededCount,
      failedCount: fetchList.length - succeededCount,
      queueWaitAverageMs: getAverage(queueWaits),
      queueWaitMaxMs: Math.max(0, ...queueWaits),
      requestAverageMs: getAverage(requestDurations),
      requestMaxMs: Math.max(0, ...requestDurations),
    });

    const applyStartedAt = Date.now();
    results.forEach(result => {
      if (
        this.getMeta(result.address)?.activeRemoteRequestId !== result.requestId
      ) {
        return;
      }
      if (!result.ok) {
        this.markError(result.address, 'remote', result.error, {
          requestId: result.requestId,
          localTargets: result.localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'batchGetTotalBalance',
              force,
              isCore: result.isCore,
            },
            trace,
          ),
        });
        return;
      }

      const appChainUsdValue = getAppChainUsdValue(
        result.address,
        this.getAddressValue(result.address),
      );
      const { formatBalance, value } = buildRemoteBalancePayload(
        result.balance,
        appChainUsdValue,
        result.isCore,
      );
      const applied = this.applyRemoteValue(
        result.address,
        result.requestId,
        value,
        {
          localTargets: result.localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'batchGetTotalBalance',
              force,
              isCore: result.isCore,
              appChainUsdValue,
              totalBalance: value.totalBalance,
            },
            trace,
          ),
        },
      );

      if (!applied) {
        return;
      }

      this.persistInBackground(
        result.address,
        async () => {
          if (!isAppChainInBackground) {
            return syncBalanceToDb(
              result.address,
              result.isCore,
              formatBalance,
            );
          }
          // Persist the total with the App-Chain value that lands after the
          // EVM total was applied, so the next cold start reads a full total.
          await appChainsReady.catch(() => undefined);
          const current = this.getAddressValue(result.address);
          if (!current || current.evmBalance !== value.evmBalance) {
            // A newer refresh replaced this value and persists its own.
            return;
          }
          const latest = buildRemoteBalancePayload(
            result.balance,
            getAppChainUsdValue(result.address, current),
            result.isCore,
          );
          return syncBalanceToDb(
            result.address,
            result.isCore,
            latest.formatBalance,
          );
        },
        {
          requestId: result.requestId,
          localTargets: result.localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'batchGetTotalBalance',
              force,
              isCore: result.isCore,
              totalBalance: formatBalance.total_usd_value,
            },
            trace,
          ),
        },
      );
    });
    if (isAppChainInBackground) {
      diagnostic?.mark('remote-values-applied', {
        elapsedMs: Date.now() - applyStartedAt,
      });
      // App-Chain totals are merged by the appchain store subscription in
      // `startProcessAddressBalanceEvents` once the new map lands.
      void appChainsReady.then(
        () => {
          diagnostic?.finish({
            path: 'remote-refresh',
          });
        },
        error => {
          diagnostic?.fail({ phase: 'app-chain-refresh' });
          console.error('[balance] background app-chain refresh failed', error);
        },
      );
      return;
    }

    // Propagate a batch failure after clearing the per-address loading states.
    await appChainsReady.catch(error => {
      diagnostic?.fail({ phase: 'app-chain-refresh' });
      throw error;
    });
    diagnostic?.mark('remote-values-applied', {
      elapsedMs: Date.now() - applyStartedAt,
    });
    diagnostic?.finish({
      path: 'remote-refresh',
    });
  };

  getTotalBalance = async (
    address: string,
    force = false,
    trace?: BalanceResourceTraceContext,
  ) => {
    const lowerAddress = address.toLowerCase();

    const addresses = await keyringServiceApi.getAllAddresses();
    const isCore = addresses
      .filter(item => isSameAddress(item.address, address))
      .some(item => CORE_KEYRING_TYPES.includes(item.type as any));
    const localTargets = buildBalanceLocalTargets(lowerAddress);
    let requestId: string | undefined;

    try {
      if (!force) {
        await ensureAppChainStoreInitialized();
        const { BalanceEntity } = await loadBalanceEntityModule();
        this.markHydrateStarted(lowerAddress, {
          localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'getTotalBalance',
              force,
              isCore,
            },
            trace,
          ),
        });

        const isExpired = await BalanceEntity.isExpired(lowerAddress, isCore);
        if (!isExpired) {
          const cachedBalance = await BalanceEntity.queryBalance(
            lowerAddress,
            isCore,
          );
          const appChainUsdValue = getAppChainUsdValue(lowerAddress);
          const value = buildPersistedBalanceValue(
            cachedBalance,
            appChainUsdValue,
            isCore,
          );

          this.applyHydratedValue(lowerAddress, value, {
            localTargets,
            detail: buildBalanceTraceDetail(
              {
                source: 'getTotalBalance',
                force,
                isCore,
                appChainUsdValue,
                totalBalance: value.totalBalance,
              },
              trace,
            ),
          });
          return;
        }

        this.markHydrateSkipped(lowerAddress, {
          localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'getTotalBalance',
              force,
              isCore,
              reason: 'expired_or_missing',
            },
            trace,
          ),
        });
      }

      const appChainBalancePromise = useAppChainStore
        .getState()
        .getAppChains(lowerAddress, force)
        .catch(() => undefined)
        .then(() =>
          getAppChainUsdValue(lowerAddress, this.getAddressValue(lowerAddress)),
        );
      requestId = this.startRemoteFetch(lowerAddress, {
        localTargets,
        detail: buildBalanceTraceDetail(
          {
            source: 'getTotalBalance',
            force,
            isCore,
          },
          trace,
        ),
      });
      const evmBalancePromise = openapi.getTotalBalanceV2({
        address: lowerAddress,
        isCore,
        included_token_uuids: [],
        excluded_token_uuids: [],
        excluded_protocol_ids: [],
        excluded_chain_ids: [],
      });
      const [balance, appChainUsdValue] = await Promise.all([
        evmBalancePromise,
        appChainBalancePromise,
      ]);
      const { formatBalance, value } = buildRemoteBalancePayload(
        balance,
        appChainUsdValue,
        isCore,
      );
      const applied = this.applyRemoteValue(lowerAddress, requestId, value, {
        localTargets,
        detail: buildBalanceTraceDetail(
          {
            source: 'getTotalBalance',
            force,
            isCore,
            appChainUsdValue,
            totalBalance: value.totalBalance,
          },
          trace,
        ),
      });

      if (!applied) {
        return;
      }

      this.persistInBackground(
        lowerAddress,
        () => syncBalanceToDb(lowerAddress, isCore, formatBalance),
        {
          requestId,
          localTargets,
          detail: buildBalanceTraceDetail(
            {
              source: 'getTotalBalance',
              force,
              isCore,
              totalBalance: formatBalance.total_usd_value,
            },
            trace,
          ),
        },
      );
    } catch (error) {
      this.markError(lowerAddress, requestId ? 'remote' : 'hydrate', error, {
        requestId,
        localTargets,
        detail: buildBalanceTraceDetail(
          {
            source: 'getTotalBalance',
            force,
            isCore,
          },
          trace,
        ),
      });
      throw error;
    }
  };

  computeTotalBalance = (
    addresses: string[],
    balanceAccounts: AccountsBalanceState['balance'] = balanceAccountsStore.getState()
      .balance,
  ) => {
    let total = 0;
    let totalEvm = 0;

    addresses.forEach(address => {
      const account = balanceAccounts[address.toLowerCase()];
      total += Number(account?.balance) || 0;
      totalEvm += Number(account?.evmBalance) || 0;
    });

    return { total, totalEvm };
  };

  useLoadBalanceFromApiStage = () => {
    const selectedAddresses = balanceAccountsStore(s => s.selectedAddresses);
    const hasResolvedSelection = balanceAccountsStore(
      s => s.hasResolvedSelection,
    );
    const isAnyBalanceLoadingWithoutValue = balanceAccountsStore(
      s => s.isAnyBalanceLoadingWithoutValue,
    );
    const isLoading =
      !hasResolvedSelection ||
      (selectedAddresses.length > 0 && isAnyBalanceLoadingWithoutValue);
    const loadBalanceFromApiStage: LoadBalanceStage = isLoading
      ? 'loading'
      : 'finished';

    return { loadBalanceFromApiStage };
  };

  // A Home caller joining an in-flight refresh uses that round's selection too.
  private readonly readRefreshAddresses: Partial<
    Record<FetchTotalBalanceType, () => Promise<string[] | undefined>>
  > = {};

  fetchTotalBalance = makeSWRKeyAsyncFunc(
    async (fetchType: FetchTotalBalanceType) => {
      const retBalances = {} as Record<string, BalanceAccountType>;
      try {
        console.debug('[perf] fetchTotalBalance:: fetchType', fetchType);

        if (fetchType === 'from_local_cache') {
          const current = balanceAccountsStore.getState();
          if (!current.selectedAddresses.length) {
            return retBalances;
          }

          const nextBalance = buildBalanceAccountsFromSelectedState(
            current.balance,
            addressBalanceStore.getAddressValueMap(),
            current.selectedAddresses,
          );
          const derivedState = buildSelectedBalanceDerivedState(
            current.selectedAddresses,
            nextBalance,
          );

          setAccountsBalanceState(
            prev => ({
              ...prev,
              balance: nextBalance,
              hasResolvedSelection:
                prev.hasResolvedSelection || derivedState.hasAnyBalanceValue,
              ...derivedState,
            }),
            {
              source: 'manual_refresh',
            },
          );

          return nextBalance;
        }

        const selection = getAccountBalanceSelectionSnapshot();
        this.readRefreshAddresses[fetchType] = async () => {
          const resolved = await selection;
          return resolved &&
            resolved.scopeKey === getAccountBalanceSelectionScopeKey()
            ? resolved.snapshot.selectedAddresses
            : undefined;
        };
        const resolvedSelection = await selection;
        if (!resolvedSelection) {
          return retBalances;
        }
        const { snapshot: selectionSnapshot, scopeKey: selectionScopeKey } =
          resolvedSelection;
        if (selectionScopeKey !== getAccountBalanceSelectionScopeKey()) {
          return retBalances;
        }
        const { selectedAccounts, selectedAddresses } = selectionSnapshot;

        if (selectedAccounts.length) {
          await this.batchGetTotalBalance(
            selectedAddresses,
            fetchType === 'from_api',
            {
              scene: 'Home',
              requester: 'fetchTotalBalance',
              endpoint: 'openapi.getTotalBalanceV2',
            },
          );
        }

        if (selectionScopeKey !== getAccountBalanceSelectionScopeKey()) {
          return retBalances;
        }

        Object.assign(
          retBalances,
          await applyAccountBalanceSelectionSnapshot(selectionSnapshot, {
            hydrate: false,
            source: 'manual_refresh',
          }),
        );
      } catch (e) {
        console.error('fetchTotalBalance  error', e);
      } finally {
        delete this.readRefreshAddresses[fetchType];
      }

      return retBalances;
    },
    ctx => {
      return `fetchTotalBalance-${
        ctx.args[0]
      }-${getAccountBalanceSelectionScopeKey()}`;
    },
  );

  useAccountsBalanceTrigger = () => {
    const lastTimeStamps = useRef<number>(0);
    const isNeedFetchData = useCallback(() => {
      const currentTime = Date.now();
      const diff = currentTime - lastTimeStamps.current;
      if (diff > CACHE_TIME) {
        lastTimeStamps.current = currentTime;
        return true;
      }
      return false;
    }, []);

    const triggerUpdate = useCallback(
      async (
        options?: boolean | AccountsBalanceTriggerOptions,
        onSelected?: (addresses?: string[]) => Promise<void>,
      ) => {
        const forceFromApi =
          typeof options === 'boolean' ? options : !!options?.forceFromApi;
        const localOnly = typeof options === 'object' && !!options.localOnly;
        const preferCache =
          typeof options === 'object' && !!options.preferCache;
        const isForceFetchFromApi =
          !localOnly && !preferCache && (forceFromApi || isNeedFetchData());
        const fetchType: FetchTotalBalanceType = localOnly
          ? 'from_local_cache'
          : isForceFetchFromApi
          ? 'from_api'
          : 'from_cache';

        console.debug('[perf] triggerUpdate fetchTotalBalance', fetchType);
        if (forceFromApi) {
          lastTimeStamps.current = Date.now();
        }
        const balance = this.fetchTotalBalance(fetchType);
        if (onSelected && !localOnly) {
          Promise.resolve(this.readRefreshAddresses[fetchType]?.())
            .catch(() => undefined)
            .then(onSelected)
            .catch(console.error);
        }
        return balance;
      },
      [isNeedFetchData],
    );

    return {
      triggerUpdate,
    };
  };
}

export interface BalanceAccountType {
  address: string;
  balance: number;
  evmBalance: number;
  type: KeyringTypeName;
  brandName: string;
  alias?: string;
  aliasName?: string;
}

export type AccountsBalanceState = {
  balance: Record<string, BalanceAccountType>;
  selectedAddresses: string[];
  selectionScopeKey: string;
  hasResolvedSelection: boolean;
  hasResolvedMatteredAccountLength: boolean;
  matteredAccountLength: number;
  totalBalance: number;
  hasAnyBalanceValue: boolean;
  hasAllBalanceValue: boolean;
  isAnyBalanceLoading: boolean;
  isAnyBalanceLoadingWithoutValue: boolean;
  isAnyBalanceFetchingRemote: boolean;
};

export type AccountBalanceSelectionSnapshot = {
  selectedAccounts: Account[];
  selectedAddresses: string[];
  matteredAccountLength: number;
  persistSelection?: boolean;
};

type AccountBalanceSelectionSnapshotGetter =
  () => Promise<AccountBalanceSelectionSnapshot>;
type AccountBalanceSelectionScopeKeyGetter = () => string;

export type LoadBalanceStage = 'idle' | 'loading' | 'finished';

type FetchTotalBalanceType = 'from_local_cache' | 'from_cache' | 'from_api';

type AccountsBalanceTriggerOptions = {
  forceFromApi?: boolean;
  preferCache?: boolean;
  localOnly?: boolean;
};

type AccountsBalanceChangeSource =
  | 'manual_refresh'
  | 'balance_changed'
  | 'accounts_changed';

type AccountsBalanceEventBusListeners = {
  SELECTION_CHANGED: (ctx: {
    prevAddresses: string[];
    nextAddresses: string[];
    balance: AccountsBalanceState['balance'];
    matteredAccountLength: number;
    source: AccountsBalanceChangeSource;
  }) => void;
  BALANCE_CHANGED: (ctx: {
    addresses: string[];
    changedAddresses: string[];
    balance: AccountsBalanceState['balance'];
    source: AccountsBalanceChangeSource;
  }) => void;
};

const { EventEmitter: AccountsBalanceEE } =
  makeJsEEClass<AccountsBalanceEventBusListeners>();

export const balanceAccountsStore = zCreate(
  zMutative<AccountsBalanceState>(() => ({
    balance: {},
    selectedAddresses: getCachedHomeSelectedAddresses(),
    selectionScopeKey: '',
    hasResolvedSelection: false,
    hasResolvedMatteredAccountLength: false,
    matteredAccountLength: 0,
    totalBalance: 0,
    hasAnyBalanceValue: false,
    hasAllBalanceValue: false,
    isAnyBalanceLoading: false,
    isAnyBalanceLoadingWithoutValue: false,
    isAnyBalanceFetchingRemote: false,
  })),
);

export const accountsBalanceEvents = new AccountsBalanceEE();

const CACHE_TIME = HOME_REFRESH_INTERVAL;
const ACCOUNT_BALANCE_SELECTION_GETTER_WAIT_TIMEOUT_MS = 3000;
let hasStartedAddressBalanceLifecycle = false;
let accountBalanceSelectionSnapshotGetter: AccountBalanceSelectionSnapshotGetter | null =
  null;
let accountBalanceSelectionScopeKeyGetter: AccountBalanceSelectionScopeKeyGetter | null =
  null;
// Wait briefly for deferred selection registration, then fail open.
let resolveAccountBalanceSelectionSnapshotGetterReady: (() => void) | null =
  null;
let accountBalanceSelectionSnapshotGetterReady: Promise<void> | null = null;

export function getSelectedBalanceAddressesSnapshot() {
  const state = balanceAccountsStore.getState();
  return state.selectedAddresses.length
    ? state.selectedAddresses
    : Object.keys(state.balance);
}

export function setAccountBalanceSelectionSnapshotGetter(
  getter: AccountBalanceSelectionSnapshotGetter,
) {
  accountBalanceSelectionSnapshotGetter = getter;
  resolveAccountBalanceSelectionSnapshotGetterReady?.();
  resolveAccountBalanceSelectionSnapshotGetterReady = null;
}

export function setAccountBalanceSelectionScopeKeyGetter(
  getter: AccountBalanceSelectionScopeKeyGetter,
) {
  accountBalanceSelectionScopeKeyGetter = getter;
}

function getAccountBalanceSelectionScopeKey() {
  return (
    accountBalanceSelectionScopeKeyGetter?.() ??
    getHomeAssetSelectionSettingsKey()
  );
}

async function getAccountBalanceSelectionSnapshot() {
  if (!accountBalanceSelectionSnapshotGetter) {
    if (__DEV__) {
      console.warn('account balance selection snapshot getter is not ready');
    }
    accountBalanceSelectionSnapshotGetterReady ??= new Promise<void>(
      resolve => {
        resolveAccountBalanceSelectionSnapshotGetterReady = resolve;
        setTimeout(resolve, ACCOUNT_BALANCE_SELECTION_GETTER_WAIT_TIMEOUT_MS);
      },
    );
    await accountBalanceSelectionSnapshotGetterReady;
    resolveAccountBalanceSelectionSnapshotGetterReady = null;
  }

  // 在 getter 就绪之后再采样 scopeKey，避免延迟注册期间前后 key 格式不一致导致冷启动余额刷新被误中止
  const scopeKey = getAccountBalanceSelectionScopeKey();
  const snapshot = (await accountBalanceSelectionSnapshotGetter?.()) ?? null;
  return snapshot ? { snapshot, scopeKey } : null;
}

function getCachedHomeAddresses(
  key:
    | typeof APP_MMKV_WEAK_KEYS.HOME_TOP10_ADDRESSES
    | typeof APP_MMKV_WEAK_KEYS.HOME_NONPROD_ASSET_SELECTION,
) {
  const cached = appStorage.getItem(key) as string[] | null;
  if (!Array.isArray(cached)) {
    return [];
  }

  return Array.from(
    new Set(
      cached
        .filter(address => typeof address === 'string' && !!address)
        .map(address => address.toLowerCase()),
    ),
  );
}

function getCachedHomeTop10Addresses() {
  return getCachedHomeAddresses(APP_MMKV_WEAK_KEYS.HOME_TOP10_ADDRESSES);
}

type CachedNonprodHomeAssetSelection = {
  topN?: unknown;
  includeWatchAddresses?: unknown;
  addresses?: unknown;
};

function getCachedHomeNonprodAssetSelectionAddresses() {
  const cached = appStorage.getItem(
    APP_MMKV_WEAK_KEYS.HOME_NONPROD_ASSET_SELECTION,
  ) as CachedNonprodHomeAssetSelection | null;
  const settings = getHomeAssetSelectionSettings();

  if (
    !cached ||
    cached.topN !== settings.topN ||
    cached.includeWatchAddresses !== settings.includeWatchAddresses ||
    !Array.isArray(cached.addresses)
  ) {
    return [];
  }

  return Array.from(
    new Set(
      cached.addresses
        .filter(address => typeof address === 'string' && !!address)
        .map(address => address.toLowerCase()),
    ),
  );
}

function getCachedHomeSelectedAddresses() {
  return isHomeAssetSelectionExperimentEnabled()
    ? getCachedHomeNonprodAssetSelectionAddresses()
    : getCachedHomeTop10Addresses();
}

function persistCachedHomeSelectedAddresses(addresses: string[]) {
  const normalizedAddresses = Array.from(
    new Set(addresses.filter(Boolean).map(address => address.toLowerCase())),
  );

  if (isHomeAssetSelectionExperimentEnabled()) {
    const { topN, includeWatchAddresses } = getHomeAssetSelectionSettings();
    appStorage.setItem(APP_MMKV_WEAK_KEYS.HOME_NONPROD_ASSET_SELECTION, {
      topN,
      includeWatchAddresses,
      addresses: normalizedAddresses,
    });
    return;
  }

  appStorage.setItem(
    APP_MMKV_WEAK_KEYS.HOME_TOP10_ADDRESSES,
    normalizedAddresses,
  );
}

const buildBalanceAccountsFromList = (
  accounts: Account[],
  balanceMap: Record<string, IBalanceData>,
) => {
  return accounts.reduce((acc, account) => {
    const lcAddr = account.address.toLowerCase();
    const balance = balanceMap[lcAddr];
    acc[lcAddr] = {
      address: lcAddr,
      balance: balance?.totalBalance || 0,
      evmBalance: balance?.evmBalance || 0,
      type: account.type,
      brandName: account.brandName,
      aliasName: account.aliasName,
    };

    return acc;
  }, {} as AccountsBalanceState['balance']);
};

function areAddressListsEqual(prev: string[], next: string[]) {
  if (prev.length !== next.length) {
    return false;
  }

  return prev.every((address, index) => address === next[index]);
}

function getChangedBalanceAddresses(
  prevBalance: AccountsBalanceState['balance'],
  nextBalance: AccountsBalanceState['balance'],
  selectedAddresses: string[],
) {
  return selectedAddresses.filter(address => {
    const prev = prevBalance[address];
    const next = nextBalance[address];

    return (
      prev?.balance !== next?.balance || prev?.evmBalance !== next?.evmBalance
    );
  });
}

function setAccountsBalanceState(
  valOrFunc: UpdaterOrPartials<AccountsBalanceState>,
  meta?: {
    source: AccountsBalanceChangeSource;
    persistSelection?: boolean;
  },
) {
  const prevState = balanceAccountsStore.getState();
  const { newVal, changed } = resolveValFromUpdater(prevState, valOrFunc, {
    strict: true,
  });
  if (!changed) {
    return;
  }

  // This path produces an already-resolved Zustand partial/state object.
  // Passing it through a Mutative producer wraps every large cache hydration
  // in an unnecessary draft and treats the plain return as a raw return.
  balanceAccountsStore.setState(newVal);

  const nextState = balanceAccountsStore.getState();
  if (nextState === prevState || !meta) {
    return;
  }

  const selectionChanged = !areAddressListsEqual(
    prevState.selectedAddresses,
    nextState.selectedAddresses,
  );
  const changedAddresses = getChangedBalanceAddresses(
    prevState.balance,
    nextState.balance,
    nextState.selectedAddresses,
  );

  if (selectionChanged) {
    if (meta.persistSelection !== false) {
      persistCachedHomeSelectedAddresses(nextState.selectedAddresses);
    }
    accountsBalanceEvents.emit('SELECTION_CHANGED', {
      prevAddresses: prevState.selectedAddresses,
      nextAddresses: nextState.selectedAddresses,
      balance: nextState.balance,
      matteredAccountLength: nextState.matteredAccountLength,
      source: meta.source,
    });
  }

  if (changedAddresses.length) {
    accountsBalanceEvents.emit('BALANCE_CHANGED', {
      addresses: nextState.selectedAddresses,
      changedAddresses,
      balance: nextState.balance,
      source: meta.source,
    });
  }
}

function buildBalanceAccountsFromSelectedState(
  current: AccountsBalanceState['balance'],
  balanceMap: Record<string, IBalanceData>,
  selectedAddresses: string[],
) {
  return selectedAddresses.reduce((acc, address) => {
    const prev = current[address];
    const latest = balanceMap[address];

    acc[address] = {
      address,
      balance: latest?.totalBalance ?? prev?.balance ?? 0,
      evmBalance: latest?.evmBalance ?? prev?.evmBalance ?? 0,
      type: prev?.type || ('' as KeyringTypeName),
      brandName: prev?.brandName || '',
      aliasName: prev?.aliasName,
    };

    return acc;
  }, {} as AccountsBalanceState['balance']);
}

function buildSelectedBalanceDerivedState(
  selectedAddresses: string[],
  balanceAccounts: AccountsBalanceState['balance'],
) {
  const snapshots = addressBalanceStore.getAddressesSnapshot(selectedAddresses);

  return snapshots.reduce(
    (acc, snapshot) => {
      acc.totalBalance += balanceAccounts[snapshot.address]?.balance || 0;

      if (snapshot.flow.hasValue) {
        acc.hasAnyBalanceValue = true;
      }
      if (snapshot.flow.isLoading) {
        acc.isAnyBalanceLoading = true;
      }
      if (snapshot.flow.isLoadingWithoutValue) {
        acc.isAnyBalanceLoadingWithoutValue = true;
      }
      if (snapshot.flow.isFetchingRemote) {
        acc.isAnyBalanceFetchingRemote = true;
      }

      return acc;
    },
    {
      totalBalance: 0,
      hasAnyBalanceValue: false,
      hasAllBalanceValue:
        snapshots.length > 0 &&
        snapshots.every(snapshot => snapshot.flow.hasValue),
      isAnyBalanceLoading: false,
      isAnyBalanceLoadingWithoutValue: false,
      isAnyBalanceFetchingRemote: false,
    },
  );
}

export function commitAccountBalanceSelectionSnapshot(
  {
    selectedAccounts,
    selectedAddresses,
    matteredAccountLength,
    persistSelection,
  }: AccountBalanceSelectionSnapshot,
  options: {
    source: AccountsBalanceChangeSource;
  },
) {
  const nextBalance = buildBalanceAccountsFromList(
    selectedAccounts,
    addressBalanceStore.getAddressValueMap(),
  );

  setAccountsBalanceState(
    prev => ({
      ...prev,
      balance: nextBalance,
      selectedAddresses,
      selectionScopeKey: getAccountBalanceSelectionScopeKey(),
      hasResolvedSelection: true,
      hasResolvedMatteredAccountLength: true,
      matteredAccountLength,
      ...buildSelectedBalanceDerivedState(selectedAddresses, nextBalance),
    }),
    {
      source: options.source,
      persistSelection,
    },
  );

  return nextBalance;
}

export async function applyAccountBalanceSelectionSnapshot(
  snapshot: AccountBalanceSelectionSnapshot,
  options: {
    hydrate: boolean;
    source: AccountsBalanceChangeSource;
  },
) {
  if (options.hydrate) {
    await addressBalanceStore.hydrateCachedBalancesForAccounts(
      snapshot.selectedAccounts,
    );
  }

  return commitAccountBalanceSelectionSnapshot(snapshot, options);
}

export const syncBalanceAccountStore = () => {
  const state = balanceAccountsStore.getState();
  if (!state.selectedAddresses.length) {
    return;
  }

  const nextBalance = buildBalanceAccountsFromSelectedState(
    state.balance,
    addressBalanceStore.getAddressValueMap(),
    state.selectedAddresses,
  );

  setAccountsBalanceState(
    {
      balance: nextBalance,
      ...buildSelectedBalanceDerivedState(state.selectedAddresses, nextBalance),
    },
    {
      source: 'balance_changed',
    },
  );
};

export function startProcessAddressBalanceEvents() {
  if (hasStartedAddressBalanceLifecycle) {
    return;
  }
  hasStartedAddressBalanceLifecycle = true;

  bindKeyringEvent('removedAccount', async account => {
    const removedAccount = account as Account;
    const addresses = await keyringServiceApi.getAllAddresses();
    const stillExists = addresses.some(item => {
      return isSameAddress(item.address, removedAccount.address);
    });

    if (stillExists) {
      return;
    }

    addressBalanceStore.removeAddressBalance(removedAccount.address, {
      source: 'keyringService.removedAccount',
      reason: 'address_deleted',
    });
  }).catch(console.error);

  perfEvents.subscribe('POST_UNLOCK_UI_READY', async () => {
    syncBalanceAccountStore();
  });

  addressBalanceStore.subscribe(() => {
    const current = balanceAccountsStore.getState();
    if (!current.selectedAddresses.length) {
      return;
    }

    const nextBalance = buildBalanceAccountsFromSelectedState(
      current.balance,
      addressBalanceStore.getAddressValueMap(),
      current.selectedAddresses,
    );

    setAccountsBalanceState(
      {
        ...current,
        balance: nextBalance,
        ...buildSelectedBalanceDerivedState(
          current.selectedAddresses,
          nextBalance,
        ),
      },
      {
        source: 'balance_changed',
      },
    );
  });

  let prevAppChainMap = useAppChainStore.getState().appChainMap;
  useAppChainStore.subscribe(state => {
    if (state.appChainMap === prevAppChainMap) {
      return;
    }
    const previousMap = prevAppChainMap;
    prevAppChainMap = state.appChainMap;

    const changedAddresses = Object.keys(state.appChainMap).filter(
      address => state.appChainMap[address] !== previousMap[address],
    );
    if (!changedAddresses.length) {
      return;
    }

    addressBalanceStore.syncAppChainTotalsForAddresses(changedAddresses, {
      trigger: 'appchain_store_changed',
    });
  });
}

export const addressBalanceStore = new AddressBalanceStore();
export default addressBalanceStore;
export {
  getCachedHomeNonprodAssetSelectionAddresses,
  getCachedHomeSelectedAddresses,
  getCachedHomeTop10Addresses,
};
