// Ongoing has a bottom bar slot but is never a native pager position.
export function getHomeBottomBarSlot(page: number, ongoing: number) {
  'worklet';
  return page === ongoing ? 2 : Math.min(page, 1);
}

export function getHomeBackTarget(page: number, ongoing: number) {
  if (page === ongoing) {
    return 1; // Token
  }
  return page > 0 ? page - 1 : null;
}
