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
