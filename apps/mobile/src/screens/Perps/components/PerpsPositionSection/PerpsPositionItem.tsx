import { AssetAvatar } from '@/components';
import { MarketData, PositionAndOpenOrder } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { formatUsdValue, splitNumberByStep } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { DistanceToLiquidationTag } from './DistanceToLiquidationTag';
import { useMemoizedFn } from 'ahooks';
import { calculateDistanceToLiquidation } from './utils';
import { OpenOrder } from '@rabby-wallet/hyperliquid-sdk';
import { useTranslation } from 'react-i18next';
import { formatPerpsCoin } from '@/utils/perps';
import { Text } from '@/components/Typography';
import { PerpsDisplayCoinName } from '../PerpsDisplayCoinName';

export const PerpsPositionItem: React.FC<{
  item: PositionAndOpenOrder['position'];
  marketData?: MarketData;
  onPress(): void;
  openOrders: OpenOrder[];
  onShowRiskPopup: (coin: string) => void;
}> = ({ item, marketData, onPress, openOrders, onShowRiskPopup }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const {
    coin,
    leverage,
    marginUsed,
    unrealizedPnl,
    returnOnEquity,
    liquidationPx,
    entryPx,
  } = item;
  const isUp = Number(unrealizedPnl) >= 0;

  const sign = isUp ? '+' : '-';
  const side =
    Number(liquidationPx || 0) < Number(entryPx || 0) ? 'Long' : 'Short';
  const absPnlUsd = Math.abs(Number(unrealizedPnl));
  const absPnlPct = Math.abs(Number(returnOnEquity));
  const leverageType = item.leverage.type || 'isolated';
  const pnlText = `${sign}${formatUsdValue(absPnlUsd)}`;
  const logoUrl = marketData?.logoUrl || '';
  const leverageText = `${leverage.value}x`;

  const { tpPrice, slPrice } = useMemo(() => {
    if (!openOrders || !openOrders.length) {
      return {
        tpPrice: undefined,
        slPrice: undefined,
      };
    }

    const tpItem = openOrders.find(
      order =>
        order.orderType === 'Take Profit Market' &&
        order.isTrigger &&
        order.isPositionTpsl &&
        order.reduceOnly,
    );

    const slItem = openOrders.find(
      order =>
        order.orderType === 'Stop Market' &&
        order.isTrigger &&
        order.isPositionTpsl &&
        order.reduceOnly,
    );

    return {
      tpPrice: Number(tpItem?.triggerPx || 0),
      slPrice: Number(slItem?.triggerPx || 0),
    };
  }, [openOrders]);

  // Check if there's take profit or stop loss
  const hasTakeProfit = !!tpPrice;
  const hasStopLoss = !!slPrice;

  const handleDistanceTagPress = useMemoizedFn(() => {
    onShowRiskPopup(coin);
  });

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.mainContent}>
        {/* Left section: icon + coin info */}
        <View style={styles.leftSection}>
          <View style={styles.coinInfoRow}>
            <AssetAvatar logo={logoUrl} size={28} logoStyle={styles.icon} />
            <View style={styles.coinInfo}>
              <View style={styles.coinNameRow}>
                <PerpsDisplayCoinName item={marketData} coin={coin} />
              </View>
            </View>
          </View>
          <View style={styles.tagRow}>
            <View
              style={[
                styles.leverageTag,
                {
                  backgroundColor:
                    side === 'Long'
                      ? colorsTurbo['green-light-1']
                      : colorsTurbo['red-light-1'],
                },
              ]}>
              <Text
                style={[
                  styles.leverageText,
                  side === 'Long' ? styles.longText : styles.shortText,
                ]}>
                {side} {leverageText}
              </Text>
            </View>
            <View style={styles.crossTag}>
              <Text style={styles.crossText}>
                {leverageType === 'cross'
                  ? t('page.perpsDetail.PerpsPosition.cross')
                  : t('page.perpsDetail.PerpsPosition.isolated')}
              </Text>
            </View>
            {!hasStopLoss && marketData && (
              <DistanceToLiquidationTag
                liquidationPrice={liquidationPx}
                markPrice={marketData?.markPx}
                onPress={handleDistanceTagPress}
              />
            )}
          </View>
        </View>

        {/* Right section: price + PnL */}
        <View style={styles.rightSection}>
          <Text style={styles.priceText}>
            {formatUsdValue(Number(marginUsed))}
          </Text>
          <Text
            style={[
              styles.pnlText,
              isUp ? styles.pnlTextUp : styles.pnlTextDown,
            ]}>
            {pnlText}
          </Text>
        </View>
      </View>

      {(hasTakeProfit || hasStopLoss) && (
        <View style={styles.tpSlSection}>
          {hasTakeProfit && (
            <Text style={styles.tpSlText}>
              {t('page.perps.PerpsAutoCloseModal.takeProfit')} :{' '}
              <Text style={styles.tpSlPrice}>
                ${splitNumberByStep(tpPrice)}
              </Text>
            </Text>
          )}
          {hasTakeProfit && hasStopLoss && (
            <Text style={styles.tpSlSeparator}> | </Text>
          )}
          {hasStopLoss && (
            <Text style={styles.tpSlText}>
              {t('page.perps.PerpsAutoCloseModal.stopLoss')} :{' '}
              <Text style={styles.tpSlPrice}>
                ${splitNumberByStep(slPrice)}
              </Text>
            </Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  card: {
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    borderRadius: 14,
    borderCurve: 'continuous',
    // paddingHorizontal: 14,
    paddingVertical: 14,
    ...(isLight ? { boxShadow: '0 18 40 0 rgba(55, 56, 63, 0.04)' } : null),
  },
  mainContent: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftSection: {
    flexDirection: 'column',
    gap: 8,
    flex: 1,
  },
  coinInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  coinInfo: {
    flex: 1,
    gap: 6,
  },
  icon: {
    width: 28,
    height: 28,
    backgroundColor: 'white',
    flexShrink: 0,
    borderRadius: 1000,
    borderCurve: 'continuous',
  },
  coinNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  coinName: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  crossText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  crossTag: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  leverageTag: {
    borderRadius: 4,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    height: 18,
  },
  leverageText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  longText: {
    color: colorsTurbo['green-default'],
  },
  shortText: {
    color: colorsTurbo['red-default'],
  },
  distanceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 100,
    borderCurve: 'continuous',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 0.8,
  },
  distanceDotContainer: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  distanceDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
  },
  pnlPctText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
  },
  pnlPctUp: {
    color: colorsTurbo['green-default'],
  },
  pnlPctDown: {
    color: colorsTurbo['red-default'],
  },
  rightSection: {
    alignItems: 'flex-end',
    gap: 5,
  },
  priceText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '500',
    color: colorsTurbo['neutral-title-1'],
  },
  pnlText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  pnlTextUp: {
    color: colorsTurbo['green-default'],
  },
  pnlTextDown: {
    color: colorsTurbo['red-default'],
  },
  tpSlSection: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 0.5,
    paddingHorizontal: 14,
    borderTopColor: colorsTurbo['neutral-bg-5'],
  },
  tpSlText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  tpSlPrice: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  tpSlSeparator: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    marginHorizontal: 4,
    color: colorsTurbo['neutral-foot'],
  },
}));
