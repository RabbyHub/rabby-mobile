import React, { useCallback } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { formatUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { SelectedBadge } from '../components/SelectedBadge';

export const PAYMENT_ROW_HEIGHT = 70;
export const PAYMENT_ROW_GAP = 8;

export const PaymentAssetRow = React.memo(function PaymentAssetRow({
  itemKey,
  logoUrl,
  chain,
  symbol,
  usdValue,
  estPaymentUsd,
  selected,
  onPress,
}: {
  itemKey: string;
  logoUrl: string;
  chain: string;
  symbol: string;
  usdValue: number;
  /** only for selected rows */
  estPaymentUsd?: number;
  selected: boolean;
  onPress: (itemKey: string) => void;
}) {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });
  const handlePress = useCallback(() => onPress(itemKey), [onPress, itemKey]);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={handlePress}
      style={[styles.row, selected && styles.rowSelected]}>
      <AssetAvatar logo={logoUrl} chain={chain} size={44} chainSize={18} />
      <Text style={styles.symbol} numberOfLines={1}>
        {symbol}
      </Text>
      <View style={styles.right}>
        <Text style={styles.value}>{formatUsdValue(usdValue)}</Text>
        {estPaymentUsd !== undefined ? (
          <Text style={styles.estPayment}>
            {t('page.memeCoin.buy.estPayment', {
              amount: formatUsdValue(estPaymentUsd),
            })}
          </Text>
        ) : null}
      </View>
      {selected ? <SelectedBadge /> : null}
    </TouchableOpacity>
  );
});

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  row: {
    height: PAYMENT_ROW_HEIGHT,
    marginBottom: PAYMENT_ROW_GAP,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colorsTurbo['neutral-card-1'],
  },
  rowSelected: {
    borderColor: colorsTurbo['brand-disable'],
  },
  symbol: {
    flex: 1,
    minWidth: 0,
    marginLeft: 10,
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  right: {
    marginLeft: 8,
    alignItems: 'flex-end',
    gap: 2,
  },
  value: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  estPayment: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: colorsTurbo['brand-default'],
  },
}));
