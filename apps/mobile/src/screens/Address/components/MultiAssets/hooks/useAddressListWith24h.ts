import { useMemo } from 'react';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

import type { KeyringAccountWithAlias } from '@/hooks/account';
import addressBalanceStore from '@/store/balance';
import { balance24hStore } from '@/store/balance24h';
import {
  buildPortfolioAddressChange,
  resolvePortfolioAddressBalance,
} from '@/store/homePortfolio/consistency';

export type AddressWith24hChange = KeyringAccountWithAlias & {
  changPercent?: string;
  isLoss?: boolean;
};

/** 合并实时余额与 24h 涨跌并按总余额降序排列，供 Wallets 页与管理弹窗复用。 */
export function useSortedAddressesWith24h(
  accounts: KeyringAccountWithAlias[],
): AddressWith24hChange[] {
  const addresses = useMemo(
    () => accounts.map(item => item.address.toLowerCase()),
    [accounts],
  );
  const balanceSnapshots = addressBalanceStore.useAddressesSnapshot(addresses);
  const balance24hSnapshots =
    balance24hStore.useAddresses24hBalanceSnapshots(addresses);

  return useMemo(() => {
    const balanceMap: Record<
      string,
      { totalBalance: number; evmBalance: number }
    > = {};
    for (const snapshot of balanceSnapshots) {
      if (snapshot.value) {
        balanceMap[snapshot.address] = snapshot.value;
      }
    }

    const multi24hBalance: Record<string, { total_usd_value?: number }> = {};
    for (const snapshot of balance24hSnapshots) {
      if (snapshot.value) {
        multi24hBalance[snapshot.address] = snapshot.value;
      }
    }

    return accounts
      .map(item => {
        const address = item.address.toLowerCase();
        const account = balanceMap[address];
        const resolvedBalance = resolvePortfolioAddressBalance({
          resource: account,
          fallback: {
            totalBalance: item.balance,
            evmBalance: item.evmBalance,
          },
        });
        const change = buildPortfolioAddressChange({
          currentEvmBalance: account?.evmBalance,
          previousEvmBalance: multi24hBalance[address]?.total_usd_value,
        });
        return {
          ...item,
          balance: resolvedBalance.totalBalance,
          evmBalance: resolvedBalance.evmBalance,
          changPercent: change?.changePercent,
          isLoss: change?.isLoss,
        };
      })
      .sort((a, b) => b.balance - a.balance);
  }, [accounts, balance24hSnapshots, balanceSnapshots]);
}

/** 筛选「More Wallets」按钮叠层头像候选（最多 3 个）。 */
export function pickNotMatterAvatarAccounts(
  notMatteredAccounts: KeyringAccountWithAlias[],
  myTop10Records: Set<string>,
): KeyringAccountWithAlias[] {
  return notMatteredAccounts
    .filter(
      account =>
        account.type === KEYRING_CLASS.WATCH ||
        account.type === KEYRING_CLASS.GNOSIS ||
        !myTop10Records.has(account.address.toLowerCase()),
    )
    .slice(0, 3);
}
