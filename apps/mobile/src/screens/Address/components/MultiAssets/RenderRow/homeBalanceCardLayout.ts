/**
 * 首页资产卡片小屏 / 长文案响应式兼容逻辑（与业务主逻辑解耦）：
 * - 按屏幕逻辑宽度分档计算右侧迷你曲线占宽（兼容 360dp 安卓小屏、375pt iPhone SE/mini、382pt Duo 外屏等）
 * - 按屏幕宽度与 24h 行总字符数分档计算字号与下拉箭头尺寸（兼容 BTC/ETH 等长币种符号）
 */

export const HOME_MINI_CURVE_WIDTH_DEFAULT = 116;
export const HOME_MINI_CURVE_WIDTH_COMPACT = 92;
export const HOME_MINI_CURVE_WIDTH_NARROW = 72;

export const HOME_SINGLE_CURVE_SLOT_WIDTH_DEFAULT = 116;
export const HOME_SINGLE_CURVE_SLOT_WIDTH_COMPACT = 100;
export const HOME_SINGLE_CURVE_SLOT_WIDTH_NARROW = 76;

export const HOME_CARD_COMPACT_WIDTH_BREAKPOINT = 410;
export const HOME_CARD_NARROW_WIDTH_BREAKPOINT = 375;

export const HOME_CHANGE_LONG_TEXT_CHAR_THRESHOLD = 20;
export const HOME_CHANGE_EXTRA_LONG_TEXT_CHAR_THRESHOLD = 22;
export const HOME_CHANGE_SUFFIX_TEXT = '24h';

export const HOME_CHANGE_FONT_SIZES = {
  default: 14,
  long: 13,
  compact: 12,
  extraCompact: 11,
} as const;

export const HOME_CHANGE_ARROW_SIZES = {
  default: 16,
  compact: 14,
} as const;

export type HomeChangeFontTier = keyof typeof HOME_CHANGE_FONT_SIZES;

export interface HomeChangeRowLayout {
  fontTier: HomeChangeFontTier;
  fontSize: number;
  arrowSize: number;
  isNarrowScreen: boolean;
  isLongChangeText: boolean;
  isExtraLongChangeText: boolean;
}

export function getHomeMiniCurveSlotWidth(
  winWidth: number,
  isSingleAddress: boolean,
): number {
  const isNarrow = winWidth <= HOME_CARD_NARROW_WIDTH_BREAKPOINT;
  const isCompact = winWidth < HOME_CARD_COMPACT_WIDTH_BREAKPOINT;

  if (isSingleAddress) {
    if (isNarrow) {
      return HOME_SINGLE_CURVE_SLOT_WIDTH_NARROW;
    }
    return isCompact
      ? HOME_SINGLE_CURVE_SLOT_WIDTH_COMPACT
      : HOME_SINGLE_CURVE_SLOT_WIDTH_DEFAULT;
  }

  if (isNarrow) {
    return HOME_MINI_CURVE_WIDTH_NARROW;
  }
  return isCompact
    ? HOME_MINI_CURVE_WIDTH_COMPACT
    : HOME_MINI_CURVE_WIDTH_DEFAULT;
}

export function resolveHomeChangeRowLayout({
  winWidth,
  changePercent,
  change,
  isLoss,
  isHidden,
}: {
  winWidth: number;
  changePercent: string;
  change: string;
  isLoss: boolean;
  isHidden: boolean;
}): HomeChangeRowLayout {
  const isNarrowScreen = winWidth <= HOME_CARD_NARROW_WIDTH_BREAKPOINT;

  let isLongChangeText = false;
  let isExtraLongChangeText = false;
  if (!isHidden && changePercent) {
    const sign = isLoss ? '-' : '+';
    const totalChars =
      `${sign}${changePercent}(${sign}${change})`.length +
      HOME_CHANGE_SUFFIX_TEXT.length;
    isLongChangeText = totalChars > HOME_CHANGE_LONG_TEXT_CHAR_THRESHOLD;
    isExtraLongChangeText =
      totalChars > HOME_CHANGE_EXTRA_LONG_TEXT_CHAR_THRESHOLD;
  }

  const fontTier: HomeChangeFontTier = isNarrowScreen
    ? isLongChangeText
      ? 'extraCompact'
      : 'compact'
    : isExtraLongChangeText
    ? 'compact'
    : isLongChangeText
    ? 'long'
    : 'default';

  return {
    fontTier,
    fontSize: HOME_CHANGE_FONT_SIZES[fontTier],
    arrowSize:
      isNarrowScreen || isExtraLongChangeText
        ? HOME_CHANGE_ARROW_SIZES.compact
        : HOME_CHANGE_ARROW_SIZES.default,
    isNarrowScreen,
    isLongChangeText,
    isExtraLongChangeText,
  };
}
