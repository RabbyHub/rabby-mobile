import { resolveAppHeight } from './appHeight';

// Measured on Android: window 755.67, screen 800, insets 29.33 / 15.
const androidWindow = 755.6666666666666;
const androidInsets = { top: 29.33333396911621, bottom: 15 };

describe('resolveAppHeight', () => {
  it('adds the system bars back on Android, so the physical screen height is used', () => {
    expect(resolveAppHeight(androidWindow, androidInsets, true)).toBeCloseTo(
      800,
      5,
    );
  });

  it('uses the window height on iOS, where `screen` can report the cover display', () => {
    // Duo: 951pt window while `screen` still reports the 678pt cover display.
    expect(resolveAppHeight(951, { top: 59, bottom: 34 }, false)).toBe(951);
  });
});
