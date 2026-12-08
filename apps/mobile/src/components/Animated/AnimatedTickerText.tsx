import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleProp,
  StyleSheet,
  TextProps,
  TextStyle,
  View,
  ViewProps,
  ViewStyle,
} from 'react-native';
import Animated, {
  SharedValue,
  Easing,
  runOnJS,
  runOnUI,
  useAnimatedProps,
  useDerivedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AnimateableText, AnimatedText, Text } from '@/components/Typography';
import {
  areAnimatedTickerPropsEqual,
  type FontSizeByLengthOptions,
  getFittedTickerFontSize,
  getRequiredTickerColumnCount,
  getTickerFontSizeByLength,
} from './AnimatedTickerText.utils';
import { useOptionalScreenFocused } from './useOptionalScreenFocused';

type AnimatedStringValue = {
  value: string;
};

type AnimatedTickerTextProps = {
  value: AnimatedStringValue;
  maxLength?: number;
  duration?: number;
  animate?: boolean;
  /** Pause rolling digits without changing the animated ticker's glyph layout. */
  active?: boolean;
  lineHeight: number;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  textProps?: TextProps;
  containerProps?: ViewProps;
  fontSizeByLength?: FontSizeByLengthOptions;
  animateWidth?: boolean;
  /** Fit animated columns into their measured row without changing the value. */
  fitWidth?: boolean;
};

type GlyphTextProps = {
  value: AnimatedStringValue;
  slotIndex: number;
  maxLength: number;
  active: boolean;
  isRollingVisible: SharedValue<boolean>;
  pendingFromDigit: SharedValue<number>;
  fontSizeValue: SharedValue<number>;
  staticFontSizeStyle?: TextStyle;
  lineHeightStyle: TextStyle;
  style?: StyleProp<TextStyle>;
  textProps?: TextProps;
};

type DigitRollingHandoffProps = {
  value: AnimatedStringValue;
  slotIndex: number;
  maxLength: number;
  lineHeight: number;
  durationSv: SharedValue<number>;
  digitPosition: SharedValue<number>;
  isRollingVisible: SharedValue<boolean>;
  stripMounted: SharedValue<boolean>;
  pendingFromDigit: SharedValue<number>;
};

type DigitRollingStripBaseProps = DigitRollingHandoffProps & {
  lineHeightStyle: TextStyle;
  style?: StyleProp<TextStyle>;
  textProps?: TextProps;
};

type DigitRollingTriggerProps = DigitRollingHandoffProps & {
  onHydrateRolling: () => void;
};

type ColumnWidthAnimatorProps = {
  columnWidth: SharedValue<number>;
  value: AnimatedStringValue;
  isFallbackMode: SharedValue<boolean>;
  fontSizeValue: SharedValue<number>;
  boldTextEnabled: SharedValue<boolean>;
  slotIndex: number;
  maxLength: number;
  durationSv: SharedValue<number>;
};

type TickerColumnProps = {
  value: AnimatedStringValue;
  isFallbackMode: SharedValue<boolean>;
  fontSizeValue: SharedValue<number>;
  boldTextEnabled: SharedValue<boolean>;
  hasDynamicFontSize: boolean;
  staticFontSizeStyle?: TextStyle;
  slotIndex: number;
  maxLength: number;
  durationSv: SharedValue<number>;
  lineHeight: number;
  lineHeightStyle: TextStyle;
  style?: StyleProp<TextStyle>;
  textProps?: TextProps;
  animateWidth: boolean;
  active: boolean;
};

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const TICKER_ROLL_EASING = Easing.bezier(0.42, 0, 0.58, 1);

let cachedIosBoldText = false;
let hasResolvedIosBoldText = Platform.OS !== 'ios';
let iosBoldTextPromise: Promise<boolean> | null = null;

const readIosBoldTextOnce = () => {
  if (!iosBoldTextPromise) {
    iosBoldTextPromise = AccessibilityInfo.isBoldTextEnabled()
      .then(enabled => {
        cachedIosBoldText = enabled;
        hasResolvedIosBoldText = true;
        return enabled;
      })
      .catch(() => {
        hasResolvedIosBoldText = true;
        return false;
      });
  }
  return iosBoldTextPromise;
};

const getSlotChar = (text: string, slotIndex: number, maxLength: number) => {
  'worklet';

  const safeText = text || '';
  if (slotIndex >= maxLength || slotIndex >= safeText.length) {
    return '';
  }

  return safeText.charAt(slotIndex);
};

// 目前影响只印度货币，兜底到不走滚动数字动画，fallback 到 animateText
const hasRtlText = (text: string) => {
  'worklet';

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);

    if (
      (code >= 0x0590 && code <= 0x08ff) ||
      (code >= 0xfb1d && code <= 0xfdff) ||
      (code >= 0xfe70 && code <= 0xfeff)
    ) {
      return true;
    }
  }

  return false;
};

const getDigitIndex = (char: string) => {
  'worklet';

  if (char.length !== 1) {
    return -1;
  }

  const code = char.charCodeAt(0);
  if (code >= 48 && code <= 57) {
    return code - 48;
  }

  return -1;
};

const getCharWidthUnit = (char: string, boldText: boolean) => {
  'worklet';

  switch (char) {
    case '':
      return 0;
    case '0':
    case '1':
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
    case '7':
    case '8':
    case '9':
      return boldText ? 0.66 : 0.61;
    case ' ':
      return 0.24;
    case ',':
    case '.':
      return 0.3;
    case '-':
      return 0.5;
    case '*':
      return 0.46;
    case '<':
    case '+':
      return 0.64;
    case '$':
    case '€':
    case '£':
    case '¥':
    case '₹':
    case '₽':
    case '₺':
    case '฿':
    case '₫':
    case 'K':
    case 'B':
    case 'T':
      return boldText ? 0.68 : 0.64;
    case '₩':
    case 'W':
    case 'M':
    case 'm':
      return 0.94;
    case 'I':
    case 'l':
    case 'i':
      return 0.34;
    case 'w':
      return 0.82;
    case '₀':
    case '₁':
    case '₂':
    case '₃':
    case '₄':
    case '₅':
    case '₆':
    case '₇':
    case '₈':
    case '₉':
      return 0.42;
    default:
      return boldText ? 0.73 : 0.72;
  }
};

const getColumnWidth = (
  text: string,
  isFallback: boolean,
  fontSize: number,
  boldText: boolean,
  slotIndex: number,
  maxLength: number,
) => {
  'worklet';

  if (isFallback) {
    return 0;
  }

  const char = getSlotChar(text, slotIndex, maxLength);
  if (!char) {
    return 0;
  }

  return (fontSize > 0 ? fontSize : 38) * getCharWidthUnit(char, boldText);
};

const useStaticGlyphTextProps = ({
  value,
  slotIndex,
  maxLength,
  active,
  isRollingVisible,
  pendingFromDigit,
}: Pick<
  GlyphTextProps,
  | 'value'
  | 'slotIndex'
  | 'maxLength'
  | 'active'
  | 'isRollingVisible'
  | 'pendingFromDigit'
>) =>
  useAnimatedProps(() => {
    if (active) {
      const pendingDigit = pendingFromDigit.value;
      if (pendingDigit >= 0) {
        return {
          text: DIGITS[pendingDigit],
        };
      }
      if (isRollingVisible.value) {
        return {
          text: '',
        };
      }
    }
    return {
      text: getSlotChar(value.value || '', slotIndex, maxLength),
    };
  }, [active, isRollingVisible, maxLength, pendingFromDigit, slotIndex, value]);

const StaticGlyphText = memo(
  ({
    value,
    slotIndex,
    maxLength,
    active,
    isRollingVisible,
    pendingFromDigit,
    staticFontSizeStyle,
    lineHeightStyle,
    style,
    textProps,
  }: Omit<GlyphTextProps, 'fontSizeValue'>) => {
    const staticOpacityStyle = useAnimatedStyle(() => {
      return {
        opacity: !active || !isRollingVisible.value ? 1 : 0,
      };
    }, [active, isRollingVisible]);

    const staticTextProps = useStaticGlyphTextProps({
      value,
      slotIndex,
      maxLength,
      active,
      isRollingVisible,
      pendingFromDigit,
    });

    return (
      <AnimateableText
        {...textProps}
        style={[
          style,
          staticFontSizeStyle,
          styles.staticText,
          lineHeightStyle,
          staticOpacityStyle,
        ]}
        animatedProps={staticTextProps}
      />
    );
  },
);

const DynamicGlyphText = memo(
  ({
    value,
    slotIndex,
    maxLength,
    active,
    isRollingVisible,
    pendingFromDigit,
    fontSizeValue,
    lineHeightStyle,
    style,
    textProps,
  }: Omit<GlyphTextProps, 'staticFontSizeStyle'>) => {
    const staticGlyphStyle = useAnimatedStyle(() => {
      const fontSize = fontSizeValue.value;
      const opacity = !active || !isRollingVisible.value ? 1 : 0;
      return fontSize > 0 ? { fontSize, opacity } : { opacity };
    }, [active, fontSizeValue, isRollingVisible]);

    const staticTextProps = useStaticGlyphTextProps({
      value,
      slotIndex,
      maxLength,
      active,
      isRollingVisible,
      pendingFromDigit,
    });

    return (
      <AnimateableText
        {...textProps}
        style={[style, styles.staticText, lineHeightStyle, staticGlyphStyle]}
        animatedProps={staticTextProps}
      />
    );
  },
);

const useDigitStripHandoff = ({
  value,
  slotIndex,
  maxLength,
  lineHeight,
  durationSv,
  digitPosition,
  isRollingVisible,
  stripMounted,
  pendingFromDigit,
}: DigitRollingHandoffProps) => {
  useLayoutEffect(() => {
    runOnUI(() => {
      'worklet';
      const latestDigit = getDigitIndex(
        getSlotChar(value.value || '', slotIndex, maxLength),
      );
      const startDigit = pendingFromDigit.value;
      pendingFromDigit.value = -1;
      stripMounted.value = true;

      if (latestDigit < 0) {
        isRollingVisible.value = false;
        return;
      }

      isRollingVisible.value = true;
      if (startDigit >= 0 && startDigit !== latestDigit) {
        digitPosition.value = -startDigit * lineHeight;
        digitPosition.value = withTiming(-latestDigit * lineHeight, {
          duration: durationSv.value,
          easing: TICKER_ROLL_EASING,
        });
      } else {
        digitPosition.value = -latestDigit * lineHeight;
      }
    })();

    return () => {
      runOnUI(() => {
        'worklet';
        stripMounted.value = false;
        isRollingVisible.value = false;
        pendingFromDigit.value = -1;
      })();
    };
  }, [
    digitPosition,
    durationSv,
    isRollingVisible,
    lineHeight,
    maxLength,
    pendingFromDigit,
    slotIndex,
    stripMounted,
    value,
  ]);

  return useAnimatedStyle(() => {
    return {
      transform: [{ translateY: digitPosition.value }],
      opacity: isRollingVisible.value ? 1 : 0,
    };
  }, [digitPosition, isRollingVisible]);
};

const StaticDigitRollingStrip = memo(
  ({
    lineHeightStyle,
    style,
    textProps,
    staticFontSizeStyle,
    ...handoffProps
  }: DigitRollingStripBaseProps & { staticFontSizeStyle?: TextStyle }) => {
    const rollingStyle = useDigitStripHandoff(handoffProps);

    return (
      <Animated.View style={[styles.rollingColumn, rollingStyle]}>
        {DIGITS.map(digit => (
          <Text
            key={digit}
            {...textProps}
            style={[
              style,
              staticFontSizeStyle,
              styles.rollingText,
              lineHeightStyle,
            ]}>
            {digit}
          </Text>
        ))}
      </Animated.View>
    );
  },
);

const DynamicDigitRollingStrip = memo(
  ({
    lineHeightStyle,
    style,
    textProps,
    fontSizeValue,
    ...handoffProps
  }: DigitRollingStripBaseProps & { fontSizeValue: SharedValue<number> }) => {
    const rollingStyle = useDigitStripHandoff(handoffProps);

    // Must live inside the lazily-mounted strip so initial.value reads the
    // current fontSizeValue when this strip mounts after initial render.
    const stripTextSizeStyle = useAnimatedStyle(() => {
      const fontSize = fontSizeValue.value;
      return fontSize > 0 ? { fontSize } : {};
    }, [fontSizeValue]);

    return (
      <Animated.View style={[styles.rollingColumn, rollingStyle]}>
        {DIGITS.map(digit => (
          <AnimatedText
            key={digit}
            {...textProps}
            style={[
              style,
              stripTextSizeStyle,
              styles.rollingText,
              lineHeightStyle,
            ]}>
            {digit}
          </AnimatedText>
        ))}
      </Animated.View>
    );
  },
);

const DigitRollingTrigger = memo(
  ({
    value,
    slotIndex,
    maxLength,
    lineHeight,
    durationSv,
    digitPosition,
    isRollingVisible,
    stripMounted,
    pendingFromDigit,
    onHydrateRolling,
  }: DigitRollingTriggerProps) => {
    useAnimatedReaction(
      () => getDigitIndex(getSlotChar(value.value || '', slotIndex, maxLength)),
      (nextDigit, previousDigit) => {
        if (nextDigit < 0) {
          pendingFromDigit.value = -1;
          isRollingVisible.value = false;
          return;
        }

        if (previousDigit == null || previousDigit < 0) {
          if (stripMounted.value) {
            digitPosition.value = -nextDigit * lineHeight;
            isRollingVisible.value = true;
          }
          return;
        }

        if (nextDigit === previousDigit) {
          return;
        }

        if (stripMounted.value) {
          isRollingVisible.value = true;
          digitPosition.value = withTiming(-nextDigit * lineHeight, {
            duration: durationSv.value,
            easing: TICKER_ROLL_EASING,
          });
          return;
        }

        if (pendingFromDigit.value < 0) {
          pendingFromDigit.value = previousDigit;
          digitPosition.value = -previousDigit * lineHeight;
          runOnJS(onHydrateRolling)();
        }
      },
      [
        digitPosition,
        durationSv,
        isRollingVisible,
        lineHeight,
        maxLength,
        onHydrateRolling,
        pendingFromDigit,
        slotIndex,
        stripMounted,
        value,
      ],
    );

    return null;
  },
);

const ColumnWidthAnimator = memo(
  ({
    columnWidth,
    value,
    isFallbackMode,
    fontSizeValue,
    boldTextEnabled,
    slotIndex,
    maxLength,
    durationSv,
  }: ColumnWidthAnimatorProps) => {
    useAnimatedReaction(
      () =>
        getColumnWidth(
          value.value || '',
          isFallbackMode.value,
          fontSizeValue.value,
          boldTextEnabled.value,
          slotIndex,
          maxLength,
        ),
      (nextWidth, previousWidth) => {
        if (previousWidth == null) {
          columnWidth.value = nextWidth;
          return;
        }

        if (nextWidth === previousWidth) {
          return;
        }

        columnWidth.value = withTiming(nextWidth, {
          duration: Math.min(durationSv.value, 180),
          easing: Easing.linear,
        });
      },
      [
        boldTextEnabled,
        columnWidth,
        durationSv,
        fontSizeValue,
        isFallbackMode,
        maxLength,
        slotIndex,
        value,
      ],
    );

    return null;
  },
);

const TickerColumn = memo(
  ({
    value,
    isFallbackMode,
    fontSizeValue,
    boldTextEnabled,
    hasDynamicFontSize,
    staticFontSizeStyle,
    slotIndex,
    maxLength,
    durationSv,
    lineHeight,
    lineHeightStyle,
    style,
    textProps,
    animateWidth,
    active,
  }: TickerColumnProps) => {
    const digitPosition = useSharedValue(0);
    const isRollingVisible = useSharedValue(false);
    const stripMounted = useSharedValue(false);
    const pendingFromDigit = useSharedValue(-1);
    const columnWidth = useSharedValue(
      animateWidth
        ? getColumnWidth(
            value.value || '',
            isFallbackMode.value,
            fontSizeValue.value,
            boldTextEnabled.value,
            slotIndex,
            maxLength,
          )
        : 0,
    );

    const [isRollingHydrated, setIsRollingHydrated] = useState(false);
    const activeRef = useRef(active);
    activeRef.current = active;
    const wasActiveRef = useRef(active);

    useLayoutEffect(() => {
      const wasActive = wasActiveRef.current;
      wasActiveRef.current = active;
      if (wasActive && !active) {
        setIsRollingHydrated(prev => (prev ? false : prev));
        runOnUI(() => {
          'worklet';
          stripMounted.value = false;
          isRollingVisible.value = false;
          pendingFromDigit.value = -1;
        })();
      }
    }, [active, isRollingVisible, pendingFromDigit, stripMounted]);

    const handleHydrateRolling = useCallback(() => {
      if (activeRef.current) {
        setIsRollingHydrated(true);
      }
    }, []);

    const columnStyle = useAnimatedStyle(() => {
      if (animateWidth) {
        const isFallback = isFallbackMode.value;
        const char = isFallback
          ? ''
          : getSlotChar(value.value || '', slotIndex, maxLength);
        return {
          width: isFallback ? 0 : columnWidth.value,
          height: lineHeight,
          opacity: char ? 1 : 0,
        };
      }

      const width = getColumnWidth(
        value.value || '',
        isFallbackMode.value,
        fontSizeValue.value,
        boldTextEnabled.value,
        slotIndex,
        maxLength,
      );
      return {
        width,
        height: lineHeight,
        opacity: width ? 1 : 0,
      };
    }, [
      animateWidth,
      boldTextEnabled,
      columnWidth,
      fontSizeValue,
      isFallbackMode,
      lineHeight,
      maxLength,
      slotIndex,
      value,
    ]);

    return (
      <Animated.View style={[styles.column, columnStyle]}>
        {animateWidth ? (
          <ColumnWidthAnimator
            columnWidth={columnWidth}
            value={value}
            isFallbackMode={isFallbackMode}
            fontSizeValue={fontSizeValue}
            boldTextEnabled={boldTextEnabled}
            slotIndex={slotIndex}
            maxLength={maxLength}
            durationSv={durationSv}
          />
        ) : null}
        {active ? (
          <DigitRollingTrigger
            value={value}
            slotIndex={slotIndex}
            maxLength={maxLength}
            lineHeight={lineHeight}
            durationSv={durationSv}
            digitPosition={digitPosition}
            isRollingVisible={isRollingVisible}
            stripMounted={stripMounted}
            pendingFromDigit={pendingFromDigit}
            onHydrateRolling={handleHydrateRolling}
          />
        ) : null}
        {active && isRollingHydrated ? (
          hasDynamicFontSize ? (
            <DynamicDigitRollingStrip
              value={value}
              slotIndex={slotIndex}
              maxLength={maxLength}
              lineHeight={lineHeight}
              lineHeightStyle={lineHeightStyle}
              style={style}
              textProps={textProps}
              fontSizeValue={fontSizeValue}
              durationSv={durationSv}
              digitPosition={digitPosition}
              isRollingVisible={isRollingVisible}
              stripMounted={stripMounted}
              pendingFromDigit={pendingFromDigit}
            />
          ) : (
            <StaticDigitRollingStrip
              value={value}
              slotIndex={slotIndex}
              maxLength={maxLength}
              lineHeight={lineHeight}
              lineHeightStyle={lineHeightStyle}
              style={style}
              textProps={textProps}
              staticFontSizeStyle={staticFontSizeStyle}
              durationSv={durationSv}
              digitPosition={digitPosition}
              isRollingVisible={isRollingVisible}
              stripMounted={stripMounted}
              pendingFromDigit={pendingFromDigit}
            />
          )
        ) : null}
        {hasDynamicFontSize ? (
          <DynamicGlyphText
            value={value}
            slotIndex={slotIndex}
            maxLength={maxLength}
            active={active}
            isRollingVisible={isRollingVisible}
            pendingFromDigit={pendingFromDigit}
            fontSizeValue={fontSizeValue}
            lineHeightStyle={lineHeightStyle}
            style={style}
            textProps={textProps}
          />
        ) : (
          <StaticGlyphText
            value={value}
            slotIndex={slotIndex}
            maxLength={maxLength}
            active={active}
            isRollingVisible={isRollingVisible}
            pendingFromDigit={pendingFromDigit}
            staticFontSizeStyle={staticFontSizeStyle}
            lineHeightStyle={lineHeightStyle}
            style={style}
            textProps={textProps}
          />
        )}
      </Animated.View>
    );
  },
);

const AnimatedTickerText = ({
  value,
  maxLength = 16,
  duration = 300,
  animate = true,
  active = true,
  lineHeight,
  style,
  containerStyle,
  textProps,
  containerProps,
  fontSizeByLength,
  animateWidth = true,
  fitWidth = false,
}: AnimatedTickerTextProps) => {
  const isScreenFocused = useOptionalScreenFocused();
  const effectiveActive = active && isScreenFocused;

  const availableWidth = useSharedValue(0);
  const boldTextEnabled = useSharedValue(cachedIosBoldText);
  const durationSv = useSharedValue(duration);

  useLayoutEffect(() => {
    if (durationSv.value !== duration) {
      durationSv.value = duration;
    }
  }, [duration, durationSv]);

  useEffect(() => {
    if (hasResolvedIosBoldText) {
      return;
    }

    let cancelled = false;
    readIosBoldTextOnce().then(enabled => {
      if (!cancelled && boldTextEnabled.value !== enabled) {
        boldTextEnabled.value = enabled;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [boldTextEnabled]);

  const hasFontSizeByLength = !!fontSizeByLength;
  const maxFontSize = fontSizeByLength?.maxFontSize ?? 0;
  const minFontSize = fontSizeByLength?.minFontSize ?? 0;
  const fontSizeThreshold = fontSizeByLength?.threshold ?? 0;
  const fontSizeStep = fontSizeByLength?.step ?? 2;

  const hasDynamicFontSize =
    hasFontSizeByLength && (fitWidth || maxFontSize !== minFontSize);
  const staticFontSize =
    hasFontSizeByLength && !hasDynamicFontSize ? maxFontSize : undefined;

  const lineHeightStyle = useMemo<TextStyle>(
    () => ({ lineHeight, height: lineHeight }),
    [lineHeight],
  );
  const staticFontSizeStyle = useMemo<TextStyle | undefined>(
    () => (staticFontSize ? { fontSize: staticFontSize } : undefined),
    [staticFontSize],
  );

  const callerOnLayout = containerProps?.onLayout;
  const handleLayout = useCallback<NonNullable<ViewProps['onLayout']>>(
    event => {
      availableWidth.value = event.nativeEvent.layout.width;
      callerOnLayout?.(event);
    },
    [availableWidth, callerOnLayout],
  );

  const [columnCount, setColumnCount] = useState(() =>
    animate ? getRequiredTickerColumnCount(value.value || '', maxLength) : 0,
  );
  const requiredInitialColumns = animate
    ? getRequiredTickerColumnCount(value.value || '', maxLength)
    : 0;
  const effectiveColumnCount = Math.max(columnCount, requiredInitialColumns);
  const allocatedColumnCount = useSharedValue(effectiveColumnCount);

  useLayoutEffect(() => {
    if (!animate) {
      return;
    }
    if (allocatedColumnCount.value < effectiveColumnCount) {
      allocatedColumnCount.value = effectiveColumnCount;
    }
    if (effectiveColumnCount > columnCount) {
      setColumnCount(effectiveColumnCount);
    }
  }, [allocatedColumnCount, animate, columnCount, effectiveColumnCount]);

  const expandColumns = useCallback((nextColumnCount: number) => {
    setColumnCount(currentColumnCount =>
      Math.max(currentColumnCount, nextColumnCount),
    );
  }, []);

  useAnimatedReaction(
    () =>
      animate ? getRequiredTickerColumnCount(value.value || '', maxLength) : 0,
    nextColumnCount => {
      if (nextColumnCount > allocatedColumnCount.value) {
        allocatedColumnCount.value = nextColumnCount;
        runOnJS(expandColumns)(nextColumnCount);
      }
    },
    [allocatedColumnCount, animate, expandColumns, maxLength, value],
  );

  const isFallbackMode = useDerivedValue(() => {
    const text = value.value || '';
    return text.length > maxLength || hasRtlText(text);
  }, [maxLength, value]);

  const fontSizeValue = useDerivedValue(() => {
    if (!hasDynamicFontSize) {
      return staticFontSize ?? 0;
    }

    const text = value.value || '';
    const baseFontSize = getTickerFontSizeByLength(
      text.length,
      maxFontSize,
      minFontSize,
      fontSizeThreshold,
      fontSizeStep,
    );

    if (!fitWidth || text.length > maxLength || hasRtlText(text)) {
      return baseFontSize;
    }

    const measuredWidth = availableWidth.value;
    if (measuredWidth <= 0) {
      return baseFontSize;
    }

    const boldText = boldTextEnabled.value;
    let widthUnits = 0;
    for (let index = 0; index < text.length; index += 1) {
      widthUnits += getCharWidthUnit(text.charAt(index), boldText);
    }
    return getFittedTickerFontSize(baseFontSize, widthUnits, measuredWidth);
  }, [
    availableWidth,
    boldTextEnabled,
    fitWidth,
    fontSizeStep,
    fontSizeThreshold,
    hasDynamicFontSize,
    maxFontSize,
    maxLength,
    minFontSize,
    staticFontSize,
    value,
  ]);

  const fallbackAnimatedProps = useAnimatedProps(() => {
    if (animate && !isFallbackMode.value) {
      return {
        text: '',
      };
    }
    return {
      text: value.value || '',
    };
  }, [animate, isFallbackMode, value]);

  const fallbackStyle = useAnimatedStyle(() => {
    const isFallback = isFallbackMode.value;
    const fontSize = fontSizeValue.value;

    return {
      display: !animate || isFallback ? 'flex' : 'none',
      ...(fontSize > 0 ? { fontSize } : {}),
    };
  }, [animate, fontSizeValue, isFallbackMode]);

  const columns = useMemo(
    () =>
      animate
        ? Array.from(
            { length: Math.min(effectiveColumnCount, maxLength) },
            (_, index) => index,
          )
        : [],
    [animate, effectiveColumnCount, maxLength],
  );

  return (
    <View
      {...containerProps}
      onLayout={fitWidth ? handleLayout : callerOnLayout}
      style={[styles.row, containerStyle]}>
      <AnimateableText
        {...textProps}
        style={
          animate
            ? [style, styles.fallbackText, fallbackStyle, lineHeightStyle]
            : [style, fitWidth && fallbackStyle, lineHeightStyle]
        }
        animatedProps={fallbackAnimatedProps}
      />
      {animate
        ? columns.map(index => (
            <TickerColumn
              key={index}
              value={value}
              isFallbackMode={isFallbackMode}
              fontSizeValue={fontSizeValue}
              boldTextEnabled={boldTextEnabled}
              hasDynamicFontSize={hasDynamicFontSize}
              staticFontSizeStyle={staticFontSizeStyle}
              slotIndex={index}
              maxLength={maxLength}
              durationSv={durationSv}
              lineHeight={lineHeight}
              lineHeightStyle={lineHeightStyle}
              style={style}
              textProps={textProps}
              animateWidth={animateWidth}
              active={effectiveActive}
            />
          ))
        : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  column: {
    overflow: 'hidden',
    alignItems: 'center',
  },
  rollingColumn: {
    width: '100%',
  },
  rollingText: {
    width: '100%',
    textAlign: 'center',
  },
  staticText: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    textAlign: 'center',
  },
  fallbackText: {
    display: 'none',
  },
});

export default memo(AnimatedTickerText, areAnimatedTickerPropsEqual);
