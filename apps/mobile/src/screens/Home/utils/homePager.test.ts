import { getHomePagerFrame } from './homePager';

// iOS reports a position scaled by the index distance even though only the
// outgoing and incoming controllers are in the native transition.
describe('Home pager presentation', () => {
  it.each([0, 1, 2])(
    'skips synthetic pages between %i and Ongoing in both directions',
    asset => {
      for (const [from, to] of [
        [asset, 4],
        [4, asset],
      ]) {
        for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
          const raw = from + (to - from) * progress;
          const frame = getHomePagerFrame(raw, 4, { from, to }, true);
          const travel = to === 4 ? progress : 1 - progress;
          expect(frame.focusedIndex).toBe(progress < 0.5 ? from : to);
          expect(frame.headerIndex).toBe(asset);
          expect(frame.headerTravel).toBeCloseTo(travel);
          expect(frame.slot).toBeCloseTo(asset === 0 ? 2 * travel : 1 + travel);
          expect(frame.selectedSlot).toBe(
            progress < 0.5
              ? from === 4
                ? 2
                : Math.min(asset, 1)
              : to === 4
              ? 2
              : Math.min(asset, 1),
          );
        }
      }
    },
  );

  it('keeps the Android page track but skips intermediate bottom selections', () => {
    expect(getHomePagerFrame(2, 4, { from: 0, to: 4 }, false)).toMatchObject({
      focusedIndex: 2,
      headerIndex: 2,
      headerTravel: 0,
      slot: 1,
      selectedSlot: 2,
    });
  });

  it.each([
    [0.25, 0.25],
    [1, 1],
    [1.75, 1],
    [3, 1],
    [3.5, 1.5],
    [4, 2],
  ])('uses the normal gesture mapping at %s', (page, slot) => {
    expect(getHomePagerFrame(page, 4, null, true)).toMatchObject({
      focusedIndex: Math.round(page),
      headerIndex: page,
      headerTravel: 0,
      slot,
      selectedSlot: Math.round(slot),
    });
  });
});
