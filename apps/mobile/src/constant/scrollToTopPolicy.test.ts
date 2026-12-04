import {
  HEADER_TAP_DEFAULTS,
  SCROLL_TO_TOP_POLICY,
  getHeaderTapPolicy,
  type ScrollToTopScene,
} from './scrollToTopPolicy';

describe('scrollToTopPolicy', () => {
  it('states both decisions for every scene', () => {
    const scenes = Object.keys(SCROLL_TO_TOP_POLICY) as ScrollToTopScene[];
    expect(scenes.length).toBeGreaterThan(0);

    for (const scene of scenes) {
      const entry = SCROLL_TO_TOP_POLICY[scene];
      expect(typeof entry.statusBar).toBe('boolean');
      expect(typeof entry.headerTap.enabled).toBe('boolean');
    }
  });

  // Pins the decisions accepted for QA 1487. Changing a value here is a
  // product decision: update the scene's comment in the same commit.
  it('keeps the current per-scene decisions', () => {
    const decisions = Object.fromEntries(
      (Object.keys(SCROLL_TO_TOP_POLICY) as ScrollToTopScene[]).map(scene => [
        scene,
        {
          statusBar: SCROLL_TO_TOP_POLICY[scene].statusBar,
          headerTap: SCROLL_TO_TOP_POLICY[scene].headerTap.enabled,
        },
      ]),
    );

    expect(decisions).toEqual({
      'memecoin.home': { statusBar: false, headerTap: false },
      'lending.home': { statusBar: false, headerTap: false },
      'convertDust.home': { statusBar: false, headerTap: false },
      'perps.simple': { statusBar: false, headerTap: false },
      'perps.pro.info': { statusBar: false, headerTap: false },
    });
  });

  it('applies the header-tap defaults', () => {
    expect(getHeaderTapPolicy('memecoin.home')).toEqual({
      enabled: false,
      ...HEADER_TAP_DEFAULTS,
    });
  });
});
