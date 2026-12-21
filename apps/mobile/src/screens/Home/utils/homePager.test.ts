import { getHomeBackTarget, getHomeBottomBarSlot } from './homePager';

const ongoing = 4;

describe('Home pager and standalone Ongoing', () => {
  it('keeps the four native pages on the overview and assets slots', () => {
    expect(
      [0, 0.5, 1, 1.5, 2, 2.5, 3].map(page =>
        getHomeBottomBarSlot(page, ongoing),
      ),
    ).toEqual([0, 0.5, 1, 1, 1, 1, 1]);
    expect(getHomeBottomBarSlot(ongoing, ongoing)).toBe(2);
  });

  it('returns from Ongoing to Token and keeps ordinary back navigation', () => {
    expect(
      [0, 1, 2, 3, ongoing].map(page => getHomeBackTarget(page, ongoing)),
    ).toEqual([null, 0, 1, 2, 1]);
  });
});
