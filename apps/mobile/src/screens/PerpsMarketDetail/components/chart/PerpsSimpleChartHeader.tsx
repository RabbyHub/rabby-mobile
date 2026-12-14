import React, { useRef, useState } from 'react';
import { PerpsSimpleOhlc } from './PerpsSimpleOhlc';
import { Pressable, View } from 'react-native';
import { Skeleton } from '@rneui/themed';
import { LoadingLinear } from '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear';
import type { SimpleChartRange } from '@/constant/perpsSimpleChart';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import type { CandleStick } from '@/components2024/TradingViewCandleChart/type';
import { useThemeTurbo } from '@/hooks/theme';
import { formatUsdValueKMB } from '@/screens/Home/utils/price';
import { createGetStylesTurbo } from '@/utils/styles';
import Up from '@/assets2024/icons/perps/PerpsSimpleChart/up.svg';
import Down from '@/assets2024/icons/perps/PerpsSimpleChart/down.svg';
import Metric from '@/assets2024/icons/perps/PerpsSimpleChart/metric.svg';
import { simplePriceChange, simplePriceText } from './model';

export const PerpsSimpleChartHeader = React.memo(
  function PerpsSimpleChartHeader({
    active,
    onPriceLayout,
    markPrice,
    decimals,
    prevDayPx,
    range,
    rangeReference,
    shortHistory = false,
    referenceLoading,
    marketLoading,
    openInterest,
    volume,
    selection,
    selectionTimeText = '',
    ohlcMeasureText = '',
    style,
  }: {
    onPriceLayout?: (node: View) => void;
    active: boolean;
    markPrice: number | null;
    decimals: number;
    prevDayPx: number;
    range: SimpleChartRange | null;
    rangeReference: number | null;
    shortHistory?: boolean;
    referenceLoading: boolean;
    marketLoading: boolean;
    openInterest: number;
    volume: number;
    selection: CandleStick | null;
    selectionTimeText?: string;
    ohlcMeasureText?: string;
    style: 'candle' | 'area';
  }) {
    const priceRef = useRef<View>(null);
    const { t } = useTranslation();
    const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
    const candidate = selection?.close ?? markPrice;
    const price =
      candidate !== null && Number.isFinite(candidate) && candidate > 0
        ? candidate
        : null;
    const daily = range === null || range === '1D';
    const reference = daily && !shortHistory ? prevDayPx : rangeReference;
    const change = simplePriceChange(
      price,
      selection ? selection.open : reference ?? NaN,
    );
    const [showVolume, setShowVolume] = useState(false);
    const positive = change !== null && change.delta >= 0;
    const color = change
      ? colorsTurbo[positive ? 'green-default' : 'red-default']
      : colorsTurbo['neutral-secondary'];
    const priceLoading =
      active && !selection && price === null && marketLoading;
    const changeLoading =
      active &&
      !selection &&
      change === null &&
      (priceLoading ||
        (daily && !shortHistory ? marketLoading : referenceLoading));
    const ChangeIcon = positive ? Up : Down;
    const changeText = change
      ? `${change.delta >= 0 ? '+' : '-'}$${simplePriceText(
          Math.abs(change.delta),
          decimals,
        )} (${change.percent >= 0 ? '+' : ''}${(change.percent * 100).toFixed(
          2,
        )}%)`
      : '—';
    return (
      <View
        style={[
          styles.header,
          selection && style === 'area' && styles.areaHeader,
        ]}>
        {selection && style === 'candle' ? (
          <View style={styles.selected}>
            <PerpsSimpleOhlc
              candle={selection}
              decimals={decimals}
              measureText={ohlcMeasureText}
            />
            <View style={styles.selectedChangeRow}>
              {change && <ChangeIcon color={color} />}
              <Text
                style={[styles.change, styles.selectedChange, { color }]}
                numberOfLines={1}
                adjustsFontSizeToFit>
                {changeText}
              </Text>
              <Text style={[styles.description, styles.time]} numberOfLines={1}>
                {selectionTimeText}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.priceColumn}>
              <View
                ref={priceRef}
                collapsable={false}
                onLayout={() => {
                  if (!selection && priceRef.current) {
                    onPriceLayout?.(priceRef.current);
                  }
                }}>
                {priceLoading ? (
                  <View style={styles.pricePlaceholder}>
                    <Skeleton
                      width={160}
                      height={28}
                      style={styles.skeleton}
                      LinearGradientComponent={LoadingLinear}
                    />
                  </View>
                ) : (
                  <Text
                    style={styles.price}
                    numberOfLines={1}
                    adjustsFontSizeToFit>
                    {price === null
                      ? '—'
                      : `$${simplePriceText(price, decimals)}`}
                  </Text>
                )}
              </View>
              <View
                style={[styles.changeRow, selection && styles.areaChangeRow]}>
                {changeLoading ? (
                  <Skeleton
                    width={144}
                    height={16}
                    style={styles.skeleton}
                    LinearGradientComponent={LoadingLinear}
                  />
                ) : (
                  <>
                    {change && <ChangeIcon color={color} />}
                    <Text
                      style={[styles.change, styles.changeValue, { color }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit>
                      {changeText}
                      {!selection && (
                        <Text style={styles.description}>{` ${
                          daily ? '24h' : range
                        }`}</Text>
                      )}
                    </Text>
                  </>
                )}
                {selection && (
                  <Text
                    style={[styles.description, styles.time, styles.areaTime]}
                    numberOfLines={1}>
                    {selectionTimeText}
                  </Text>
                )}
              </View>
            </View>
            {!selection && (
              <Pressable
                style={styles.metric}
                accessibilityRole="button"
                accessibilityLabel={t(
                  `page.perpsDetail.simpleChart.${
                    showVolume ? 'showOpenInterest' : 'showVolume'
                  }`,
                )}
                onPress={() => setShowVolume(value => !value)}>
                <View style={styles.metricValue}>
                  <Metric color={colorsTurbo['neutral-secondary']} />
                  <Text style={styles.amount}>
                    {Number.isFinite(showVolume ? volume : openInterest)
                      ? formatUsdValueKMB(showVolume ? volume : openInterest)
                      : '—'}
                  </Text>
                </View>
                <Text style={[styles.description, styles.metricLabel]}>
                  {t(
                    `page.perpsDetail.simpleChart.${
                      showVolume ? 'volume24h' : 'openInterest'
                    }`,
                  )}
                </Text>
              </Pressable>
            )}
          </>
        )}
      </View>
    );
  },
);
const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  header: {
    minHeight: 62,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceColumn: { flex: 1, minWidth: 0, gap: 2 },
  areaHeader: { paddingRight: 12 },
  areaChangeRow: { gap: 4 },
  pricePlaceholder: { height: 36, justifyContent: 'center' },
  skeleton: {
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-2'],
    maxWidth: '100%',
  },
  changeValue: { flexShrink: 1 },
  price: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 16,
  },
  change: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  description: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
  },
  metric: { alignItems: 'flex-end', gap: 2, flexShrink: 0 },
  metricValue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  amount: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  metricLabel: { textAlign: 'right' },
  selected: { flex: 1, gap: 4 },
  selectedChangeRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  selectedChange: { flexShrink: 1 },
  time: { marginLeft: 'auto', flexShrink: 0 },
  areaTime: { textAlign: 'right', flexShrink: 0 },
}));
