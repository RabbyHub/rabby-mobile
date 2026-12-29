import { useEffect, useMemo } from 'react';

import { getPreferenceSnapshot } from '@/core/serviceApi/preference';
import type { Account } from '@/core/startupServices/preference';
import type { ChainWithBalance } from '@rabby-wallet/rabby-api/dist/types';
import { CORE_KEYRING_TYPES } from '@rabby-wallet/keyring-utils';
import type { DisplayChainWithWhiteLogo } from '@/utils/chain';
import { formatChainToDisplay, varyAndSortChainItems } from '@/utils/chain';
import type { CHAINS_ENUM, Chain } from '@/constant/chains';
import { coerceFloat } from '@/utils/number';
import { zCreate } from '@/core/utils/reexports';
import addressBalanceStore from '@/store/balance';
import { useAccountStore } from '@/store/account';
import type { AccountStoreState } from '@/store/account';

type MatteredChainBalances = {
  [P in Chain['serverId']]?: DisplayChainWithWhiteLogo;
};
const EMPTY_MATTERED_CHAIN_BALANCES: MatteredChainBalances = {};
const EMPTY_ACCOUNTS: AccountStoreState['accounts'] = [];
const EMPTY_ADDRESSES: string[] = [];
const addrMatteredBalancesStore = zCreate<{
  currentAddress: string;
}>(() => ({
  currentAddress: '',
}));

export function setCurrentCaredAddress(
  address: string,
  options?: { forceFetch?: true },
) {
  const addr = address.toLowerCase();
  addrMatteredBalancesStore.setState(prev => {
    return {
      ...prev,
      currentAddress: address.toLowerCase(),
    };
  });
  const currentAddress = addrMatteredBalancesStore.getState().currentAddress;
  const needFetch =
    options?.forceFetch || address.toLowerCase() !== currentAddress;

  if (needFetch) {
    fetchMatteredChainBalance({ address: addr });
  }
}

const DEFAULT_TESTNET_MATTERED_BALANCES: MatteredChainBalances = {};

function buildMatteredChainBalances(
  chainList: ChainWithBalance[] = [],
): MatteredChainBalances {
  if (!chainList.length) {
    return {};
  }
  const totalUsdValue = chainList.reduce(
    (accu, cur) => accu + coerceFloat(cur.usd_value),
    0,
  );
  if (totalUsdValue <= 0) {
    return {};
  }

  return chainList.reduce((accu, cur) => {
    const curUsdValue = coerceFloat(cur.usd_value);
    if (curUsdValue > 1 && curUsdValue / totalUsdValue > 0.01) {
      accu[cur.id] = formatChainToDisplay(cur);
    }
    return accu;
  }, {} as MatteredChainBalances);
}

function mergeChainListsById(
  chainUSDMap: Record<string, ChainWithBalance[]>,
): ChainWithBalance[] {
  const merged: Record<string, ChainWithBalance> = {};
  Object.values(chainUSDMap).forEach(list => {
    list?.forEach(chain => {
      const existing = merged[chain.id];
      if (existing) {
        existing.usd_value += chain.usd_value;
      } else {
        merged[chain.id] = { ...chain };
      }
    });
  });
  return Object.values(merged);
}

function getChainListByAddress(address?: string) {
  const addr =
    address?.toLowerCase() ||
    addrMatteredBalancesStore.getState().currentAddress;
  if (!addr) {
    return [];
  }
  return addressBalanceStore.getAddressChainList(addr);
}

export function useChainBalances(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true;
  const currentAddress = addrMatteredBalancesStore(s =>
    enabled ? s.currentAddress : '',
  );
  const chainList = addressBalanceStore.useAddressChainList(currentAddress);
  const matteredChainBalances = useMemo(
    () =>
      enabled
        ? buildMatteredChainBalances(chainList || [])
        : EMPTY_MATTERED_CHAIN_BALANCES,
    [chainList, enabled],
  );
  const testnetMatteredChainBalances = DEFAULT_TESTNET_MATTERED_BALANCES;

  return {
    matteredChainBalances,
    testnetMatteredChainBalances,
  };
}

const fetchAllAddressesChainBalance = async (): Promise<{
  matteredChainBalances: MatteredChainBalances;
}> => {
  const chainList = mergeChainListsById(
    addressBalanceStore.getAddressChainListMap(),
  );
  const matteredChainBalances = buildMatteredChainBalances(chainList);
  return {
    matteredChainBalances,
  };
};

const fetchMatteredChainBalance = async ({
  address,
}: {
  address?: string;
  // isTestnet?: boolean;
} = {}): Promise<{
  matteredChainBalances: MatteredChainBalances;
  testnetMatteredChainBalances: MatteredChainBalances;
}> => {
  const chainList = getChainListByAddress(address);
  const matteredChainBalances = buildMatteredChainBalances(chainList);
  const testnetMatteredChainBalances = DEFAULT_TESTNET_MATTERED_BALANCES;

  return {
    matteredChainBalances,
    testnetMatteredChainBalances,
  };
};

// These inputs are already in memory. Route-entry display must not cross a
// Promise boundary merely to read the same pinned chains and balance snapshot.
export const getOrderedChainListSnapshot = (opts: {
  address?: string;
  supportChains?: CHAINS_ENUM[];
}) => {
  const { address, supportChains } = opts || {};
  const pinned = (getPreferenceSnapshot('pinnedChain') || []) as CHAINS_ENUM[];
  let matteredChainBalances: MatteredChainBalances = {};
  try {
    matteredChainBalances = buildMatteredChainBalances(
      getChainListByAddress(address),
    );
  } catch {
    // Preserve the async reader's settled-balance fallback.
  }

  const { matteredList, unmatteredList } = varyAndSortChainItems({
    supportChains,
    pinned,
    matteredChainBalances,
  });

  return {
    matteredList,
    unmatteredList,
    firstChain: matteredList[0],
  };
};

const fetchOrderedChainList = async (
  opts: Parameters<typeof getOrderedChainListSnapshot>[0],
) => getOrderedChainListSnapshot(opts);

export function useLoadMatteredChainBalances({
  account: currentAccount,
  enabled = true,
}: {
  account?: Account | null;
  enabled?: boolean;
}) {
  const currentAccountAddr = currentAccount?.address;

  useEffect(() => {
    setCurrentCaredAddress(currentAccountAddr || '');
  }, [currentAccountAddr]);

  const { matteredChainBalances, testnetMatteredChainBalances } =
    useChainBalances({ enabled });

  return {
    matteredChainBalances,
    testnetMatteredChainBalances,

    fetchAllAddressesChainBalance,

    fetchMatteredChainBalance,
    /** @deprecated */
    getMatteredChainBalance: fetchMatteredChainBalance,

    fetchOrderedChainList,
    /** @deprecated */
    getOrderedChainList: fetchOrderedChainList,
  };
}

export function useMatteredChainBalancesAll(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true;
  const accounts = useAccountStore(s =>
    enabled ? s.accounts : EMPTY_ACCOUNTS,
  );
  const coreAccountAddresses = useMemo(() => {
    if (!enabled) {
      return EMPTY_ADDRESSES;
    }
    return Array.from(
      new Set(
        accounts
          .filter(account => CORE_KEYRING_TYPES.includes(account.type as any))
          .map(account => account.address.toLowerCase()),
      ),
    );
  }, [accounts, enabled]);
  const balanceSnapshots =
    addressBalanceStore.useAddressesSnapshot(coreAccountAddresses);
  const matteredChainBalancesAll = useMemo(() => {
    if (!enabled) {
      return EMPTY_MATTERED_CHAIN_BALANCES;
    }
    return buildMatteredChainBalances(
      mergeChainListsById(
        balanceSnapshots.reduce((acc, snapshot) => {
          acc[snapshot.address] = snapshot.value?.chainList || [];
          return acc;
        }, {} as Record<string, ChainWithBalance[]>),
      ),
    );
  }, [balanceSnapshots, enabled]);

  return { matteredChainBalancesAll };
}
