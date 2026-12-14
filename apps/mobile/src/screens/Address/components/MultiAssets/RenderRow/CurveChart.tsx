import { LineChart } from 'react-native-wagmi-charts';
import * as d3Shape from 'd3-shape';
import { useThemeTurbo } from '@/hooks/theme';
import { CurvePoint } from '@/hooks/useCurve';
import {
  formatCurrencyValueParts,
  formatSmallCurrencyValueParts,
} from '@/utils/currency';
import React, { memo, useMemo } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { createGetStylesTurbo } from '@/utils/styles';
import Animated, {
  Easing,
  makeMutable,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import { CurveLoader } from '@/screens/TokenDetail/components/TokenPriceChart/CurveLoader';
import { useCurrency } from '@/hooks/useCurrency';
import { BALANCE_HIDE_TYPE } from '@/screens/Home/hooks/useHideBalance';
import { Skeleton } from '@rneui/base';
import { LoadingLinear } from '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear';
import RcIconSmallWalletCC from '@/assets2024/icons/home/IconSmallWalletCC.svg';
import RcIconSmallArrowCC from '@/assets2024/icons/home/IconSmallArrowCC.svg';
import { E2E_ID } from '@/constant/e2e';
import Svg, { Path } from 'react-native-svg';
import { refreshDayCurve, sceneCurve24hStore } from '@/store/curve24h';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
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
  useHomeAccountProjection,
  useHomeBalanceProjection,
  useHomeCurveProjection,
} from '@/store/homePortfolio';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedSVG = Animated.createAnimatedComponent(Svg);
const CHART_HORIZONTAL_INSET = 66;

const MAX_NETWORTH_FS = 38;
const MIN_NETWORTH_FS = 24;
const NETWORTH_FIT_LEN = 9;
const NETWORTH_FONT_SIZE_OPTIONS = {
  maxFontSize: MAX_NETWORTH_FS,
  minFontSize: MIN_NETWORTH_FS,
  threshold: NETWORTH_FIT_LEN,
};

const svIsFoldMultiChart = makeMutable(true);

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
  const { styles, colorsTurbo, colors } = useThemeTurbo({ getStyle });
  const { width: winWidth } = useWindowDimensions();

  const pathColor = useMemo(
    () => (!isLoss ? colorsTurbo['green-default'] : colorsTurbo['red-default']),
    [colorsTurbo, isLoss],
  );

  const CHART_HEIGHT = 114;

  const animatedContainerStyle = useAnimatedStyle(() => {
    return {
      height: withTiming(svIsFoldMultiChart.value ? 0 : CHART_HEIGHT, {
        easing: svIsFoldMultiChart.value
          ? Easing.inOut(Easing.ease)
          : Easing.inOut(Easing.cubic),
        duration: svIsFoldMultiChart.value ? 200 : 300,
      }),
      opacity: withTiming(svIsFoldMultiChart.value ? 0 : 1, {
        easing: Easing.inOut(Easing.ease),
        duration: 200,
      }),
    };
  });

  return (
    <Animated.View style={[animatedContainerStyle]}>
      {isAnyAddrLoading ? (
        <CurveLoader
          {...makeTestIDProps(E2E_ID.home.portfolioCurveLoading)}
          style={styles.loading}
        />
      ) : chartsData.length ? (
        <LineChart
          height={CHART_HEIGHT}
          width={winWidth - CHART_HORIZONTAL_INSET}
          shape={d3Shape.curveCatmullRom}
          style={[
            styles.relative,
            hideType === 'HIDE' && styles.balanceOpacity,
          ]}>
          <LineChart.Path showInactivePath={false} color={pathColor} width={2}>
            <LineChart.Gradient color={pathColor} />
          </LineChart.Path>
          <LineChart.CursorLine color={colors['neutral-line']} />
          <LineChart.CursorCrosshair
            color={pathColor}
            outerSize={12}
            size={8}
          />
        </LineChart>
      ) : null}
    </Animated.View>
  );
});

export const MultiChart = memo(function MultiChart({
  tabName,
  hideType,
  style,
  onPressNetWorth,
  onPressWalletList,
  onToggleCurve,
}: {
  tabName: string;
  hideType: BALANCE_HIDE_TYPE;
  onPressNetWorth?: () => void;
  onPressWalletList?: () => void;
  /** A tap on the 24h change opened (`true`) or closed the 24h chart. */
  onToggleCurve?: (expanded: boolean) => void;
} & RNViewProps) {
  const { styles } = useThemeTurbo({ getStyle });
  const { curveAvailability, curveList, isCurveFetchingRemote } =
    useHomeCurveProjection(
      useShallow(state => ({
        curveAvailability: state.availability,
        curveList: getHomeCurveProjectionList(state),
        isCurveFetchingRemote: state.activity.isFetchingRemote,
      })),
    );
  const { matteredAccountLength, isPendingMatteredAccountLength } =
    useHomeAccountProjection(
      useShallow(state => ({
        matteredAccountLength: state.matteredAccountLength,
        isPendingMatteredAccountLength: state.isPendingMatteredAccountLength,
      })),
    );
  const isLoss = useHome24hProjection(state => state.value?.isLoss || false);
  const startupReady = useHomeStartupReady();

  useRendererDetect({ name: 'MultiAssets-MultiChart' });

  const chartsData = startupReady ? curveList : EMPTY_HOME_CURVE_LIST;
  const isCurveLoading =
    startupReady &&
    (isCurveFetchingRemote ||
      (chartsData.length > 0 &&
        isHomeProjectionWaitingForValue(curveAvailability)));

  return (
    <View
      style={[styles.container, style]}
      onTouchStart={e => {
        e.stopPropagation();
      }}>
      <View style={styles.chartContainer}>
        <LineChart.Provider data={chartsData}>
          {/* Keep the summary current even after leaving Home. */}
          <StoreActivityBoundary active label="home-overview-balance">
            <ChartHeader
              tabName={tabName}
              data={chartsData}
              hideType={hideType}
              matteredAccountCount={matteredAccountLength}
              isMatteredAccountCountPending={
                !startupReady || isPendingMatteredAccountLength
              }
              onPressNetWorth={onPressNetWorth}
              onPressWalletList={onPressWalletList}
              onToggleCurve={onToggleCurve}
            />
          </StoreActivityBoundary>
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

interface IHeaderProps {
  tabName: string;
  data: CurvePoint[];
  hideType: BALANCE_HIDE_TYPE;
  matteredAccountCount: number;
  isMatteredAccountCountPending: boolean;
  onPressNetWorth?: () => void;
  onPressWalletList?: () => void;
  onToggleCurve?: (expanded: boolean) => void;
}
const ChartHeader = React.memo(
  ({
    tabName,
    hideType,
    data: _data,
    matteredAccountCount,
    isMatteredAccountCountPending,
    onPressNetWorth,
    onPressWalletList,
    onToggleCurve,
  }: IHeaderProps) => {
    const { balanceAvailability, rawNetWorth } = useHomeBalanceProjection(
      useShallow(state => ({
        balanceAvailability: state.availability,
        rawNetWorth: state.value?.totalBalance || 0,
      })),
    );
    const { changeAvailability, rawChange, rawChangePercent, isLoss } =
      useHome24hProjection(
        useShallow(state => ({
          changeAvailability: state.availability,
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
    const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
    const { currentIndex } = LineChart.useChart();
    const { currency } = useCurrency();
    const debouncedRawChange = useDebouncedValue(rawChange, 300);
    const changePercent = useDebouncedValue(rawChangePercent, 300);
    const displayMatteredAccountCount =
      matteredAccountCount >= 10 ? '10' : String(matteredAccountCount);

    const netWorth = useMemo(() => {
      return formatSmallCurrencyValueParts(rawNetWorth, {
        currency,
        formatMillion: false,
        decimalOverMillion: 2,
      }).text;
    }, [currency, rawNetWorth]);
    const change = useMemo(() => {
      return formatCurrencyValueParts(Math.abs(debouncedRawChange), {
        currency,
      }).text;
    }, [currency, debouncedRawChange]);

    const data = useMemo(() => {
      return (
        _data?.map(item => {
          return {
            ...item,
            netWorth: formatSmallCurrencyValueParts(item.value, {
              currency,
              formatMillion: false,
              decimalOverMillion: 2,
            }).text,
            change: formatCurrencyValueParts(Math.abs(item.rawChange), {
              currency,
            }).text,
          };
        }) || []
      );
    }, [_data, currency]);

    const percentChange = useDerivedValue(() => {
      if (hideType === 'HIDE') {
        return '***';
      }
      const isActiveIndexData =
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

    const lossStyleProps = useAnimatedStyle(() => {
      if (hideType === 'HIDE') {
        return {
          ...styles.changePercent,
          display: 'flex',
          color: colorsTurbo['neutral-body'],
        };
      }
      if (data?.[currentIndex?.value]) {
        return {
          ...styles.changePercent,
          display: 'flex',
          color: data?.[currentIndex?.value]?.isLoss
            ? colorsTurbo['red-default']
            : colorsTurbo['green-default'],
        };
      }
      return {
        ...styles.changePercent,
        display: 'flex',
        color: isLoss
          ? colorsTurbo['red-default']
          : colorsTurbo['green-default'],
      };
    }, [isLoss, data, currentIndex, colorsTurbo, styles, hideType]);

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

    const arrowStrokeProps = useAnimatedProps(() => {
      return {
        stroke: colorsTurbo['neutral-secondary'],
      };
    }, [isLoss, data, currentIndex, colorsTurbo, hideType]);

    const arrowRotation = useDerivedValue(() => {
      return withTiming(svIsFoldMultiChart.value ? 90 : -90, {
        duration: 600,
        easing: Easing.out(Easing.cubic),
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
      <Animated.View style={styles.charHeader}>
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

          <Pressable
            style={({ pressed }) => [
              styles.accountBg,
              pressed && { opacity: 0.6 },
            ]}
            onPress={onPressWalletList}
            hitSlop={8}>
            <RcIconSmallWalletCC color={colorsTurbo['neutral-title-1']} />
            {isMatteredAccountCountPending ? (
              <Skeleton
                width={18}
                height={16}
                style={styles.accountCountSkeleton}
                LinearGradientComponent={LoadingLinear}
              />
            ) : (
              <Text style={styles.accountText}>
                {displayMatteredAccountCount}
              </Text>
            )}
            <RcIconSmallArrowCC color={colorsTurbo['neutral-title-1']} />
          </Pressable>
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
            onPress={e => {
              e.stopPropagation();
              const nextValue = !getIsFoldMultiChart();
              setIsFoldMultiChart(nextValue);
              onToggleCurve?.(!nextValue);
              if (!nextValue) {
                refreshDayCurve({
                  force: false,
                  reason: 'manual_refresh',
                });
              }
            }}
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
                    style={lossStyleProps}
                    animatedProps={percentChangeAnimatedProps}
                  />
                  <AnimateableText
                    style={styles.changeTime}
                    animatedProps={dateTimeAnimatedProps}
                  />
                  <View style={styles.percentChangeContainer}>
                    <AnimatedSVG
                      style={animatedSvgStyle}
                      width={16}
                      height={16}
                      viewBox="0 0 24 24"
                      fill="none">
                      <AnimatedPath
                        d="M8.4 4.80005L15.6 12L8.4 19.2"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        animatedProps={arrowStrokeProps}
                      />
                    </AnimatedSVG>
                  </View>
                </>
              )}
            </View>
          </Pressable>
        )}
      </Animated.View>
    );
  },
);
const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  charHeader: {
    alignContent: 'flex-start',
    justifyContent: 'flex-start',
    flexDirection: 'column',
    width: '100%',
    maxWidth: '100%',
    gap: 2,
    // ...makeDebugBorder('blue'),
  },
  skeletonNetWorth: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  skeletonChange: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
  netWorth: {
    lineHeight: 42,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  changeSection: {
    // Same height for the shown row and the hidden `***` placeholder so the
    // card cannot jump between hide/show (QA 1175).
    height: 18,
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  changeRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  changeHidden: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
  },
  changePercent: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['green-default'],
    fontFamily: 'SF Pro Rounded',
  },
  changeTime: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    marginLeft: 4,
  },
  container: {
    maxWidth: '100%',
    // height: HEADER_CHART_HEIGHT,
    paddingHorizontal: 0,
    // backgroundColor: isLight
    //   ? colorsTurbo['neutral-bg-0']
    //   : colorsTurbo['neutral-bg-1'],
    overflow: 'hidden',
    // ...makeDebugBorder('red'),
  },
  chartContainer: {},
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  netWorthTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  hidden: {
    display: 'none',
  },
  accountBg: {
    minWidth: 74,
    padding: 8,
    paddingLeft: 11,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-line']
      : colorsTurbo['brand-default'],
    shadowColor: colorsTurbo['brand-light-1'],
    shadowOffset: { width: 0, height: 9.411 },
    shadowOpacity: 0.1,
    shadowRadius: 22.587,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 30,
    // position: 'absolute',
    // top: 28,
    // right: 20,
    // elevation: 500,
  },
  accountText: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'left',
    color: colorsTurbo['neutral-title-1'],
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    paddingLeft: 6,
  },
  accountCountSkeleton: {
    marginLeft: 6,
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  percentChangeContainer: {
    // flexDirection: 'row',
    // alignItems: 'center',
    // justifyContent: 'flex-end',
  },
}));
