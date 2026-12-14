import { AppState } from 'react-native';
import { debounce } from 'lodash';

import { bindKeyringEvent } from '@/core/serviceApi/keyring';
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
import { filterMyAccounts } from '@/utils/account';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

type HomeHistoryState = {
  pendingTxCount: number;
};

const homeHistoryStore = zCreate<HomeHistoryState>(() => ({
  pendingTxCount: 0,
}));

export function useHomePendingTxCount() {
  return useActivityStore(
    homeHistoryStore,
    state => state.pendingTxCount,
    Object.is,
    { storeLabel: 'home-history-badges' },
  );
}

export const refreshSuccessAndFailList = makeAvoidParallelAsyncFunc(
  async () => {
    const top10Addresses = getSelectedBalanceAddressesSnapshot();
    if (!top10Addresses.length) return;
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

function setPendingTxCount(count: number) {
  homeHistoryStore.setState(prev => {
    if (prev.pendingTxCount === count) {
      return prev;
    }
    return { ...prev, pendingTxCount: count };
  });
}

function resolvePendingTxTargetAddresses(): string[] {
  const effectiveHome = getHomeEffectiveAddressSnapshot();
  if (!effectiveHome.isUsingAllMode) {
    const singleAddr = effectiveHome.singleAccount?.address?.toLowerCase();
    return singleAddr ? [singleAddr] : [];
  }

  const balanceState = balanceAccountsStore.getState();
  const isAllBalanceScope =
    !balanceState.selectionScopeKey ||
    balanceState.selectionScopeKey.endsWith('::all');
  if (isAllBalanceScope && balanceState.selectedAddresses.length) {
    return balanceState.selectedAddresses;
  }
  const balanceAddresses = isAllBalanceScope
    ? Object.keys(balanceState.balance)
    : [];
  if (balanceAddresses.length) {
    return Array.from(
      new Set(balanceAddresses.map(addr => addr.toLowerCase())),
    );
  }

  const allAccounts = accountStore.getState().accounts;
  const myAccounts = filterMyAccounts(allAccounts);
  const fallbackAccounts = myAccounts.length ? myAccounts : allAccounts;
  return Array.from(
    new Set(fallbackAccounts.map(acc => acc.address.toLowerCase())),
  );
}

const timeRef: RefLikeObject<ReturnType<typeof setTimeout> | null> = {
  current: null,
};
let fetchVersion = 0;
let lastResolvedAddressesKey = '';

function clearPendingPollTimer() {
  if (timeRef.current) {
    clearTimeout(timeRef.current);
    timeRef.current = null;
  }
}

export const resetFetchHistoryTxCount = async () => {
  const currentVersion = ++fetchVersion;
  clearPendingPollTimer();

  const addresses = resolvePendingTxTargetAddresses();
  const nextAddressesKey = addresses.join(',');
  if (!addresses.length) {
    lastResolvedAddressesKey = '';
    setPendingTxCount(0);
    return;
  }

  let pendingsLength = 0;
  try {
    const res = await transactionHistoryServiceApi.getPendingsAddresses(
      addresses,
    );
    pendingsLength = res.pendingsLength;
  } catch {
    if (currentVersion !== fetchVersion) {
      return;
    }
    if (nextAddressesKey !== lastResolvedAddressesKey) {
      lastResolvedAddressesKey = nextAddressesKey;
      setPendingTxCount(0);
      return;
    }
    if (
      homeHistoryStore.getState().pendingTxCount > 0 &&
      AppState.currentState === 'active'
    ) {
      timeRef.current = setTimeout(() => {
        resetFetchHistoryTxCount().catch(() => {});
      }, 5000);
    }
    return;
  }
  if (currentVersion !== fetchVersion) {
    return;
  }

  lastResolvedAddressesKey = nextAddressesKey;
  setPendingTxCount(pendingsLength);
  if (pendingsLength > 0 && AppState.currentState === 'active') {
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
        if (nextState !== 'active') {
          clearPendingPollTimer();
          return;
        }
        resetFetchHistoryTxCount().catch(() => {});
      });
      bindKeyringEvent('lock', () => {
        ++fetchVersion;
        clearPendingPollTimer();
        setPendingTxCount(0);
      }).catch(() => {});
      resetFetchHistoryTxCount().catch(() => {});
    },
    { label: 'home_history_pending_count' },
  );
}, STARTUP_TASKS.homeHistorySyncListener);
