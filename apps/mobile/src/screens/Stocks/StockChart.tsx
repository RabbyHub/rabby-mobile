import React, {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { View, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import Svg, {
  Path,
  Rect,
  Defs,
  LinearGradient,
  Stop,
  Circle,
  Line,
  ClipPath,
  G,
} from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useTheme2024 } from '@/hooks/theme';
import { Text } from '@/components/Typography';
import {
  priceTextStyles,
  type StockChartData,
  type StockPriceAxis,
} from './useStockChartFrame';
import { ThemeColors2024 } from '@/constant/theme';
import { StockText, changeColor } from './visual';
import { StockChartInteractionContext } from './stockChartInteraction';
import { DETAIL_PLOT_HEIGHT, DETAIL_PLOT_INSET } from './stockPriceScale';

type Props = StockChartData & {
  mini?: boolean;
  axis?: StockPriceAxis;
  containerWidth?: number;
};
const FIRST_POINT_HIT_WIDTH = 6;
const EDGE_TRANSITION_END = FIRST_POINT_HIT_WIDTH * 3;

function inspectionX(x: number, coords: { x: number }[]) {
  if (
    coords.length < 2 ||
    x >= EDGE_TRANSITION_END ||
    coords[coords.length - 1].x < EDGE_TRANSITION_END
  )
    return x;

  const midpoint = (coords[0].x + coords[1].x) / 2;
  if (midpoint >= FIRST_POINT_HIT_WIDTH) return x;
  if (x <= FIRST_POINT_HIT_WIDTH) return coords[0].x;
  // Give the first point room while keeping every subsequent point reachable.
  const progress =
    (x - FIRST_POINT_HIT_WIDTH) / (EDGE_TRANSITION_END - FIRST_POINT_HIT_WIDTH);
  return midpoint + progress * (EDGE_TRANSITION_END - midpoint);
}

export const StockChart = memo(function StockChart({
  points,
  reference,
  mini = false,
  axis,
  containerWidth: measured = 0,
  live,
  range = '1d',
  domain,
  inspectionKey,
}: Props) {
  const { colors2024: c } = useTheme2024();
  const { t, i18n } = useTranslation();
  const { enabled, setInspecting, inspectionGestureRef } = useContext(
    StockChartInteractionContext,
  );
  const scale = axis?.scale;
  const priceLabels = axis?.labels ?? [];
  const last = points[points.length - 1];
  const currentPrice = !mini && live && scale ? last?.displayPrice : undefined;
  const currentTextWidth = axis?.currentTextWidth ?? 0;
  const axisWidth = Math.min(measured * 0.4, axis?.width ?? 0);
  const width = mini ? 60 : Math.max(0, measured - (scale ? axisWidth + 4 : 0));
  const height = mini ? 36 : DETAIL_PLOT_HEIGHT;
  const tickWidth = axis?.tickWidth ?? axisWidth;
  const tickScale = tickWidth > axisWidth ? axisWidth / tickWidth : 1;
  const priceTextSpace = Math.max(0, axisWidth - 8);
  const priceTextScale =
    currentTextWidth > priceTextSpace && currentTextWidth > 0
      ? priceTextSpace / currentTextWidth
      : 1;
  const [cursor, setCursor] = useState<number | null>(null);
  const [tooltipWidth, setTooltipWidth] = useState(0);
  const inspecting = useRef(false);
  const canInspect = enabled && !mini && width > 0 && points.length > 0;
  const inspectionState = useRef({ key: inspectionKey, enabled: canInspect });
  inspectionState.current = { key: inspectionKey, enabled: canInspect };
  const releaseInspection = useCallback(() => {
    if (inspecting.current) {
      inspecting.current = false;
      setInspecting(false);
    }
  }, [setInspecting]);
  const endInspection = useCallback(() => {
    releaseInspection();
    setCursor(null);
  }, [releaseInspection]);
  useEffect(() => {
    inspectionState.current.enabled = canInspect;
    endInspection();
    return () => {
      inspectionState.current.enabled = false;
      releaseInspection();
    };
  }, [inspectionKey, canInspect, endInspection, releaseInspection]);
  const geometry = useMemo(() => {
    const prices = points.map(p => p.price);
    if (mini && reference != null) prices.push(reference);
    const lo = scale?.min ?? Math.min(...prices),
      hi = scale?.max ?? Math.max(...prices);
    const pad = mini ? 2 : DETAIL_PLOT_INSET;
    const y = (p: number) =>
      hi === lo
        ? height / 2
        : pad + ((hi - p) / (hi - lo)) * (height - 2 * pad);
    const coords = points.map(p => ({
      x: p.x * (width - 2) + 1,
      y: y(p.price),
    }));
    const path = coords
      .map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(2) + ' ' + p.y.toFixed(2))
      .join(' ');
    return {
      coords,
      path,
      base: reference != null ? y(reference) : height,
      ticks: scale?.ticks.map(y) ?? [],
    };
  }, [points, width, height, reference, mini, scale]);
  const { coords, path, base, ticks } = geometry;
  const first = points[0];
  const down = c['trading-down'],
    up = c['green-default'];
  const color = changeColor(
    c,
    last && first ? last.price - (reference ?? first.price) : null,
  );
  const active = cursor === null ? undefined : points[cursor];
  const selected = cursor === null ? undefined : coords[cursor];
  const lastCoord = coords[coords.length - 1];
  const endpoints = ticks.length ? [ticks[0], ticks[ticks.length - 1]] : [];
  const badgeY = endpoints.reduce((y, edge) => {
    if (Math.abs(y - edge) >= 20) return y;
    return edge < height / 2 ? edge + 20 : edge - 20;
  }, lastCoord?.y ?? 0);
  const nearest = useCallback(
    (x: number) => {
      let best = 0;
      for (let i = 1; i < coords.length; i++)
        if (Math.abs(coords[i].x - x) < Math.abs(coords[best].x - x)) best = i;
      return best;
    },
    [coords],
  );
  const inspect = useCallback(
    (x: number, begin = false) => {
      // Ignore a native callback queued before closing or switching the chart.
      if (
        !inspectionState.current.enabled ||
        inspectionState.current.key !== inspectionKey
      )
        return;
      if (begin) {
        inspecting.current = true;
        setInspecting(true);
      }
      if (inspecting.current) setCursor(nearest(inspectionX(x, coords)));
    },
    [inspectionKey, nearest, coords, setInspecting],
  );
  const inspectionGesture = useMemo(() => {
    if (mini) return null;
    const gesture = Gesture.Pan()
      .enabled(canInspect)
      .activateAfterLongPress(250)
      .shouldCancelWhenOutside(false)
      .onStart(event => runOnJS(inspect)(event.x, true))
      .onUpdate(event => runOnJS(inspect)(event.x))
      .onFinalize(() => runOnJS(endInspection)());
    // The sheet waits for native long-press recognition. Movement before the
    // hold fails this gesture; after activation it owns the drag until release.
    if (inspectionGestureRef) gesture.withRef(inspectionGestureRef);
    return gesture;
  }, [mini, canInspect, inspect, endInspection, inspectionGestureRef]);
  const baseY = Math.max(0, Math.min(height, base));
  const fillTo = mini && reference != null ? baseY : height;
  const area = lastCoord
    ? path +
      ' L' +
      lastCoord.x +
      ' ' +
      fillTo +
      ' L' +
      coords[0].x +
      ' ' +
      fillTo +
      ' Z'
    : '';
  const formatters = useMemo(() => {
    if (mini) return;
    const date = { month: '2-digit', day: '2-digit' } as const;
    const time = {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    } as const;
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(i18n.language, options);
    return {
      axis: format(range === '1d' ? time : date),
      hover: format({ ...date, ...time }),
      yearAxis:
        range === '1y' ? format({ ...date, year: 'numeric' }) : undefined,
      yearHover:
        range === '1y'
          ? format({ ...date, ...time, year: 'numeric' })
          : undefined,
    };
  }, [i18n.language, range, mini]);
  const currentYear = range === '1y' ? new Date().getFullYear() : undefined;
  function formatTime(seconds: number, hover: boolean) {
    if (!formatters) return;
    const date = new Date(seconds * 1000);
    const includeYear =
      currentYear !== undefined && date.getFullYear() !== currentYear;
    const formatter = hover
      ? (includeYear && formatters.yearHover) || formatters.hover
      : (includeYear && formatters.yearAxis) || formatters.axis;
    return formatter.format(date);
  }
  const labels = mini
    ? []
    : domain
    ? [domain[0], (domain[0] + domain[1]) / 2, domain[1]]
    : first
    ? [first.time, points[nearest(width / 2)]?.time, last.time]
    : [];
  const plot = (
    <View style={{ height, justifyContent: 'center', alignItems: 'center' }}>
      {width > 0 && first ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            width={width}
            height={height}
            opacity={scale && !axisWidth ? 0 : 1}>
            <Defs>
              <LinearGradient id="area" x1="0" y1="0" x2="0" y2="100%">
                <Stop offset="0" stopColor={color} stopOpacity={0.27} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
              <ClipPath id="above">
                <Rect width={width} height={baseY} />
              </ClipPath>
              <ClipPath id="below">
                <Rect y={baseY} width={width} height={height - baseY} />
              </ClipPath>
            </Defs>
            {ticks.map((y, i) => (
              <Line
                key={i}
                x2={width}
                y1={y}
                y2={y}
                stroke={c['neutral-line']}
                strokeDasharray="2 3"
              />
            ))}
            {mini && reference != null ? (
              <>
                <Line
                  x2={width}
                  y1={baseY}
                  y2={baseY}
                  stroke={c['neutral-info']}
                  strokeDasharray="0.5 2"
                />
                {[
                  ['above', up],
                  ['below', down],
                ].map(([id, stroke]) => (
                  <G key={id} clipPath={'url(#' + id + ')'} clipRule="nonzero">
                    <Path
                      d={area}
                      fill={stroke}
                      opacity={id === 'above' ? 0.14 : 0.1}
                    />
                    <Path
                      d={path}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={1}
                    />
                  </G>
                ))}
              </>
            ) : (
              <>
                <Path d={area} fill="url(#area)" />
                <Path d={path} stroke={color} fill="none" strokeWidth={1.5} />
              </>
            )}
            {currentPrice && lastCoord && badgeY !== lastCoord.y && (
              <Line
                x1={width - 6}
                x2={width}
                y1={lastCoord.y}
                y2={badgeY}
                stroke={color}
              />
            )}
            {currentPrice && lastCoord && (
              <Line
                x2={width}
                y1={lastCoord.y}
                y2={lastCoord.y}
                stroke={color}
                strokeDasharray="3 3"
              />
            )}
            {(live || points.length === 1) && (
              <Circle
                cx={lastCoord.x}
                cy={lastCoord.y}
                r={mini ? 2 : 3}
                fill={color}
              />
            )}
            {selected && (
              <>
                <Line
                  x1={selected.x}
                  x2={selected.x}
                  y2={height}
                  stroke={c['neutral-secondary']}
                  strokeDasharray="2 2"
                />
                <Circle cx={selected.x} cy={selected.y} r={3} fill={color} />
              </>
            )}
          </Svg>
        </View>
      ) : !first ? (
        <StockText color={c['neutral-secondary']}>
          {mini ? '—' : t('page.stocks.noData')}
        </StockText>
      ) : null}
      {scale && width > 0 && (
        <View
          key={inspectionKey}
          testID="stock-chart-price-axis"
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: axisWidth,
            height,
            opacity: axisWidth ? 1 : 0,
          }}>
          {priceLabels.map((label, i) => (
            <View
              key={label}
              style={{
                position: 'absolute',
                left: 0,
                top: ticks[i] - 8,
                width: Math.max(axisWidth, tickWidth),
                height: 16,
                transformOrigin: 'left center',
                transform: [{ scale: tickScale }],
              }}>
              <Text
                testID={'stock-chart-price-tick-' + i}
                numberOfLines={1}
                style={[
                  styles.priceTick,
                  {
                    color: c['neutral-secondary'],
                    opacity:
                      currentPrice &&
                      lastCoord &&
                      i > 0 &&
                      i < ticks.length - 1 &&
                      Math.abs(ticks[i] - badgeY) < 18
                        ? 0
                        : 1,
                  },
                ]}>
                {label}
              </Text>
            </View>
          ))}
          {currentPrice && lastCoord && (
            <View
              testID="stock-chart-current-price"
              style={{
                position: 'absolute',
                top: badgeY - 10,
                right: 0,
                left: 0,
                paddingHorizontal: 4,
                paddingVertical: 2,
                borderRadius: 4,
                backgroundColor: color,
              }}>
              <View
                style={{
                  width: Math.max(priceTextSpace, Math.ceil(currentTextWidth)),
                  height: 16,
                  transformOrigin: 'left center',
                  transform: [{ scale: priceTextScale }],
                }}>
                <Text
                  testID="stock-chart-current-price-text"
                  numberOfLines={1}
                  style={[
                    styles.currentPrice,
                    { color: c['neutral-InvertHighlight'] },
                  ]}>
                  {currentPrice}
                </Text>
              </View>
            </View>
          )}
        </View>
      )}
      {active && selected && !mini && (
        <View
          testID="stock-chart-tooltip"
          pointerEvents="none"
          onLayout={event => setTooltipWidth(event.nativeEvent.layout.width)}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            maxWidth: width,
            opacity: tooltipWidth ? 1 : 0,
            // Translation keeps placement out of the bubble's width measurement.
            transform: [
              {
                translateX: Math.max(
                  0,
                  Math.min(width - tooltipWidth, selected.x - tooltipWidth / 2),
                ),
              },
            ],
            backgroundColor: c['market-tooltip'],
            padding: 6,
            borderRadius: 8,
          }}>
          <StockText
            size={12}
            height={16}
            color={ThemeColors2024.light['neutral-info']}>
            {formatTime(active.tradeTime ?? active.time, true)}
          </StockText>
          <StockText
            size={12}
            height={16}
            weight="medium"
            color={c['neutral-InvertHighlight']}>
            {'$' + active.displayPrice}
          </StockText>
        </View>
      )}
    </View>
  );
  return (
    <View style={mini ? { width: 60, height: 36 } : undefined}>
      {inspectionGesture ? (
        <GestureDetector gesture={inspectionGesture}>{plot}</GestureDetector>
      ) : (
        plot
      )}
      {!mini && measured > 0 && (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: 8,
            height: 16,
            width,
          }}>
          {labels.map((v, i) => (
            <StockText
              key={i}
              size={12}
              height={16}
              numberOfLines={1}
              color={c['neutral-secondary']}>
              {formatTime(v, false)}
            </StockText>
          ))}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  priceTick: {
    height: 16,
    ...priceTextStyles.tick,
    position: 'absolute',
    right: 0,
    left: 0,
    textAlign: 'left',
  },
  currentPrice: {
    ...priceTextStyles.current,
    textAlign: 'left',
  },
});
