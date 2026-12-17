import { unionBy } from 'lodash';

import {
  filterMyAccounts,
  getAccountList,
  sortAccountList,
} from '@/core/apis/account';
import { isUnlockSessionValid } from '@/core/apis/lock';
import {
  getHomeAssetSelectionSettings,
  getHomeAssetSelectionSettingsKey,
  isHomeAssetSelectionExperimentEnabled,
  subscribeHomeAssetSelectionSettings,
  type HomeAssetSelectionSettings,
} from '@/hooks/appSettings';
import {
  bindKeyringEventAfterRegistration,
  isKeyringUnlockedSnapshot,
} from '@/core/serviceApi/keyring';
import { traceAndroidInstant } from '@/core/utils/androidTrace';
import type { Account, IPinAddress } from '@/types/account';
import { getAccountIdentityKey } from '@/utils/isSameAccount';
import accountStore from './account';
import addressBalanceStore, {
  commitAccountBalanceSelectionSnapshot,
  type AccountBalanceSelectionSnapshot,
  setAccountBalanceSelectionScopeKeyGetter,
  setAccountBalanceSelectionSnapshotGetter,
  startProcessAddressBalanceEvents,
} from './balance';
import {
  getHomeActiveStateKey,
  homeActiveAddressStore,
  reconcileHomeActiveAddress,
  resolveEffectiveHomeAddress,
} from './homeActiveAddress';
import { pickHomeAccountSelectionFromSortedAccounts } from './homePortfolio/accountSelection';

export function pickSelectedAccountsFromSortedAccounts(
  sortedAccounts: Account[],
  settings: HomeAssetSelectionSettings = getHomeAssetSelectionSettings(),
) {
  const { selectedAccounts, selectedAddresses } =
    pickHomeAccountSelectionFromSortedAccounts(sortedAccounts, {
      topN: settings.topN,
      uniqueAddresses: isHomeAssetSelectionExperimentEnabled(settings),
    });

  return {
    selectedAccounts: unionBy(selectedAccounts, account =>
      account.address.toLowerCase(),
    ),
    selectedAddresses,
  };
}

function getHomeActiveAddressKey() {
  return getHomeActiveStateKey(homeActiveAddressStore.getState());
}

function getHomeBalanceSelectionScopeKey() {
  return `${getHomeAssetSelectionSettingsKey()}::${getHomeActiveAddressKey()}`;
}

async function getMatteredAccountsSnapshot(): Promise<AccountBalanceSelectionSnapshot> {
  const settings = getHomeAssetSelectionSettings();
  // 拉取全量账户以支持首页单地址选中 Watch / Safe；全地址模式仍按 includeWatchAddresses 过滤
  const { sortedAccounts } = await getAccountList({
    filter: 'all',
  });
  return buildScopedAccountsSnapshot(sortedAccounts, settings);
}

function buildScopedAccountsSnapshot(
  accounts: Account[],
  settings: HomeAssetSelectionSettings = getHomeAssetSelectionSettings(),
  pinnedAddresses?: IPinAddress[],
): AccountBalanceSelectionSnapshot {
  const matteredAccounts = settings.includeWatchAddresses
    ? accounts
    : filterMyAccounts(accounts);
  const homeActiveState = homeActiveAddressStore.getState();
  const effectiveHome = resolveEffectiveHomeAddress(homeActiveState, accounts, {
    hasFetchedAccounts: true,
  });
  // 首页手动切进的单地址仅内存态生效、重启恢复 All Wallets，不得写脏冷启动 Top10 缓存
  const persistSelection = homeActiveState.mode === 'all';

  // 首页单地址模式（含 Watch / Safe）直接以当前选中单地址作为资产聚合范围
  if (effectiveHome.mode === 'single' && effectiveHome.singleAccount) {
    return {
      selectedAccounts: [effectiveHome.singleAccount],
      selectedAddresses: [effectiveHome.singleAccount.address.toLowerCase()],
      matteredAccountLength: matteredAccounts.length,
      persistSelection,
    };
  }

  const sortedAccounts = pinnedAddresses
    ? sortAccountList(matteredAccounts, {
        highlightedAddresses: pinnedAddresses,
      })
    : matteredAccounts;
  const { selectedAccounts, selectedAddresses } =
    pickSelectedAccountsFromSortedAccounts(sortedAccounts, settings);

  return {
    selectedAccounts,
    selectedAddresses,
    matteredAccountLength: sortedAccounts.length,
    persistSelection,
  };
}

// 先注册 scopeKey getter 再注册 snapshot getter（后者会唤醒冷启动等待中的 fetchTotalBalance）
setAccountBalanceSelectionScopeKeyGetter(getHomeBalanceSelectionScopeKey);
setAccountBalanceSelectionSnapshotGetter(getMatteredAccountsSnapshot);

const accountBalanceSelectionLifecycleStateRef = {
  promise: null as Promise<void> | null,
  hasSubscribed: false,
  prevAccountsReconcileSignature: '',
  prevSelectionSignature: '',
  syncGeneration: 0,
};

async function initAccountBalanceSelectionLifecycle() {
  console.time('initAccountBalanceSelectionLifecycle');

  try {
    const syncSelectionFromAccounts = async ({
      accountState = accountStore.getState(),
      allowFetchFallback = false,
      fetchRemoteIfNeeded = false,
      hydrateBeforeCommit = false,
    }: {
      accountState?: ReturnType<typeof accountStore.getState>;
      allowFetchFallback?: boolean;
      fetchRemoteIfNeeded?: boolean;
      hydrateBeforeCommit?: boolean;
    } = {}) => {
      const syncGeneration =
        ++accountBalanceSelectionLifecycleStateRef.syncGeneration;
      const canUseStoreSnapshot =
        accountState.hasFetchedAccounts || accountState.accounts.length > 0;
      if (!canUseStoreSnapshot && !allowFetchFallback) {
        return;
      }

      const snapshot = canUseStoreSnapshot
        ? buildScopedAccountsSnapshot(
            accountState.accounts,
            getHomeAssetSelectionSettings(),
            accountState.pinnedAddresses,
          )
        : await getMatteredAccountsSnapshot();

      if (
        syncGeneration !==
        accountBalanceSelectionLifecycleStateRef.syncGeneration
      ) {
        return;
      }

      const memoryBalanceMap = addressBalanceStore.getAddressValueMap?.();
      const hasMissingMemoryBalance =
        !memoryBalanceMap ||
        snapshot.selectedAddresses.some(address => !memoryBalanceMap[address]);

      if (!hydrateBeforeCommit || !hasMissingMemoryBalance) {
        commitAccountBalanceSelectionSnapshot(snapshot, {
          source: 'accounts_changed',
        });
      }

      if (hasMissingMemoryBalance) {
        await addressBalanceStore.hydrateCachedBalancesForAccounts(
          snapshot.selectedAccounts,
        );

        if (
          syncGeneration !==
          accountBalanceSelectionLifecycleStateRef.syncGeneration
        ) {
          return;
        }

        commitAccountBalanceSelectionSnapshot(snapshot, {
          source: 'accounts_changed',
        });
      }

      // 切换首页地址（如切到 Watch / Safe / 非 Top10 地址）时按缓存 TTL 补拉缺失余额
      if (fetchRemoteIfNeeded && snapshot.selectedAddresses.length) {
        await addressBalanceStore.batchGetTotalBalance(
          snapshot.selectedAddresses,
          false,
          {
            scene: 'Home',
            requester: 'homeActiveAddressSwitch',
            endpoint: 'openapi.getTotalBalanceV2',
          },
        );
      }
    };

    const buildAccountsSignature = (accounts: Account[]) =>
      accounts
        .map(account => getAccountIdentityKey(account))
        .sort()
        .join('|');

    const buildSelectionSignature = (
      state: ReturnType<typeof accountStore.getState>,
      accountsSignature = buildAccountsSignature(state.accounts),
    ) => {
      const pinSignature = state.pinnedAddresses
        .map(item => `${item.address.toLowerCase()}::${item.brandName}`)
        .join('|');
      const effectiveHome = resolveEffectiveHomeAddress(
        homeActiveAddressStore.getState(),
        state.accounts,
        { hasFetchedAccounts: state.hasFetchedAccounts },
      );
      return `${accountsSignature}##${pinSignature}##${getHomeActiveStateKey(
        effectiveHome,
      )}`;
    };

    const reconcileAccountsIfNeeded = (
      state: ReturnType<typeof accountStore.getState>,
      accountsSignature: string,
    ) => {
      if (state.isFetchingAccounts) {
        return;
      }
      const nextAccountsReconcileSignature = `${
        state.hasFetchedAccounts ? '1' : '0'
      }:${accountsSignature}`;
      if (
        nextAccountsReconcileSignature ===
        accountBalanceSelectionLifecycleStateRef.prevAccountsReconcileSignature
      ) {
        return;
      }
      accountBalanceSelectionLifecycleStateRef.prevAccountsReconcileSignature =
        nextAccountsReconcileSignature;
      reconcileHomeActiveAddress(state.accounts, {
        hasFetchedAccounts: state.hasFetchedAccounts,
      });
    };

    // 先对账并记录初始签名再挂订阅，避免冷启动对账清掉失效单地址时在订阅里误发一次重复同步
    const initialAccountState = accountStore.getState();
    const initialAccountsSignature = buildAccountsSignature(
      initialAccountState.accounts,
    );
    reconcileAccountsIfNeeded(initialAccountState, initialAccountsSignature);
    accountBalanceSelectionLifecycleStateRef.prevSelectionSignature =
      buildSelectionSignature(initialAccountState, initialAccountsSignature);

    if (!accountBalanceSelectionLifecycleStateRef.hasSubscribed) {
      accountBalanceSelectionLifecycleStateRef.hasSubscribed = true;

      accountStore.subscribe(state => {
        // 仅在账户列表/拉取态真实变更且非拉取中时执行对账，避免新建/导入期间提前把新单地址回退为 all
        const accountsSignature = buildAccountsSignature(state.accounts);
        reconcileAccountsIfNeeded(state, accountsSignature);
        const nextSignature = buildSelectionSignature(state, accountsSignature);

        if (
          nextSignature ===
          accountBalanceSelectionLifecycleStateRef.prevSelectionSignature
        ) {
          return;
        }

        accountBalanceSelectionLifecycleStateRef.prevSelectionSignature =
          nextSignature;
        const effectiveHome = resolveEffectiveHomeAddress(
          homeActiveAddressStore.getState(),
          state.accounts,
          { hasFetchedAccounts: state.hasFetchedAccounts },
        );
        syncSelectionFromAccounts({
          accountState: state,
          fetchRemoteIfNeeded: effectiveHome.mode === 'single',
        }).catch(console.error);
      });

      homeActiveAddressStore.subscribe(() => {
        const state = accountStore.getState();
        const nextSignature = buildSelectionSignature(state);

        if (
          nextSignature ===
          accountBalanceSelectionLifecycleStateRef.prevSelectionSignature
        ) {
          return;
        }

        accountBalanceSelectionLifecycleStateRef.prevSelectionSignature =
          nextSignature;
        syncSelectionFromAccounts({
          accountState: state,
          allowFetchFallback: true,
          fetchRemoteIfNeeded: true,
          hydrateBeforeCommit: true,
        }).catch(console.error);
      });

      subscribeHomeAssetSelectionSettings(() => {
        syncSelectionFromAccounts({
          allowFetchFallback: true,
        }).catch(console.error);
      });
    }

    await syncSelectionFromAccounts({ accountState: initialAccountState });
  } finally {
    console.timeEnd('initAccountBalanceSelectionLifecycle');
  }
}

export async function ensureAccountBalanceSelectionLifecycle() {
  if (!isKeyringUnlockedSnapshot() && !isUnlockSessionValid()) {
    return;
  }

  if (accountBalanceSelectionLifecycleStateRef.promise) {
    return accountBalanceSelectionLifecycleStateRef.promise;
  }

  const promise = initAccountBalanceSelectionLifecycle().catch(error => {
    accountBalanceSelectionLifecycleStateRef.promise = null;
    throw error;
  });
  accountBalanceSelectionLifecycleStateRef.promise = promise;
  await promise;
}

let hasStartedAccountBalanceLifecycle = false;

export function startProcessAccountBalanceEvents() {
  if (hasStartedAccountBalanceLifecycle) {
    return;
  }
  hasStartedAccountBalanceLifecycle = true;

  startProcessAddressBalanceEvents();

  const ensureSelectionLifecycle = () => {
    traceAndroidInstant('global_task.balance_selection_lifecycle.start');
    ensureAccountBalanceSelectionLifecycle()
      .catch(error => {
        traceAndroidInstant('global_task.balance_selection_lifecycle.error', {
          error: error instanceof Error ? error.message : String(error),
        });
        console.error('ensureAccountBalanceSelectionLifecycle::error', error);
      })
      .finally(() => {
        traceAndroidInstant('global_task.balance_selection_lifecycle.end');
      });
  };

  if (isKeyringUnlockedSnapshot() || isUnlockSessionValid()) {
    ensureSelectionLifecycle();
  }

  bindKeyringEventAfterRegistration('unlock', ensureSelectionLifecycle);
}
