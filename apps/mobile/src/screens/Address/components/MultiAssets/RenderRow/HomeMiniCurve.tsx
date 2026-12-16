import React, {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react';
import {
  GestureResponderEvent,
  Image,
  PixelRatio,
  Pressable,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Skeleton } from '@rneui/base';

import ImgMiniCurveUp from '@/assets2024/images/home/mini-curve-up.png';
import ImgMiniCurveLoss from '@/assets2024/images/home/mini-curve-loss.png';
import { useWindowDimensions } from '@/core/dimensions';
import { useTheme2024 } from '@/hooks/theme';
import { BALANCE_HIDE_TYPE } from '@/screens/Home/hooks/useHideBalance';
import { LoadingLinear } from '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear';
import { refreshDayCurve, sceneCurve24hStore } from '@/store/curve24h';
import { useHomeEffectiveAddress } from '@/store/homeActiveAddress';
import type { CurvePoint } from '@/hooks/useCurve';
import {
  EMPTY_HOME_CURVE_LIST,
  isHomeProjectionWaitingForValue,
  type HomeCurveProjection,
} from '@/store/homePortfolio';
import { createGetStyles2024 } from '@/utils/styles';

const MINI_CURVE_HEIGHT = 50;
const MINI_CURVE_WIDTH_DEFAULT = 116;
const MINI_CURVE_WIDTH_COMPACT = 92;
const COMPACT_WIDTH_BREAKPOINT = 410;
const PAD_X = 1;
const PAD_TOP = 3;
const PAD_BOTTOM = 4;
const MINI_CURVE_HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 2 } as const;

export function buildMiniCurvePaths(
  values: readonly number[],
  width: number,
  height: number,
): { strokePath: string; areaPath: string } {
  if (width <= 0 || height <= 0) {
    return { strokePath: '', areaPath: '' };
  }

  const finiteValues = values.filter(Number.isFinite);
  const normalizedValues =
    finiteValues.length === 0
      ? [0, 0]
      : finiteValues.length === 1
      ? [finiteValues[0]!, finiteValues[0]!]
      : finiteValues;

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < normalizedValues.length; i += 1) {
    const v = normalizedValues[i]!;
    if (v < min) {
      min = v;
    }
    if (v > max) {
      max = v;
    }
  }

  const plotWidth = Math.max(width - PAD_X * 2, 1);
  const plotHeight = Math.max(height - PAD_TOP - PAD_BOTTOM, 1);
  const span = max - min;
  const count = normalizedValues.length;

  const coords: [number, number][] = normalizedValues.map((v, index) => {
    const x = PAD_X + (index / (count - 1)) * plotWidth;
    const y =
      span > 0
        ? PAD_TOP + (1 - (v - min) / span) * plotHeight
        : Math.round(height / 2);
    return [x, y];
  });

  // Fritsch-Carlson monotone cubic interpolation（与 d3.curveMonotoneX 一致，零第三方 ESM 依赖）
  const slopes: number[] = new Array(count - 1);
  for (let i = 0; i < count - 1; i += 1) {
    const dx = coords[i + 1]![0] - coords[i]![0];
    slopes[i] = (coords[i + 1]![1] - coords[i]![1]) / dx;
  }
  const tangents: number[] = new Array(count);
  tangents[0] = slopes[0]!;
  tangents[count - 1] = slopes[count - 2]!;
  for (let i = 1; i < count - 1; i += 1) {
    const prev = slopes[i - 1]!;
    const next = slopes[i]!;
    // 等距节点 Fritsch-Carlson 调和平均，严格单调无过冲，避免阶跃行情超出画布裁切
    tangents[i] = prev * next <= 0 ? 0 : (2 * prev * next) / (prev + next);
  }

  const fmt = (n: number) => Number(n.toFixed(2));
  const [x0, y0] = coords[0]!;
  let strokePath = `M${fmt(x0)},${fmt(y0)}`;
  for (let i = 0; i < count - 1; i += 1) {
    const [ax, ay] = coords[i]!;
    const [bx, by] = coords[i + 1]!;
    const dx = (bx - ax) / 3;
    const c1x = ax + dx;
    const c1y = ay + tangents[i]! * dx;
    const c2x = bx - dx;
    const c2y = by - tangents[i + 1]! * dx;
    strokePath += `C${fmt(c1x)},${fmt(c1y)},${fmt(c2x)},${fmt(c2y)},${fmt(
      bx,
    )},${fmt(by)}`;
  }

  const [lastX] = coords[count - 1]!;
  const h = fmt(height);
  const areaPath = `${strokePath}L${fmt(lastX)},${h}L${fmt(x0)},${h}Z`;

  return { strokePath, areaPath };
}

/** 共用的从左到右绘出遮罩容器（对齐 PerpsPortfolioChart 缓动），供单地址 SVG 与 All Wallets PNG 复用。 */
const MiniCurveRevealBox = memo(function MiniCurveRevealBox({
  width,
  height,
  duration,
  skipAnimation = false,
  onReveal,
  hideType,
  onPress,
  triggerTestID,
  clipTestID,
  children,
}: {
  width: number;
  height: number;
  duration: number;
  skipAnimation?: boolean;
  onReveal?: () => void;
  hideType: BALANCE_HIDE_TYPE;
  onPress: (event: GestureResponderEvent) => void;
  triggerTestID: string;
  clipTestID?: string;
  children: React.ReactNode;
}) {
  const { styles } = useTheme2024({ getStyle });
  // 仅按挂载初始值决定本次是否跳过绘线动画，防止 700-900ms 动画途中因父组件重渲染把进度直接打断跳到 100%
  const initialSkipRef = useRef(skipAnimation);
  const drawProgress = useSharedValue(initialSkipRef.current ? 1 : 0);

  useEffect(() => {
    onReveal?.();
    if (initialSkipRef.current) {
      return;
    }
    drawProgress.value = withTiming(1, {
      duration,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
    });
    return () => {
      cancelAnimation(drawProgress);
    };
  }, [drawProgress, duration, onReveal]);

  const pixelRatio = PixelRatio.get();
  // 双层反方向 translateX 裁剪：纯 transform 合成，避免 worklet 逐帧写 width 触发 Yoga 布局重算
  const clipMaskStyle = useAnimatedStyle(() => {
    const rawOffset = (1 - drawProgress.value) * width;
    const snapped = Math.round(rawOffset * pixelRatio) / pixelRatio;
    return {
      transform: [{ translateX: -snapped }],
    };
  }, [pixelRatio, width]);

  const contentCounterStyle = useAnimatedStyle(() => {
    const rawOffset = (1 - drawProgress.value) * width;
    const snapped = Math.round(rawOffset * pixelRatio) / pixelRatio;
    return {
      transform: [{ translateX: snapped }],
    };
  }, [pixelRatio, width]);

  return (
    <Pressable
      testID={triggerTestID}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={MINI_CURVE_HIT_SLOP}
      style={[
        styles.miniWrap,
        { width, height },
        hideType === 'HIDE' && styles.hiddenOpacity,
      ]}>
      <Animated.View
        testID={clipTestID}
        style={[styles.chartClip, { width, height }, clipMaskStyle]}>
        <Animated.View style={[{ width, height }, contentCounterStyle]}>
          {children}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
});

const SingleAddressSparklineSvg = memo(function SingleAddressSparklineSvg({
  values,
  width,
  height,
  color,
}: {
  values: number[];
  width: number;
  height: number;
  color: string;
}) {
  const rawGradientId = useId();
  const gradientId = useMemo(() => {
    const safeId = rawGradientId.replace(/[^a-zA-Z0-9_-]/g, '');
    const safeColor = (color || '').replace(/[^a-zA-Z0-9_-]/g, '');
    return `home-mini-curve-grad-${safeId}-${safeColor}`;
  }, [color, rawGradientId]);

  const { strokePath, areaPath } = useMemo(
    () => buildMiniCurvePaths(values, width, height),
    [values, width, height],
  );

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.22} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {areaPath ? <Path d={areaPath} fill={`url(#${gradientId})`} /> : null}
      {strokePath ? (
        <Path
          d={strokePath}
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : null}
    </Svg>
  );
});

const SingleAddressMiniCurve = memo(function SingleAddressMiniCurve({
  address,
  width,
  height,
  isLoss,
  hideType,
  curveAvailability,
  curveList,
  curveSelectionSignature,
  isCurveFetchingRemote,
  skipRevealAnimation,
  onReveal,
  onPress,
}: {
  address: string;
  width: number;
  height: number;
  isLoss: boolean;
  hideType: BALANCE_HIDE_TYPE;
  curveAvailability: HomeCurveProjection['availability'];
  curveList: CurvePoint[];
  curveSelectionSignature: string;
  isCurveFetchingRemote: boolean;
  skipRevealAnimation: boolean;
  onReveal: () => void;
  onPress: (event: GestureResponderEvent) => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });

  // 切址瞬间平衡 Store 可能尚未追平，仅当曲线投影归属与当前单地址一致时才渲染，防止跨账户串图
  const isAddressMatched =
    curveSelectionSignature.toLowerCase() === address.toLowerCase();
  const activeList = isAddressMatched ? curveList : EMPTY_HOME_CURVE_LIST;
  const values = useMemo(
    () => activeList.map(item => item.value),
    [activeList],
  );
  const isWaitingForFirstCurve =
    !isAddressMatched ||
    ((isCurveFetchingRemote ||
      isHomeProjectionWaitingForValue(curveAvailability)) &&
      values.length === 0);

  if (isWaitingForFirstCurve) {
    return (
      <Skeleton
        testID="home-mini-curve-loading"
        width={width}
        height={height}
        style={styles.skeleton}
        LinearGradientComponent={LoadingLinear}
      />
    );
  }

  const lineColor = isLoss
    ? colors2024['red-default']
    : colors2024['green-default'];

  return (
    <MiniCurveRevealBox
      key={address}
      width={width}
      height={height}
      duration={900}
      skipAnimation={skipRevealAnimation}
      onReveal={onReveal}
      hideType={hideType}
      onPress={onPress}
      triggerTestID="home-mini-curve-trigger"
      clipTestID="home-mini-curve-sparkline">
      <SingleAddressSparklineSvg
        values={values}
        width={width}
        height={height}
        color={lineColor}
      />
    </MiniCurveRevealBox>
  );
});

/**
 * 首页余额卡片右侧迷你曲线槽位（收起态展示，展开下方完整曲线时消失）：
 * - 单地址模式：复用外层受活跃边界约束的曲线投影，按需请求并渲染该单地址真实 24h 曲线；
 * - All Wallets 模式：仅展示静态 PNG，不提前请求 Top 10 曲线。
 */
export const HomeMiniCurveSlot = memo(function HomeMiniCurveSlot({
  isLoss,
  hideType,
  curveAvailability,
  curveList,
  curveSelectionSignature,
  isCurveFetchingRemote,
  startupReady,
  onPress,
}: {
  isLoss: boolean;
  hideType: BALANCE_HIDE_TYPE;
  curveAvailability: HomeCurveProjection['availability'];
  curveList: CurvePoint[];
  curveSelectionSignature: string;
  isCurveFetchingRemote: boolean;
  startupReady: boolean;
  onPress: (event: GestureResponderEvent) => void;
}) {
  const { styles } = useTheme2024({ getStyle });
  const { width: winWidth } = useWindowDimensions();
  const isFolded = !sceneCurve24hStore.useHomeCurveExpanded();
  const effectiveHome = useHomeEffectiveAddress();

  const isCompact = winWidth < COMPACT_WIDTH_BREAKPOINT;
  const slotWidth = isCompact
    ? MINI_CURVE_WIDTH_COMPACT
    : MINI_CURVE_WIDTH_DEFAULT;

  const singleAddress =
    !effectiveHome.isUsingAllMode && effectiveHome.singleAccount?.address
      ? effectiveHome.singleAccount.address.toLowerCase()
      : '';
  const slotKey = singleAddress || 'all';
  // 记录已完整展示或已展开过下方大曲线的槽位，收起大曲线时直接展示完整迷你曲线、不重播从左到右绘线动画
  const revealedSlotKeyRef = useRef<string | null>(null);
  const latestCurveStateRef = useRef({
    curveSelectionSignature,
    isCurveFetchingRemote,
  });
  latestCurveStateRef.current = {
    curveSelectionSignature,
    isCurveFetchingRemote,
  };

  // 单地址按需补拉上提到常驻的 HomeMiniCurveSlot：展开/收起大曲线不再卸载重触发（避免 $0 钱包收起闪骨架屏），
  // 且当 SELECTION_CHANGED 已同步发起该地址在途请求时不重复发起二次刷新；冷启动缓存水合态仍放行做 TTL 校验。
  useEffect(() => {
    if (!startupReady || !singleAddress) {
      return;
    }
    const { curveSelectionSignature: sig, isCurveFetchingRemote: fetching } =
      latestCurveStateRef.current;
    if (sig.toLowerCase() === singleAddress && fetching) {
      return;
    }
    Promise.resolve(
      refreshDayCurve({
        addresses: [singleAddress],
        force: false,
        reason: 'manual_refresh',
      }),
    ).catch(() => {});
  }, [singleAddress, startupReady]);

  useEffect(() => {
    if (!isFolded) {
      revealedSlotKeyRef.current = slotKey;
    }
  }, [isFolded, slotKey]);

  const handleSlotRevealed = useCallback(() => {
    revealedSlotKeyRef.current = slotKey;
  }, [slotKey]);

  // 展开下方完整曲线时隐藏小曲线/PNG，但保留等宽占位，防止左侧余额 fitWidth 突然放大跳动
  if (!isFolded) {
    return (
      <View
        testID="home-mini-curve-spacer"
        pointerEvents="none"
        style={[
          styles.miniWrap,
          { width: slotWidth, height: MINI_CURVE_HEIGHT },
        ]}
      />
    );
  }

  // 冷启动账户列表尚未完成解析前先展示骨架屏，避免 1 钱包用户短暂闪现 All Wallets 静态 PNG
  const hasResolvedAccounts =
    effectiveHome.hasResolvedAccounts ?? curveAvailability !== 'unresolved';
  if (!startupReady || (!singleAddress && !hasResolvedAccounts)) {
    return (
      <Skeleton
        testID="home-mini-curve-loading"
        width={slotWidth}
        height={MINI_CURVE_HEIGHT}
        style={styles.skeleton}
        LinearGradientComponent={LoadingLinear}
      />
    );
  }

  const skipRevealAnimation = revealedSlotKeyRef.current === slotKey;

  if (singleAddress) {
    return (
      <SingleAddressMiniCurve
        address={singleAddress}
        width={slotWidth}
        height={MINI_CURVE_HEIGHT}
        isLoss={isLoss}
        hideType={hideType}
        curveAvailability={curveAvailability}
        curveList={curveList}
        curveSelectionSignature={curveSelectionSignature}
        isCurveFetchingRemote={isCurveFetchingRemote}
        skipRevealAnimation={skipRevealAnimation}
        onReveal={handleSlotRevealed}
        onPress={onPress}
      />
    );
  }

  return (
    <MiniCurveRevealBox
      width={slotWidth}
      height={MINI_CURVE_HEIGHT}
      duration={700}
      skipAnimation={skipRevealAnimation}
      onReveal={handleSlotRevealed}
      hideType={hideType}
      onPress={onPress}
      triggerTestID="home-mini-curve-placeholder-trigger">
      <Image
        testID="home-mini-curve-placeholder"
        source={isLoss ? ImgMiniCurveLoss : ImgMiniCurveUp}
        style={{ width: slotWidth, height: MINI_CURVE_HEIGHT }}
        resizeMode="contain"
      />
    </MiniCurveRevealBox>
  );
});

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  miniWrap: {
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  chartClip: {
    overflow: 'hidden',
  },
  skeleton: {
    flexShrink: 0,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
  },
  hiddenOpacity: {
    opacity: 0.2,
  },
}));
