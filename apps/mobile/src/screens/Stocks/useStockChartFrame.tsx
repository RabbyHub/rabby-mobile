import React, {
  useCallback,
  useEffect,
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
  currentTextWidth: number;
  tickWidth: number;
};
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
  const previousScale = previousAxis?.scale;
  const candidate = useMemo(
    () => (points ? stockPriceScale(points, previousScale) : null),
    [points, previousScale],
  );
  const shrinking =
    candidate &&
    previousScale &&
    candidate !== previousScale &&
    candidate.min >= previousScale.min &&
    candidate.max <= previousScale.max &&
    candidate.ticks[0] >= previousScale.ticks[0] &&
    candidate.ticks[candidate.ticks.length - 1] <=
      previousScale.ticks[previousScale.ticks.length - 1]
      ? previousScale
      : null;
  const [settledScale, setSettledScale] = useState<StockPriceScale | null>(
    null,
  );
  useEffect(() => {
    if (!shrinking) return;
    const timer = setTimeout(() => setSettledScale(shrinking), 5000);
    return () => clearTimeout(timer);
  }, [shrinking]);
  const scale = shrinking && shrinking !== settledScale ? shrinking : candidate;
  const digits = scale?.fractionDigits ?? 2;
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(language, {
        minimumFractionDigits: 0,
        maximumFractionDigits: digits,
      }),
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
  const [widths, setWidths] = useState(() => new Map<string, number>());
  function record(key: string, width: number) {
    if (width <= 0) return;
    setWidths(current => {
      if (current.get(key) === width) return current;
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
      next.set(key, width);
      return next;
    });
  }
  const maxTickWidth = Math.floor(containerWidth * 0.4);
  const useCompact =
    maxTickWidth > 0 &&
    labels.some(
      text => (widths.get(owner + ':tick:' + text) ?? 0) + 1 > maxTickWidth,
    );
  const displayLabels = useMemo(() => {
    if (!scale || !useCompact) return labels;
    // Increase precision only if abbreviation would merge distinct prices.
    for (const maximumSignificantDigits of [3, 5, 8, 12, 16]) {
      const fmt = new Intl.NumberFormat(language, {
        notation: 'compact',
        maximumSignificantDigits,
      });
      const values = scale.ticks.map(n => fmt.format(n));
      if (new Set(values).size === values.length) return values;
    }
    return labels;
  }, [useCompact, language, labels, scale]);
  const measurements = displayLabels.map(text => ({
    key: owner + ':tick:' + text,
    text,
    current: false,
  }));
  if (price)
    measurements.push({
      key: owner + ':price:' + price,
      text: price,
      current: true,
    });
  const ready = measurements.every(m => widths.has(m.key));
  let frame = data ? previous : undefined;
  if (data && range === requested && ready && containerWidth > 0) {
    const currentTextWidth = price ? widths.get(owner + ':price:' + price)! : 0;
    const width = Math.max(
      previousAxis?.width ?? 0,
      ...measurements.map(m =>
        Math.ceil(widths.get(m.key)! + (m.current ? 8 : 1)),
      ),
    );
    frame = {
      ...data,
      containerWidth,
      axis: scale
        ? {
            scale,
            labels: displayLabels,
            currentTextWidth,
            width,
            tickWidth: Math.max(
              1,
              ...displayLabels.map(text =>
                Math.ceil(widths.get(owner + ':tick:' + text)! + 1),
              ),
            ),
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
            numberOfLines={1}
            style={m.current ? priceTextStyles.current : priceTextStyles.tick}
            onLayout={e => record(m.key, e.nativeEvent.layout.width)}>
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
