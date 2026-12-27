import { LineChart } from 'react-native-wagmi-charts';
import * as d3Shape from 'd3-shape';
import { useTheme2024 } from '@/hooks/theme';
import { CurvePoint } from '@/hooks/useCurve';
import {
  formatCurrencyValueParts,
  formatSmallCurrencyValueParts,
} from '@/utils/currency';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  GestureResponderEvent,
  PixelRatio,
  Pressable,
  View,
} from 'react-native';
import { useWindowDimensions } from '@/core/dimensions';
import { createGetStyles2024 } from '@/utils/styles';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  makeMutable,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { CurveLoader } from '@/screens/TokenDetail/components/TokenPriceChart/CurveLoader';
import { useCurrency } from '@/hooks/useCurrency';
import { BALANCE_HIDE_TYPE } from '@/screens/Home/hooks/useHideBalance';
import { Skeleton } from '@rneui/base/dist/Skeleton';
import { LoadingLinear } from '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear';
import { ArrowCircleCC } from '@/assets2024/icons/address';
import { E2E_ID } from '@/constant/e2e';
import Svg, { Path } from 'react-native-svg';
import { refreshDayCurve, sceneCurve24hStore } from '@/store/curve24h';
import { useRendererDetect } from '@/components/Perf/PerfDetector';
import { resolveValFromUpdater, UpdaterOrPartials } from '@/core/utils/store';
import { useHomeStartupReady } from '@/core/utils/homeStartupReady';
import { Text, AnimateableText } from '@/components/Typography';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { useShallow } from 'zustand/react/shallow';
import TabFocusedTickerText from '@/components/Animated/TabFocusedTickerText';
import { StoreActivityBoundary } from '@/hooks/storeActivity/StoreActivityBoundary';
import {
  EMPTY_HOME_CURVE_LIST,
  getHomeCurveProjectionList,
  isHomeProjectionWaitingForValue,
  useHome24hProjection,
  useHomeBalanceProjection,
  useHomeCurveProjection,
} from '@/store/homePortfolio';
import { HomeMiniCurveSlot } from './HomeMiniCurve';
import {
  HOME_CHANGE_FONT_SIZES,
  resolveHomeChangeRowLayout,
} from './homeBalanceCardLayout';

const AnimatedSVG = Animated.createAnimatedComponent(Svg);
const CHART_HORIZONTAL_INSET = 66;
const CROSSHAIR_OUTER_SIZE = 12;
// 左右留出半个手势外圈 + withSpring 弹出回弹余量（~1.16x），避免滑到首/尾数据点时圆点被外层 overflow:hidden 裁剪
const CHART_CURSOR_INSET = 8;
const CHART_EXPAND_DURATION_MS = 300;
const CHART_COLLAPSE_UNMOUNT_DELAY_MS = CHART_EXPAND_DURATION_MS + 20;

const MAX_NETWORTH_FS = 38;
const MIN_NETWORTH_FS = 24;
const NETWORTH_FIT_LEN = 9;
const NETWORTH_FONT_SIZE_OPTIONS = {
  maxFontSize: MAX_NETWORTH_FS,
  minFontSize: MIN_NETWORTH_FS,
  threshold: NETWORTH_FIT_LEN,
};

const PORTFOLIO_ARROW_HIT_SLOP = {
  top: 10,
  bottom: 10,
  left: 4,
  right: 10,
} as const;

const CARD_HEADER_HIT_SLOP_COLLAPSED = {
  top: 16,
  bottom: 20,
  left: 16,
  right: 16,
} as const;

const CARD_HEADER_HIT_SLOP_EXPANDED = {
  top: 16,
  bottom: 0,
  left: 16,
  right: 16,
} as const;

const svIsFoldMultiChart = makeMutable(
  !sceneCurve24hStore.getHomeCurveExpanded(),
);

export function setIsFoldMultiChart(valOrFunc: UpdaterOrPartials<boolean>) {
  const { newVal } = resolveValFromUpdater(getIsFoldMultiChart(), valOrFunc, {
    strict: false,
  });
  sceneCurve24hStore.setHomeCurveExpanded(!newVal);
  svIsFoldMultiChart.value = newVal;
}

export function getIsFoldMultiChart() {
  return !sceneCurve24hStore.getHomeCurveExpanded();
}

const ChartContent = memo(function ChartContent({
  data: chartsData,
  isLoss,
  isAnyAddrLoading,
  hideType,
}: {
  isLoss: boolean;
  isAnyAddrLoading: boolean;
  hideType: BALANCE_HIDE_TYPE;
  data: CurvePoint[];
}) {
  const { styles, colors2024, colors } = useTheme2024({ getStyle });
  const { width: winWidth } = useWindowDimensions();

  const pathColor = useMemo(
    () => (!isLoss ? colors2024['green-default'] : colors2024['red-default']),
    [colors2024, isLoss],
  );

  const CHART_HEIGHT = 114;
  const chartWidth = Math.max(winWidth - CHART_HORIZONTAL_INSET, 0);
  const plotWidth = Math.max(chartWidth - CHART_CURSOR_INSET * 2, 0);
  const pixelRatio = PixelRatio.get();

  // 默认折叠态不挂载重型 <LineChart>（单地址冷启动也会拉回曲线数据），仅展开时挂载、收起动画结束后卸载
  const isExpanded = sceneCurve24hStore.useHomeCurveExpanded();
  const [keepLineChartMounted, setKeepLineChartMounted] = useState(isExpanded);

  // 保持模块级共享值与 store 折叠态单向兜底同步（如锁屏直接重置 store 时避免 114px 空白脱节）
  useEffect(() => {
    if (svIsFoldMultiChart.value === isExpanded) {
      svIsFoldMultiChart.value = !isExpanded;
    }
  }, [isExpanded]);
  if (isExpanded && !keepLineChartMounted) {
    setKeepLineChartMounted(true);
  }
  useEffect(() => {
    if (isExpanded || !keepLineChartMounted) {
      return;
    }
    const timer = setTimeout(() => {
      setKeepLineChartMounted(false);
    }, CHART_COLLAPSE_UNMOUNT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isExpanded, keepLineChartMounted]);
  const shouldMountLineChart = isExpanded || keepLineChartMounted;

  // 对齐 PerpsAccountCard：Material 标准缓动 + 高度与错峰透明度（展开先撑高再淡入，收起先淡出再合拢）
  const expandProgress = useDerivedValue(() =>
    withTiming(svIsFoldMultiChart.value ? 0 : 1, {
      duration: CHART_EXPAND_DURATION_MS,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
    }),
  );

  // 仅在展开且真实曲线数据就绪（非 loading）时从左到右绘出，避免 All Wallets 首次加载期间动画提前播完
  const svCanDrawChart = useSharedValue(
    !isAnyAddrLoading && chartsData.length > 0,
  );
  useEffect(() => {
    svCanDrawChart.value = !isAnyAddrLoading && chartsData.length > 0;
  }, [chartsData.length, isAnyAddrLoading, svCanDrawChart]);

  const drawProgress = useDerivedValue(() =>
    !svIsFoldMultiChart.value && svCanDrawChart.value
      ? withTiming(1, {
          duration: 600,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
        })
      : withTiming(0, {
          duration: 200,
          easing: Easing.bezier(0.4, 0, 0.2, 1),
        }),
  );

  const animatedContainerStyle = useAnimatedStyle(() => {
    return {
      height: expandProgress.value * CHART_HEIGHT,
      opacity: interpolate(
        expandProgress.value,
        [0, 0.4, 1],
        [0, 0.1, 1],
        Extrapolation.CLAMP,
      ),
      overflow: 'hidden',
    };
  });

  // 双层反方向 translateX 裁剪：纯 transform 合成，避免 600ms 绘线期间每帧触发 Yoga 布局重算
  const chartClipMaskStyle = useAnimatedStyle(() => {
    const rawOffset = (1 - drawProgress.value) * chartWidth;
    const snapped = Math.round(rawOffset * pixelRatio) / pixelRatio;
    return {
      transform: [{ translateX: -snapped }],
    };
  }, [chartWidth, pixelRatio]);

  const chartContentCounterStyle = useAnimatedStyle(() => {
    const rawOffset = (1 - drawProgress.value) * chartWidth;
    const snapped = Math.round(rawOffset * pixelRatio) / pixelRatio;
    return {
      transform: [{ translateX: snapped }],
    };
  }, [chartWidth, pixelRatio]);

  const chartFrameStyle = useMemo(
    () => ({ width: chartWidth, height: CHART_HEIGHT }),
    [chartWidth],
  );

  return (
    <Animated.View style={[animatedContainerStyle]}>
      {!shouldMountLineChart ? null : isAnyAddrLoading ? (
        <CurveLoader
          {...makeTestIDProps(E2E_ID.home.portfolioCurveLoading)}
          style={styles.loading}
        />
      ) : chartsData.length ? (
        <View
          testID="home-expanded-line-chart"
          style={[styles.chartClip, chartFrameStyle]}>
          <Animated.View
            style={[styles.chartClip, chartFrameStyle, chartClipMaskStyle]}>
            <Animated.View
              testID="home-expanded-line-chart-plot"
              style={[
                chartFrameStyle,
                chartContentCounterStyle,
                styles.chartPlotInset,
              ]}>
              <LineChart
                height={CHART_HEIGHT}
                width={plotWidth}
                shape={d3Shape.curveMonotoneX}
                style={[
                  styles.relative,
                  hideType === 'HIDE' && styles.balanceOpacity,
                ]}>
                <LineChart.Path
                  showInactivePath={false}
                  color={pathColor}
                  width={1.5}>
                  <LineChart.Gradient color={pathColor} />
                </LineChart.Path>
                <LineChart.CursorLine color={colors['neutral-line']} />
                <LineChart.CursorCrosshair
                  color={pathColor}
                  outerSize={CROSSHAIR_OUTER_SIZE}
                  size={8}
                />
              </LineChart>
            </Animated.View>
          </Animated.View>
        </View>
      ) : (
        <View
          testID="home-expanded-flat-chart"
          style={[
            styles.chartClip,
            chartFrameStyle,
            hideType === 'HIDE' && styles.balanceOpacity,
          ]}>
          <Svg width={chartWidth} height={CHART_HEIGHT}>
            <Path
              d={`M0,${CHART_HEIGHT / 2} L${chartWidth},${CHART_HEIGHT / 2}`}
              stroke={pathColor}
              strokeWidth={1.5}
              strokeOpacity={0.6}
              fill="none"
            />
          </Svg>
        </View>
      )}
    </Animated.View>
  );
});

export const MultiChart = memo(function MultiChart({
  tabName,
  hideType,
  style,
  onPressNetWorth,
  onToggleCurve,
}: {
  tabName: string;
  hideType: BALANCE_HIDE_TYPE;
  onPressNetWorth?: () => void;
  /** A tap on the 24h change opened (`true`) or closed the 24h chart. */
  onToggleCurve?: (expanded: boolean) => void;
} & RNViewProps) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const {
    curveAvailability,
    curveList,
    curveSelectionSignature,
    isCurveFetchingRemote,
  } = useHomeCurveProjection(
    useShallow(state => ({
      curveAvailability: state.availability,
      curveList: getHomeCurveProjectionList(state),
      curveSelectionSignature: state.selectionSignature,
      isCurveFetchingRemote: state.activity.isFetchingRemote,
    })),
  );
  const isLoss = useHome24hProjection(state => state.value?.isLoss || false);
  const startupReady = useHomeStartupReady();
  const isExpanded = sceneCurve24hStore.useHomeCurveExpanded();

  useRendererDetect({ name: 'MultiAssets-MultiChart' });

  const chartsData = startupReady ? curveList : EMPTY_HOME_CURVE_LIST;
  const isCurveLoading =
    startupReady &&
    chartsData.length === 0 &&
    (isCurveFetchingRemote ||
      isHomeProjectionWaitingForValue(curveAvailability));

  const handlePressNetWorth = useCallback(
    (e?: GestureResponderEvent) => {
      e?.stopPropagation?.();
      setIsFoldMultiChart(true);
      onPressNetWorth?.();
    },
    [onPressNetWorth],
  );

  const handleToggleCurve = useCallback(
    (e?: GestureResponderEvent) => {
      e?.stopPropagation?.();
      const nextValue = !getIsFoldMultiChart();
      setIsFoldMultiChart(nextValue);
      onToggleCurve?.(!nextValue);
      if (!nextValue) {
        refreshDayCurve({
          force: false,
          reason: 'manual_refresh',
        });
      }
    },
    [onToggleCurve],
  );

  return (
    <View
      style={[styles.container, style]}
      onTouchStart={e => {
        e.stopPropagation();
      }}>
      <View style={styles.chartContainer}>
        <LineChart.Provider data={chartsData}>
          <Pressable
            testID="home-balance-card-header"
            onPress={handlePressNetWorth}
            hitSlop={
              isExpanded
                ? CARD_HEADER_HIT_SLOP_EXPANDED
                : CARD_HEADER_HIT_SLOP_COLLAPSED
            }
            style={styles.charHeader}>
            {/* Keep the summary current even after leaving Home. */}
            <StoreActivityBoundary active label="home-overview-balance">
              <ChartHeader
                tabName={tabName}
                data={chartsData}
                hideType={hideType}
                onPressNetWorth={handlePressNetWorth}
                onToggleCurve={handleToggleCurve}
              />
            </StoreActivityBoundary>
            <HomeMiniCurveSlot
              isLoss={isLoss}
              hideType={hideType}
              curveAvailability={curveAvailability}
              curveList={chartsData}
              curveSelectionSignature={curveSelectionSignature}
              isCurveFetchingRemote={isCurveFetchingRemote}
              startupReady={startupReady}
              onPress={handlePressNetWorth}
            />
            <Pressable
              testID="home-balance-card-arrow"
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.portfolioArrowButton,
                pressed && styles.portfolioArrowPressed,
              ]}
              onPress={handlePressNetWorth}
              hitSlop={PORTFOLIO_ARROW_HIT_SLOP}>
              <ArrowCircleCC
                width={26}
                height={26}
                color={colors2024['neutral-body']}
                backgroundColor={colors2024['neutral-bg-5']}
              />
            </Pressable>
          </Pressable>
          <ChartContent
            data={chartsData}
            hideType={hideType}
            isLoss={isLoss}
            isAnyAddrLoading={isCurveLoading}
          />
        </LineChart.Provider>
      </View>
    </View>
  );
});

function useSelectionAwareDebouncedValue<T>(
  value: T,
  syncKey: string,
  delayMs: number,
): T {
  const [state, setState] = useState({ syncKey, value });
  if (state.syncKey !== syncKey) {
    // 切地址或刚结束骨架屏时立即对齐最新值；同地址远端刷新仍保留原防抖保护
    setState({ syncKey, value });
  }
  useEffect(() => {
    if (state.syncKey === syncKey && Object.is(state.value, value)) {
      return;
    }
    const timer = setTimeout(() => {
      setState({ syncKey, value });
    }, delayMs);
    return () => clearTimeout(timer);
  }, [delayMs, state.syncKey, state.value, syncKey, value]);

  return state.syncKey === syncKey ? state.value : value;
}

interface IHeaderProps {
  tabName: string;
  data: CurvePoint[];
  hideType: BALANCE_HIDE_TYPE;
  onPressNetWorth?: (event?: GestureResponderEvent) => void;
  onToggleCurve: (event?: GestureResponderEvent) => void;
}
const ChartHeader = React.memo(
  ({
    tabName,
    hideType,
    data: _data,
    onPressNetWorth,
    onToggleCurve,
  }: IHeaderProps) => {
    const { balanceAvailability, rawNetWorth } = useHomeBalanceProjection(
      useShallow(state => ({
        balanceAvailability: state.availability,
        rawNetWorth: state.value?.totalBalance || 0,
      })),
    );
    const {
      changeAvailability,
      changeSelectionGeneration,
      rawChange,
      rawChangePercent,
      isLoss,
    } = useHome24hProjection(
      useShallow(state => ({
        changeAvailability: state.availability,
        changeSelectionGeneration: state.selectionGeneration ?? 0,
        rawChange: state.value?.rawChange ?? 0,
        rawChangePercent: state.value?.changePercent ?? '',
        isLoss: state.value?.isLoss ?? false,
      })),
    );
    const startupReady = useHomeStartupReady();
    const showNetWorthLoading =
      !startupReady || isHomeProjectionWaitingForValue(balanceAvailability);
    const showChangeLoading =
      showNetWorthLoading ||
      isHomeProjectionWaitingForValue(changeAvailability);
    const { styles, colors2024 } = useTheme2024({ getStyle });
    const { width: winWidth } = useWindowDimensions();
    const { currentIndex } = LineChart.useChart();
    const { currency } = useCurrency();
    const changeDebounceSyncKey = `${changeSelectionGeneration}:${
      showChangeLoading ? 'loading' : 'ready'
    }`;
    const debouncedRawChange = useSelectionAwareDebouncedValue(
      rawChange,
      changeDebounceSyncKey,
      300,
    );
    const changePercent = useSelectionAwareDebouncedValue(
      rawChangePercent,
      changeDebounceSyncKey,
      300,
    );

    const netWorth = useMemo(() => {
      if (balanceAvailability === 'error') {
        return '--';
      }
      return formatSmallCurrencyValueParts(rawNetWorth, {
        currency,
        formatMillion: false,
        decimalOverMillion: 0,
      }).text;
    }, [balanceAvailability, currency, rawNetWorth]);
    const change = useMemo(() => {
      return formatCurrencyValueParts(Math.abs(debouncedRawChange), {
        currency,
      }).text;
    }, [currency, debouncedRawChange]);
    const changeRowLayout = useMemo(
      () =>
        resolveHomeChangeRowLayout({
          winWidth,
          changePercent,
          change,
          isLoss,
          isHidden: hideType === 'HIDE',
        }),
      [change, changePercent, hideType, isLoss, winWidth],
    );
    const changeFontSizeStyle =
      changeRowLayout.fontTier === 'extraCompact'
        ? styles.changeTextExtraCompact
        : changeRowLayout.fontTier === 'compact'
        ? styles.changeTextCompact
        : changeRowLayout.fontTier === 'long'
        ? styles.changeTextLong
        : undefined;
    const changeArrowSize = changeRowLayout.arrowSize;

    const isExpanded = sceneCurve24hStore.useHomeCurveExpanded();
    const data = useMemo(() => {
      // 收起态无法手势拖动大曲线，跳过对 ~286 个点的全量金额格式化与 worklet 序列化
      if (!isExpanded || !_data?.length) {
        return EMPTY_HOME_CURVE_LIST;
      }
      return _data.map(item => {
        return {
          ...item,
          netWorth: formatSmallCurrencyValueParts(item.value, {
            currency,
            formatMillion: false,
            decimalOverMillion: 0,
          }).text,
          change: formatCurrencyValueParts(Math.abs(item.rawChange), {
            currency,
          }).text,
        };
      });
    }, [_data, currency, isExpanded]);

    const percentChange = useDerivedValue(() => {
      if (hideType === 'HIDE') {
        return '***';
      }
      const isActiveIndexData =
        !svIsFoldMultiChart.value &&
        data?.[currentIndex?.value]?.changePercent !== undefined;
      const formatChangeValue = isActiveIndexData
        ? data?.[currentIndex.value]?.change ?? change
        : change;
      const formatChangePercent = isActiveIndexData
        ? data?.[currentIndex.value]?.changePercent ?? changePercent
        : changePercent;
      const formatLoss = isActiveIndexData
        ? data?.[currentIndex.value]?.isLoss ?? isLoss
        : isLoss;
      if (!formatChangePercent) {
        return '';
      }
      return `${formatLoss ? '-' : '+'}${formatChangePercent}(${
        formatLoss ? '-' : '+'
      }${formatChangeValue})`;
    }, [data, currentIndex.value, change, changePercent, isLoss, hideType]);

    const dateTime = useDerivedValue(() => {
      if (svIsFoldMultiChart.value) {
        return '24h';
      }
      return (
        (data?.[currentIndex?.value]?.netWorth
          ? data?.[currentIndex?.value]?.clockTimeString
          : '24h') || '24h'
      );
    }, [data, currentIndex, netWorth]);

    const formatNetWorth = useDerivedValue(() => {
      if (hideType === 'HIDE') {
        return '******';
      }
      if (svIsFoldMultiChart.value) {
        return netWorth;
      }
      return data?.[currentIndex?.value]?.netWorth || netWorth;
    }, [data, currentIndex, netWorth, hideType]);

    const lossColorStyle = useAnimatedStyle(() => {
      if (hideType === 'HIDE') {
        return {
          display: 'flex',
          color: colors2024['neutral-body'],
        };
      }
      if (!svIsFoldMultiChart.value && data?.[currentIndex?.value]) {
        return {
          display: 'flex',
          color: data?.[currentIndex?.value]?.isLoss
            ? colors2024['red-default']
            : colors2024['green-default'],
        };
      }
      return {
        display: 'flex',
        color: isLoss ? colors2024['red-default'] : colors2024['green-default'],
      };
    }, [isLoss, data, currentIndex, colors2024, hideType]);

    const percentChangeAnimatedProps = useAnimatedProps(() => {
      return {
        text: percentChange.value,
      };
    });

    const dateTimeAnimatedProps = useAnimatedProps(() => {
      return {
        text: hideType === 'HIDE' ? '' : dateTime.value,
      };
    }, [dateTime.value, hideType]);

    const arrowRotation = useDerivedValue(() => {
      return withTiming(svIsFoldMultiChart.value ? 90 : -90, {
        duration: 300,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
      });
    });
    const animatedSvgStyle = useAnimatedStyle(() => {
      return {
        transform: [{ rotate: `${arrowRotation.value}deg` }],
      };
    });

    const isHidden = useMemo(() => {
      return hideType === 'HIDE';
    }, [hideType]);

    return (
      <View style={styles.headerLeftColumn}>
        <View style={styles.netWorthContainer}>
          <Pressable
            style={[
              styles.netWorthTextContainer,
              showNetWorthLoading ? styles.hidden : undefined,
            ]}
            onPress={onPressNetWorth}
            {...makeTestIDProps(E2E_ID.home.portfolioBalanceValue)}>
            <TabFocusedTickerText
              tabName={tabName}
              value={formatNetWorth}
              digitTemplate={
                hideType === 'HIDE'
                  ? '******'
                  : data.length
                  ? undefined
                  : netWorth
              }
              active={!showNetWorthLoading}
              animateWidth={false}
              fitWidth
              maxLength={24}
              lineHeight={42}
              duration={320}
              style={styles.netWorth}
              fontSizeByLength={NETWORTH_FONT_SIZE_OPTIONS}
            />
          </Pressable>

          {showNetWorthLoading && (
            <Skeleton
              {...makeTestIDProps(E2E_ID.home.portfolioBalanceLoading)}
              width={181}
              height={42}
              style={styles.skeletonNetWorth}
              LinearGradientComponent={LoadingLinear}
            />
          )}
        </View>
        {showChangeLoading ? (
          <Skeleton
            {...makeTestIDProps(E2E_ID.home.portfolioChangeLoading)}
            width={100}
            height={18}
            style={styles.skeletonChange}
            LinearGradientComponent={LoadingLinear}
          />
        ) : (
          <Pressable
            {...makeTestIDProps(E2E_ID.home.portfolioCurveToggle)}
            onPress={onToggleCurve}
            hitSlop={10}
            pressRetentionOffset={10}
            style={styles.changeSection}>
            {/* The whole row (percent + 24h + arrow) is the touch target; the
                animated texts must not swallow the press. */}
            <View pointerEvents="none" style={styles.changeRowContent}>
              {isHidden ? (
                <Text style={styles.changeHidden}>***</Text>
              ) : (
                <>
                  <AnimateableText
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={[
                      styles.changePercent,
                      changeFontSizeStyle,
                      lossColorStyle,
                    ]}
                    animatedProps={percentChangeAnimatedProps}
                  />
                  <AnimateableText
                    numberOfLines={1}
                    style={[styles.changeTime, changeFontSizeStyle]}
                    animatedProps={dateTimeAnimatedProps}
                  />
                  <AnimatedSVG
                    style={[styles.changeArrow, animatedSvgStyle]}
                    width={changeArrowSize}
                    height={changeArrowSize}
                    viewBox="0 0 24 24"
                    fill="none">
                    <Path
                      d="M8.4 4.80005L15.6 12L8.4 19.2"
                      stroke={colors2024['neutral-secondary']}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </AnimatedSVG>
                </>
              )}
            </View>
          </Pressable>
        )}
      </View>
    );
  },
);
const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  charHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: '100%',
    gap: 8,
  },
  headerLeftColumn: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    gap: 4,
  },
  skeletonNetWorth: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
  },
  skeletonChange: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
  },
  netWorth: {
    lineHeight: 42,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  changeSection: {
    // Same height for the shown row and the hidden `***` placeholder so the
    // card cannot jump between hide/show (QA 1175).
    height: 18,
    maxWidth: '100%',
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  changeRowContent: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  changeHidden: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
  },
  changePercent: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['green-default'],
    fontFamily: 'SF Pro Rounded',
  },
  changeTime: {
    flexShrink: 0,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    marginLeft: 2,
  },
  changeTextLong: {
    fontSize: HOME_CHANGE_FONT_SIZES.long,
  },
  changeTextCompact: {
    fontSize: HOME_CHANGE_FONT_SIZES.compact,
  },
  changeTextExtraCompact: {
    fontSize: HOME_CHANGE_FONT_SIZES.extraCompact,
  },
  changeArrow: {
    flexShrink: 0,
  },
  container: {
    position: 'relative',
    maxWidth: '100%',
    borderRadius: 20,
    // height: HEADER_CHART_HEIGHT,
    paddingHorizontal: 0,
    // backgroundColor: isLight
    //   ? colors2024['neutral-bg-0']
    //   : colors2024['neutral-bg-1'],
    overflow: 'hidden',
    // ...makeDebugBorder('red'),
  },
  chartContainer: {},
  chartClip: {
    overflow: 'hidden',
  },
  chartPlotInset: {
    paddingHorizontal: CHART_CURSOR_INSET,
  },
  loading: {
    width: '100%',
    height: 114,
    paddingHorizontal: 0,
  },
  relative: { position: 'relative' },
  balanceOpacity: {
    opacity: 0.2,
  },
  netWorthContainer: {
    // Fixed height: the ticker swaps font sizes by character count, and the
    // hidden value (`******`) is shorter than a real balance. Without this the
    // card grows while that transition renders (QA 1175).
    height: 42,
    width: '100%',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  netWorthTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  hidden: {
    display: 'none',
  },
  portfolioArrowButton: {
    zIndex: 1,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portfolioArrowPressed: {
    opacity: 0.6,
  },
}));
