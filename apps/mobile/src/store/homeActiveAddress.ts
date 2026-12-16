import {
  KEYRING_CLASS,
  type KeyringAccount,
} from '@rabby-wallet/keyring-utils';
import { zCreate } from '@/core/utils/reexports';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import accountStore from '@/store/account';
import type { Account, KeyringAccountWithAlias } from '@/types/account';
import { getAccountIdentityKey, isSameAccount } from '@/utils/isSameAccount';

type HomeAddressMode = 'all' | 'single';

type HomeActiveAddressState = {
  mode: HomeAddressMode;
  singleAccount: KeyringAccount | null;
};

export type EffectiveHomeAddress<
  TAccount extends KeyringAccount = KeyringAccountWithAlias,
> = {
  mode: HomeAddressMode;
  singleAccount: TAccount | null;
  canUseAllMode: boolean;
  isUsingAllMode: boolean;
  /** `useHomeEffectiveAddress` 透出：账户列表是否已完成首轮解析（避免冷启动 1 钱包短暂闪 All Wallets UI） */
  hasResolvedAccounts?: boolean;
};

type ResolveOptions = { hasFetchedAccounts?: boolean };

const INITIAL_STATE: HomeActiveAddressState = {
  mode: 'all',
  singleAccount: null,
};
const ALL_EFFECTIVE: EffectiveHomeAddress<never> = {
  mode: 'all',
  singleAccount: null,
  canUseAllMode: true,
  isUsingAllMode: true,
};
const singleEffective = <T extends KeyringAccount>(
  singleAccount: T | null,
  canUseAllMode = false,
): EffectiveHomeAddress<T> => ({
  mode: 'single',
  singleAccount,
  canUseAllMode,
  isUsingAllMode: false,
});

function isValidAccount(v: unknown): v is KeyringAccount {
  const c = v as Record<string, unknown> | null | undefined;
  return (
    !!c &&
    typeof c === 'object' &&
    typeof c.address === 'string' &&
    c.address.trim().length > 0 &&
    typeof c.type === 'string' &&
    c.type.length > 0 &&
    typeof c.brandName === 'string'
  );
}

function sanitizeState(s: unknown): HomeActiveAddressState {
  const c = s as Partial<HomeActiveAddressState> | null | undefined;
  return c?.mode === 'single' && isValidAccount(c.singleAccount)
    ? { mode: 'single', singleAccount: c.singleAccount }
    : INITIAL_STATE;
}

const sameAccRef = (
  a: KeyringAccountWithAlias | null,
  b: KeyringAccountWithAlias | null,
  checkAlias = false,
) =>
  a === b ||
  (!!a &&
    !!b &&
    isSameAccount(a, b) &&
    (!checkAlias || a.aliasName === b.aliasName));

const isSameState = (a: HomeActiveAddressState, b: HomeActiveAddressState) => {
  if (a === b) {
    return true;
  }
  const sa = sanitizeState(a);
  const sb = sanitizeState(b);
  return sa.mode === sb.mode && sameAccRef(sa.singleAccount, sb.singleAccount);
};

const isSameEffective = (
  a: EffectiveHomeAddress<KeyringAccountWithAlias>,
  b: EffectiveHomeAddress<KeyringAccountWithAlias>,
) =>
  a === b ||
  (a.mode === b.mode &&
    a.canUseAllMode === b.canUseAllMode &&
    a.hasResolvedAccounts === b.hasResolvedAccounts &&
    sameAccRef(a.singleAccount, b.singleAccount, true));

export const homeActiveAddressStore = zCreate<HomeActiveAddressState>(
  () => INITIAL_STATE,
);

function isCountedAsMyHomeAccount(account: Pick<KeyringAccount, 'type'>) {
  return (
    account.type !== KEYRING_CLASS.WATCH &&
    account.type !== KEYRING_CLASS.GNOSIS &&
    account.type !== KEYRING_CLASS.WALLETCONNECT
  );
}

/**
 * 解析首页生效地址范围（纯内存态，重启恢复默认）：
 * - 先尊重本次运行手动选中的单地址（含 Watch / Safe / WalletConnect）；
 * - 仅当自有钱包（排除 Watch / Safe / WalletConnect）>= 2 个时启用 All Wallets；
 * - 仅有 1 个自有钱包时默认选中该唯一自有钱包（隐藏 All Wallets，但仍可手动切到 Watch / Safe）；
 * - 仅有 Watch / Safe / WalletConnect 时默认回落到首个账户，避免落入 $0 空壳 All Wallets。
 */
export function resolveEffectiveHomeAddress<
  TAccount extends KeyringAccount = KeyringAccountWithAlias,
>(
  state: HomeActiveAddressState,
  accounts: readonly TAccount[],
  options?: ResolveOptions,
): EffectiveHomeAddress<TAccount> {
  const safe = sanitizeState(state);
  const hasFetched = options?.hasFetchedAccounts ?? true;

  if (!accounts.length) {
    if (hasFetched) {
      return singleEffective<TAccount>(null);
    }
    return safe.mode === 'single' && safe.singleAccount
      ? singleEffective(safe.singleAccount as TAccount)
      : ALL_EFFECTIVE;
  }

  const myAccounts = accounts.filter(isCountedAsMyHomeAccount);
  const canUseAllMode = myAccounts.length >= 2;

  if (safe.mode === 'single' && safe.singleAccount) {
    const matched = accounts.find(acc =>
      isSameAccount(acc, safe.singleAccount),
    );
    if (matched) {
      return singleEffective(matched, canUseAllMode);
    }
  }

  if (canUseAllMode) {
    return ALL_EFFECTIVE;
  }

  return singleEffective(myAccounts[0] ?? accounts[0] ?? null, false);
}

/** 生成首页激活范围的稳定键，供余额选址与链筛选订阅复用。 */
export function getHomeActiveStateKey(
  state: Pick<HomeActiveAddressState, 'mode' | 'singleAccount'>,
) {
  const safe = sanitizeState(state);
  if (safe.mode !== 'single' || !safe.singleAccount) {
    return 'all';
  }
  return `single:${getAccountIdentityKey(safe.singleAccount)}`;
}

export function setHomeActiveAll() {
  const prev = homeActiveAddressStore.getState();
  if (prev?.mode === 'all' && prev.singleAccount === null) {
    return;
  }
  homeActiveAddressStore.setState(INITIAL_STATE);
}

export function setHomeActiveSingle(account: KeyringAccount | Account) {
  if (!isValidAccount(account)) {
    return;
  }
  const next: KeyringAccount = {
    address: account.address,
    type: account.type,
    brandName: account.brandName,
  };
  const prev = homeActiveAddressStore.getState();
  if (
    prev?.mode === 'single' &&
    isValidAccount(prev.singleAccount) &&
    isSameAccount(prev.singleAccount, next)
  ) {
    return;
  }
  homeActiveAddressStore.setState({ mode: 'single', singleAccount: next });
}

/** 账户变更后清理已删除/失效的单地址；冷启动未拉取与合法 `'all'` 均不改写状态。 */
export function reconcileHomeActiveAddress(
  accounts: readonly KeyringAccount[],
  options?: ResolveOptions,
) {
  const hasFetched =
    options?.hasFetchedAccounts ??
    Boolean(accountStore.getState().hasFetchedAccounts);
  const current = homeActiveAddressStore.getState();
  const effective = resolveEffectiveHomeAddress(current, accounts, {
    hasFetchedAccounts: hasFetched,
  });
  if (!hasFetched && !accounts.length) {
    return effective;
  }

  if (current?.mode === 'all' && current.singleAccount === null) {
    return effective;
  }
  if (current?.mode === 'single' && isValidAccount(current.singleAccount)) {
    if (accounts.some(acc => isSameAccount(acc, current.singleAccount))) {
      return effective;
    }
    if (effective.mode === 'single' && effective.singleAccount) {
      setHomeActiveSingle(effective.singleAccount);
    } else {
      setHomeActiveAll();
    }
    return effective;
  }

  setHomeActiveAll();
  return effective;
}

export function getHomeEffectiveAddressSnapshot(
  accounts?: readonly KeyringAccountWithAlias[],
  options?: ResolveOptions,
): EffectiveHomeAddress<KeyringAccountWithAlias> {
  const accState = accountStore.getState();
  return resolveEffectiveHomeAddress(
    homeActiveAddressStore.getState(),
    accounts ?? accState.accounts,
    {
      hasFetchedAccounts:
        options?.hasFetchedAccounts ??
        (accounts !== undefined ? true : Boolean(accState.hasFetchedAccounts)),
    },
  );
}

export function useHomeEffectiveAddress(): EffectiveHomeAddress<KeyringAccountWithAlias> {
  const selection = useActivityStore(
    homeActiveAddressStore,
    state => state,
    isSameState,
    { storeLabel: 'home-active-address' },
  );
  return useActivityStore(
    accountStore.useStore,
    state => ({
      ...resolveEffectiveHomeAddress(selection, state.accounts, {
        hasFetchedAccounts: state.hasFetchedAccounts,
      }),
      hasResolvedAccounts: Boolean(
        state.hasFetchedAccounts || state.accounts.length > 0,
      ),
    }),
    isSameEffective,
    { storeLabel: 'home-effective-address-accounts' },
  );
}
