export type HomePagerJump = { from: number; to: number };

export function getHomePagerJump(
  from: number,
  to: number,
  last: number,
): HomePagerJump | null {
  return Math.abs(to - from) > 1 && (from === last || to === last)
    ? { from, to }
    : null;
}

// Preserve fractional progress at both ends; all asset pages share slot 1.
export function getHomeBottomBarSlot(page: number, last: number) {
  'worklet';
  return Math.min(page, 1) + Math.max(0, page - (last - 1));
}

/** Only non-adjacent commands to/from Ongoing supply a jump. */
export function getHomePagerFrame(
  position: number,
  last: number,
  jump: HomePagerJump | null,
  isIOS: boolean,
) {
  'worklet';
  // ViewPager2 switches distant pages directly. Ignore any stale scroll sample
  // until the destination is acknowledged instead of activating another list.
  const page = jump && !isIOS ? jump.to : Math.max(0, Math.min(position, last));
  if (!jump || !isIOS) {
    const slot = getHomeBottomBarSlot(page, last);
    return {
      focusedIndex: Math.round(page),
      headerIndex: page,
      headerTravel: 0,
      slot,
      selectedSlot: Math.round(slot),
    };
  }

  // UIPageViewController moves only the endpoints, but PagerView multiplies
  // its offset by the index distance. Never activate synthetic pages on iOS.
  const { from, to } = jump;
  const progress = Math.max(0, Math.min(1, (page - from) / (to - from)));
  const selected = progress < 0.5 ? from : to;
  const start = getHomeBottomBarSlot(from, last);
  return {
    focusedIndex: selected,
    headerIndex: Math.min(from, to),
    headerTravel: to === last ? progress : 1 - progress,
    slot: start + (getHomeBottomBarSlot(to, last) - start) * progress,
    selectedSlot: getHomeBottomBarSlot(selected, last),
  };
}
