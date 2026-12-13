import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import type { Account } from '@/core/startupServices/preference';
import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { LeftAlignedStackHeader } from '@/components/LeftAlignedStackHeader';
import { useAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { findAccountByPriority } from '@/utils/account';
import { createGetStyles2024 } from '@/utils/styles';

/**
 * 交易详情页（HistoryDetail / HistoryLocalDetail）共享 JS 顶部栏。
 *
 * 在路由上直接声明 `header: () => <HistoryDetailHeader />` 以保证转场前后头部一致；
 * 单行左对齐标题 + 右侧静态只读地址标识（不订阅场景切换状态）。
 */
export const HistoryDetailHeader = ({
  title,
  account,
  address,
  keyringType,
}: {
  title?: string;
  /** 路由透传的交易所属账户。 */
  account?: Account | null;
  address?: string;
  keyringType?: string;
}) => {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });

  // 全量账户列表（包含 Watch / Safe / WalletConnect），确保详情头能展示任意类型账户。
  const { accounts } = useAccounts({ disableAutoFetch: true });

  const currentAccount = useMemo(() => {
    // 优先使用路由携带的账户：同一地址可能存在多种 keyring，条目自身知道具体归属。
    if (account && (!address || isSameAddress(account.address, address))) {
      return account;
    }
    if (!address) {
      return undefined;
    }
    const candidates = accounts.filter(item =>
      isSameAddress(item.address, address),
    );
    if (keyringType) {
      const matched = candidates.find(item => item.type === keyringType);
      if (matched) {
        return matched;
      }
    }
    return candidates.length ? findAccountByPriority(candidates) : undefined;
  }, [account, accounts, address, keyringType]);

  return (
    <LeftAlignedStackHeader
      testID="history-detail-header"
      rowTestID="history-detail-header-row"
      title={title || t('page.transactions.itemTitle.Default')}
      right={
        currentAccount ? (
          <View style={styles.accountSlot}>
            <AccountHeaderPill
              variant="static"
              account={currentAccount}
              maxWidth={140}
              align="flex-end"
              testID="history-detail-header-account"
            />
          </View>
        ) : null
      }
    />
  );
};

const getStyle = createGetStyles2024(() => ({
  accountSlot: {
    flexShrink: 0,
    maxWidth: 140,
  },
}));
