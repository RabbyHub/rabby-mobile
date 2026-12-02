import {
  SCROLL_TO_TOP_POLICY,
  type ScrollToTopScene,
} from './scrollToTopPolicy';

describe('scrollToTopPolicy', () => {
  it('keeps a boolean decision and a reason for every scene', () => {
    const scenes = Object.keys(SCROLL_TO_TOP_POLICY) as ScrollToTopScene[];
    expect(scenes.length).toBeGreaterThan(0);

    for (const scene of scenes) {
      const entry = SCROLL_TO_TOP_POLICY[scene];
      expect(typeof entry.scrollsToTop).toBe('boolean');
      expect(entry.note.trim().length).toBeGreaterThan(0);
    }
  });

  // Pins the decisions QA accepted for 1487. Changing a value here is a product
  // decision: update the scene's `note` in the same commit.
  it('keeps the current per-scene decisions', () => {
    expect(
      Object.fromEntries(
        (Object.keys(SCROLL_TO_TOP_POLICY) as ScrollToTopScene[]).map(scene => [
          scene,
          SCROLL_TO_TOP_POLICY[scene].scrollsToTop,
        ]),
      ),
    ).toEqual({
      'memecoin.home': false,
      'lending.home': false,
      'convertDust.home': false,
      'perps.simple': false,
      'perps.pro.info': false,
    });
  });
});
