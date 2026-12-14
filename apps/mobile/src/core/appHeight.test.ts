import { resolveAppHeight } from './appHeight';

// Measured on Android: window 755.67, screen 800, insets 29.33 / 15.
const androidWindow = 755.6666666666666;
const androidScreen = 800;
const androidInsets = { top: 29.33333396911621, bottom: 15 };

describe('resolveAppHeight', () => {
  it('adds the system bars back on Android, so the physical screen height is used', () => {
    expect(
      resolveAppHeight({
        windowHeight: androidWindow,
        screenHeight: androidScreen,
        insets: androidInsets,
        isAndroid: true,
      }),
    ).toBeCloseTo(800, 5);
  });

  it('does not count the system bars twice when the Android window already spans them', () => {
    // Measured on the Android 15 (API 35) emulator: the window already is the
    // whole screen, so adding the bars gave 956.57 and pushed the drawer's top
    // 65pt off the screen.
    expect(
      resolveAppHeight({
        windowHeight: 891.4285714285714,
        screenHeight: 891.4285714285714,
        insets: { top: 41.14285659790039, bottom: 24 },
        isAndroid: true,
      }),
    ).toBeCloseTo(891.4285714285714, 5);
  });

  it('falls back to window plus system bars when the screen height is unknown', () => {
    expect(
      resolveAppHeight({
        windowHeight: androidWindow,
        screenHeight: 0,
        insets: androidInsets,
        isAndroid: true,
      }),
    ).toBeCloseTo(800, 5);
  });

  it('uses the window height on iOS, where `screen` can report the cover display', () => {
    // Duo: 951pt window while `screen` still reports the 678pt cover display.
    expect(
      resolveAppHeight({
        windowHeight: 951,
        screenHeight: 678,
        insets: { top: 59, bottom: 34 },
        isAndroid: false,
      }),
    ).toBe(951);
  });
});
