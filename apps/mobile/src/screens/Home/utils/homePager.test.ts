import {
  getHomeBottomBarSlot,
  getHomePagerFrame,
  getHomePagerJump,
} from './homePager';

// iOS reports a position scaled by the index distance even though only the
// outgoing and incoming controllers are in the native transition.
describe('Home pager presentation', () => {
  it('keeps asset pages in one slot and interpolates only at the edges', () => {
    const pages = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
    expect(pages.map(page => getHomeBottomBarSlot(page, 4))).toEqual([
      0, 0.5, 1, 1, 1, 1, 1, 1.5, 2,
    ]);
  });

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

  it.each([0, 1, 2])(
    'jumps directly between Android page %i and Ongoing',
    page => {
      for (const [from, to] of [
        [page, 4],
        [4, page],
      ]) {
        const jump = getHomePagerJump(from, to, 4);
        expect(jump).toEqual({ from, to });
        const slot = to === 4 ? 2 : Math.min(to, 1);
        for (const position of [from, (from + to) / 2, to]) {
          expect(getHomePagerFrame(position, 4, jump, false)).toMatchObject({
            focusedIndex: to,
            headerIndex: to,
            headerTravel: 0,
            slot,
            selectedSlot: slot,
          });
        }
      }
    },
  );

  it.each([
    [0, 1],
    [1, 3],
    [3, 4],
    [4, 3],
    [4, 4],
  ])(
    'leaves ordinary commands %i → %i on the native animation path',
    (from, to) => expect(getHomePagerJump(from, to, 4)).toBeNull(),
  );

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
