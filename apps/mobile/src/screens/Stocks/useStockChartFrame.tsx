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
  currentTextWidth: number;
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
  const scale = useMemo(
    () => (points ? stockPriceScale(points, previousScale) : null),
    [points, previousScale],
  );
  const digits = scale?.fractionDigits ?? 2;
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(language, {
        minimumFractionDigits: digits,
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
  const measurements = labels.map(text => ({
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
        Math.ceil(widths.get(m.key)! + (m.current ? 8 : 0)),
      ),
    );
    frame = {
      ...data,
      containerWidth,
      axis: scale ? { scale, labels, currentTextWidth, width } : undefined,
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
