import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import { MMKVStorageStrategy, zustandByMMKV } from '@/core/storage/mmkv';
import { APP_MMKV_WEAK_KEYS } from '@/core/storage/mmkvConstants';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import accountStore from '@/store/account';
import type { Account, KeyringAccountWithAlias } from '@/types/account';
import { getAccountIdentityKey, isSameAccount } from '@/utils/isSameAccount';

export type HomeAddressMode = 'all' | 'single';

export type HomeActiveAddressState = {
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
};

export type SingleAddressEntryDecision<
  TAccount extends KeyringAccount = KeyringAccountWithAlias,
> = { action: 'direct'; account: TAccount } | { action: 'select-wallet' };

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
    a.address === b.address &&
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
    a.isUsingAllMode === b.isUsingAllMode &&
    sameAccRef(a.singleAccount, b.singleAccount, true));

export const homeActiveAddressStore = zustandByMMKV<HomeActiveAddressState>(
  APP_MMKV_WEAK_KEYS.HOME_ACTIVE_ADDRESS,
  INITIAL_STATE,
  { storage: MMKVStorageStrategy.compatJson },
);

/** 解析首页生效地址范围：冷启动未拉取沿用 MMKV；<=1 账户固定单地址；>=2 账户支持 Watch/Safe 单地址或回退全部钱包。 */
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
  if (accounts.length === 1) {
    return singleEffective(accounts[0] ?? null);
  }
  if (safe.mode === 'single' && safe.singleAccount) {
    const matched = accounts.find(acc =>
      isSameAccount(acc, safe.singleAccount),
    );
    if (matched) {
      return singleEffective(matched, true);
    }
  }
  return ALL_EFFECTIVE;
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

/** 首页进入仅单地址功能（Receive / Approvals）的路由判定：全部钱包先选钱包，单地址直入；支持按 keyring 类型排除。 */
export function resolveSingleAddressFeatureEntry<
  TAccount extends KeyringAccount = KeyringAccountWithAlias,
>(
  effectiveHome: Pick<
    EffectiveHomeAddress<TAccount>,
    'isUsingAllMode' | 'singleAccount'
  >,
  options?: {
    excludeKeyringTypes?: readonly string[];
  },
): SingleAddressEntryDecision<TAccount> {
  const singleAccount = effectiveHome.singleAccount;
  if (
    effectiveHome.isUsingAllMode ||
    !singleAccount ||
    options?.excludeKeyringTypes?.includes(singleAccount.type)
  ) {
    return { action: 'select-wallet' };
  }
  return { action: 'direct', account: singleAccount };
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

/** 账户变更后清理已删除/损坏的持久化单地址；冷启动未拉取与合法 `'all'` 均不改写 MMKV。 */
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

  const valid =
    !!current &&
    typeof current === 'object' &&
    ((current.mode === 'all' && current.singleAccount === null) ||
      (current.mode === 'single' && isValidAccount(current.singleAccount)));
  if (!valid) {
    setHomeActiveAll();
    return effective;
  }
  if (
    current.mode === 'all' ||
    accounts.some(acc => isSameAccount(acc, current.singleAccount))
  ) {
    return effective;
  }

  if (effective.mode === 'single' && effective.singleAccount) {
    setHomeActiveSingle(effective.singleAccount);
  } else {
    setHomeActiveAll();
  }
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
    state =>
      resolveEffectiveHomeAddress(selection, state.accounts, {
        hasFetchedAccounts: state.hasFetchedAccounts,
      }),
    isSameEffective,
    { storeLabel: 'home-effective-address-accounts' },
  );
}
