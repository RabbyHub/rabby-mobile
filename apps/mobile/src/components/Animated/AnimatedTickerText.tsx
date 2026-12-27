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
  cancelAnimation,
  runOnJS,
  useAnimatedProps,
  useDerivedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AnimateableText, AnimatedText, Text } from '@/components/Typography';
import {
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
  /** Formatted text when the owner supplies all digit positions on each React
   * render. Omit for UI-thread sources that can move digits between renders. */
  digitTemplate?: string;
  maxLength?: number;
  duration?: number;
  animate?: boolean;
  /** Pause rolling digits without changing the animated ticker's glyph layout. */
  active?: boolean;
  /** Reuse previously visible digit views across frequent tab switches. */
  retainDigitsOnPause?: boolean;
  /** Listen to React Navigation screen focus/blur automatically when true. */
  trackScreenFocus?: boolean;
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

type TickerColumnProps = {
  canRoll: boolean;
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
  retainDigitsOnPause: boolean;
};

type DigitRollingProps = Pick<
  TickerColumnProps,
  'value' | 'slotIndex' | 'maxLength' | 'lineHeight' | 'durationSv' | 'active'
>;

type DigitRollingStripBaseProps = DigitRollingProps &
  Pick<TickerColumnProps, 'lineHeightStyle' | 'style' | 'textProps'>;

type GlyphTextProps = Pick<
  TickerColumnProps,
  | 'value'
  | 'slotIndex'
  | 'maxLength'
  | 'active'
  | 'fontSizeValue'
  | 'lineHeightStyle'
  | 'style'
  | 'textProps'
>;

type ColumnWidthAnimatorProps = Pick<
  TickerColumnProps,
  | 'value'
  | 'isFallbackMode'
  | 'fontSizeValue'
  | 'boldTextEnabled'
  | 'slotIndex'
  | 'maxLength'
  | 'durationSv'
> & {
  columnWidth: SharedValue<number>;
};

type FallbackTickerTextProps = Pick<
  TickerColumnProps,
  | 'value'
  | 'isFallbackMode'
  | 'fontSizeValue'
  | 'lineHeightStyle'
  | 'style'
  | 'textProps'
> & {
  animate: boolean;
  fitWidth: boolean;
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

const getStaticGlyphText = (
  text: string,
  slotIndex: number,
  maxLength: number,
  active: boolean,
) => {
  'worklet';

  const char = getSlotChar(text, slotIndex, maxLength);
  return active && getDigitIndex(char) >= 0 ? '' : char;
};

const getFallbackText = (
  text: string,
  animate: boolean,
  isFallback: boolean,
) => {
  'worklet';

  return animate && !isFallback ? '' : text;
};

const GlyphText = memo(
  ({
    value,
    slotIndex,
    maxLength,
    active,
    fontSizeValue,
    lineHeightStyle,
    style,
    textProps,
  }: GlyphTextProps) => {
    const glyphSizeStyle = useAnimatedStyle(() => {
      const fontSize = fontSizeValue.value;
      return fontSize > 0 ? { fontSize } : {};
    }, [fontSizeValue]);

    const glyphTextProps = useAnimatedProps(() => {
      return {
        text: getStaticGlyphText(
          value.value || '',
          slotIndex,
          maxLength,
          active,
        ),
      };
    }, [active, maxLength, slotIndex, value]);

    const currentText = getStaticGlyphText(
      value.value || '',
      slotIndex,
      maxLength,
      active,
    );

    return (
      <AnimateableText
        {...textProps}
        style={[style, styles.staticText, lineHeightStyle, glyphSizeStyle]}
        animatedProps={glyphTextProps}
        text={currentText}
      />
    );
  },
);

const FallbackTickerText = memo(
  ({
    value,
    animate,
    isFallbackMode,
    fontSizeValue,
    fitWidth,
    lineHeightStyle,
    style,
    textProps,
  }: FallbackTickerTextProps) => {
    const fallbackAnimatedProps = useAnimatedProps(() => {
      return {
        text: getFallbackText(value.value || '', animate, isFallbackMode.value),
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

    const currentFallbackText = getFallbackText(
      value.value || '',
      animate,
      isFallbackMode.value,
    );

    return (
      <AnimateableText
        {...textProps}
        style={
          animate
            ? [style, styles.fallbackText, fallbackStyle, lineHeightStyle]
            : [style, fitWidth && fallbackStyle, lineHeightStyle]
        }
        animatedProps={fallbackAnimatedProps}
        text={currentFallbackText}
      />
    );
  },
);

const useDigitRollingStyle = ({
  active,
  value,
  slotIndex,
  maxLength,
  lineHeight,
  durationSv,
}: DigitRollingProps) => {
  const initialDigit = getDigitIndex(
    getSlotChar(value.value || '', slotIndex, maxLength),
  );
  const digitPosition = useSharedValue(
    initialDigit >= 0 ? -initialDigit * lineHeight : 0,
  );

  useAnimatedReaction(
    () => getDigitIndex(getSlotChar(value.value || '', slotIndex, maxLength)),
    (nextDigit, previousDigit) => {
      if (!active) {
        // Interrupt a roll even if the target hasn't changed. Keep paused
        // digits aligned so the first visible frame needs no catch-up.
        digitPosition.value = nextDigit < 0 ? 0 : -nextDigit * lineHeight;
        return;
      }
      if (nextDigit < 0 || nextDigit === previousDigit) {
        return;
      }

      if (previousDigit == null || previousDigit < 0) {
        digitPosition.value = -nextDigit * lineHeight;
        return;
      }

      digitPosition.value = withTiming(-nextDigit * lineHeight, {
        duration: durationSv.value,
        easing: TICKER_ROLL_EASING,
      });
    },
    [
      active,
      digitPosition,
      durationSv,
      lineHeight,
      maxLength,
      slotIndex,
      value,
    ],
  );

  return useAnimatedStyle(() => {
    const isDigit =
      getDigitIndex(getSlotChar(value.value || '', slotIndex, maxLength)) >= 0;
    return {
      transform: [{ translateY: digitPosition.value }],
      opacity: isDigit ? 1 : 0,
    };
  }, [digitPosition, maxLength, slotIndex, value]);
};

const StaticDigitRollingStrip = memo(
  ({
    lineHeightStyle,
    style,
    textProps,
    staticFontSizeStyle,
    ...rollingProps
  }: DigitRollingStripBaseProps & { staticFontSizeStyle?: TextStyle }) => {
    const rollingStyle = useDigitRollingStyle(rollingProps);

    return (
      <Animated.View
        importantForAccessibility={
          rollingProps.active ? 'auto' : 'no-hide-descendants'
        }
        style={[styles.rollingColumn, rollingStyle]}>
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
    ...rollingProps
  }: DigitRollingStripBaseProps & { fontSizeValue: SharedValue<number> }) => {
    const rollingStyle = useDigitRollingStyle(rollingProps);

    const stripTextSizeStyle = useAnimatedStyle(() => {
      const fontSize = fontSizeValue.value;
      return fontSize > 0 ? { fontSize } : {};
    }, [fontSizeValue]);

    return (
      <Animated.View
        importantForAccessibility={
          rollingProps.active ? 'auto' : 'no-hide-descendants'
        }
        style={[styles.rollingColumn, rollingStyle]}>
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
    useEffect(() => () => cancelAnimation(columnWidth), [columnWidth]);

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
    retainDigitsOnPause,
    canRoll,
  }: TickerColumnProps) => {
    // Keep one owner for the digit across a tab switch. Changing the glyph
    // layer before the UI worklet runs could briefly draw the digit twice.
    const hasRolled = useRef(false);
    // Android can omit ten hidden native texts for a symbol. Once a strip
    // exists, keep it when a separator moves so ownership never lags a tick.
    const showStrip =
      (active && canRoll) ||
      (hasRolled.current && (active || retainDigitsOnPause));
    useLayoutEffect(() => {
      hasRolled.current = showStrip;
    }, [showStrip]);
    const shouldAnimateWidth = animateWidth && active;
    const wasAnimatingWidthRef = useRef(shouldAnimateWidth);
    const columnWidth = useSharedValue(
      shouldAnimateWidth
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

    if (!wasAnimatingWidthRef.current && shouldAnimateWidth) {
      columnWidth.value = getColumnWidth(
        value.value || '',
        isFallbackMode.value,
        fontSizeValue.value,
        boldTextEnabled.value,
        slotIndex,
        maxLength,
      );
    }
    wasAnimatingWidthRef.current = shouldAnimateWidth;

    const columnStyle = useAnimatedStyle(() => {
      if (shouldAnimateWidth) {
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
      boldTextEnabled,
      columnWidth,
      fontSizeValue,
      isFallbackMode,
      lineHeight,
      maxLength,
      shouldAnimateWidth,
      slotIndex,
      value,
    ]);

    return (
      <Animated.View style={[styles.column, columnStyle]}>
        {shouldAnimateWidth ? (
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
        {showStrip ? (
          hasDynamicFontSize ? (
            <DynamicDigitRollingStrip
              active={active}
              value={value}
              slotIndex={slotIndex}
              maxLength={maxLength}
              lineHeight={lineHeight}
              lineHeightStyle={lineHeightStyle}
              style={style}
              textProps={textProps}
              fontSizeValue={fontSizeValue}
              durationSv={durationSv}
            />
          ) : (
            <StaticDigitRollingStrip
              active={active}
              value={value}
              slotIndex={slotIndex}
              maxLength={maxLength}
              lineHeight={lineHeight}
              lineHeightStyle={lineHeightStyle}
              style={style}
              textProps={textProps}
              staticFontSizeStyle={staticFontSizeStyle}
              durationSv={durationSv}
            />
          )
        ) : null}
        <GlyphText
          key={showStrip ? 'active' : 'paused'}
          value={value}
          slotIndex={slotIndex}
          maxLength={maxLength}
          active={showStrip}
          fontSizeValue={fontSizeValue}
          lineHeightStyle={lineHeightStyle}
          style={style}
          textProps={textProps}
        />
      </Animated.View>
    );
  },
);

const AnimatedTickerText = ({
  value,
  digitTemplate,
  maxLength = 16,
  duration = 300,
  animate = true,
  active = true,
  retainDigitsOnPause = false,
  trackScreenFocus = true,
  lineHeight,
  style,
  containerStyle,
  textProps,
  containerProps,
  fontSizeByLength,
  animateWidth = true,
  fitWidth = false,
}: AnimatedTickerTextProps) => {
  const isScreenFocused = useOptionalScreenFocused(trackScreenFocus);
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
      <FallbackTickerText
        key={animate ? 'animated-fallback' : 'plain-fallback'}
        value={value}
        animate={animate}
        isFallbackMode={isFallbackMode}
        fontSizeValue={fontSizeValue}
        fitWidth={fitWidth}
        lineHeightStyle={lineHeightStyle}
        style={style}
        textProps={textProps}
      />
      {animate
        ? columns.map(index => (
            <TickerColumn
              key={index}
              canRoll={
                Platform.OS !== 'android' ||
                digitTemplate === undefined ||
                getDigitIndex(digitTemplate.charAt(index)) >= 0
              }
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
              retainDigitsOnPause={retainDigitsOnPause}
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

export default memo(AnimatedTickerText);
