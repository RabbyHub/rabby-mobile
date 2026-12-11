/**
 * Height full-height layers are sized against.
 *
 * Android: the physical screen. The window stops 44pt short of it (the system
 * bars), and sheets and the Home drawer have always been sized from the screen.
 * iOS: the window. On the Duo `screen` can still report the cover display.
 */
export function resolveAppHeight(
  windowHeight: number,
  insets: { top: number; bottom: number },
  isAndroid: boolean,
): number {
  'worklet';
  return isAndroid ? windowHeight + insets.top + insets.bottom : windowHeight;
}
