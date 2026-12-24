import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Typography';
import { type KeyringAccountWithAlias, useAccounts } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { useSafeSizes } from '@/hooks/useAppLayout';
import {
  FILTER_ACCOUNT_TYPES,
  // 后端 /v1/user/approval_status 已置空返回 []，暂停触发
  // useApprovalAlertCounts,
  useApprovalsCount,
} from '@/screens/Home/hooks/approvals';
import type { Account } from '@/types/account';
import { createGetStyles2024 } from '@/utils/styles';

import { AddressEmptyContainer } from './components/AddressEmptyContainer';
import { AddressItemContextMenu } from './components/AddressItemContextMenu';
import { AddressItemEntry } from './components/ApprovalAddressItem';

interface AccountWithApprovalInfoItem extends KeyringAccountWithAlias {
  alertCount?: number;
  approvalCount?: number;
}

export function ApprovalAddressListSheet({
  onSelectAccount,
}: {
  onSelectAccount?: (account: Account | null) => void;
}) {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const { safeOffBottom } = useSafeSizes();
  const { accounts } = useAccounts({ disableAutoFetch: true });
  const { address2Count, getAllApprovalCount } = useApprovalsCount();
  // 后端 /v1/user/approval_status 已置空返回 []，暂停触发
  // const { alertInfo } = useApprovalAlertCounts(10 * 60 * 1000);

  const displayAccounts = useMemo<AccountWithApprovalInfoItem[]>(() => {
    return accounts
      .filter(acc => !FILTER_ACCOUNT_TYPES.includes(acc.type))
      .map(item => {
        const lowerAddress = item.address.toLowerCase();
        return {
          ...item,
          approvalCount:
            address2Count?.[item.address] ?? address2Count?.[lowerAddress],
          // alertCount:
          //   alertInfo.address2count?.[lowerAddress] ??
          //   alertInfo.address2count?.[item.address],
        };
      })
      .sort(
        (a, b) =>
          // (b.alertCount ?? -1) - (a.alertCount ?? -1) ||
          (b.approvalCount ?? -1) - (a.approvalCount ?? -1),
      );
  }, [accounts, address2Count]);

  const hasLoadedCountsRef = useRef(false);
  useEffect(() => {
    if (hasLoadedCountsRef.current || !displayAccounts.length) {
      return;
    }
    hasLoadedCountsRef.current = true;
    getAllApprovalCount(displayAccounts);
  }, [displayAccounts, getAllApprovalCount]);

  const listContentStyle = useMemo(
    () => [styles.listContent, { paddingBottom: Math.max(safeOffBottom, 24) }],
    [safeOffBottom, styles.listContent],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: AccountWithApprovalInfoItem; index: number }) => (
      <View
        style={index < displayAccounts.length - 1 ? styles.itemGap : undefined}>
        <AddressItemContextMenu account={item} actions={['copy', 'edit']}>
          <AddressItemEntry
            account={item}
            alertCount={item.alertCount}
            approvalCount={item.approvalCount}
            onSelect={() => onSelectAccount?.(item)}
          />
        </AddressItemContextMenu>
      </View>
    ),
    [displayAccounts.length, onSelectAccount, styles.itemGap],
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {t('component.AccountSelector.selectWalletToViewApprovals')}
      </Text>
      <BottomSheetFlatList
        data={displayAccounts}
        keyExtractor={item => `${item.address}-${item.type}-${item.brandName}`}
        style={styles.listContainer}
        contentContainerStyle={listContentStyle}
        renderItem={renderItem}
        ListEmptyComponent={AddressEmptyContainer}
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
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    color: ctx.colors2024['neutral-title-1'],
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  listContainer: {
    flex: 1,
    marginTop: 20,
    paddingHorizontal: 20,
  },
  listContent: {
    paddingBottom: 24,
  },
  itemGap: {
    marginBottom: 12,
  },
}));
