export type FontSizeByLengthOptions = {
  maxFontSize: number;
  minFontSize: number;
  threshold: number;
  step?: number;
};

export const getRequiredTickerColumnCount = (
  text: string,
  maxLength: number,
) => {
  'worklet';

  return Math.min(maxLength, Math.max(1, text.length));
};

export const getFittedTickerFontSize = (
  fontSize: number,
  widthUnits: number,
  availableWidth: number,
) => {
  'worklet';

  if (
    !Number.isFinite(availableWidth) ||
    availableWidth <= 0 ||
    widthUnits <= 0
  ) {
    return fontSize;
  }
  return Math.min(fontSize, availableWidth / widthUnits);
};

export const getTickerFontSizeByLength = (
  length: number,
  maxFontSize: number,
  minFontSize: number,
  threshold: number,
  step = 2,
) => {
  'worklet';

  if (length <= threshold) {
    return maxFontSize;
  }

  if (step <= 0) {
    return minFontSize;
  }

  const reducedFontSize = maxFontSize - (length - threshold) * step;

  return Math.max(minFontSize, reducedFontSize);
};

const areFontSizeByLengthEqual = (
  prev?: FontSizeByLengthOptions,
  next?: FontSizeByLengthOptions,
) => {
  if (Object.is(prev, next)) {
    return true;
  }
  if (!prev || !next) {
    return false;
  }
  return (
    Object.is(prev.maxFontSize, next.maxFontSize) &&
    Object.is(prev.minFontSize, next.minFontSize) &&
    Object.is(prev.threshold, next.threshold) &&
    Object.is(prev.step ?? 2, next.step ?? 2)
  );
};

const areStylePropsEqual = (prev: unknown, next: unknown): boolean => {
  if (Object.is(prev, next)) {
    return true;
  }
  if (Array.isArray(prev) && Array.isArray(next)) {
    if (prev.length !== next.length) {
      return false;
    }
    for (let i = 0; i < prev.length; i += 1) {
      if (!Object.is(prev[i], next[i])) {
        return false;
      }
    }
    return true;
  }
  return false;
};

const areShallowRecordEqual = (
  prev?: Record<string, unknown>,
  next?: Record<string, unknown>,
) => {
  if (Object.is(prev, next)) {
    return true;
  }
  if (!prev || !next) {
    return false;
  }

  const prevKeys = Object.keys(prev);
  if (prevKeys.length !== Object.keys(next).length) {
    return false;
  }

  for (let i = 0; i < prevKeys.length; i += 1) {
    const key = prevKeys[i];
    if (key === undefined || !(key in next)) {
      return false;
    }
    if (key === 'style') {
      if (!areStylePropsEqual(prev[key], next[key])) {
        return false;
      }
    } else if (!Object.is(prev[key], next[key])) {
      return false;
    }
  }

  return true;
};

type TickerComparableProps = {
  value: unknown;
  maxLength?: number;
  duration?: number;
  animate?: boolean;
  active?: boolean;
  lineHeight: number;
  style?: unknown;
  containerStyle?: unknown;
  textProps?: object;
  containerProps?: object;
  fontSizeByLength?: FontSizeByLengthOptions;
  animateWidth?: boolean;
  fitWidth?: boolean;
};

export const areAnimatedTickerPropsEqual = <T extends TickerComparableProps>(
  prev: Readonly<T>,
  next: Readonly<T>,
) => {
  const prevRecord = prev as Record<string, unknown>;
  const nextRecord = next as Record<string, unknown>;
  const prevKeys = Object.keys(prevRecord);
  if (prevKeys.length !== Object.keys(nextRecord).length) {
    return false;
  }

  for (let i = 0; i < prevKeys.length; i += 1) {
    const key = prevKeys[i];
    if (key === undefined || !(key in nextRecord)) {
      return false;
    }

    switch (key) {
      case 'style':
      case 'containerStyle':
        if (!areStylePropsEqual(prevRecord[key], nextRecord[key])) {
          return false;
        }
        break;
      case 'fontSizeByLength':
        if (
          !areFontSizeByLengthEqual(
            prev.fontSizeByLength,
            next.fontSizeByLength,
          )
        ) {
          return false;
        }
        break;
      case 'containerProps':
      case 'textProps':
        if (
          !areShallowRecordEqual(
            prevRecord[key] as Record<string, unknown> | undefined,
            nextRecord[key] as Record<string, unknown> | undefined,
          )
        ) {
          return false;
        }
        break;
      default:
        if (!Object.is(prevRecord[key], nextRecord[key])) {
          return false;
        }
        break;
    }
  }

  return true;
};
