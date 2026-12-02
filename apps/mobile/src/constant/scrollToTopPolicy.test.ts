import {
  SCROLL_TO_TOP_POLICY,
  type ScrollToTopScene,
} from './scrollToTopPolicy';

describe('scrollToTopPolicy', () => {
  it('keeps a boolean decision for every scene', () => {
    const scenes = Object.keys(SCROLL_TO_TOP_POLICY) as ScrollToTopScene[];
    expect(scenes.length).toBeGreaterThan(0);

    for (const scene of scenes) {
      expect(typeof SCROLL_TO_TOP_POLICY[scene]).toBe('boolean');
    }
  });

  // Pins the decisions accepted for QA 1487. Changing a value here is a
  // product decision: update the scene's comment in the same commit.
  it('keeps the current per-scene decisions', () => {
    expect({ ...SCROLL_TO_TOP_POLICY }).toEqual({
      'memecoin.home': false,
      'lending.home': false,
      'convertDust.home': false,
      'perps.simple': false,
      'perps.pro.info': false,
    });
  });
});
