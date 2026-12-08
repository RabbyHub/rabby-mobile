import React, { useState } from 'react';
import { Alert, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMemoizedFn } from 'ahooks';

import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

import { PerpsLimitOrderItem } from './PerpsLimitOrderItem';
import { PerpsLimitOrderDetailPopup } from './PerpsLimitOrderDetailPopup';
import { LimitOrderRow } from '../../hooks/useLimitOrders';
import { usePerpsPosition } from '@/screens/PerpsMarketDetail/hooks/usePerpsPosition';

type Props = {
  rows: LimitOrderRow[];
  handleActionApproveStatus: () => Promise<void>;
  isHome?: boolean;
  disableCoinNavigation?: boolean;
};

export const PerpsLimitOrdersSectionView: React.FC<Props> = ({
  rows,
  isHome,
  disableCoinNavigation,
  handleActionApproveStatus,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const { handleCancelLimitOrders } = usePerpsPosition();
  const [activeRow, setActiveRow] = useState<LimitOrderRow | null>(null);

  const handleCancelAll = useMemoizedFn(async () => {
    await handleActionApproveStatus();
    Alert.alert(
      t('page.perps.cancelAllOrdersConfirmTitle'),
      t('page.perps.cancelAllOrdersConfirmMessage'),
      [
        { text: t('global.cancel'), style: 'default' },
        {
          text: t('global.confirm'),
          style: 'default',
          onPress: async () => {
            await handleCancelLimitOrders(rows.map(r => r.order));
          },
        },
      ],
    );
  });

  const handleConfirmSingleCancel = useMemoizedFn(async () => {
    if (!activeRow) {
      return;
    }
    await handleActionApproveStatus();
    const cancelledOids = await handleCancelLimitOrders([activeRow.order]);
    if (cancelledOids.length > 0) {
      setActiveRow(null);
    }
  });

  if (!rows.length) {
    return null;
  }

  return (
    <View style={[styles.container, isHome && styles.homeContainer]}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <View style={styles.sectionTitleBar} />
          <Text style={styles.sectionTitle}>{t('page.perps.limitOrders')}</Text>
        </View>
        <TouchableOpacity onPress={handleCancelAll}>
          <Text style={styles.sectionActionText}>
            {t('page.perps.cancelAll')}
          </Text>
        </TouchableOpacity>
      </View>
      <View style={styles.content}>
        {rows.map(row => (
          <PerpsLimitOrderItem
            key={row.order.oid}
            order={row.order}
            leverage={row.leverage}
            marginUsage={row.marginUsage}
            onPress={() => setActiveRow(row)}
          />
        ))}
      </View>

      <PerpsLimitOrderDetailPopup
        visible={!!activeRow}
        order={activeRow?.order}
        leverage={activeRow?.leverage}
        marginUsage={activeRow?.marginUsage}
        disableCoinNavigation={disableCoinNavigation}
        onClose={() => setActiveRow(null)}
        onCancel={handleConfirmSingleCancel}
      />
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    marginBottom: 30,
  },
  homeContainer: {
    marginTop: 24,
    marginBottom: 0,
  },
  sectionHeader: {
    marginBottom: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitleBar: {
    width: 4,
    height: 20,
    borderRadius: 100,
    borderCurve: 'continuous',
    backgroundColor: '#50D2C1',
  },
  sectionTitle: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  sectionActionText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'right',
  },
  content: { flexDirection: 'column', gap: 8 },
}));
