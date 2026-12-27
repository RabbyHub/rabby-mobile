import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform, StyleSheet, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import AnimatedTickerText from './AnimatedTickerText';

const mockNewSharedValue = jest.fn();
const mockWithTiming = jest.fn((value: unknown) => value);
const mockCancelAnimation = jest.fn();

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
    cancelAnimation: (sharedValue: unknown) => mockCancelAnimation(sharedValue),
    withTiming: (value: unknown) => mockWithTiming(value),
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

// These tests cover mounting and sizing with a synchronous Reanimated mock.
// Native frame timing requires device validation.
it.each([160, 190])(
  'fits Home ticker glyphs into %s after layout',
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

    const staticStyles = getStaticGlyphNodes(view).map(node =>
      StyleSheet.flatten(node.props.style),
    );
    expect(staticStyles.every(style => style.fontSize < 30)).toBe(true);
    expect(getStaticGlyphString(view)).toBe('₦,,.');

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

it('mounts rolling strips before the first digit change and animates only changed digits', () => {
  const props = {
    lineHeight: 42,
    maxLength: 16,
    animateWidth: false,
    fitWidth: true,
    fontSizeByLength: { maxFontSize: 38, minFontSize: 24, threshold: 9 },
  };
  const view = render(
    <AnimatedTickerText {...props} value={{ value: '$12.34' }} />,
  );
  expect(getRollingContainers(view)).toHaveLength(6);
  expect(view.UNSAFE_getAllByType(MockAnimatedText)).toHaveLength(60);

  mockWithTiming.mockClear();
  view.rerender(<AnimatedTickerText {...props} value={{ value: '$12.89' }} />);

  expect(getRollingContainers(view)).toHaveLength(6);
  expect(mockWithTiming.mock.calls.map(([position]) => position)).toEqual([
    -8 * 42,
    -9 * 42,
  ]);
});

it('allocates Android rolling strips on first numeric use and preserves them across separator moves', () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    const ticker = (text: string, interactive = false) => (
      <AnimatedTickerText
        digitTemplate={interactive ? undefined : text}
        lineHeight={28}
        maxLength={18}
        animateWidth={false}
        fontSizeByLength={{ maxFontSize: 24, minFontSize: 18, threshold: 11 }}
        value={{ value: text }}
      />
    );
    const screen = render(ticker('$0.56'));
    expect(getStaticGlyphString(screen)).toBe('$.');
    expect(screen.UNSAFE_getAllByType(MockAnimatedText)).toHaveLength(30);
    mockWithTiming.mockClear();
    screen.rerender(ticker('$01.6'));
    expect(getStaticGlyphString(screen)).toBe('$.');
    expect(screen.UNSAFE_getAllByType(MockAnimatedText)).toHaveLength(40);
    expect(mockWithTiming).not.toHaveBeenCalled();
    screen.rerender(ticker('$02.6'));
    expect(mockWithTiming.mock.calls.map(([target]) => target)).toEqual([
      -2 * 28,
    ]);
    screen.rerender(ticker('$0.56'));
    expect(getStaticGlyphString(screen)).toBe('$.');
    expect(getRollingContainers(screen)).toHaveLength(4);
    screen.rerender(ticker('*****'));
    expect(getStaticGlyphString(screen)).toBe('*****');
    for (const strip of getRollingContainers(screen)) {
      expect(StyleSheet.flatten(strip.props.style).opacity).toBe(0);
    }
    // Interactive charts can change every slot without a React render.
    screen.rerender(ticker('$0.56', true));
    expect(getRollingContainers(screen)).toHaveLength(5);
  } finally {
    os.restore();
  }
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
  expect(getRollingContainers(view)).toHaveLength(6);
  expect(view.UNSAFE_getAllByType(MockPlainText)).toHaveLength(60);
  expect(view.UNSAFE_queryAllByType(MockAnimatedText)).toHaveLength(0);
  expect(
    StyleSheet.flatten(view.UNSAFE_getAllByType(MockPlainText)[0]?.props.style),
  ).toMatchObject({ fontSize: 18, lineHeight: 22, height: 22 });
});

it.each([false, true])(
  'reuses paused digit views without rolling hidden balances (fitWidth %s)',
  fitWidth => {
    const ticker = (active: boolean, value: string, retain = true) => (
      <AnimatedTickerText
        active={active}
        retainDigitsOnPause={retain}
        value={{ value }}
        lineHeight={22}
        animateWidth={false}
        fitWidth={fitWidth}
        fontSizeByLength={{ maxFontSize: 18, minFontSize: 18, threshold: 16 }}
      />
    );
    const view = render(ticker(false, '$1.23'));
    expect(getRollingContainers(view)).toHaveLength(0);
    view.rerender(ticker(true, '$1.23'));
    const strips = getRollingContainers(view);
    expect(strips).toHaveLength(5);
    mockWithTiming.mockClear();

    view.rerender(ticker(false, '$1.23'));
    view.rerender(ticker(false, '****'));
    expect(getStaticGlyphString(view)).toBe('****');
    getRollingContainers(view).forEach((strip, index) => {
      expect(strip).toBe(strips[index]);
      expect(StyleSheet.flatten(strip.props.style).opacity).toBe(0);
      expect(strip.props.importantForAccessibility).toBe('no-hide-descendants');
    });
    view.rerender(ticker(false, '$8.32'));
    // Digits remain in their original strips, with punctuation in the
    // static layer. Re-read the styles after the reaction has aligned them.
    view.rerender(ticker(false, '$8.32'));
    expect(getStaticGlyphString(view)).toBe('$.');
    expect(
      getRollingContainers(view)
        .map(node => StyleSheet.flatten(node.props.style))
        .filter(style => style.opacity === 1)
        .map(style => style.transform[0].translateY),
    ).toEqual([-8 * 22, -3 * 22, -2 * 22]);
    view.rerender(ticker(true, '$8.32'));
    expect(getStaticGlyphString(view)).toBe('$.');
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(getRollingContainers(view)).toEqual(strips);
    view.rerender(ticker(true, '$8.33'));
    expect(mockWithTiming.mock.calls).toEqual([[-3 * 22]]);
    view.rerender(ticker(false, '$8.33', false));
    expect(getRollingContainers(view)).toHaveLength(0);
  },
);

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
    const initialFallbackNode = view
      .UNSAFE_getAllByType(MockAnimateableText)
      .find(
        node => StyleSheet.flatten(node.props.style)?.position !== 'absolute',
      );

    view.rerender(renderTicker(false, initialValue));
    expect(getColumnViews(view, lineHeight)).toHaveLength(0);
    expect(view.queryAllByText('0')).toHaveLength(0);
    expect(view.UNSAFE_getAllByType(MockAnimateableText)).toHaveLength(1);
    const plainFallbackNode = view.UNSAFE_getByType(MockAnimateableText);
    expect(plainFallbackNode).not.toBe(initialFallbackNode);
    expect(plainFallbackNode.props.text).toBe(initialValue);
    expect(StyleSheet.flatten(plainFallbackNode.props.style)).toMatchObject({
      display: 'flex',
      fontSize: initialFontSize,
    });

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
    expect(getStaticGlyphString(view)).toBe(inactiveValue.replace(/\d/g, ''));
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
  'preserves column geometry while paused and restores rolling strips from %s to %s',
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
    const initialColumns = getColumnViews(view, 42);
    const initialStaticGlyphNodes = getStaticGlyphNodes(view);
    const initialGeometry = geometry();
    const initialFontSize = StyleSheet.flatten(
      initialStaticGlyphNodes[0]?.props.style,
    ).fontSize;

    // Pausing releases all rolling strips and remounts static glyph nodes in the
    // same commit while keeping the outer column container mounted.
    view.rerender(renderTicker(false, initialValue));
    expect(getColumnViews(view, 42)).toEqual(initialColumns);
    expect(geometry()).toEqual(initialGeometry);
    expect(getRollingContainers(view)).toHaveLength(0);
    expect(view.queryAllByText('0')).toHaveLength(0);
    const pausedStaticGlyphNodes = getStaticGlyphNodes(view);
    expect(pausedStaticGlyphNodes).toHaveLength(initialValue.length);
    pausedStaticGlyphNodes.forEach((node, index) => {
      expect(node).not.toBe(initialStaticGlyphNodes[index]);
    });
    expect(getStaticGlyphString(view)).toBe(initialValue);
    pausedStaticGlyphNodes.forEach(node => {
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
    expect(getRollingContainers(view)).toHaveLength(pausedGeometry.length);
    // Resuming only allocates one aligned digitPosition SharedValue per active column.
    expect(mockNewSharedValue).toHaveBeenCalledTimes(pausedGeometry.length);
    const rollingStyles = getRollingContainers(view).map(node =>
      StyleSheet.flatten(node.props.style),
    );
    rollingStyles.forEach((style, index) => {
      const char = inactiveValue.charAt(index);
      const isDigit = /^\d$/.test(char);
      expect(style.opacity).toBe(isDigit ? 1 : 0);
      if (isDigit) {
        expect(style.transform).toEqual([{ translateY: -Number(char) * 42 }]);
      }
    });
    expect(geometry()).toEqual(pausedGeometry);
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
  const activeColumns = getColumnViews(view, 42);
  const activeGlyphNodes = getStaticGlyphNodes(view);
  expect(getRollingContainers(view)).toHaveLength(6);

  act(() => {
    focused = false;
    listeners.blur?.forEach(cb => cb());
  });
  expect(getColumnViews(view, 42)).toEqual(activeColumns);
  expect(getRollingContainers(view)).toHaveLength(0);
  expect(getStaticGlyphString(view)).toBe('$12.34');
  getStaticGlyphNodes(view).forEach((node, index) => {
    expect(node).not.toBe(activeGlyphNodes[index]);
  });

  // Changes while blurred do not mount rolling strips.
  view.rerender(tree('$12.88'));
  expect(getRollingContainers(view)).toHaveLength(0);

  mockWithTiming.mockClear();
  act(() => {
    focused = true;
    listeners.focus?.forEach(cb => cb());
  });
  expect(getRollingContainers(view)).toHaveLength(6);

  view.rerender(tree('$12.89'));
  expect(getRollingContainers(view)).toHaveLength(6);
  expect(mockWithTiming.mock.calls.map(([position]) => position)).toEqual([
    -9 * 42,
  ]);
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

it('keeps AnimateableText text prop fresh on theme/style rerender in both active and paused states', () => {
  const sharedValue = { value: '$1,234' };
  const props = {
    value: sharedValue,
    lineHeight: 42,
    maxLength: 8,
    animateWidth: false,
    fontSizeByLength: { maxFontSize: 20, minFontSize: 20, threshold: 10 },
  };
  const view = render(
    <AnimatedTickerText {...props} active style={{ color: '#000000' }} />,
  );

  // Value mutates in place (SharedValue style) so slot 2 changes from ',' to '2' while slot 3 changes from '2' to ','.
  sharedValue.value = '$12,34';
  view.rerender(
    <AnimatedTickerText {...props} active style={{ color: '#FFFFFF' }} />,
  );
  expect(getStaticGlyphNodes(view).map(node => node.props.text)).toEqual([
    '$',
    '',
    '',
    ',',
    '',
    '',
  ]);
  expect(
    view
      .UNSAFE_getAllByType(MockAnimateableText)
      .find(
        node => StyleSheet.flatten(node.props.style)?.position !== 'absolute',
      )?.props.text,
  ).toBe('');

  // While paused (e.g. Overview header active=false), value updates then theme changes.
  view.rerender(
    <AnimatedTickerText
      {...props}
      active={false}
      style={{ color: '#FFFFFF' }}
    />,
  );
  sharedValue.value = '$56,78';
  view.rerender(
    <AnimatedTickerText
      {...props}
      active={false}
      style={{ color: '#111111' }}
    />,
  );
  expect(getStaticGlyphNodes(view).map(node => node.props.text)).toEqual([
    '$',
    '5',
    '6',
    ',',
    '7',
    '8',
  ]);

  // Fallback mode (RTL) also updates direct text prop on style rerender.
  sharedValue.value = 'د.إ99.00';
  view.rerender(
    <AnimatedTickerText
      {...props}
      active={false}
      style={{ color: '#222222' }}
    />,
  );
  const fallbackNode = view
    .UNSAFE_getAllByType(MockAnimateableText)
    .find(
      node => StyleSheet.flatten(node.props.style)?.position !== 'absolute',
    );
  expect(fallbackNode?.props.text).toBe('د.إ99.00');
});

it('pauses and cancels ColumnWidthAnimator when active becomes false and resumes without stale width animation', () => {
  const initialValue = { value: '$12.34' };
  const props = {
    lineHeight: 42,
    maxLength: 8,
    animateWidth: true,
    fontSizeByLength: { maxFontSize: 20, minFontSize: 20, threshold: 10 },
  };

  mockWithTiming.mockClear();
  mockCancelAnimation.mockClear();
  const view = render(
    <AnimatedTickerText {...props} value={initialValue} active />,
  );
  expect(mockWithTiming).not.toHaveBeenCalled();

  // Pause clears ColumnWidthAnimator cleanly and cancels in-flight width animations.
  view.rerender(
    <AnimatedTickerText {...props} value={initialValue} active={false} />,
  );
  expect(mockCancelAnimation).toHaveBeenCalledTimes(6);

  // Price updates while paused must not trigger width withTiming.
  mockWithTiming.mockClear();
  const pausedUpdatedValue = { value: 'W12.34' };
  view.rerender(
    <AnimatedTickerText {...props} value={pausedUpdatedValue} active={false} />,
  );
  expect(mockWithTiming).not.toHaveBeenCalled();
  expect(
    StyleSheet.flatten(getColumnViews(view, 42)[0]?.props.style).width,
  ).toBeCloseTo(20 * 0.94);

  // Resuming aligns columnWidth synchronously without bogus width withTiming on resume.
  mockWithTiming.mockClear();
  view.rerender(
    <AnimatedTickerText {...props} value={pausedUpdatedValue} active />,
  );
  expect(mockWithTiming).not.toHaveBeenCalled();
  expect(
    StyleSheet.flatten(getColumnViews(view, 42)[0]?.props.style).width,
  ).toBeCloseTo(20 * 0.94);
});

it('does not attach navigation focus listeners when trackScreenFocus is false', () => {
  const addListener = jest.fn(() => jest.fn());
  const navigation = {
    isFocused: () => true,
    addListener,
  };
  render(
    <NavigationContext.Provider value={navigation as never}>
      <AnimatedTickerText
        value={{ value: '$12.34' }}
        lineHeight={42}
        trackScreenFocus={false}
      />
    </NavigationContext.Provider>,
  );
  expect(addListener).not.toHaveBeenCalled();
});
