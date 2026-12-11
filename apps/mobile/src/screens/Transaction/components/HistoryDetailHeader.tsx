import React, { useMemo } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import type { Account } from '@/core/startupServices/preference';
import { AccountHeaderPill } from '@/components/AccountSwitcher/AccountHeaderPill';
import { HeaderBackButton } from '@/components/NavigationHeaderBack';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { Text } from '@/components/Typography';
import { ScreenLayouts } from '@/constant/layout';
import { useAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomHeaderTop } from '@/hooks/useAppLayout';
import { findAccountByPriority } from '@/utils/account';
import { createGetStyles2024 } from '@/utils/styles';

const HEADER_HORIZONTAL_INSET = 16;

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
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const headerTop = useCustomHeaderTop();
  const columnInset = useSystemColumnInset();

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

  const titleText = title || t('page.transactions.itemTitle.Default');

  return (
    <View
      testID="history-detail-header"
      style={[styles.outer, { paddingTop: headerTop }]}>
      <View
        testID="history-detail-header-row"
        style={[
          styles.row,
          {
            paddingLeft: HEADER_HORIZONTAL_INSET + columnInset.left,
            paddingRight: HEADER_HORIZONTAL_INSET + columnInset.right,
          },
        ]}>
        <View style={styles.left}>
          <HeaderBackButton
            style={styles.backButton}
            tintColor={colors2024['neutral-title-1']}
          />
          <Text numberOfLines={1} style={styles.title}>
            {titleText}
          </Text>
        </View>
        {currentAccount ? (
          <View style={styles.accountSlot}>
            <AccountHeaderPill
              variant="static"
              account={currentAccount}
              maxWidth={140}
              align="flex-end"
              testID="history-detail-header-account"
            />
          </View>
        ) : null}
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  outer: {
    // 透明底沿用页面背景，避免在 neutral-bg-0 上出现白色顶栏条带
    backgroundColor: 'transparent',
  },
  row: {
    height: ScreenLayouts.headerAreaHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  backButton: {
    flexShrink: 0,
  },
  title: {
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    // Android 显式行高会裁切较高的 CJK 回退字形，沿用原 HistoryHeaderTitle 约定
    lineHeight: Platform.OS === 'android' ? undefined : 24,
    fontWeight: '800',
    color: colors2024['neutral-title-1'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  accountSlot: {
    flexShrink: 0,
    maxWidth: 140,
  },
}));
