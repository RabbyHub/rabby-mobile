import { HOME_TOP_HEADER_SIZES } from '@/constant/home';

/**
 * The tab strip, as tall as the first floor's header: the tabs on its title
 * line and the underline on its indicator line. Every page starts under it.
 */
export const DRAWER_TOP_BAR_HEIGHT = HOME_TOP_HEADER_SIZES.topHeaderHeight;

/** From the strip's underline to the first card of any page. */
export const DRAWER_CONTENT_GAP = 12;
/** Between two dapp cards. */
export const DRAWER_DAPP_CARD_GAP = 8;

/** The bottom bar's search field (the Home button is 44). */
export const DRAWER_FOOTER_SEARCH_HEIGHT = 46;
/** The bottom bar's padding above its content. */
export const DRAWER_FOOTER_PADDING_TOP = 12;
/** The bottom bar's padding under its content, at least. */
export const DRAWER_FOOTER_MIN_PADDING_BOTTOM = 24;

/**
 * Height of the second floor's bottom bar (Home button and search). The
 * pages end on top of it, and it keeps its room while the cards are edited.
 */
export function getDrawerFooterHeight(bottomInset: number) {
  return (
    DRAWER_FOOTER_PADDING_TOP +
    DRAWER_FOOTER_SEARCH_HEIGHT +
    Math.max(bottomInset, DRAWER_FOOTER_MIN_PADDING_BOTTOM)
  );
}
