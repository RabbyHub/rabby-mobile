import {
  areAnimatedTickerPropsEqual,
  getFittedTickerFontSize,
  getRequiredTickerColumnCount,
  getTickerFontSizeByLength,
} from './AnimatedTickerText.utils';

describe('getFittedTickerFontSize', () => {
  it('fits the complete NGN balance into the space left by the wallet button', () => {
    // ₦1,593,285.32: nine digit columns, three punctuation columns, one symbol.
    const widthUnits = 9 * 0.61 + 3 * 0.3 + 0.72;
    const fontSize = getFittedTickerFontSize(30, widthUnits, 190);
    expect(fontSize).toBeLessThan(30);
    expect(fontSize * widthUnits).toBeLessThanOrEqual(190);
  });

  it.each([0, -1, NaN, Infinity])(
    'ignores an unmeasured/invalid width %s',
    width => {
      expect(getFittedTickerFontSize(30, 7.11, width)).toBe(30);
    },
  );

  it('does not enlarge short amounts or divide by an empty string', () => {
    expect(getFittedTickerFontSize(38, 2.4, 190)).toBe(38);
    expect(getFittedTickerFontSize(38, 0, 190)).toBe(38);
  });
});

describe('getRequiredTickerColumnCount', () => {
  it('uses the current text length instead of eagerly allocating every slot', () => {
    expect(getRequiredTickerColumnCount('$12.34', 16)).toBe(6);
  });

  it('keeps one slot ready while the initial value is empty', () => {
    expect(getRequiredTickerColumnCount('', 16)).toBe(1);
  });

  it('clamps overflowing text to the configured maximum', () => {
    expect(getRequiredTickerColumnCount('$123456', 4)).toBe(4);
  });
});

describe('getTickerFontSizeByLength', () => {
  it('keeps maxFontSize at or below threshold', () => {
    expect(getTickerFontSizeByLength(6, 38, 24, 9)).toBe(38);
    expect(getTickerFontSizeByLength(9, 38, 24, 9)).toBe(38);
  });

  it('steps down above threshold and clamps to minFontSize', () => {
    expect(getTickerFontSizeByLength(10, 38, 24, 9)).toBe(36);
    expect(getTickerFontSizeByLength(12, 38, 24, 9, 3)).toBe(29);
    expect(getTickerFontSizeByLength(25, 38, 24, 9)).toBe(24);
  });

  it('returns minFontSize when step is non-positive', () => {
    expect(getTickerFontSizeByLength(10, 38, 24, 9, 0)).toBe(24);
    expect(getTickerFontSizeByLength(10, 38, 24, 9, -2)).toBe(24);
  });
});

describe('areAnimatedTickerPropsEqual', () => {
  const sharedValue = { value: '$12.34' };
  const sharedStyle = { color: '#111111' };

  it('treats recreated inline fontSizeByLength, style arrays, and containerProps with identical values as equal', () => {
    const prev = {
      value: sharedValue,
      lineHeight: 42,
      style: [sharedStyle, undefined],
      fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 8 },
      containerProps: { testID: 'ticker' },
    };
    const next = {
      value: sharedValue,
      lineHeight: 42,
      style: [sharedStyle, undefined],
      fontSizeByLength: {
        maxFontSize: 38,
        minFontSize: 24,
        threshold: 8,
        step: 2,
      },
      containerProps: { testID: 'ticker' },
    };

    expect(areAnimatedTickerPropsEqual(prev, next)).toBe(true);
  });

  it('detects changes in style references, fontSizeByLength values, or scalar props', () => {
    const base = {
      value: sharedValue,
      lineHeight: 42,
      active: true,
      style: sharedStyle,
      fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 8 },
    };

    expect(
      areAnimatedTickerPropsEqual(base, {
        ...base,
        style: { color: '#222222' },
      }),
    ).toBe(false);
    expect(
      areAnimatedTickerPropsEqual(base, {
        ...base,
        fontSizeByLength: { maxFontSize: 36, minFontSize: 24, threshold: 8 },
      }),
    ).toBe(false);
    expect(
      areAnimatedTickerPropsEqual(base, {
        ...base,
        active: false,
      }),
    ).toBe(false);
  });
});
