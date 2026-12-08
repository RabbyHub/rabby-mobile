import { formatPositionTpSlSignedValue } from '../../utils/positionTpSlFormatting';
import RcIconAdd from '@/assets2024/icons/perps/PerpsProTpSlAdd.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import BigNumber from 'bignumber.js';
import React, { useMemo, useState } from 'react';
import { Pressable, View, type StyleProp, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  PERPS_PRO_DIALOG_TOKENS,
  resolvePerpsProDialogCardBackground,
} from '../common/perpsProDialogVisual';
import { PerpsProSectionTitle } from '../common/PerpsProSectionTitle';
import { PerpsProDottedUnderlineText } from '../common/PerpsProDottedUnderlineText';
import { resolvePerpsProFittedFontSize } from '../common/perpsProFitFontSize';
import { PerpsProTextWidthProbe } from '../common/PerpsProTextWidthProbe';
import { PerpsProPositionTpSlCancelAction } from './PerpsProPositionTpSlCancelAction';

import type { PerpsPositionViewModel } from '../../model/position';
import {
  calculatePartialTpSlCoverage,
  calculatePositionTpSlEstimatedPnl,
  getPositionTpSlValueTone,
  sortPartialPositionTpSlOrders,
  type PerpsPositionTpSlKind,
  type PerpsPositionTpSlMarketSnapshot,
  type PerpsPositionTpSlOrderViewModel,
} from '../../model/positionTpSl';
import type { PerpsProTradeAmountUnit } from '../../model/trade';
import {
  formatPerpsProDecimal,
  formatPerpsProPercent,
  formatPerpsProPrice,
} from '../../utils/format';

export const PerpsProPositionTpSlOrderList: React.FC<{
  scope?: 'partial' | 'position';
  amountUnit: PerpsProTradeAmountUnit;
  cancelingOids: readonly number[];
  markPrice: string | null;
  market: PerpsPositionTpSlMarketSnapshot;
  onAdd: () => void;
  onCancelOrder: (order: PerpsPositionTpSlOrderViewModel) => void;
  onModify: (order: PerpsPositionTpSlOrderViewModel) => void;
  onOpenEstimatedPnlExplanation: () => void;
  pending: boolean;
  position: PerpsPositionViewModel;
}> = React.memo(
  ({
    scope = 'partial',
    amountUnit,
    cancelingOids,
    markPrice,
    market,
    onAdd,
    onCancelOrder,
    onModify,
    onOpenEstimatedPnlExplanation,
    pending,
    position,
  }) => {
    const { styles } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();
    const orders = useMemo(
      () =>
        scope === 'partial'
          ? sortPartialPositionTpSlOrders(
              position.tpslOrders,
              position.direction,
            )
          : position.tpslOrders.filter(order => order.scope === 'position'),
      [position.direction, position.tpslOrders, scope],
    );

    const groups = useMemo(
      () =>
        (['takeProfit', 'stopLoss'] as const)
          .map(kind => {
            const group = orders.filter(order => order.kind === kind);
            return {
              kind,
              group,
              coverage:
                scope === 'partial'
                  ? calculatePartialTpSlCoverage(group, position.baseSize)
                  : null,
            };
          })
          .filter(({ group }) => scope === 'position' || group.length > 0),
      [orders, position.baseSize, scope],
    );

    return (
      <View style={styles.list}>
        <View style={styles.groups}>
          {groups.map(({ kind, group, coverage }, index) => {
            return (
              <View
                key={kind}
                style={index < groups.length - 1 ? styles.dividedGroup : null}>
                <View style={styles.groupHeading}>
                  <PerpsProSectionTitle
                    tone={kind === 'takeProfit' ? 'positive' : 'negative'}>
                    {t(
                      kind === 'takeProfit'
                        ? 'page.perps.pro.positionTpsl.takeProfit'
                        : 'page.perps.pro.positionTpsl.stopLoss',
                    )}
                  </PerpsProSectionTitle>
                  {scope === 'partial' ? (
                    <Text style={styles.coverage}>
                      {t('page.perps.pro.positionTpsl.positionSizeCoverage', {
                        percent: formatPerpsProPercent(
                          coverage == null ? null : Number(coverage),
                          2,
                          false,
                        ),
                      })}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.orderRows}>
                  {group.length === 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={pending}
                      onPress={onAdd}
                      style={styles.orderAction}
                      testID={`perps-pro-position-tpsl-add-${kind}`}>
                      <Text style={styles.orderActionText}>
                        {t('global.addButton')}
                      </Text>
                    </Pressable>
                  ) : (
                    group.map(order => (
                      <OrderRow
                        scope={scope}
                        amountUnit={amountUnit}
                        canceling={cancelingOids.includes(order.oid)}
                        key={order.key}
                        kind={kind}
                        markPrice={markPrice}
                        market={market}
                        onCancel={() => onCancelOrder(order)}
                        onModify={() => onModify(order)}
                        onOpenEstimatedPnlExplanation={
                          onOpenEstimatedPnlExplanation
                        }
                        order={order}
                        pending={pending}
                        position={position}
                      />
                    ))
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  },
);

PerpsProPositionTpSlOrderList.displayName = 'PerpsProPositionTpSlOrderList';

export const PerpsProPositionTpSlAddButton: React.FC<{
  pending: boolean;
  onAdd: () => void;
  textStyle?: StyleProp<TextStyle>;
}> = ({ pending, onAdd, textStyle }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={pending}
      onPress={onAdd}
      style={styles.addButton}
      testID="perps-pro-position-tpsl-add">
      <RcIconAdd
        color={PERPS_PRO_DIALOG_TOKENS.actionBackground}
        height={16}
        width={16}
      />
      <Text style={[styles.addButtonText, textStyle]}>
        {t('page.perps.pro.positionTpsl.addButton')}
      </Text>
    </Pressable>
  );
};

const OrderRow: React.FC<{
  scope: 'partial' | 'position';
  amountUnit: PerpsProTradeAmountUnit;
  canceling: boolean;
  kind: PerpsPositionTpSlKind;
  markPrice: string | null;
  market: PerpsPositionTpSlMarketSnapshot;
  onCancel: () => void;
  onModify: () => void;
  onOpenEstimatedPnlExplanation: () => void;
  order: PerpsPositionTpSlOrderViewModel;
  pending: boolean;
  position: PerpsPositionViewModel;
}> = ({
  scope,
  amountUnit,
  canceling,
  kind,
  markPrice,
  market,
  onCancel,
  onModify,
  onOpenEstimatedPnlExplanation,
  order,
  pending,
  position,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const estimatedPnlLabel = `${t(
    'page.perps.pro.positionTpsl.estimatedPnlShort',
  )} (${market.quoteAsset})`;
  const coverage = new BigNumber(order.remainingSize).dividedBy(
    position.baseSize,
  );
  const displayAmount =
    amountUnit === 'base'
      ? order.remainingSize
      : markPrice
      ? new BigNumber(order.remainingSize).multipliedBy(markPrice).toString()
      : null;
  const amountAsset =
    amountUnit === 'base' ? market.displayBase : market.quoteAsset;
  const pnl = calculatePositionTpSlEstimatedPnl({
    direction: position.direction,
    entryPrice: position.entryPrice,
    size: scope === 'position' ? position.baseSize : order.remainingSize,
    triggerPrice: order.triggerPrice,
  });
  const priceLabel = t('page.perps.pro.positions.price');
  const unfilledLabel = `${t(
    'page.perps.pro.positionTpsl.unfilledAmount',
  )} (${amountAsset})`;
  // The right label is anchored at its natural width and may borrow the
  // middle column's free space, but must stop before the middle label.
  const [metricsWidth, setMetricsWidth] = useState(0);
  const [priceLabelWidth, setPriceLabelWidth] = useState(0);
  const [unfilledLabelWidth, setUnfilledLabelWidth] = useState(0);
  const middleColumnX =
    (metricsWidth - ORDER_METRIC_GAP * 2) / 3 + ORDER_METRIC_GAP;
  const unfilledLabelMaxWidth =
    metricsWidth > 0 && priceLabelWidth > 0
      ? metricsWidth - middleColumnX - priceLabelWidth - ORDER_METRIC_GAP
      : 0;
  const unfilledLabelFontSize = resolvePerpsProFittedFontSize({
    availableWidth: unfilledLabelMaxWidth,
    baseFontSize: ORDER_METRIC_LABEL_FONT_SIZE,
    minFontSize: ORDER_METRIC_LABEL_MIN_FONT_SIZE,
    naturalWidth: unfilledLabelWidth,
  });

  return (
    <View
      style={styles.orderRow}
      testID={`perps-pro-position-tpsl-order-${order.oid}`}>
      <View style={styles.triggerRow}>
        <Text style={styles.triggerLabel}>
          {t('page.perps.pro.positionTpsl.triggerPrice')}
        </Text>
        <Text
          style={
            kind === 'takeProfit'
              ? styles.takeProfitValue
              : styles.stopLossValue
          }>
          {formatPerpsProPrice(order.triggerPrice, market.pxDecimals)}
        </Text>
      </View>
      <View
        onLayout={event => setMetricsWidth(event.nativeEvent.layout.width)}
        style={styles.orderMetrics}>
        <PerpsProTextWidthProbe
          onWidth={setPriceLabelWidth}
          style={styles.orderMetricLabel}
          text={priceLabel}
        />
        <PerpsProTextWidthProbe
          onWidth={setUnfilledLabelWidth}
          style={styles.orderMetricLabel}
          text={unfilledLabel}
        />
        <OrderMetric
          flex={1}
          label={
            <PerpsProDottedUnderlineText
              accessibilityLabel={estimatedPnlLabel}
              onPress={onOpenEstimatedPnlExplanation}
              style={styles.orderMetricLabel}>
              {estimatedPnlLabel}
            </PerpsProDottedUnderlineText>
          }
          tone={getPositionTpSlValueTone(pnl)}
          value={pnl == null ? '-' : formatPositionTpSlSignedValue(pnl)}
        />
        <OrderMetric
          flex={1}
          label={priceLabel}
          value={t('page.perps.pro.positions.market')}
        />
        <OrderMetric
          flex={1}
          label={unfilledLabel}
          labelFit={
            unfilledLabelFontSize === ORDER_METRIC_LABEL_FONT_SIZE
              ? undefined
              : {
                  fontSize: unfilledLabelFontSize,
                  maxWidth: unfilledLabelMaxWidth,
                }
          }
          textAlign="right"
          testID={`perps-pro-position-tpsl-order-${order.oid}-unfilled`}
          value={
            scope === 'position'
              ? t('page.perps.pro.marketSelector.all')
              : `${formatPerpsProDecimal(
                  displayAmount,
                  amountUnit === 'base' ? market.szDecimals : 2,
                )}(${formatPerpsProPercent(Number(coverage), 2, false)})`
          }
        />
      </View>
      <View style={styles.orderActions}>
        <Pressable
          accessibilityRole="button"
          disabled={pending || canceling}
          onPress={onModify}
          style={[styles.orderAction, styles.halfAction]}>
          <Text style={styles.orderActionText}>
            {t('page.perps.pro.positionTpsl.modify')}
          </Text>
        </Pressable>
        <PerpsProPositionTpSlCancelAction
          disabled={pending}
          loading={canceling}
          label={t('global.cancel')}
          onPress={onCancel}
          style={[styles.orderAction, styles.halfAction]}
          textStyle={styles.orderActionText}
        />
      </View>
    </View>
  );
};

const OrderMetric: React.FC<{
  flex: number;
  label: React.ReactNode;
  labelFit?: { fontSize: number; maxWidth: number };
  testID?: string;
  textAlign?: 'left' | 'right';
  tone?: 'negative' | 'neutral' | 'positive';
  value: string;
}> = ({
  flex,
  label,
  labelFit,
  testID,
  textAlign = 'left',
  tone = 'neutral',
  value,
}) => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <View
      style={[
        styles.orderMetric,
        textAlign === 'right' && styles.orderMetricRight,
        { flex },
      ]}
      testID={testID}>
      {typeof label === 'string' ? (
        <Text
          numberOfLines={1}
          style={[
            styles.orderMetricLabel,
            textAlign === 'right' && styles.orderMetricRightLabel,
            labelFit,
          ]}
          testID={testID ? `${testID}-label` : undefined}>
          {label}
        </Text>
      ) : (
        label
      )}
      <Text
        numberOfLines={1}
        style={[
          tone === 'positive'
            ? styles.positiveMetricValue
            : tone === 'negative'
            ? styles.negativeMetricValue
            : styles.orderMetricValue,
          textAlign === 'right' && styles.orderMetricRightValue,
        ]}
        testID={testID ? `${testID}-value` : undefined}>
        {value}
      </Text>
    </View>
  );
};

const ORDER_METRIC_GAP = 8;
const ORDER_METRIC_LABEL_FONT_SIZE = 12;
const ORDER_METRIC_LABEL_MIN_FONT_SIZE = 10;

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  list: {
    padding: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: resolvePerpsProDialogCardBackground(colorsTurbo, isLight),
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: PERPS_PRO_DIALOG_TOKENS.selectedBackground,
    borderRadius: 6,
    borderCurve: 'continuous',
    flexDirection: 'row',
    gap: 4,
    height: 26,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  addButtonText: {
    color: PERPS_PRO_DIALOG_TOKENS.actionBackground,
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  groups: { gap: 16 },
  dividedGroup: {
    borderBottomWidth: 1,
    borderBottomColor: colorsTurbo['neutral-line'],
    paddingBottom: 16,
  },
  groupHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 20,
    justifyContent: 'space-between',
  },
  coverage: {
    flexShrink: 1,
    minWidth: 0,
    marginLeft: 8,
    textAlign: 'right',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 13,
    lineHeight: 16,
  },
  orderRows: { gap: 10, paddingTop: 10 },
  orderRow: {},
  triggerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    height: 18,
  },
  triggerLabel: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  orderMetrics: {
    flexDirection: 'row',
    gap: ORDER_METRIC_GAP,
    marginTop: 8,
  },
  // Figma 86609:326067: 12/500 labels, 14/700 values 6pt below.
  orderMetric: { height: 40, minWidth: 0 },
  orderMetricRight: {
    alignItems: 'flex-end',
    // Keep right-anchored text in Yoga's natural-width measurement mode.
    flexDirection: 'row',
    overflow: 'visible',
    position: 'relative',
  },
  orderMetricRightLabel: {
    flexShrink: 0,
    position: 'absolute',
    right: 0,
    textAlign: 'right',
    top: 0,
  },
  orderMetricRightValue: {
    flexShrink: 0,
    marginTop: 0,
    position: 'absolute',
    right: 0,
    textAlign: 'right',
    top: 22,
  },
  orderMetricLabel: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: ORDER_METRIC_LABEL_FONT_SIZE,
    fontWeight: '500',
    lineHeight: 16,
  },
  orderMetricValue: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 6,
  },
  positiveMetricValue: {
    color: colorsTurbo['green-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 6,
  },
  negativeMetricValue: {
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 6,
  },
  takeProfitValue: {
    flexShrink: 1,
    minWidth: 0,
    color: colorsTurbo['green-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  stopLossValue: {
    flexShrink: 1,
    minWidth: 0,
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
  halfAction: { flex: 1 },
  orderActions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  orderAction: {
    alignItems: 'center',
    backgroundColor: colorsTurbo['neutral-bg-5'],
    borderRadius: 6,
    borderCurve: 'continuous',
    height: 32,
    justifyContent: 'center',
  },
  orderActionText: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
}));
