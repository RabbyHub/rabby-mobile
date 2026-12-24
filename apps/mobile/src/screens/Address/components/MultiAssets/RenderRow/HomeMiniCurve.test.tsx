import {
  buildMiniCurvePaths,
  getHomeMiniCurveSlotWidth,
} from './HomeMiniCurve';

jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: require('react-native').View,
  Defs: require('react-native').View,
  G: require('react-native').View,
  LinearGradient: require('react-native').View,
  Mask: require('react-native').View,
  Path: require('react-native').View,
  Rect: require('react-native').View,
  Stop: require('react-native').View,
}));
jest.mock('@rneui/base', () => ({ Skeleton: require('react-native').View }));
jest.mock('@/assets2024/images/home/mini-curve-up.png', () => 'up.png');
jest.mock('@/assets2024/images/home/mini-curve-loss.png', () => 'loss.png');
jest.mock('@/core/dimensions', () => ({
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));
jest.mock('@/core/utils/homeStartupReady', () => ({
  useHomeStartupReady: () => true,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {}, isLight: true }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock(
  '@/screens/TokenDetail/components/TokenPriceChart/LoadingLinear',
  () => ({ LoadingLinear: () => null }),
);
jest.mock('@/store/curve24h', () => ({
  refreshDayCurve: jest.fn(),
  sceneCurve24hStore: {
    useHomeCurveExpanded: () => false,
  },
}));
jest.mock('@/store/homeActiveAddress', () => ({
  useHomeEffectiveAddress: () => ({
    isUsingAllMode: true,
    singleAccount: null,
  }),
}));
jest.mock('@/store/homePortfolio', () => ({
  EMPTY_HOME_CURVE_LIST: [],
  getHomeCurveProjectionList: () => [],
  isHomeProjectionWaitingForValue: () => false,
  useHomeCurveProjection: () => ({
    curveAvailability: 'ready',
    curveList: [],
    isCurveFetchingRemote: false,
  }),
}));

describe('buildMiniCurvePaths', () => {
  it('returns flat midline paths for empty, single, or constant series', () => {
    const empty = buildMiniCurvePaths([], 116, 50);
    expect(empty.strokePath).toContain('M1,25');
    expect(empty.areaPath).toContain('L115,50');

    const flat = buildMiniCurvePaths([42, 42, 42], 116, 50);
    expect(flat.strokePath).toContain('M1,25');
    expect(flat.strokePath).not.toContain('NaN');
  });

  it('maps varying 24h series into smooth stroke and closed area paths', () => {
    const { strokePath, areaPath } = buildMiniCurvePaths(
      [100, 140, 120, 200],
      116,
      50,
    );
    expect(strokePath.startsWith('M1,46')).toBe(true);
    expect(strokePath).toContain('115,3');
    expect(areaPath).toContain('Z');
    expect(strokePath).not.toContain('NaN');
  });

  it('returns empty strings when dimensions are non-positive', () => {
    expect(buildMiniCurvePaths([1, 2], 0, 50)).toEqual({
      strokePath: '',
      areaPath: '',
    });
  });

  it('keeps cubic Bezier control points strictly within [0, height] on sharp step jumps', () => {
    const height = 50;
    const cases = [
      [10, 10.1, 1000, 1000],
      [1000, 999.9, 10, 10],
      [0, 0.01, 50000, 50000, 50000],
    ];
    cases.forEach(series => {
      const { strokePath } = buildMiniCurvePaths(series, 116, height);
      const yValues = Array.from(
        strokePath.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g),
      ).map(match => Number(match[2]));
      expect(yValues.length).toBeGreaterThan(0);
      yValues.forEach(y => {
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
      });
    });
  });

  it('filters non-finite inputs so SVG paths never emit NaN or Infinity', () => {
    const { strokePath, areaPath } = buildMiniCurvePaths(
      [10, Number.NaN, Number.POSITIVE_INFINITY, 30, Number.NEGATIVE_INFINITY],
      116,
      50,
    );
    expect(strokePath).not.toContain('NaN');
    expect(strokePath).not.toContain('Infinity');
    expect(areaPath).not.toContain('NaN');
    expect(strokePath.startsWith('M1,46')).toBe(true);
  });
});

describe('getHomeMiniCurveSlotWidth', () => {
  it('uses narrow widths on <= 375dp screens while preserving compact and default tiers', () => {
    // Narrow tier (e.g. nova 12 活力版 360dp, iPhone SE/mini 375pt, zoomed 320dp)
    expect(getHomeMiniCurveSlotWidth(320, true)).toBe(76);
    expect(getHomeMiniCurveSlotWidth(360, true)).toBe(76);
    expect(getHomeMiniCurveSlotWidth(375, true)).toBe(76);
    expect(getHomeMiniCurveSlotWidth(360, false)).toBe(72);
    expect(getHomeMiniCurveSlotWidth(375, false)).toBe(72);

    // Compact tier (376..409, including iPhone Duo outer 382pt and iPhone 15 393pt)
    expect(getHomeMiniCurveSlotWidth(382, true)).toBe(100);
    expect(getHomeMiniCurveSlotWidth(393, true)).toBe(100);
    expect(getHomeMiniCurveSlotWidth(382, false)).toBe(92);

    // Default tier (>= 410)
    expect(getHomeMiniCurveSlotWidth(410, true)).toBe(116);
    expect(getHomeMiniCurveSlotWidth(430, false)).toBe(116);
  });
});
