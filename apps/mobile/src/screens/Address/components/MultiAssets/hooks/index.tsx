import {
  accountEvents,
  isDirectlySignableAccount,
  isHardwareAccount,
} from '@/core/apis/account';
import { openapi } from '@/core/request';
import { perfEvents } from '@/core/utils/perf';
import { KeyringAccountWithAlias, storeApiAccounts } from '@/hooks/account';
import { useHomeAssetSelectionSettings } from '@/hooks/appSettings';
import { DEFAULT_HOME_ASSET_TOP_N } from '@/constant/homeAssetSelection';
import { useCreationWithShallowCompare } from '@/hooks/common/useMemozied';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import accountStore from '@/store/account';
import addressBalanceStore, { balanceAccountsStore } from '@/store/balance';
import {
  pickHomeAccountSelectionFromAddresses,
  pickHomeAccountSelectionFromSortedAccounts,
} from '@/store/homePortfolio/accountSelection';
import { useSortAddressList } from '@/screens/Address/useSortAddressList';
import { filterMyAccounts } from '@/utils/account';
import { eventBus, EVENTS } from '@/utils/events';
import { getAccountIdentityKey } from '@/utils/isSameAccount';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { useEffect, useRef } from 'react';
import useAsyncFn from 'react-use/lib/useAsyncFn';
import useAppChainStore from '@/store/appchain';
import { makeMutable } from 'react-native-reanimated';

/**
 * Shared flag: a home-tab horizontal transition is in flight. Written on the
 * UI thread by the scene pager and read from worklets in rows/cards, so it has
 * to be a real shared value rather than a plain object.
 */
export const isTabsSwiping = makeMutable(false);

const EMPTY_SELECTED_ADDRESSES: string[] = [];
const EMPTY_ACCOUNTS: KeyringAccountWithAlias[] = [];

type UseAccountInfoOptions = {
  useHomeAssetSelectionPolicy?: boolean;
  /** 传 false 时跳过全量账户与 balanceAccountsStore 订阅/排序（用于首页单地址模式） */
  enabled?: boolean;
};

export function useAccountInfo(options?: UseAccountInfoOptions) {
  const enabled = options?.enabled ?? true;
  const accounts = useActivityStore(
    accountStore.useStore,
    state => (enabled ? state.accounts : EMPTY_ACCOUNTS),
    Object.is,
    { storeLabel: 'account-info-accounts' },
  );
  const fetchAccounts = storeApiAccounts.fetchAccounts;
  const {
    topN: configuredTopN,
    includeWatchAddresses: configuredIncludeWatchAddresses,
    isExperimentEnabled: configuredHomeAssetSelectionExperimentEnabled,
  } = useHomeAssetSelectionSettings();
  const useHomeAssetSelectionPolicy = !!options?.useHomeAssetSelectionPolicy;
  const topN = useHomeAssetSelectionPolicy
    ? configuredTopN
    : DEFAULT_HOME_ASSET_TOP_N;
  const includeWatchAddresses =
    useHomeAssetSelectionPolicy && configuredIncludeWatchAddresses;
  const isHomeAssetSelectionExperimentEnabled =
    enabled &&
    useHomeAssetSelectionPolicy &&
    configuredHomeAssetSelectionExperimentEnabled;
  const selectedAddresses = useActivityStore(
    balanceAccountsStore,
    state =>
      isHomeAssetSelectionExperimentEnabled
        ? state.selectedAddresses
        : EMPTY_SELECTED_ADDRESSES,
    Object.is,
    { storeLabel: 'account-info-selected-addresses' },
  );
  // 仅当 balanceAccountsStore 的提交快照属于「全部钱包」作用域时才复用，避免切回全地址时短暂读到旧单地址
  const hasResolvedAllModeSelection = useActivityStore(
    balanceAccountsStore,
    state =>
      isHomeAssetSelectionExperimentEnabled &&
      state.hasResolvedSelection &&
      (!state.selectionScopeKey || state.selectionScopeKey.endsWith('::all')),
    Object.is,
    { storeLabel: 'account-info-all-selection-ready' },
  );

  const myAccounts = useCreationWithShallowCompare(
    () => filterMyAccounts(accounts),
    [accounts],
  );

  const sortedList = useSortAddressList(
    includeWatchAddresses ? accounts : myAccounts,
  );
  const {
    myTop10Accounts,
    myTop10Addresses,
    myTop10Records,
    myNotTop10Accounts,
  } = useCreationWithShallowCompare(() => {
    const selection =
      isHomeAssetSelectionExperimentEnabled && hasResolvedAllModeSelection
        ? pickHomeAccountSelectionFromAddresses(sortedList, selectedAddresses)
        : pickHomeAccountSelectionFromSortedAccounts(sortedList, {
            topN,
            uniqueAddresses: isHomeAssetSelectionExperimentEnabled,
          });

    return {
      myTop10Accounts: selection.selectedAccounts,
      myTop10Addresses: selection.selectedAddresses,
      myTop10Records: selection.selectedAddressRecords,
      myNotTop10Accounts: selection.restAccounts,
    };
  }, [
    hasResolvedAllModeSelection,
    isHomeAssetSelectionExperimentEnabled,
    topN,
    selectedAddresses,
    sortedList,
  ]);

  const stableTop10Addresses = useCreationWithShallowCompare(
    () => myTop10Addresses,
    myTop10Addresses,
  );

  const { hasWatchAddress, hasSafeAddress, gnosisAccounts, watchAccounts } =
    useCreationWithShallowCompare(() => {
      const ret = {
        hasWatchAddress: false,
        hasSafeAddress: false,
        gnosisAccounts: [] as KeyringAccountWithAlias[],
        watchAccounts: [] as KeyringAccountWithAlias[],
      };

      accounts.forEach(account => {
        if (account.type === KEYRING_CLASS.WATCH) {
          ret.hasWatchAddress = true;
          ret.watchAccounts.push(account);
        } else if (account.type === KEYRING_CLASS.GNOSIS) {
          ret.hasSafeAddress = true;
          ret.gnosisAccounts.push(account);
        }
      });

      return ret;
    }, [accounts]);

  const notMatteredAccounts = useCreationWithShallowCompare(() => {
    if (includeWatchAddresses) {
      return myNotTop10Accounts;
    }
    return [...myNotTop10Accounts, ...gnosisAccounts, ...watchAccounts];
  }, [
    includeWatchAddresses,
    myNotTop10Accounts,
    gnosisAccounts,
    watchAccounts,
  ]);

  return {
    myTop10Accounts,
    myTop10Addresses: stableTop10Addresses,
    myTop10Records,
    myNotTop10Accounts,
    notMatteredAccounts,
    gnosisAccounts,
    watchAccounts,
    list: sortedList,
    hasWatchAddress,
    hasSafeAddress,
    fetchAccounts,
    rawAllAccounts: accounts,
    matteredAccountCount: includeWatchAddresses
      ? sortedList.length
      : filterMyAccounts(sortedList).length,
  };
}

export function useHomeAssetAccountInfo(options?: { enabled?: boolean }) {
  return useAccountInfo({
    useHomeAssetSelectionPolicy: true,
    enabled: options?.enabled,
  });
}

function isAccountToShowReceiveTip(account: KeyringAccountWithAlias) {
  return isDirectlySignableAccount(account) || isHardwareAccount(account);
}

async function getShowReceiveAddressTip(
  caredAccount?: KeyringAccountWithAlias | null,
) {
  let targetAccount = caredAccount;
  if (targetAccount) {
    if (!isAccountToShowReceiveTip(targetAccount)) {
      return null;
    }
  } else {
    const accounts = filterMyAccounts(
      await storeApiAccounts.fetchAccounts(),
    ).filter(isAccountToShowReceiveTip);
    if (accounts.length !== 1 || !accounts[0]) {
      return null;
    }
    targetAccount = accounts[0];
  }

  const { address } = targetAccount;
  const evmBalance =
    addressBalanceStore.getAddressValue(address)?.evmBalance ??
    targetAccount.evmBalance ??
    0;
  if (evmBalance !== 0) {
    return null;
  }

  const appChains = await useAppChainStore.getState().getAppChains(address);
  if (
    appChains?.some(chain =>
      typeof chain.netWorth === 'number'
        ? chain.netWorth > 0
        : !!chain.netWorth,
    )
  ) {
    return null;
  }

  try {
    const { desc } = await openapi.addrDesc(address);
    return desc.born_at == null ? targetAccount : null;
  } catch (error) {
    console.warn('Failed to fetch address desc', error);
    return null;
  }
}

export function useAccountHomeShowReceiveTip(
  caredAccount?: KeyringAccountWithAlias | null,
) {
  const scopeKey = getAccountIdentityKey(caredAccount) || 'all';
  const caredAccountRef = useRef(caredAccount);
  caredAccountRef.current = caredAccount;
  const [asyncResult, detect] = useAsyncFn(
    async () => ({
      scopeKey,
      account: await getShowReceiveAddressTip(caredAccountRef.current),
    }),
    [scopeKey],
  );

  if (asyncResult.error) {
    console.error('Failed to get show receive address tip', asyncResult.error);
  }

  // useAsyncFn retains the previous value during refresh, including the first render after a switch.
  const result =
    asyncResult.value?.scopeKey === scopeKey ? asyncResult.value : null;
  const targetAccount = result?.account ? caredAccount ?? result.account : null;
  const targetLowerAddress = targetAccount?.address.toLowerCase();
  const hasLiveEvmBalance = useActivityStore(
    addressBalanceStore.useStore,
    state =>
      targetLowerAddress
        ? (state.valueMap[targetLowerAddress]?.evmBalance ?? 0) > 0
        : false,
    Object.is,
    { storeLabel: 'home-receive-tip-has-balance' },
  );

  useEffect(() => {
    const onRefresh = () => {
      detect();
    };
    onRefresh();
    eventBus.addListener(EVENTS.TX_COMPLETED, onRefresh);
    const subscriptions = [
      perfEvents.subscribe('HOME_WILL_BE_REFRESHED_MANUALLY', onRefresh),
    ];
    if (scopeKey === 'all') {
      subscriptions.push(
        accountEvents.subscribe('ACCOUNT_ADDED', onRefresh),
        accountEvents.subscribe('ACCOUNT_REMOVED', onRefresh),
      );
    }
    return () => {
      eventBus.removeListener(EVENTS.TX_COMPLETED, onRefresh);
      subscriptions.forEach(sub => sub.remove());
    };
  }, [detect, scopeKey]);

  return {
    accountToShowReceiveTip: hasLiveEvmBalance ? null : targetAccount,
    // 切换钱包后的首次渲染早于 detect()，此时不能提前展示其他引导卡。
    isLoadingAccountToShowReceiveTip:
      !hasLiveEvmBalance &&
      (asyncResult.loading || (!asyncResult.error && !result)),
  };
}
