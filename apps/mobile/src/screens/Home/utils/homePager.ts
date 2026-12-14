export type HomePagerJump = { from: number; to: number };

function pageToSlot(page: number, last: number) {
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
  const page = Math.max(0, Math.min(position, last));
  if (!jump) {
    const slot = pageToSlot(page, last);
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
  const start = pageToSlot(from, last);
  return {
    focusedIndex: isIOS ? selected : Math.round(page),
    headerIndex: isIOS ? Math.min(from, to) : page,
    headerTravel: isIOS ? (to === last ? progress : 1 - progress) : 0,
    slot: start + (pageToSlot(to, last) - start) * progress,
    selectedSlot: pageToSlot(selected, last),
  };
}
