import React, {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Typography';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { stockPriceScale, type StockPriceScale } from './stockPriceScale';
import type { PricePoint } from './chartData';
import type { Range } from './types';

export type StockChartData = {
  points: PricePoint[];
  range?: Range;
  reference?: number;
  domain?: [number, number];
  live: boolean;
  inspectionKey?: string;
};
export type StockPriceAxis = {
  scale: StockPriceScale;
  labels: string[];
  width: number;
  badgeWidth: number;
  badgeHeight: number;
};
export const priceBadgePadding = { paddingHorizontal: 4, paddingVertical: 2 };
export const priceTextStyles = StyleSheet.create({
  tick: { ...RoundedFontStyles.regular, fontSize: 11, lineHeight: 16 },
  current: { ...RoundedFontStyles.medium, fontSize: 12, lineHeight: 16 },
});

// Prepare the next chart off-flow. The plot, its axes and the range selector
// all read the same completed frame, including during rapid cold switches.
export function useStockChartFrame(
  data: StockChartData | undefined,
  scope: string,
  requested: Range,
  language: string,
) {
  const owner = scope + ':' + language;
  type Frame = StockChartData & {
    axis?: StockPriceAxis;
    containerWidth: number;
  };
  const [containerWidth, setContainerWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setContainerWidth(e.nativeEvent.layout.width);
  }, []);
  const committed = useRef<{ owner: string; frame: Frame } | undefined>(
    undefined,
  );
  const previous =
    committed.current?.owner === owner ? committed.current.frame : undefined;
  const points = data?.points;
  const range = data?.range;
  const previousAxis = previous?.range === range ? previous?.axis : undefined;
  const mode = range === '1d' && data?.live ? 'liveIntraday' : 'compact';
  const previousScale =
    range !== '1d' || previous?.live === data?.live
      ? previousAxis?.scale
      : undefined;
  const scale = useMemo(
    () => (points ? stockPriceScale(points, previousScale, mode) : null),
    [points, previousScale, mode],
  );
  const digits = scale?.fractionDigits ?? 2;
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(
        language,
        digits > 20
          ? { notation: 'scientific', maximumSignificantDigits: 17 }
          : { maximumFractionDigits: digits },
      ),
    [language, digits],
  );
  const labels = useMemo(
    () => scale?.ticks.map(n => formatter.format(n)) ?? [],
    [formatter, scale],
  );
  const price =
    data?.live && points?.length
      ? points[points.length - 1].displayPrice
      : undefined;
  const [sizes, setSizes] = useState(
    () => new Map<string, { width: number; height: number }>(),
  );
  function record(
    key: string,
    { width, height }: LayoutChangeEvent['nativeEvent']['layout'],
  ) {
    if (width <= 0 || height <= 0) {
      return;
    }
    setSizes(current => {
      const cached = current.get(key);
      if (cached?.width === width && cached.height === height) {
        return current;
      }
      const next = new Map(current);
      // Keep the visible measurements through eviction as well as recent ranges.
      if (next.size >= 128) {
        for (const old of next.keys()) {
          if (!measurements.some(m => m.key === old)) {
            next.delete(old);
            break;
          }
        }
      }
      next.set(key, { width, height });
      return next;
    });
  }
  const maxTickWidth = Math.floor(containerWidth * 0.4);
  const useCompact =
    maxTickWidth > 0 &&
    labels.some(
      text =>
        (sizes.get(owner + ':tick:' + text)?.width ?? 0) + 1 > maxTickWidth,
    );
  const displayLabels = useMemo(() => {
    if (!scale || !useCompact) {
      return labels;
    }
    // Only abbreviate if the compact labels still express the exact ticks.
    const compact = new Intl.NumberFormat(language, {
      notation: 'compact',
      maximumFractionDigits: 2,
    });
    const exact = new Intl.NumberFormat(language, {
      notation: 'compact',
      maximumSignificantDigits: 17,
    });
    const values = scale.ticks.map(n => compact.format(n));
    return values.every((text, i) => text === exact.format(scale.ticks[i])) &&
      new Set(values).size === values.length
      ? values
      : labels;
  }, [useCompact, language, labels, scale]);
  const measurements = displayLabels.map(text => ({
    key: owner + ':tick:' + text,
    text,
    current: false,
  }));
  const priceKey = owner + ':price:' + containerWidth + ':' + price;
  if (price && containerWidth > 0) {
    measurements.push({
      key: priceKey,
      text: price,
      current: true,
    });
  }
  const ready = measurements.every(m => sizes.has(m.key));
  let frame = data ? previous : undefined;
  if (data && range === requested && ready && containerWidth > 0) {
    const priceSize = sizes.get(priceKey);
    const priceWidth = priceSize
      ? Math.ceil(priceSize.width) + 2 * priceBadgePadding.paddingHorizontal
      : 0;
    const badgeHeight = priceSize
      ? priceSize.height + 2 * priceBadgePadding.paddingVertical
      : 0;
    // A long badge may extend left of the axis while leaving room for the plot.
    const reservePriceWidth = priceWidth + 4 + 60 <= containerWidth;
    const tickWidth = Math.max(
      0,
      ...displayLabels.map(text =>
        Math.ceil(sizes.get(owner + ':tick:' + text)!.width + 1),
      ),
    );
    const retainedWidth =
      previous?.containerWidth === containerWidth && reservePriceWidth
        ? previousAxis?.width ?? 0
        : 0;
    const width = Math.max(
      tickWidth,
      reservePriceWidth ? priceWidth : 0,
      retainedWidth,
    );
    frame = {
      ...data,
      containerWidth,
      axis: scale
        ? {
            scale,
            labels: displayLabels,
            width,
            badgeHeight,
            badgeWidth: Math.min(containerWidth, Math.max(width, priceWidth)),
          }
        : undefined,
    };
  }
  useLayoutEffect(() => {
    committed.current = frame ? { owner, frame } : undefined;
  }, [frame, owner]);
  const measurement =
    data && range === requested && scale ? (
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.measure}>
        {measurements.map(m => (
          <Text
            key={m.key}
            numberOfLines={m.current ? undefined : 1}
            style={
              m.current
                ? [
                    priceTextStyles.current,
                    {
                      maxWidth: Math.max(
                        0,
                        containerWidth -
                          2 * priceBadgePadding.paddingHorizontal,
                      ),
                    },
                  ]
                : priceTextStyles.tick
            }
            onLayout={e => record(m.key, e.nativeEvent.layout)}>
            {m.text}
          </Text>
        ))}
      </View>
    ) : null;
  return { frame, measurement, onLayout };
}

const styles = StyleSheet.create({
  measure: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 10000,
    alignItems: 'flex-start',
    opacity: 0,
  },
});
