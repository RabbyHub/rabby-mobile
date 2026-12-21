/**
 * Height full-height layers are sized against.
 *
 * Android: the physical screen. Some phones report a window 44pt short of it
 * (the system bars); Android 15 already reports the whole screen as the window
 * (measured on the API 35 emulator: window = screen = 891.43). Adding the bars
 * back covers the first kind, and the screen height caps the second, where
 * they would be counted twice and push the top of the Home drawer and of
 * full-height sheets off the screen.
 * iOS: the window. On the Duo `screen` can still report the cover display.
 */
export function resolveAppHeight({
  windowHeight,
  screenHeight,
  insets,
  isAndroid,
}: {
  windowHeight: number;
  screenHeight: number;
  insets: { top: number; bottom: number };
  isAndroid: boolean;
}): number {
  'worklet';
  if (!isAndroid) {
    return windowHeight;
  }
  const withSystemBars = windowHeight + insets.top + insets.bottom;
  return screenHeight > 0
    ? Math.min(withSystemBars, screenHeight)
    : withSystemBars;
}
