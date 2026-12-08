import { PERPS_PRO_NUMBER_STYLE } from '../common/perpsProNumberText';
import RcIconBack from '@/assets/icons/header/back-cc.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PerpsPositionViewModel } from '../../model/position';
import type { PerpsPositionTpSlMarketSnapshot } from '../../model/positionTpSl';
import { PERPS_PRO_POSITION_TPSL_PAGE_HEADER_HEIGHT } from '../../model/layout';
import { formatPerpsProPrice } from '../../utils/format';
import {
  getPerpsProTintedTagContainerStyle,
  getPerpsProTintedTagTextStyle,
} from '../common/perpsProSemanticTagStyles';
import { PerpsProCloseMarketTag } from './PerpsProCloseMarketTag';
import {
  PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE,
  resolvePerpsProDialogCardBackground,
} from '../common/perpsProDialogVisual';
import { getPerpsProListRowStyles } from '../common/perpsProListVisual';

export const PerpsProPositionTpSlPageHeader: React.FC<{
  backButtonRef?: React.Ref<View>;
  disabled?: boolean;
  onBack: () => void;
  title: string;
}> = React.memo(({ backButtonRef, disabled = false, onBack, title }) => {
  const { colorsTurbo, styles } = useThemeTurbo({ getStyle });
  return (
    <View
      style={styles.pageHeader}
      testID="perps-pro-position-tpsl-page-header">
      <Pressable
        ref={backButtonRef}
        collapsable={false}
        accessibilityLabel={title}
        accessibilityRole="button"
        disabled={disabled}
        onPress={onBack}
        style={styles.backButton}
        testID="perps-pro-position-tpsl-back">
        <RcIconBack
          color={colorsTurbo['neutral-title-1']}
          height={24}
          width={24}
        />
      </Pressable>
      <View pointerEvents="none" style={styles.pageTitleContainer}>
        <Text numberOfLines={1} style={styles.pageTitle}>
          {title}
        </Text>
      </View>
    </View>
  );
});

PerpsProPositionTpSlPageHeader.displayName = 'PerpsProPositionTpSlPageHeader';

export const PerpsProPositionTpSlHeader: React.FC<{
  markPrice: string | null;
  market: PerpsPositionTpSlMarketSnapshot;
  position: PerpsPositionViewModel;
  variant: 'empty' | 'main' | 'summary';
  title?: string;
}> = React.memo(({ markPrice, market, position, variant, title }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const isLong = position.direction === 'long';

  return (
    <View
      style={
        variant === 'main'
          ? styles.mainHeader
          : variant === 'empty'
          ? styles.emptyHeader
          : styles.summaryHeader
      }
      testID={`perps-pro-position-tpsl-header-${variant}`}>
      {variant !== 'summary' ? (
        <Text style={styles.mainTitle}>
          {title ?? t('page.perps.pro.positions.tpsl')}
        </Text>
      ) : null}
      <View style={styles.card} testID="perps-pro-position-tpsl-header-card">
        <View
          style={styles.pairRow}
          testID={`perps-pro-position-tpsl-pair-${variant}`}>
          <Text style={styles.pair}>{market.displayPair}</Text>
          <PerpsProCloseMarketTag sourceTag={market.sourceTag} />
          <View
            style={isLong ? styles.longTag : styles.shortTag}
            testID={`perps-pro-position-tpsl-direction-${variant}`}>
            <Text style={isLong ? styles.longTagText : styles.shortTagText}>
              {t(`page.perps.pro.positions.${position.direction}`)}{' '}
              {position.leverage}x
            </Text>
          </View>
        </View>
        <View
          style={styles.metrics}
          testID={`perps-pro-position-tpsl-metrics-${variant}`}>
          <Metric
            label={`${t('page.perps.pro.positions.entry')} (${
              market.quoteAsset
            })`}
            value={formatPerpsProPrice(position.entryPrice, market.pxDecimals)}
          />
          <Metric
            label={`${t('page.perps.pro.positions.mark')} (${
              market.quoteAsset
            })`}
            value={formatPerpsProPrice(markPrice, market.pxDecimals)}
          />
          <Metric
            label={`${t('page.perps.pro.positionTpsl.estimatedLiquidation')} (${
              market.quoteAsset
            })`}
            value={formatPerpsProPrice(
              position.liquidationPrice,
              market.pxDecimals,
            )}
          />
        </View>
      </View>
    </View>
  );
});

PerpsProPositionTpSlHeader.displayName = 'PerpsProPositionTpSlHeader';

const Metric: React.FC<{ label: string; value: string }> = ({
  label,
  value,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <View style={styles.metric}>
      <Text numberOfLines={1} style={styles.metricLabel}>
        {label}
      </Text>
      <Text numberOfLines={1} style={styles.metricValue}>
        {value}
      </Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  pageHeader: {
    alignItems: 'center',
    height: PERPS_PRO_POSITION_TPSL_PAGE_HEADER_HEIGHT,
    flexShrink: 0,
    paddingBottom: 16,
    justifyContent: 'center',
    position: 'relative',
  },
  backButton: {
    alignItems: 'center',
    height: PERPS_PRO_POSITION_TPSL_PAGE_HEADER_HEIGHT,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    paddingBottom: 16,
    paddingRight: 32,
    top: 0,
    // Use the empty horizontal space without increasing the header's height.
    width: 72,
  },
  pageTitleContainer: {
    alignItems: 'center',
    paddingHorizontal: 80,
    width: '100%',
  },
  pageTitle: {
    ...PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE,
    color: colorsTurbo['neutral-title-1'],
    fontSize: 20,
    lineHeight: 24,
    maxWidth: 260,
    textAlign: 'center',
  },
  // Figma 86609:305175: 12pt content inset.
  mainHeader: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  emptyHeader: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  summaryHeader: { paddingHorizontal: 12 },
  mainTitle: {
    ...PERPS_PRO_DIALOG_HEAVY_TEXT_STYLE,
    color: colorsTurbo['neutral-title-1'],
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 24,
  },
  card: {
    backgroundColor: resolvePerpsProDialogCardBackground(colorsTurbo, isLight),
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingBottom: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  pairRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 4 },
  pair: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  longTag: getPerpsProTintedTagContainerStyle(colorsTurbo, 'positive'),
  shortTag: getPerpsProTintedTagContainerStyle(colorsTurbo, 'negative'),
  longTagText: getPerpsProTintedTagTextStyle(colorsTurbo, 'positive'),
  shortTagText: getPerpsProTintedTagTextStyle(colorsTurbo, 'negative'),
  metrics: { marginTop: 10 },
  metric: {
    ...getPerpsProListRowStyles(colorsTurbo).listRow,
    gap: 4,
    minWidth: 0,
  },
  metricLabel: getPerpsProListRowStyles(colorsTurbo).listLabel,
  metricValue: {
    ...PERPS_PRO_NUMBER_STYLE,
    ...getPerpsProListRowStyles(colorsTurbo).listValue,
    flexShrink: 1,
  },
}));
