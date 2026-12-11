import {
  KEYRING_CLASS,
  type KeyringAccount,
} from '@rabby-wallet/keyring-utils';

export type AccountSelectPreset =
  | 'default'
  | 'swap'
  | 'convert'
  | 'receive'
  | 'approvals';

export const APPROVAL_EXCLUDED_KEYRING_TYPES: readonly string[] = [
  KEYRING_CLASS.WATCH,
  KEYRING_CLASS.GNOSIS,
];

export type SelectableAccountBase = Pick<
  KeyringAccount,
  'address' | 'type' | 'brandName'
> & { aliasName?: string; balance?: number };

export type ApprovalSelectableAccount<
  TAccount extends SelectableAccountBase = SelectableAccountBase,
> = TAccount & { approvalCount?: number; alertCount?: number };

type MetricMap = Record<string, number | undefined>;

const TITLE_KEYS: Record<AccountSelectPreset, string> = {
  default: 'component.AccountSelector.title',
  swap: 'component.AccountSelector.selectWalletToSwap',
  convert: 'component.AccountSelector.selectWalletToConvert',
  receive: 'component.AccountSelector.selectWalletToReceive',
  approvals: 'component.AccountSelector.selectWalletToViewApprovals',
};

/** 归一化地址指标为小写 Map，且显式 undefined 不遮蔽已定义 checksum 项 */
function toLowerMetricMap(map?: MetricMap | null): Map<string, number> | null {
  if (!map) {
    return null;
  }
  const out = new Map<string, number>();
  for (const [key, value] of Object.entries(map)) {
    if (value === undefined) {
      continue;
    }
    const lower = key.toLowerCase();
    if (!out.has(lower) || key === lower) {
      out.set(lower, value);
    }
  }
  return out;
}

/** 过滤 Watch/Safe，按 O(1) 小写映射绑定指标，按告警 -> 授权数 -> 余额降序 */
export function buildApprovalSelectableAccounts<
  TAccount extends SelectableAccountBase,
>(opts: {
  accounts: readonly TAccount[];
  address2Count?: MetricMap;
  address2AlertCount?: MetricMap;
}): ApprovalSelectableAccount<TAccount>[] {
  const countMap = toLowerMetricMap(opts.address2Count);
  const alertMap = toLowerMetricMap(opts.address2AlertCount);
  const finiteBal = (v?: number) => (Number.isFinite(v) ? (v as number) : 0);

  return opts.accounts
    .filter(a => !APPROVAL_EXCLUDED_KEYRING_TYPES.includes(a.type))
    .map(a => {
      const k = a.address.toLowerCase();
      return {
        ...a,
        approvalCount: countMap?.get(k),
        alertCount: alertMap?.get(k),
      };
    })
    .sort(
      (a, b) =>
        (b.alertCount ?? -1) - (a.alertCount ?? -1) ||
        (b.approvalCount ?? -1) - (a.approvalCount ?? -1) ||
        finiteBal(b.balance) - finiteBal(a.balance),
    );
}

export const resolveAccountSelectTitleKey = (preset: AccountSelectPreset) =>
  TITLE_KEYS[preset] ?? TITLE_KEYS.default;
