import { useCallback, useEffect, useMemo } from 'react';
import { atom, useAtom } from 'jotai';
import useAsyncFn from 'react-use/lib/useAsyncFn';

import type { KeyringAccountWithAlias } from '@/hooks/account';
import accountStore from '@/store/account';
import { storeApiAccounts, useAccounts } from '@/hooks/account';
import { openapi } from '@/core/request';
import type { ApprovalStatus } from '@rabby-wallet/rabby-api/dist/types';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import PQueue from 'p-queue';
import { useMemoizedFn } from 'ahooks';
import type { Account } from '@/core/startupServices/preference';
import { zCreate } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import { useCreationWithShallowCompare } from '@/hooks/common/useMemozied';
import { HOME_REFRESH_INTERVAL } from '@/constant/home';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import {
  getHomeEffectiveAddressSnapshot,
  useHomeEffectiveAddress,
} from '@/store/homeActiveAddress';

const getApprovalDangerCount = (data: ApprovalStatus[]) =>
  data.reduce(
    (sum, item) =>
      sum + item.nft_approval_danger_cnt + item.token_approval_danger_cnt,
    0,
  );

type SingleAddressApprovalStatus = {
  address: string | null;
  data: ApprovalStatus[];
};

const approvalStatusStore = zCreate<SingleAddressApprovalStatus>(() => ({
  address: null,
  data: [],
}));
function setApprovalState(
  valOrFunc: UpdaterOrPartials<SingleAddressApprovalStatus>,
) {
  approvalStatusStore.setState(prev => {
    const { newVal, changed } = resolveValFromUpdater(prev, valOrFunc, {
      strict: true,
    });

    if (!changed) {
      return prev;
    }

    return newVal;
  });
}

export function useApprovalAlert({
  account: currentAccount,
}: {
  account: Account | null | undefined;
}) {
  const approvalState = useActivityStore(
    approvalStatusStore,
    state => state,
    Object.is,
    { storeLabel: 'single-address-approval-status' },
  );
  const currentAddress = currentAccount?.address.toLowerCase() ?? null;

  const [, loadApprovalStatus] = useAsyncFn(async () => {
    if (
      currentAccount?.address &&
      currentAccount.type !== KEYRING_TYPE.WatchAddressKeyring
    ) {
      try {
        const address = currentAccount.address;
        const data = await openapi.approvalStatus(address);
        setApprovalState({
          address: address.toLowerCase(),
          data,
        });
      } catch (error) {}
    } else {
      setApprovalState({
        address: currentAddress,
        data: [],
      });
    }
    return;
  }, [currentAddress, currentAccount?.type]);

  const approvalRiskAlert = useMemo(() => {
    if (approvalState.address !== currentAddress) {
      return 0;
    }

    return getApprovalDangerCount(approvalState.data);
  }, [approvalState, currentAddress]);

  return {
    loadApprovalStatus,
    approvalRiskAlert,
  };
}

export const FILTER_ACCOUNT_TYPES = [KEYRING_CLASS.WATCH, KEYRING_CLASS.GNOSIS];

interface IApprovalsAlert {
  total: number;
  address2count: {
    [address: string]: number;
  };
  safeAddress2count: {
    [address: string]: number;
  };
  loading: boolean;
}

const queue = new PQueue({
  interval: 1000,
  intervalCap: 10,
  concurrency: 10,
});

async function fetchApprovalAmount(address: string): Promise<number> {
  try {
    const approvalCountRes = await openapi.getApprovalCount(address);
    return approvalCountRes.total_asset_cnt;
  } catch (error) {
    console.error(`Error fetching approval amount for ${address}:`, error);
    return 0;
  }
}

export const approvalDataAtom = atom<Record<string, number>>({});
export const useApprovalsCount = () => {
  const [appprovalInfo, setAppprovalInfo] = useAtom(approvalDataAtom);

  const getAllApprovalCount = useCallback(
    async (displayAccounts: KeyringAccountWithAlias[]) => {
      if (!displayAccounts.length) {
        return;
      }
      displayAccounts.forEach(item => {
        queue.add(async () => {
          try {
            const amount = await fetchApprovalAmount(item.address);

            setAppprovalInfo(prev => ({
              ...prev,
              [item.address]: amount,
            }));
          } catch (error) {
            console.error(`Error processing address ${item.address}:`, error);
            setAppprovalInfo(prev => ({
              ...prev,
              [item.address]: 0,
            }));
          }
        });
      });

      return queue.onIdle();
    },
    [setAppprovalInfo],
  );
  return {
    address2Count: appprovalInfo,
    getAllApprovalCount,
  };
};

// const appprovalsAlertAtom = atom<IApprovalsAlert>({
//   total: 0,
//   address2count: {},
//   loading: false,
// });
const approvalsAlertStore = zCreate<IApprovalsAlert>(() => ({
  total: 0,
  address2count: {},
  safeAddress2count: {},
  loading: false,
}));
function setAlertInfo(valOrFunc: UpdaterOrPartials<IApprovalsAlert>) {
  approvalsAlertStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
      strict: false,
    });

    return { ...prev, ...newVal };
  });
}

let lastTimeStamps = 0;
let lastFetchedAddressKey = '';
let activeRefreshPromise: Promise<void> | null = null;
let activeRefreshAddressKey = '';
let pendingRefreshAccounts: KeyringAccountWithAlias[] | null = null;
let clearVersion = 0;

function getAccountsAddressKey(accounts: readonly KeyringAccountWithAlias[]) {
  return Array.from(new Set(accounts.map(acc => acc.address.toLowerCase())))
    .sort()
    .join(',');
}

const alertQueue = new PQueue({
  interval: 1000,
  intervalCap: 10,
  concurrency: 10,
});

function getDisplayAccounts(accounts: KeyringAccountWithAlias[]) {
  return accounts.filter(acc => !FILTER_ACCOUNT_TYPES.includes(acc.type));
}

function clearApprovalAlertState() {
  clearVersion += 1;
  activeRefreshAddressKey = '';
  pendingRefreshAccounts = null;
  alertQueue.clear();
  lastTimeStamps = 0;
  lastFetchedAddressKey = '';
  setAlertInfo({
    total: 0,
    address2count: {},
    loading: false,
  });
}

async function refreshApprovalAlertCountsForAccounts(
  displayAccounts: KeyringAccountWithAlias[],
  options?: { force?: boolean },
) {
  if (!displayAccounts.length) {
    if (accountStore.getState().hasFetchedAccounts) {
      clearApprovalAlertState();
    }
    return;
  }

  const force = options?.force ?? false;
  const nextAddressKey = getAccountsAddressKey(displayAccounts);

  if (activeRefreshPromise) {
    const targetAddressKey = pendingRefreshAccounts
      ? getAccountsAddressKey(pendingRefreshAccounts)
      : activeRefreshAddressKey;
    if (force || nextAddressKey !== targetAddressKey) {
      pendingRefreshAccounts = displayAccounts;
      alertQueue.clear();
    }
    return activeRefreshPromise;
  }

  const runLoop = async () => {
    let currentAccounts: KeyringAccountWithAlias[] | null = displayAccounts;
    let versionAtStart = clearVersion;
    try {
      while (currentAccounts) {
        const accountsToFetch = currentAccounts;
        versionAtStart = clearVersion;
        activeRefreshAddressKey = getAccountsAddressKey(accountsToFetch);

        // 按小写地址去重，避免同地址多 keyring 重复请求和重复累计 total
        const accountsByLowerAddress = new Map<
          string,
          KeyringAccountWithAlias[]
        >();
        accountsToFetch.forEach(acc => {
          const lowerAddr = acc.address.toLowerCase();
          const bucket = accountsByLowerAddress.get(lowerAddr);
          if (bucket) {
            bucket.push(acc);
          } else {
            accountsByLowerAddress.set(lowerAddr, [acc]);
          }
        });

        const address2count: IApprovalsAlert['address2count'] = {};
        let total = 0;
        let hasFailure = false;
        setAlertInfo(pre => ({
          ...pre,
          loading: true,
        }));
        accountsByLowerAddress.forEach((accGroup, lowerAddr) => {
          alertQueue.add(async () => {
            try {
              const data = await openapi.approvalStatus(lowerAddr);
              if (data) {
                const alertCount = getApprovalDangerCount(data);
                address2count[lowerAddr] = alertCount;
                accGroup.forEach(acc => {
                  address2count[acc.address] = alertCount;
                });
                total += alertCount;
              }
            } catch (error) {
              hasFailure = true;
              console.error(
                `Error fetching approval amount for ${lowerAddr}:`,
                {
                  error,
                },
              );
            }
          });
        });

        await alertQueue.onIdle();

        if (pendingRefreshAccounts) {
          currentAccounts = pendingRefreshAccounts;
          pendingRefreshAccounts = null;
          continue;
        }

        if (clearVersion !== versionAtStart) {
          return;
        }

        if (!hasFailure) {
          lastTimeStamps = Date.now();
          lastFetchedAddressKey = activeRefreshAddressKey;
        }
        setAlertInfo({
          total,
          address2count,
          loading: false,
        });
        currentAccounts = null;
      }
    } catch (error) {
      console.error('get all alert info error', error);
      if (clearVersion === versionAtStart) {
        setAlertInfo({
          total: 0,
          address2count: {},
          loading: false,
        });
      }
    } finally {
      activeRefreshPromise = null;
      activeRefreshAddressKey = '';
      pendingRefreshAccounts = null;
    }
  };

  activeRefreshPromise = runLoop();
  return activeRefreshPromise;
}

export function useApprovalAlertTotal() {
  return useActivityStore(
    approvalsAlertStore,
    state => state.total,
    Object.is,
    { storeLabel: 'home-approval-badge' },
  );
}

const safeAlertFetchedAt = new Map<string, number>();
const safeAlertRequestSeq = new Map<string, number>();

function getActiveSafeSingleAddress() {
  const { isUsingAllMode, singleAccount } = getHomeEffectiveAddressSnapshot();
  return !isUsingAllMode && singleAccount?.type === KEYRING_TYPE.GnosisKeyring
    ? singleAccount.address.toLowerCase()
    : null;
}

async function fetchSafeApprovalAlertCount(
  address: string,
  cacheTime = HOME_REFRESH_INTERVAL,
) {
  const lowerAddr = address.toLowerCase();
  if (!lowerAddr) {
    return;
  }
  const lastAt = safeAlertFetchedAt.get(lowerAddr) ?? 0;
  if (cacheTime > 0 && Date.now() - lastAt <= cacheTime) {
    return;
  }
  const seq = (safeAlertRequestSeq.get(lowerAddr) ?? 0) + 1;
  safeAlertRequestSeq.set(lowerAddr, seq);
  safeAlertFetchedAt.set(lowerAddr, Date.now());
  try {
    const data = await openapi.approvalStatus(lowerAddr);
    if (!data || safeAlertRequestSeq.get(lowerAddr) !== seq) {
      return;
    }
    const count = getApprovalDangerCount(data);
    approvalsAlertStore.setState(prev =>
      prev.safeAddress2count[lowerAddr] === count
        ? prev
        : {
            ...prev,
            safeAddress2count: {
              ...prev.safeAddress2count,
              [lowerAddr]: count,
            },
          },
    );
  } catch (error) {
    if (safeAlertRequestSeq.get(lowerAddr) === seq) {
      safeAlertFetchedAt.delete(lowerAddr);
    }
    console.error(`Error fetching safe approval amount for ${lowerAddr}:`, {
      error,
    });
  }
}

/**
 * 首页 Approvals 卡片角标：
 * - 单地址模式沿用旧单地址页逻辑：Watch 不展示红标，普通钱包和 Safe 展示当前地址自己的风险授权数；
 * - All Wallets 模式沿用旧多地址逻辑：展示全部非 Watch/Safe 自有钱包风险授权总数。
 */
export function useHomeApprovalAlertCount() {
  const { isUsingAllMode, singleAccount } = useHomeEffectiveAddress();
  const address = singleAccount?.address.toLowerCase();
  const type = singleAccount?.type;

  useEffect(() => {
    if (!isUsingAllMode && address && type === KEYRING_TYPE.GnosisKeyring) {
      fetchSafeApprovalAlertCount(address);
    }
  }, [address, isUsingAllMode, type]);

  return useActivityStore(
    approvalsAlertStore,
    state => {
      if (isUsingAllMode) {
        return state.total;
      }
      if (!address || type === KEYRING_TYPE.WatchAddressKeyring) {
        return 0;
      }
      return type === KEYRING_TYPE.GnosisKeyring
        ? state.safeAddress2count[address] ?? 0
        : state.address2count[address] ?? 0;
    },
    Object.is,
    { storeLabel: 'home-approval-badge' },
  );
}

export function triggerApprovalAlertCounts(cacheTime: number) {
  const activeSafeAddress = getActiveSafeSingleAddress();
  if (activeSafeAddress) {
    fetchSafeApprovalAlertCount(activeSafeAddress, cacheTime);
  }

  const displayAccounts = getDisplayAccounts(storeApiAccounts.getAccounts());
  if (!displayAccounts.length) {
    if (accountStore.getState().hasFetchedAccounts) {
      clearApprovalAlertState();
    }
    return;
  }
  if (activeRefreshPromise) {
    void refreshApprovalAlertCountsForAccounts(displayAccounts);
    return;
  }
  const currentMap = approvalsAlertStore.getState().address2count;
  const currentAddressKey = getAccountsAddressKey(displayAccounts);
  const hasUncoveredAccount = displayAccounts.some(
    acc =>
      currentMap[acc.address.toLowerCase()] === undefined &&
      currentMap[acc.address] === undefined,
  );
  const hasAccountSetChanged =
    lastFetchedAddressKey !== '' && currentAddressKey !== lastFetchedAddressKey;
  const currentTime = Date.now();
  const diff = currentTime - lastTimeStamps;
  if (
    !hasUncoveredAccount &&
    !hasAccountSetChanged &&
    lastTimeStamps > 0 &&
    diff <= cacheTime
  ) {
    return;
  }

  refreshApprovalAlertCountsForAccounts(displayAccounts);
}

function collectSafeAddressesToForceRefresh(
  targetAccount?: Pick<Account, 'address' | 'type'> | null,
) {
  const safeAddresses = new Set<string>();
  const activeSafeAddress = getActiveSafeSingleAddress();
  if (activeSafeAddress) {
    safeAddresses.add(activeSafeAddress);
  }
  if (
    targetAccount?.address &&
    targetAccount.type === KEYRING_TYPE.GnosisKeyring
  ) {
    safeAddresses.add(targetAccount.address.toLowerCase());
  }
  return Array.from(safeAddresses);
}

/**
 * 撤销授权提交后仅将缓存标脏（不等交易上链或当前 后端 索引完成就拉旧值），
 * 待用户回到首页聚焦时按最新状态自动重拉。
 */
export function invalidateApprovalAlertCache(
  targetAccount?: Pick<Account, 'address' | 'type'> | null,
) {
  lastTimeStamps = 0;
  collectSafeAddressesToForceRefresh(targetAccount).forEach(addr => {
    safeAlertFetchedAt.delete(addr);
  });
}

export function forceUpdateApprovalAlertCounts(
  targetAccount?: Pick<Account, 'address' | 'type'> | null,
) {
  const safeAddresses = collectSafeAddressesToForceRefresh(targetAccount);
  const regularTask = refreshApprovalAlertCountsForAccounts(
    getDisplayAccounts(storeApiAccounts.getAccounts()),
    { force: true },
  );
  if (!safeAddresses.length) {
    return regularTask;
  }
  return Promise.all([
    regularTask,
    ...safeAddresses.map(addr => fetchSafeApprovalAlertCount(addr, 0)),
  ]);
}

export const useApprovalAlertCounts = (cacheTime: number) => {
  const alertInfo = approvalsAlertStore(s => s);
  const { accounts } = useAccounts({
    disableAutoFetch: true,
  });
  const displayAccounts = useCreationWithShallowCompare(
    () => getDisplayAccounts(accounts),
    [accounts],
  );

  const isNeedFetchData = useMemoizedFn(() => {
    const currentTime = Date.now();
    const diff = currentTime - lastTimeStamps;
    if (diff > cacheTime) {
      lastTimeStamps = currentTime;
      return true;
    }
    return false;
  });

  const getAllApprovalInfo = useCallback(async () => {
    return refreshApprovalAlertCountsForAccounts(displayAccounts);
  }, [displayAccounts]);

  const triggerUpdate = useMemoizedFn(() => {
    if (isNeedFetchData()) {
      refreshApprovalAlertCountsForAccounts(displayAccounts);
    }
  });

  const forceUpdate = useMemoizedFn(
    (targetAccount?: Pick<Account, 'address' | 'type'> | null) => {
      return forceUpdateApprovalAlertCounts(targetAccount);
    },
  );

  useEffect(() => {
    getAllApprovalInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayAccounts?.length]);

  return {
    alertInfo,
    triggerUpdate,
    getAllApprovalInfo,
    forceUpdate,
  };
};
