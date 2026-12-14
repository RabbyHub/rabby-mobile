import RcIconFailed from '@/assets2024/icons/bridge/IconFailedCC.svg';
import RcIconPending from '@/assets2024/icons/bridge/IconPendingCC.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { PERPS_PRO_FONT_FAMILY } from '@/screens/PerpsPro/components/common/perpsProVisual';
import {
  formatPerpsProSignedDecimal,
  isPerpsProStableAsset,
} from '@/screens/PerpsPro/utils/format';
import React from 'react';
import { Animated, Easing, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { createGetStylesTurbo } from '@/utils/styles';

import type { PerpsProTransactionHistoryRow } from '../../types';
import { PerpsProHistoryRowLayout } from '../PerpsProHistoryRowPrimitives';

const PerpsProTransactionStatus: React.FC<{
  active: boolean;
  status: 'failed' | 'pending';
}> = ({ active, status }) => {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const rotation = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!active || status !== 'pending') {
      rotation.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.timing(rotation, {
        duration: 1600,
        easing: Easing.linear,
        toValue: 1,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [active, rotation, status]);
  const color =
    status === 'pending'
      ? colorsTurbo['orange-default']
      : colorsTurbo['red-default'];
  const icon =
    status === 'pending' ? (
      <Animated.View
        style={{
          transform: [
            {
              rotate: rotation.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', '360deg'],
              }),
            },
          ],
        }}>
        <RcIconPending color={color} height={18} width={18} />
      </Animated.View>
    ) : (
      <RcIconFailed color={color} height={18} width={18} />
    );
  return (
    <View style={styles.status} testID={`perps-pro-transaction-${status}`}>
      <Text style={status === 'pending' ? styles.pending : styles.failed}>
        {t(`page.perps.pro.history.status.${status}`)}
      </Text>
      {icon}
    </View>
  );
};

export const PerpsProTransactionHistoryRowView: React.FC<{
  active?: boolean;
  row: PerpsProTransactionHistoryRow;
}> = ({ active = true, row }) => {
  const { t } = useTranslation();
  const isDeposit = row.direction === 'deposit';
  const type = isDeposit
    ? t('page.perps.pro.history.deposit')
    : t('page.perps.pro.history.withdraw');
  const signedAmount = isDeposit ? row.amount : `-${row.amount}`;

  return (
    <PerpsProHistoryRowLayout
      details={[
        {
          label: t('page.perps.pro.history.fields.type'),
          value: type,
        },
        {
          label: t('page.perps.pro.history.fields.amount'),
          tone: isDeposit ? 'positive' : 'negative',
          value: formatPerpsProSignedDecimal(
            signedAmount,
            isPerpsProStableAsset(row.asset) ? 2 : 8,
          ),
        },
      ]}
      testID={`perps-pro-history-transaction-${row.key}`}
      time={row.time}
      title={row.asset}
      trailing={
        row.status === 'success' ? undefined : (
          <PerpsProTransactionStatus active={active} status={row.status} />
        )
      }
    />
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  status: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginLeft: 12,
  },
  pending: {
    color: colorsTurbo['orange-default'],
    fontFamily: PERPS_PRO_FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  failed: {
    color: colorsTurbo['red-default'],
    fontFamily: PERPS_PRO_FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
}));
