import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';
import RcCandlestick from '@/assets2024/icons/perps/PerpsProCandlestick.svg';
import RcMarketCaret from '@/assets2024/icons/perps/PerpsProMarketCaret.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsProMarket } from '../../model/market';
import { formatPerpsProPercent } from '../../utils/format';
import {
  getPerpsProMetadataTagContainerStyle,
  getPerpsProMetadataTagTextStyle,
} from '../common/perpsProSemanticTagStyles';

export const PERPS_PRO_MARKET_BAR_HEIGHT = 40;

export const PerpsProMarketBar: React.FC<{
  klineOpen: boolean;
  market: PerpsProMarket | null;
  onPress: () => void;
  onToggleKline: () => void;
}> = React.memo(({ klineOpen, market, onPress, onToggleKline }) => {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const changeStyle =
    market?.change24h == null
      ? styles.muted
      : market.change24h >= 0
      ? styles.up
      : styles.down;

  return (
    <View style={styles.container} testID="perps-pro-market-bar">
      <Pressable
        accessibilityLabel={t('page.perps.pro.marketSelector.title')}
        accessibilityRole="button"
        disabled={!market}
        onPress={onPress}
        style={styles.marketPressable}
        testID="perps-pro-market-selector-trigger">
        <Text numberOfLines={1} style={styles.pair}>
          {market?.displayPair ?? '-'}
        </Text>
        {market?.sourceTag ? (
          <View style={styles.source} testID="perps-pro-market-source-tag">
            <Text numberOfLines={1} style={styles.sourceText}>
              {market.sourceTag}
            </Text>
          </View>
        ) : null}
        <Text style={changeStyle}>
          {formatPerpsProPercent(market?.change24h)}
        </Text>
        <RcMarketCaret
          color={colorsTurbo['neutral-title-1']}
          height={18}
          width={18}
        />
      </Pressable>
      <View style={styles.actions} testID="perps-pro-market-actions">
        <Pressable
          accessibilityLabel={t('page.perps.pro.chart.open')}
          accessibilityRole="button"
          accessibilityState={{ disabled: !market, expanded: klineOpen }}
          disabled={!market}
          hitSlop={6}
          onPress={onToggleKline}
          style={styles.actionIcon}
          testID="perps-pro-kline-trigger">
          <RcCandlestick
            color={colorsTurbo['neutral-title-1']}
            height={20}
            width={14}
          />
        </Pressable>
      </View>
    </View>
  );
});

PerpsProMarketBar.displayName = 'PerpsProMarketBar';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-1'],
    flexDirection: 'row',
    height: PERPS_PRO_MARKET_BAR_HEIGHT,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  marketPressable: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    height: '100%',
    minWidth: 0,
  },
  pair: {
    flexShrink: 1,
    minWidth: 0,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 22,
  },
  source: {
    ...getPerpsProMetadataTagContainerStyle(colorsTurbo),
    maxWidth: 52,
    overflow: 'hidden',
  },
  sourceText: {
    ...getPerpsProMetadataTagTextStyle(colorsTurbo),
  },
  up: {
    ...PERPS_PRO_NUMBER_STYLE,
    flexShrink: 1,
    minWidth: 0,
    color: colorsTurbo['green-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  down: {
    ...PERPS_PRO_NUMBER_STYLE,
    flexShrink: 1,
    minWidth: 0,
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  muted: {
    ...PERPS_PRO_NUMBER_STYLE,
    flexShrink: 1,
    minWidth: 0,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginLeft: 8,
  },
  actionIcon: {
    alignItems: 'center',
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
}));
