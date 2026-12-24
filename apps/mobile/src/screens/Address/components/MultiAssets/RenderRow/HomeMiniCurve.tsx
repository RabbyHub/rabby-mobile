import React, { memo, useEffect, useId, useMemo, useRef } from 'react';
import { GestureResponderEvent, Image, Pressable, View } from 'react-native';
import Svg, {
  Defs,
  G,
  LinearGradient,
  Mask,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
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
const MINI_CURVE_WIDTH_NARROW = 72;
const COMPACT_WIDTH_BREAKPOINT = 410;
const NARROW_WIDTH_BREAKPOINT = 375;
// 对齐 Figma 91000:197393：单地址曲线流内占宽（复用 charHeader 的 gap: 8 与左侧保持至少 8px 间距），
// 视觉上向下/上延伸铺满 100px 卡片高度并向右延展 20px 至右箭头下方渐隐消散
const SINGLE_SLOT_WIDTH_DEFAULT = 116;
const SINGLE_SLOT_WIDTH_COMPACT = 100;
const SINGLE_SLOT_WIDTH_NARROW = 76;

export function getHomeMiniCurveSlotWidth(
  winWidth: number,
  isSingleAddress: boolean,
): number {
  const isNarrow = winWidth <= NARROW_WIDTH_BREAKPOINT;
  const isCompact = winWidth < COMPACT_WIDTH_BREAKPOINT;
  if (isSingleAddress) {
    if (isNarrow) {
      return SINGLE_SLOT_WIDTH_NARROW;
    }
    return isCompact ? SINGLE_SLOT_WIDTH_COMPACT : SINGLE_SLOT_WIDTH_DEFAULT;
  }
  if (isNarrow) {
    return MINI_CURVE_WIDTH_NARROW;
  }
  return isCompact ? MINI_CURVE_WIDTH_COMPACT : MINI_CURVE_WIDTH_DEFAULT;
}
const SINGLE_SLOT_HEIGHT = 64;
const SINGLE_BLEED_TOP = 16;
const SINGLE_BLEED_BOTTOM = 20;
const SINGLE_BLEED_RIGHT = 20;
const SINGLE_CURVE_TOP_INSET = 14;
const SINGLE_CURVE_TOTAL_HEIGHT =
  SINGLE_SLOT_HEIGHT + SINGLE_BLEED_TOP + SINGLE_BLEED_BOTTOM;
// 对齐 Figma 91000:197393 波形宽高比（宽:波动高 ≈ 2.8:1），避免纵向拉得过陡显得波动夸张，
// 同时把剩余底部空间留给面积渐变自然垂落至卡片底边
const SINGLE_CURVE_WAVE_ASPECT_RATIO = 2.8;
const SINGLE_CURVE_MIN_PAD_TOP = 8;
const SINGLE_CURVE_MIN_PAD_BOTTOM = 22;
const PAD_X = 1;
const PAD_TOP = 3;
const PAD_BOTTOM = 4;
const MINI_CURVE_HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 2 } as const;

export function buildMiniCurvePaths(
  values: readonly number[],
  width: number,
  height: number,
  options?: { padTop?: number; padBottom?: number },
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

  const padTop = options?.padTop ?? PAD_TOP;
  const padBottom = options?.padBottom ?? PAD_BOTTOM;
  const plotWidth = Math.max(width - PAD_X * 2, 1);
  const plotHeight = Math.max(height - padTop - padBottom, 1);
  const span = max - min;
  const count = normalizedValues.length;

  const flatY = options
    ? Math.round(padTop + plotHeight / 2)
    : Math.round(height / 2);

  const coords: [number, number][] = normalizedValues.map((v, index) => {
    const x = PAD_X + (index / (count - 1)) * plotWidth;
    const y = span > 0 ? padTop + (1 - (v - min) / span) * plotHeight : flatY;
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

/** 迷你曲线点击容器：loading 完成后直接完整展示，不做自左到右绘线动画。 */
const MiniCurveBox = memo(function MiniCurveBox({
  width,
  height,
  hideType,
  onPress,
  triggerTestID,
  contentTestID,
  children,
}: {
  width: number;
  height: number;
  hideType: BALANCE_HIDE_TYPE;
  onPress: (event: GestureResponderEvent) => void;
  triggerTestID: string;
  contentTestID?: string;
  children: React.ReactNode;
}) {
  const { styles } = useTheme2024({ getStyle });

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
      {contentTestID ? (
        <View testID={contentTestID} style={{ width, height }}>
          {children}
        </View>
      ) : (
        children
      )}
    </Pressable>
  );
});

const SingleAddressSparklineSvg = memo(function SingleAddressSparklineSvg({
  values,
  width,
  height,
  color,
  isLight,
}: {
  values: number[];
  width: number;
  height: number;
  color: string;
  isLight: boolean;
}) {
  const rawGradientId = useId();
  const idPrefix = useMemo(() => {
    const safeId = rawGradientId.replace(/[^a-zA-Z0-9_-]/g, '');
    const safeColor = (color || '').replace(/[^a-zA-Z0-9_-]/g, '');
    return `home-mini-curve-${safeId}-${safeColor}`;
  }, [color, rawGradientId]);
  const areaGradientId = `${idPrefix}-area`;
  const fadeGradientId = `${idPrefix}-fade`;
  const fadeMaskId = `${idPrefix}-mask`;

  const { strokePath, areaPath } = useMemo(() => {
    const targetWaveHeight = Math.round(width / SINGLE_CURVE_WAVE_ASPECT_RATIO);
    const maxWaveHeight = Math.max(
      height - SINGLE_CURVE_MIN_PAD_TOP - SINGLE_CURVE_MIN_PAD_BOTTOM,
      1,
    );
    const waveHeight = Math.min(targetWaveHeight, maxWaveHeight);
    const extraVerticalSpace = Math.max(
      height -
        waveHeight -
        SINGLE_CURVE_MIN_PAD_TOP -
        SINGLE_CURVE_MIN_PAD_BOTTOM,
      0,
    );
    const padTop =
      SINGLE_CURVE_MIN_PAD_TOP + Math.round(extraVerticalSpace * 0.25);
    const padBottom = Math.max(
      height - padTop - waveHeight,
      SINGLE_CURVE_MIN_PAD_BOTTOM,
    );
    return buildMiniCurvePaths(values, width, height, {
      padTop,
      padBottom,
    });
  }, [values, width, height]);

  const areaTopOpacity = isLight ? 0.14 : 0.18;
  const areaMidOpacity = isLight ? 0.04 : 0.06;
  const mainStrokeOpacity = isLight ? 0.65 : 0.72;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        {/* 垂直方向面积淡出 */}
        <LinearGradient id={areaGradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={color} stopOpacity={areaTopOpacity} />
          <Stop offset="65%" stopColor={color} stopOpacity={areaMidOpacity} />
          <Stop offset="100%" stopColor={color} stopOpacity={0} />
        </LinearGradient>
        {/* 水平方向黑白亮度遮罩（中间主体保持 100% 清晰锐利，仅左右两端柔和渐隐） */}
        <LinearGradient
          id={fadeGradientId}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2={width}
          y2="0">
          <Stop offset="0%" stopColor="#000000" stopOpacity={1} />
          <Stop offset="14%" stopColor="#666666" stopOpacity={1} />
          <Stop offset="32%" stopColor="#FFFFFF" stopOpacity={1} />
          <Stop offset="74%" stopColor="#FFFFFF" stopOpacity={1} />
          <Stop offset="90%" stopColor="#555555" stopOpacity={1} />
          <Stop offset="100%" stopColor="#000000" stopOpacity={1} />
        </LinearGradient>
        <Mask
          id={fadeMaskId}
          maskUnits="userSpaceOnUse"
          maskContentUnits="userSpaceOnUse"
          x={0}
          y={0}
          width={width}
          height={height}>
          <Rect
            x={0}
            y={0}
            width={width}
            height={height}
            fill={`url(#${fadeGradientId})`}
          />
        </Mask>
      </Defs>
      <G mask={`url(#${fadeMaskId})`}>
        {areaPath ? (
          <Path d={areaPath} fill={`url(#${areaGradientId})`} />
        ) : null}
        {strokePath ? (
          <Path
            d={strokePath}
            stroke={color}
            strokeWidth={1.5}
            strokeOpacity={mainStrokeOpacity}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : null}
      </G>
    </Svg>
  );
});

const SingleAddressMiniCurve = memo(function SingleAddressMiniCurve({
  address,
  slotWidth,
  isLoss,
  hideType,
  curveAvailability,
  curveList,
  curveSelectionSignature,
  isCurveFetchingRemote,
  onPress,
}: {
  address: string;
  slotWidth: number;
  isLoss: boolean;
  hideType: BALANCE_HIDE_TYPE;
  curveAvailability: HomeCurveProjection['availability'];
  curveList: CurvePoint[];
  curveSelectionSignature: string;
  isCurveFetchingRemote: boolean;
  onPress: (event: GestureResponderEvent) => void;
}) {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });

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

  const svgWidth = slotWidth + SINGLE_BLEED_RIGHT;
  const svgHeight = SINGLE_CURVE_TOTAL_HEIGHT - SINGLE_CURVE_TOP_INSET;
  const lineColor = isLoss
    ? colors2024['red-default']
    : colors2024['green-default'];

  return (
    <Pressable
      testID="home-mini-curve-trigger"
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={MINI_CURVE_HIT_SLOP}
      style={[
        styles.singleSlot,
        { width: slotWidth, height: SINGLE_SLOT_HEIGHT },
      ]}>
      {isWaitingForFirstCurve ? null : (
        <View
          pointerEvents="none"
          testID="home-mini-curve-sparkline"
          style={[
            styles.singleCanvas,
            {
              width: svgWidth,
              height: SINGLE_CURVE_TOTAL_HEIGHT,
            },
            hideType === 'HIDE' && styles.hiddenOpacity,
          ]}>
          <SingleAddressSparklineSvg
            values={values}
            width={svgWidth}
            height={svgHeight}
            color={lineColor}
            isLight={isLight}
          />
        </View>
      )}
    </Pressable>
  );
});

/**
 * 首页余额卡片右侧迷你曲线槽位（收起态展示，展开下方完整曲线时消失）：
 * - 单地址模式：流内固定安全宽并至少与左侧保持 12px 间距，视觉上铺满卡片上下高度并向右箭方向渐隐；
 * - All Wallets 模式：保持原有静态 PNG 预览图，不提前请求 Top 10 曲线。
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

  const singleAddress =
    !effectiveHome.isUsingAllMode && effectiveHome.singleAccount?.address
      ? effectiveHome.singleAccount.address.toLowerCase()
      : '';
  const slotWidth = getHomeMiniCurveSlotWidth(winWidth, Boolean(singleAddress));

  const latestCurveStateRef = useRef({
    curveSelectionSignature,
    isCurveFetchingRemote,
  });
  latestCurveStateRef.current = {
    curveSelectionSignature,
    isCurveFetchingRemote,
  };

  // 单地址按需补拉上提到常驻的 HomeMiniCurveSlot：展开/收起大曲线不再卸载重触发，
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

  // 展开下方完整曲线时隐藏小曲线/PNG，但保留等宽可点击占位：防止左侧余额 fitWidth 跳动，且点击该区域仍进入资产页
  if (!isFolded) {
    return (
      <Pressable
        testID="home-mini-curve-spacer"
        accessibilityRole="button"
        onPress={onPress}
        hitSlop={MINI_CURVE_HIT_SLOP}
        style={[
          singleAddress ? styles.singleSlot : styles.miniWrap,
          {
            width: slotWidth,
            height: singleAddress ? SINGLE_SLOT_HEIGHT : MINI_CURVE_HEIGHT,
          },
        ]}
      />
    );
  }

  // 冷启动账户列表尚未完成解析前先展示骨架屏，避免 1 钱包用户短暂闪现 All Wallets 静态 PNG
  const hasResolvedAccounts =
    effectiveHome.hasResolvedAccounts ?? curveAvailability !== 'unresolved';
  if (!startupReady || (!singleAddress && !hasResolvedAccounts)) {
    if (singleAddress) {
      return (
        <View
          style={[
            styles.singleSlot,
            { width: slotWidth, height: SINGLE_SLOT_HEIGHT },
          ]}
        />
      );
    }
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

  if (singleAddress) {
    return (
      <SingleAddressMiniCurve
        address={singleAddress}
        slotWidth={slotWidth}
        isLoss={isLoss}
        hideType={hideType}
        curveAvailability={curveAvailability}
        curveList={curveList}
        curveSelectionSignature={curveSelectionSignature}
        isCurveFetchingRemote={isCurveFetchingRemote}
        onPress={onPress}
      />
    );
  }

  return (
    <MiniCurveBox
      width={slotWidth}
      height={MINI_CURVE_HEIGHT}
      hideType={hideType}
      onPress={onPress}
      triggerTestID="home-mini-curve-placeholder-trigger">
      <Image
        testID="home-mini-curve-placeholder"
        source={isLoss ? ImgMiniCurveLoss : ImgMiniCurveUp}
        style={{ width: slotWidth, height: MINI_CURVE_HEIGHT }}
        resizeMode="contain"
      />
    </MiniCurveBox>
  );
});

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  singleSlot: {
    position: 'relative',
    flexShrink: 0,
    overflow: 'visible',
  },
  singleCanvas: {
    position: 'absolute',
    left: 0,
    top: -SINGLE_BLEED_TOP,
    paddingTop: SINGLE_CURVE_TOP_INSET,
  },
  miniWrap: {
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'flex-start',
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
