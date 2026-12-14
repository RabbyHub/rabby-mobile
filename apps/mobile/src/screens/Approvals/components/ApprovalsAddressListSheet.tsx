import React, { useCallback, useEffect, useMemo } from 'react';
import { View } from 'react-native';

import {
  AccountSelectSheetPanel,
  type AccountSelectInteraction,
} from '@/components/AccountSwitcher/AccountSelectSheetPanel';
import { APPROVAL_EXCLUDED_KEYRING_TYPES } from '@/components/AccountSwitcher/accountSelectHelpers';
import { useAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import {
  triggerApprovalAlertCounts,
  useApprovalAlertAddressMap,
} from '@/screens/Home/hooks/approvals';
import type { Account } from '@/types/account';
import { createGetStyles2024 } from '@/utils/styles';

import { useApprovalsSelectorCounts } from '../approvalCountStore';

type ApprovalsAddressListSheetProps = {
  onSelectAccount?: (account: Account) => void;
  selectedAccount?: Account | null;
  /** entry：首页前置选址；switch：Approvals 页内切址（高亮当前项并展示绿勾） */
  interaction?: AccountSelectInteraction;
};

/**
 * Approvals 专用选址弹窗。
 *
 * 仅在弹窗挂载时按需拉取非 Watch/Safe 地址的 Approve 数量（并发/限流/TTL 缓存/卸载取消），
 * 严禁在非 Approvals 场景挂载或调用。
 */
export function ApprovalsAddressListSheet({
  onSelectAccount,
  selectedAccount,
  interaction = 'entry',
}: ApprovalsAddressListSheetProps) {
  const { styles } = useTheme2024({ getStyle });
  const { safeOffBottom } = useSafeSizes();
  const { accounts, fetchAccounts } = useAccounts({ disableAutoFetch: true });

  const selectableAddresses = useMemo(
    () =>
      accounts
        .filter(acc => !APPROVAL_EXCLUDED_KEYRING_TYPES.includes(acc.type))
        .map(acc => acc.address),
    [accounts],
  );

  // 兜底确保冷启动直达时账户与告警红点已就绪（10 分钟缓存内为零请求）
  useEffect(() => {
    if (!accounts.length) {
      fetchAccounts();
      return;
    }
    if (selectableAddresses.length) {
      triggerApprovalAlertCounts(10 * 60 * 1000);
    }
  }, [accounts.length, fetchAccounts, selectableAddresses.length]);

  const address2ApprovalCount = useApprovalsSelectorCounts(selectableAddresses);
  const address2ApprovalAlertCount = useApprovalAlertAddressMap();
  const handleSelectAccount = useCallback(
    (account: Account) => {
      onSelectAccount?.(account);
    },
    [onSelectAccount],
  );
  const contentContainerStyle = useMemo(
    () => ({ paddingBottom: 24 + safeOffBottom }),
    [safeOffBottom],
  );

  return (
    <View style={styles.container}>
      <AccountSelectSheetPanel
        mode="approvals"
        interaction={interaction}
        inBottomSheet
        accounts={accounts}
        selectedAccount={selectedAccount}
        address2ApprovalCount={address2ApprovalCount}
        address2ApprovalAlertCount={address2ApprovalAlertCount}
        onSelectAccount={handleSelectAccount}
        style={styles.panel}
        contentContainerStyle={contentContainerStyle}
      />
    </View>
  );
}

const getStyle = createGetStyles2024(ctx => ({
  container: {
    flex: 1,
    backgroundColor: ctx.isLight
      ? ctx.colors2024['neutral-bg-0']
      : ctx.colors2024['neutral-bg-1'],
    paddingTop: 12,
  },
  panel: {
    flex: 1,
    minHeight: 0,
  },
}));
