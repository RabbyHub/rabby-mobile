import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsProLeverageConfiguration } from '../../model/leverage';
import type { PerpsOpenOrderViewModel } from '../../model/openOrder';
import type { PerpsProOpenOrderEditMarketSnapshot } from '../../model/openOrderEdit';
import { PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE } from '../common/perpsProDialogVisual';
import { getPerpsProListRowStyles } from '../common/perpsProListVisual';
import {
  getPerpsProMetadataTagContainerStyle,
  getPerpsProMetadataTagTextStyle,
} from '../common/perpsProSemanticTagStyles';

export const PerpsProOpenOrderEditHeader: React.FC<{
  market: PerpsProOpenOrderEditMarketSnapshot;
  leverageConfiguration?: PerpsProLeverageConfiguration | null;
}> = React.memo(({ market, leverageConfiguration }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const sourceTag = market.sourceTag ? (
    <View style={styles.sourceTag} testID="perps-pro-open-order-edit-source">
      <Text style={styles.sourceText}>{market.sourceTag}</Text>
    </View>
  ) : null;
  const pair = (
    <Text numberOfLines={1} style={styles.pair}>
      {market.displayPair}
    </Text>
  );
  if (!leverageConfiguration) {
    return (
      <View style={styles.pairRow}>
        {pair}
        {sourceTag}
      </View>
    );
  }
  // Figma 86609:343140: tags move below the pair when leverage is shown.
  return (
    <View style={styles.stackedHeader}>
      {pair}
      <View style={styles.tagRow}>
        {sourceTag}
        <View
          style={styles.sourceTag}
          testID="perps-pro-open-order-edit-leverage">
          <Text style={styles.sourceText}>
            {t(
              leverageConfiguration.type === 'cross'
                ? 'page.perps.pro.positions.cross'
                : 'page.perps.pro.positions.isolated',
            )}{' '}
            {leverageConfiguration.value}x
          </Text>
        </View>
      </View>
    </View>
  );
});

PerpsProOpenOrderEditHeader.displayName = 'PerpsProOpenOrderEditHeader';

export const PerpsProOpenOrderEditDirection: React.FC<{
  order: PerpsOpenOrderViewModel;
  style?: StyleProp<ViewStyle>;
}> = React.memo(({ order, style }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const buy = order.side === 'buy';
  const direction =
    order.editKind === 'limit'
      ? t(
          buy
            ? 'page.perps.pro.trade.buyLong'
            : 'page.perps.pro.trade.sellShort',
        )
      : `${order.orderType} / ${t(
          buy
            ? 'page.perps.pro.openOrders.buy'
            : 'page.perps.pro.openOrders.sell',
        )}`;
  return (
    <View style={[styles.directionRow, style]}>
      <Text style={styles.directionLabel}>
        {t('page.perps.pro.trade.direction')}
      </Text>
      <Text
        style={[styles.directionValue, buy ? styles.buyText : styles.sellText]}>
        {direction}
      </Text>
    </View>
  );
});

PerpsProOpenOrderEditDirection.displayName = 'PerpsProOpenOrderEditDirection';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  pairRow: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    minHeight: 24,
  },
  stackedHeader: { alignItems: 'center', gap: 4 },
  tagRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
  },
  pair: {
    ...PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE,
    color: colorsTurbo['neutral-title-1'],
    flexShrink: 1,
    fontSize: 20,
    lineHeight: 24,
  },
  sourceTag: {
    alignItems: 'center',
    ...getPerpsProMetadataTagContainerStyle(colorsTurbo),
    justifyContent: 'center',
  },
  sourceText: getPerpsProMetadataTagTextStyle(colorsTurbo),
  directionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  directionLabel: getPerpsProListRowStyles(colorsTurbo).listLabel,
  directionValue: {
    ...getPerpsProListRowStyles(colorsTurbo).listValue,
    flexShrink: 1,
    marginLeft: 12,
    textAlign: 'right',
  },
  buyText: { color: colorsTurbo['green-default'] },
  sellText: { color: colorsTurbo['red-default'] },
}));
