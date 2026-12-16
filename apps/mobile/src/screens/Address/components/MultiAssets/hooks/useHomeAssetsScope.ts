import { useCallback, useMemo } from 'react';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useHomeEffectiveAddress } from '@/store/homeActiveAddress';
import { findAccountByPriority } from '@/utils/account';
import { getAccountIdentityKey } from '@/utils/isSameAccount';
import { useHomeAssetAccountInfo } from './index';

export type HomeAssetsScope = {
  /** 是否处于单地址模式（含仅 1 个钱包、或选中 Watch/Safe 单地址） */
  isSingleMode: boolean;
  /** 单地址模式下的生效账户；全部钱包模式为 null */
  singleAccount: KeyringAccountWithAlias | null;
  /** 当前资产范围对应的账户集合（单地址含 Watch/Safe，全地址为 Top N 自有钱包） */
  scopedAccounts: KeyringAccountWithAlias[];
  /** 当前资产范围对应的小写去重地址列表（引用稳定） */
  scopedAddresses: string[];
  /** 用于在切址时重置折叠/筛选状态的稳定作用域标识 */
  scopeKey: string;
  /** 基于当前作用域做 O(1) 小写地址查找（零额外账户全表订阅） */
  getAccountByAddress: (
    address?: string,
  ) => KeyringAccountWithAlias | undefined;
};

const EMPTY_ACCOUNTS: KeyringAccountWithAlias[] = [];
const EMPTY_ADDRESSES: string[] = [];

/**
 * 首页 Tab 2（Token / DeFi / NFT）统一地址作用域 Hook。
 * 与 Wallets 列表 / NotMatterAddressDialog 用的 `useHomeAssetAccountInfo` 解耦，
 * 确保单地址（含 Watch / Safe）与全部钱包切换时三列表与顶栏/余额卡严格一致。
 */
export function useHomeAssetsScope(): HomeAssetsScope {
  const effectiveHome = useHomeEffectiveAddress();
  const isSingleMode = !effectiveHome.isUsingAllMode;
  const { myTop10Accounts, myTop10Addresses } = useHomeAssetAccountInfo({
    enabled: !isSingleMode,
  });

  const singleAccount = isSingleMode ? effectiveHome.singleAccount : null;
  const singleLowerAddress = singleAccount?.address?.trim().toLowerCase() || '';

  // 单地址派生与 myTop10 列表解耦，避免单地址模式下其他钱包变动触发 Token/DeFi/NFT 级联重算
  const singleAccounts = useMemo<KeyringAccountWithAlias[]>(
    () => (singleAccount ? [singleAccount] : EMPTY_ACCOUNTS),
    [singleAccount],
  );
  const scopedAccounts = isSingleMode ? singleAccounts : myTop10Accounts;

  const singleAddresses = useMemo<string[]>(
    () => (singleLowerAddress ? [singleLowerAddress] : EMPTY_ADDRESSES),
    [singleLowerAddress],
  );
  const scopedAddresses = isSingleMode ? singleAddresses : myTop10Addresses;

  const singleScopeKey = useMemo(() => {
    const identityKey = getAccountIdentityKey(singleAccount);
    return identityKey ? `single:${identityKey}` : 'single:empty';
  }, [singleAccount]);
  // 排序后再拼接，避免同组 Top-10 仅因余额/置顶微调换序就触发折叠态与滚动位置复位
  const allScopeKey = useMemo(
    () => `all:${[...myTop10Addresses].sort().join(',')}`,
    [myTop10Addresses],
  );
  const scopeKey = isSingleMode ? singleScopeKey : allScopeKey;

  const accountByLowerAddress = useMemo(() => {
    const grouped = new Map<string, KeyringAccountWithAlias[]>();
    scopedAccounts.forEach(account => {
      const lower = account?.address?.toLowerCase();
      if (!lower) {
        return;
      }
      const bucket = grouped.get(lower);
      if (bucket) {
        bucket.push(account);
      } else {
        grouped.set(lower, [account]);
      }
    });
    const resolved = new Map<string, KeyringAccountWithAlias>();
    grouped.forEach((bucket, lower) => {
      const picked =
        bucket.length === 1 ? bucket[0] : findAccountByPriority(bucket);
      if (picked) {
        resolved.set(lower, picked);
      }
    });
    return resolved;
  }, [scopedAccounts]);

  const getAccountByAddress = useCallback(
    (address?: string) => {
      if (!address) {
        return undefined;
      }
      return accountByLowerAddress.get(address.toLowerCase());
    },
    [accountByLowerAddress],
  );

  return {
    isSingleMode,
    singleAccount,
    scopedAccounts,
    scopedAddresses,
    scopeKey,
    getAccountByAddress,
  };
}
