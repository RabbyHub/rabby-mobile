import { AppState } from 'react-native';
import { debounce } from 'lodash';

import { sortAccountList } from '@/core/apis/account';
import { isUnlockSessionValid } from '@/core/apis/lock';
import {
  bindKeyringEvent,
  isKeyringUnlockedSnapshot,
} from '@/core/serviceApi/keyring';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { makeAvoidParallelAsyncFunc } from '@/core/utils/concurrency';
import {
  getHomePostStartupReady,
  runAfterHomePostStartupReady,
} from '@/core/utils/homeStartupReady';
import { HistoryItemEntity } from '@/databases/entities/historyItem';
import { onAppOrmSyncEvents } from '@/databases/sync/_event';
import { zCreate } from '@/core/utils/reexports';
import { runStartupTask } from '@/core/utils/startupScheduler';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import {
  getHomeAssetSelectionSettings,
  isHomeAssetSelectionExperimentEnabled,
} from '@/hooks/appSettings';
import type { RefLikeObject } from '@/utils/type';
import {
  balanceAccountsStore,
  getSelectedBalanceAddressesSnapshot,
} from '@/store/balance';
import accountStore from '@/store/account';
import {
  getHomeActiveStateKey,
  getHomeEffectiveAddressSnapshot,
  homeActiveAddressStore,
} from '@/store/homeActiveAddress';
import { pickHomeAccountSelectionFromSortedAccounts } from '@/store/homePortfolio/accountSelection';
import { filterMyAccounts } from '@/utils/account';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

type HomeHistoryState = {
  /** 资产页顶部 Pending 图标用：跟随首页当前选中地址（单地址查单地址，All 查 Top 10） */
  pendingTxCount: number;
  /** 首页九宫格 History 卡片角标用：保持线上口径，始终统计 Top 10 自有钱包 */
  allPendingTxCount: number;
};

const homeHistoryStore = zCreate<HomeHistoryState>(() => ({
  pendingTxCount: 0,
  allPendingTxCount: 0,
}));

export function useHomePendingTxCount() {
  return useActivityStore(
    homeHistoryStore,
    state => state.pendingTxCount,
    Object.is,
    { storeLabel: 'home-history-badges' },
  );
}

export function useHomeAllPendingTxCount() {
  return useActivityStore(
    homeHistoryStore,
    state => state.allPendingTxCount,
    Object.is,
    { storeLabel: 'home-history-all-badges' },
  );
}

export const refreshSuccessAndFailList = makeAvoidParallelAsyncFunc(
  async () => {
    const top10Addresses = getSelectedBalanceAddressesSnapshot();
    if (!top10Addresses.length) {
      return;
    }
    const timestamp =
      await transactionHistoryServiceApi.getClearSuccessAndFailListTs();
    const list = await HistoryItemEntity.getUnreadHistoryCount(
      top10Addresses,
      timestamp / 1000,
    );
    await Promise.all(
      list.map(i => {
        const status = i.status ?? 1;
        const id = `${i.owner_addr.toLowerCase()}-${i.txHash}`;
        if (status === 1) {
          return transactionHistoryServiceApi.setSucceedList(id);
        }
        return transactionHistoryServiceApi.setFailedList(id);
      }),
    );
  },
);

function setPendingTxCounts(pendingTxCount: number, allPendingTxCount: number) {
  homeHistoryStore.setState(prev => {
    if (
      prev.pendingTxCount === pendingTxCount &&
      prev.allPendingTxCount === allPendingTxCount
    ) {
      return prev;
    }
    return { pendingTxCount, allPendingTxCount };
  });
}

function isSameAddressList(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((addr, idx) => addr === b[idx]);
}

function resolveTop10PendingAddresses(): string[] {
  const balanceState = balanceAccountsStore.getState();
  const isAllBalanceScope =
    !balanceState.selectionScopeKey ||
    balanceState.selectionScopeKey.endsWith('::all');
  if (isAllBalanceScope && balanceState.selectedAddresses.length) {
    return balanceState.selectedAddresses;
  }

  const { accounts, pinnedAddresses } = accountStore.getState();
  const myAccounts = filterMyAccounts(accounts);
  if (!myAccounts.length) {
    return [];
  }
  const sortedAccounts = sortAccountList(myAccounts, {
    highlightedAddresses: pinnedAddresses,
  });
  const settings = getHomeAssetSelectionSettings();
  const { selectedAddresses } = pickHomeAccountSelectionFromSortedAccounts(
    sortedAccounts,
    {
      topN: settings.topN,
      uniqueAddresses: isHomeAssetSelectionExperimentEnabled(settings),
    },
  );
  return selectedAddresses.map(addr => addr.toLowerCase());
}

const timeRef: RefLikeObject<ReturnType<typeof setTimeout> | null> = {
  current: null,
};
let fetchVersion = 0;

function clearPendingPollTimer() {
  if (timeRef.current) {
    clearTimeout(timeRef.current);
    timeRef.current = null;
  }
}

async function queryPendingsLength(addresses: string[]): Promise<number> {
  if (!addresses.length) {
    return 0;
  }
  const res = await transactionHistoryServiceApi.getPendingsAddresses(
    addresses,
  );
  return res.pendingsLength;
}

export const resetFetchHistoryTxCount = async () => {
  const currentVersion = ++fetchVersion;
  clearPendingPollTimer();

  const top10Addresses = resolveTop10PendingAddresses();
  const effectiveHome = getHomeEffectiveAddressSnapshot();
  const activeAddresses = effectiveHome.isUsingAllMode
    ? top10Addresses
    : effectiveHome.singleAccount?.address
    ? [effectiveHome.singleAccount.address.toLowerCase()]
    : [];

  if (!activeAddresses.length && !top10Addresses.length) {
    setPendingTxCounts(0, 0);
    return;
  }

  let activePendings = 0;
  let allPendings = 0;
  try {
    if (isSameAddressList(activeAddresses, top10Addresses)) {
      activePendings = await queryPendingsLength(top10Addresses);
      allPendings = activePendings;
    } else {
      [activePendings, allPendings] = await Promise.all([
        queryPendingsLength(activeAddresses),
        queryPendingsLength(top10Addresses),
      ]);
    }
  } catch {
    if (currentVersion === fetchVersion) {
      setPendingTxCounts(0, 0);
    }
    return;
  }
  if (currentVersion !== fetchVersion) {
    return;
  }

  setPendingTxCounts(activePendings, allPendings);
  if (
    (activePendings > 0 || allPendings > 0) &&
    AppState.currentState === 'active'
  ) {
    timeRef.current = setTimeout(() => {
      resetFetchHistoryTxCount().catch(() => {});
    }, 5000);
  }
};

const thorttleGetSuccessAndFailList = debounce(refreshSuccessAndFailList, 1000);

runStartupTask(() => {
  onAppOrmSyncEvents({
    taskFor: ['all-history'],
    onRemoteDataUpserted: ctx => {
      switch (ctx.taskFor) {
        case 'all-history':
          thorttleGetSuccessAndFailList();
          break;
        default:
          break;
      }
    },
  });

  // 首页切换 All Wallets / 单地址或全量目标地址变化时，仅在 postStartupReady 后刷新，
  // 避免单地址冷启动在 registration 阶段提前拉起延迟服务 TransactionHistoryService
  let lastHomeAddressKey = getHomeActiveStateKey(
    homeActiveAddressStore.getState(),
  );
  homeActiveAddressStore.subscribe(() => {
    const nextKey = getHomeActiveStateKey(homeActiveAddressStore.getState());
    if (nextKey === lastHomeAddressKey) {
      return;
    }
    lastHomeAddressKey = nextKey;
    if (!getHomePostStartupReady()) {
      return;
    }
    resetFetchHistoryTxCount().catch(() => {});
  });

  let lastBalanceScopeKey = `${
    balanceAccountsStore.getState().selectionScopeKey
  }:${balanceAccountsStore.getState().selectedAddresses.join(',')}`;
  balanceAccountsStore.subscribe(state => {
    const nextKey = `${state.selectionScopeKey}:${state.selectedAddresses.join(
      ',',
    )}`;
    if (nextKey === lastBalanceScopeKey) {
      return;
    }
    lastBalanceScopeKey = nextKey;
    if (!getHomePostStartupReady()) {
      return;
    }
    resetFetchHistoryTxCount().catch(() => {});
  });

  runAfterHomePostStartupReady(
    () => {
      AppState.addEventListener('change', nextState => {
        if (
          nextState !== 'active' ||
          (!isKeyringUnlockedSnapshot() && !isUnlockSessionValid()) ||
          !getHomePostStartupReady()
        ) {
          clearPendingPollTimer();
          return;
        }
        resetFetchHistoryTxCount().catch(() => {});
      });
      bindKeyringEvent('lock', () => {
        ++fetchVersion;
        clearPendingPollTimer();
        setPendingTxCounts(0, 0);
      }).catch(() => {});
      resetFetchHistoryTxCount().catch(() => {});
    },
    { label: 'home_history_pending_count' },
  );
}, STARTUP_TASKS.homeHistorySyncListener);
