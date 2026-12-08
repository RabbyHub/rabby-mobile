import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import AnimatedTickerText from './AnimatedTickerText';

const mockNewSharedValue = jest.fn();

jest.mock('@/components/Typography', () => {
  const ReactModule = require('react');
  const RNText = require('react-native').Text;
  const Plain = (props: Record<string, unknown>) =>
    ReactModule.createElement(RNText, props);
  Plain.displayName = 'MockPlainText';
  const AnimatedTxt = (props: Record<string, unknown>) =>
    ReactModule.createElement(RNText, props);
  AnimatedTxt.displayName = 'MockAnimatedText';
  const AnimateableTxt = (props: Record<string, unknown>) =>
    ReactModule.createElement(RNText, props);
  AnimateableTxt.displayName = 'MockAnimateableText';
  return {
    Text: Plain,
    AnimatedText: AnimatedTxt,
    AnimateableText: AnimateableTxt,
  };
});

const TypographyMock = require('@/components/Typography') as {
  Text: React.ComponentType<Record<string, unknown>>;
  AnimatedText: React.ComponentType<Record<string, unknown>>;
  AnimateableText: React.ComponentType<Record<string, unknown>>;
};
const MockPlainText = TypographyMock.Text;
const MockAnimatedText = TypographyMock.AnimatedText;
const MockAnimateableText = TypographyMock.AnimateableText;

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  return {
    __esModule: true,
    default: { View: require('react-native').View },
    Easing: {
      bezier: jest.fn(() => 'bezier'),
      linear: jest.fn(() => 'linear'),
    },
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    runOnUI: (fn: (...args: unknown[]) => unknown) => fn,
    withTiming: (value: unknown) => value,
    useSharedValue: (value: unknown) => {
      const ref = ReactModule.useRef();
      if (!ref.current) {
        mockNewSharedValue(value);
        ref.current = { value };
      }
      return ref.current;
    },
    useDerivedValue: (derive: () => unknown) => ({
      get value() {
        return derive();
      },
    }),
    useAnimatedStyle: (derive: () => unknown) => derive(),
    useAnimatedProps: (derive: () => unknown) => derive(),
    useAnimatedReaction: (
      prepare: () => unknown,
      react: (value: unknown, prev: unknown) => void,
    ) => {
      const prevRef = ReactModule.useRef({ initialized: false, value: null });
      ReactModule.useEffect(() => {
        const nextValue = prepare();
        const previousValue = prevRef.current.initialized
          ? prevRef.current.value
          : null;
        prevRef.current = { initialized: true, value: nextValue };
        react(nextValue, previousValue);
      });
    },
  };
});

const getColumnViews = (view: ReturnType<typeof render>, lineHeight: number) =>
  view.UNSAFE_getAllByType(View).filter(node => {
    const style = StyleSheet.flatten(node.props.style);
    return style?.height === lineHeight && typeof style.width === 'number';
  });

const getRollingContainers = (view: ReturnType<typeof render>) =>
  view.UNSAFE_getAllByType(View).filter(node => {
    const style = StyleSheet.flatten(node.props.style);
    return Array.isArray(style?.transform);
  });

const getStaticGlyphNodes = (view: ReturnType<typeof render>) =>
  view.UNSAFE_getAllByType(MockAnimateableText).filter(node => {
    const style = StyleSheet.flatten(node.props.style);
    return style?.position === 'absolute';
  });

const getStaticGlyphString = (view: ReturnType<typeof render>) =>
  getStaticGlyphNodes(view)
    .map(node => node.props.animatedProps?.text || '')
    .join('');

// Reanimated is a native boundary. These tests cover JS render/mount contracts,
// lazy strip hydration, and sizing calculations; native frame scheduling still
// requires device validation.
it.each([160, 190])(
  'fits Home ticker glyphs into %s after layout without mounting rolling strips upfront',
  availableWidth => {
    const onLayout = jest.fn();
    const props = {
      value: { value: '₦1,593,285.32' },
      lineHeight: 42,
      maxLength: 24,
      animateWidth: false,
      fitWidth: true,
      fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 9 },
      containerProps: { testID: 'ticker', onLayout },
    };
    const view = render(<AnimatedTickerText {...props} />);
    fireEvent(view.getByTestId('ticker'), 'layout', {
      nativeEvent: { layout: { width: availableWidth, height: 42 } },
    });
    view.rerender(<AnimatedTickerText {...props} value={{ ...props.value }} />);
    expect(onLayout).toHaveBeenCalledTimes(1);

    // Initial render stays lightweight: zero 10-digit rolling strips mounted.
    expect(getRollingContainers(view)).toHaveLength(0);
    expect(view.queryAllByText('0')).toHaveLength(0);

    const staticStyles = getStaticGlyphNodes(view).map(node =>
      StyleSheet.flatten(node.props.style),
    );
    expect(staticStyles.every(style => style.fontSize < 30)).toBe(true);
    expect(getStaticGlyphString(view)).toBe(props.value.value);

    const columns = getColumnViews(view, 42);
    expect(columns).toHaveLength(props.value.value.length);
    const totalWidth = columns.reduce(
      (sum, node) => sum + StyleSheet.flatten(node.props.style).width,
      0,
    );
    expect(totalWidth).toBeLessThanOrEqual(availableWidth + 0.00001);

    // Hidden fallback text suppresses shadow-tree updates when animated columns handle display.
    const fallbackNode = view
      .UNSAFE_getAllByType(MockAnimateableText)
      .find(node => StyleSheet.flatten(node.props.style)?.display === 'none');
    expect(fallbackNode?.props.animatedProps?.text).toBe('');
  },
);

it('hydrates rolling strips lazily only for digit slots that change from one digit to another', () => {
  const sharedValue = { value: '$12.34' };
  const props = {
    value: sharedValue,
    lineHeight: 42,
    maxLength: 16,
    animateWidth: false,
    fitWidth: true,
    fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 9 },
    containerProps: { testID: 'ticker' },
  };
  const view = render(<AnimatedTickerText {...props} />);
  expect(getRollingContainers(view)).toHaveLength(0);
  expect(getStaticGlyphString(view)).toBe('$12.34');

  // Change only the last two digits: '1' and '2' stay unhydrated; '$' and '.' stay unhydrated.
  sharedValue.value = '$12.89';
  view.rerender(<AnimatedTickerText {...props} value={{ value: '$12.89' }} />);
  // Flush JS test tree after useDigitStripHandoff updates SharedValues in useLayoutEffect.
  view.rerender(<AnimatedTickerText {...props} value={{ value: '$12.89' }} />);

  const rolling = getRollingContainers(view);
  expect(rolling).toHaveLength(2);
  expect(view.getAllByText('0')).toHaveLength(2);
  expect(view.UNSAFE_getAllByType(MockAnimatedText)).toHaveLength(20);
  expect(rolling.map(node => StyleSheet.flatten(node.props.style))).toEqual([
    expect.objectContaining({
      opacity: 1,
      transform: [{ translateY: -8 * 42 }],
    }),
    expect.objectContaining({
      opacity: 1,
      transform: [{ translateY: -9 * 42 }],
    }),
  ]);

  // Changing an already-hydrated digit reuses its mounted strip without adding more.
  view.rerender(<AnimatedTickerText {...props} value={{ value: '$12.80' }} />);
  expect(getRollingContainers(view)).toHaveLength(2);
});

it('uses plain Text instead of AnimatedText inside rolling strips when fontSize is fixed', () => {
  const props = {
    value: { value: '$12.34' },
    lineHeight: 22,
    maxLength: 16,
    animateWidth: false,
    fontSizeByLength: { maxFontSize: 18, minFontSize: 18, threshold: 16 },
  };
  const view = render(<AnimatedTickerText {...props} />);
  view.rerender(<AnimatedTickerText {...props} value={{ value: '$12.39' }} />);

  expect(getRollingContainers(view)).toHaveLength(1);
  expect(view.UNSAFE_getAllByType(MockPlainText)).toHaveLength(10);
  expect(view.UNSAFE_queryAllByType(MockAnimatedText)).toHaveLength(0);
  expect(
    StyleSheet.flatten(view.UNSAFE_getAllByType(MockPlainText)[0]?.props.style),
  ).toMatchObject({ fontSize: 18, lineHeight: 22, height: 22 });
});

it('leaves non-opted-in ticker sizing and layout callback unchanged', () => {
  const onLayout = jest.fn();
  const view = render(
    <AnimatedTickerText
      value={{ value: '$12.34' }}
      lineHeight={42}
      containerProps={{ testID: 'ticker', onLayout }}
      fontSizeByLength={{ maxFontSize: 38, minFontSize: 24, threshold: 9 }}
    />,
  );
  expect(view.getByTestId('ticker').props.onLayout).toBe(onLayout);
  expect(
    StyleSheet.flatten(getStaticGlyphNodes(view)[0]?.props.style).fontSize,
  ).toBe(38);
});

it.each([
  ['longer', '$12.34', '₦1,593,285.32'],
  ['shorter', '₦1,593,285.32', '$98.76'],
])(
  'removes and restores animation columns with a %s inactive value and the measured width',
  (_direction, initialValue, inactiveValue) => {
    const availableWidth = 160;
    const lineHeight = 42;
    const onLayout = jest.fn();
    const props = {
      lineHeight,
      maxLength: 24,
      animateWidth: false,
      fitWidth: true,
      fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 9 },
      containerProps: { testID: 'ticker', onLayout },
    };
    const renderTicker = (animate: boolean, value: string) => (
      <AnimatedTickerText {...props} animate={animate} value={{ value }} />
    );
    const view = render(renderTicker(true, initialValue));
    const ticker = view.getByTestId('ticker');

    fireEvent(ticker, 'layout', {
      nativeEvent: { layout: { width: availableWidth, height: lineHeight } },
    });
    view.rerender(renderTicker(true, initialValue));
    expect(getColumnViews(view, lineHeight)).toHaveLength(initialValue.length);
    const initialFontSize = StyleSheet.flatten(
      getStaticGlyphNodes(view)[0]?.props.style,
    ).fontSize;

    view.rerender(renderTicker(false, initialValue));
    expect(getColumnViews(view, lineHeight)).toHaveLength(0);
    expect(view.queryAllByText('0')).toHaveLength(0);
    expect(view.UNSAFE_getAllByType(MockAnimateableText)).toHaveLength(1);
    expect(
      StyleSheet.flatten(
        view.UNSAFE_getByType(MockAnimateableText).props.style,
      ),
    ).toMatchObject({ display: 'flex', fontSize: initialFontSize });

    view.rerender(renderTicker(false, inactiveValue));
    expect(getColumnViews(view, lineHeight)).toHaveLength(0);
    expect(
      view.UNSAFE_getByType(MockAnimateableText).props.animatedProps.text,
    ).toBe(inactiveValue);
    const inactiveStyle = StyleSheet.flatten(
      view.UNSAFE_getByType(MockAnimateableText).props.style,
    );
    expect(inactiveStyle.display).toBe('flex');
    if (_direction === 'longer') {
      expect(inactiveStyle.fontSize).toBeLessThan(30);
    } else {
      expect(inactiveStyle.fontSize).toBe(38);
    }

    view.rerender(renderTicker(true, inactiveValue));
    const columns = getColumnViews(view, lineHeight);
    const expectedColumnCount = Math.max(
      initialValue.length,
      inactiveValue.length,
    );
    expect(columns).toHaveLength(expectedColumnCount);
    expect(
      getStaticGlyphNodes(view).every(
        node =>
          StyleSheet.flatten(node.props.style).fontSize ===
          inactiveStyle.fontSize,
      ),
    ).toBe(true);
    const columnStyles = columns.map(node =>
      StyleSheet.flatten(node.props.style),
    );
    expect(columnStyles.filter(style => style.width > 0)).toHaveLength(
      inactiveValue.length,
    );
    expect(
      columnStyles.reduce((total, style) => total + style.width, 0),
    ).toBeLessThanOrEqual(availableWidth + 0.00001);
    expect(
      columnStyles
        .slice(inactiveValue.length)
        .every(style => style.opacity === 0),
    ).toBe(true);
    expect(getStaticGlyphString(view)).toBe(inactiveValue);
    expect(view.getByTestId('ticker')).toBe(ticker);
    expect(onLayout).toHaveBeenCalledTimes(1);
  },
);

it.each([undefined, false])(
  'preserves the legacy inactive text style when fitWidth=%s',
  fitWidth => {
    const onLayout = jest.fn();
    const value = '₦1,593,285.32';
    const view = render(
      <AnimatedTickerText
        value={{ value }}
        animate={false}
        fitWidth={fitWidth}
        lineHeight={42}
        style={{ fontSize: 36 }}
        fontSizeByLength={{ maxFontSize: 38, minFontSize: 24, threshold: 9 }}
        containerProps={{ testID: 'ticker', onLayout }}
      />,
    );
    const text = view.UNSAFE_getByType(MockAnimateableText);
    expect(StyleSheet.flatten(text.props.style)).toEqual({
      fontSize: 36,
      lineHeight: 42,
      height: 42,
    });
    expect(text.props.animatedProps.text).toBe(value);
    expect(view.getByTestId('ticker').props.onLayout).toBe(onLayout);
  },
);

it.each([
  ['$1,149.05', '₦1,593,285.32'],
  ['₦1,593,285.32', '$98.76'],
  ['****', '$1,149.05'],
  ['$1,149.05', '****'],
])(
  'preserves column geometry while paused, releases hydrated strips, and avoids eager rebuild from %s to %s',
  (initialValue, inactiveValue) => {
    const props = {
      lineHeight: 42,
      maxLength: 24,
      animateWidth: false,
      fitWidth: true,
      style: { fontFamily: 'SF Pro Rounded', fontWeight: '700' as const },
      fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 9 },
      containerProps: { testID: 'ticker' },
    };
    const renderTicker = (active: boolean, value: string) => (
      <AnimatedTickerText {...props} active={active} value={{ value }} />
    );
    const view = render(renderTicker(true, initialValue));
    const ticker = view.getByTestId('ticker');
    const geometry = () =>
      getColumnViews(view, 42).map(node => {
        const style = StyleSheet.flatten(node.props.style);
        return {
          width: style.width,
          height: style.height,
          opacity: style.opacity,
        };
      });

    fireEvent(ticker, 'layout', {
      nativeEvent: { layout: { width: 190, height: 42 } },
    });
    view.rerender(renderTicker(true, initialValue));
    const initialGeometry = geometry();
    const initialFontSize = StyleSheet.flatten(
      getStaticGlyphNodes(view)[0]?.props.style,
    ).fontSize;

    // Trigger at least one rolling strip if initialValue contains digits before pausing.
    const bumpedValue = initialValue.replace(/\d/, d =>
      d === '9' ? '0' : String(Number(d) + 1),
    );
    view.rerender(renderTicker(true, bumpedValue));
    if (bumpedValue !== initialValue) {
      expect(getRollingContainers(view).length).toBeGreaterThan(0);
    }

    // Pausing releases all rolling strips while keeping column geometry intact.
    view.rerender(renderTicker(false, initialValue));
    expect(geometry()).toEqual(initialGeometry);
    expect(getRollingContainers(view)).toHaveLength(0);
    expect(view.queryAllByText('0')).toHaveLength(0);
    expect(getStaticGlyphNodes(view)).toHaveLength(initialValue.length);
    expect(getStaticGlyphString(view)).toBe(initialValue);
    getStaticGlyphNodes(view).forEach(node => {
      expect(StyleSheet.flatten(node.props.style)).toMatchObject({
        ...props.style,
        fontSize: initialFontSize,
        lineHeight: 42,
        height: 42,
        textAlign: 'center',
      });
    });

    view.rerender(renderTicker(false, inactiveValue));
    view.rerender(renderTicker(false, inactiveValue));
    expect(getRollingContainers(view)).toHaveLength(0);
    expect(getStaticGlyphString(view)).toBe(inactiveValue);
    const pausedGeometry = geometry();
    expect(pausedGeometry.filter(column => column.width > 0)).toHaveLength(
      inactiveValue.length,
    );
    expect(
      pausedGeometry.reduce((sum, column) => sum + column.width, 0),
    ).toBeLessThanOrEqual(190.00001);

    mockNewSharedValue.mockClear();
    view.rerender(renderTicker(true, inactiveValue));
    // Resuming stays lazy without rebuilding rolling strips or allocating new SharedValues.
    expect(getRollingContainers(view)).toHaveLength(0);
    expect(mockNewSharedValue).not.toHaveBeenCalled();
    expect(geometry()).toEqual(pausedGeometry);
    expect(getStaticGlyphString(view)).toBe(inactiveValue);
    expect(view.getByTestId('ticker')).toBe(ticker);
  },
);

it('automatically pauses and releases rolling strips when the screen loses navigation focus', () => {
  const listeners: Record<string, Array<() => void>> = {};
  let focused = true;
  const navigation = {
    isFocused: () => focused,
    addListener: (event: string, listener: () => void) => {
      const eventListeners = (listeners[event] = listeners[event] || []);
      eventListeners.push(listener);
      return () => {
        listeners[event] = eventListeners.filter(item => item !== listener);
      };
    },
  };
  const props = {
    lineHeight: 42,
    maxLength: 16,
    animateWidth: false,
    fontSizeByLength: { maxFontSize: 20, minFontSize: 20, threshold: 10 },
  };
  const tree = (val: string) => (
    <NavigationContext.Provider value={navigation as never}>
      <AnimatedTickerText {...props} value={{ value: val }} />
    </NavigationContext.Provider>
  );

  const view = render(tree('$12.34'));
  view.rerender(tree('$12.39'));
  expect(getRollingContainers(view)).toHaveLength(1);

  act(() => {
    focused = false;
    listeners.blur?.forEach(cb => cb());
  });
  expect(getRollingContainers(view)).toHaveLength(0);

  // Changes while blurred do not mount rolling strips.
  view.rerender(tree('$12.88'));
  expect(getRollingContainers(view)).toHaveLength(0);

  act(() => {
    focused = true;
    listeners.focus?.forEach(cb => cb());
  });
  expect(getRollingContainers(view)).toHaveLength(0);

  // First digit change after refocus hydrates only that slot.
  view.rerender(tree('$12.89'));
  expect(getRollingContainers(view)).toHaveLength(1);
});

it.each(['د.إ12.34', '$123456789'])(
  'keeps the whole-text fallback for %s while activity changes',
  value => {
    const props = {
      value: { value },
      maxLength: 8,
      lineHeight: 42,
      fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 9 },
    };
    const view = render(<AnimatedTickerText {...props} active />);
    for (const active of [false, true]) {
      view.rerender(<AnimatedTickerText {...props} active={active} />);
      const fallback = view
        .UNSAFE_getAllByType(MockAnimateableText)
        .filter(node => node.props.animatedProps?.text === value);
      expect(fallback).toHaveLength(1);
      expect(StyleSheet.flatten(fallback[0]?.props.style).display).toBe('flex');
      const columnStyles = getColumnViews(view, 42).map(node =>
        StyleSheet.flatten(node.props.style),
      );
      expect(columnStyles.length).toBeGreaterThan(0);
      expect(
        columnStyles.every(style => style.width === 0 && style.opacity === 0),
      ).toBe(true);
    }
  },
);

it('retains explicitly non-animated text semantics when inactive', () => {
  const value = '$1,149.05';
  const view = render(
    <AnimatedTickerText
      value={{ value }}
      animate={false}
      active={false}
      lineHeight={42}
    />,
  );
  expect(view.UNSAFE_getAllByType(MockAnimateableText)).toHaveLength(1);
  expect(
    view.UNSAFE_getByType(MockAnimateableText).props.animatedProps.text,
  ).toBe(value);
  expect(view.queryAllByText('0')).toHaveLength(0);
});

it('skips rerendering when inline fontSizeByLength or containerProps have equal values', () => {
  const onLayout = jest.fn();
  const sharedValue = { value: '$12.34' };
  const sharedStyle = { color: '#000000' };
  const view = render(
    <AnimatedTickerText
      value={sharedValue}
      lineHeight={42}
      style={sharedStyle}
      fontSizeByLength={{ maxFontSize: 38, minFontSize: 24, threshold: 8 }}
      containerProps={{ testID: 'ticker', onLayout }}
    />,
  );
  const initialCallCount = mockNewSharedValue.mock.calls.length;

  view.rerender(
    <AnimatedTickerText
      value={sharedValue}
      lineHeight={42}
      style={sharedStyle}
      fontSizeByLength={{ maxFontSize: 38, minFontSize: 24, threshold: 8 }}
      containerProps={{ testID: 'ticker', onLayout }}
    />,
  );

  // Value didn't change and memo comparator skipped re-evaluating hooks.
  expect(mockNewSharedValue).toHaveBeenCalledTimes(initialCallCount);
});
