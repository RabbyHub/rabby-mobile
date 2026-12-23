import { HOME_TOP_HEADER_SIZES } from '@/constant/home';

/**
 * From the tab labels' centre line to the top of their underline. The text
 * ends about 6 under its centre line, which leaves about 8 between the text
 * and the underline, so the underline reads as the label's rather than the
 * cards' (they start `DRAWER_CONTENT_GAP` under it).
 */
export const DRAWER_TAB_LABEL_TO_UNDERLINE = 14;
/** Thinner than the first floor's 4pt indicator, so it does not outweigh the labels. */
export const DRAWER_TAB_UNDERLINE_HEIGHT = 3;
/**
 * The tab labels sit on the first floor's title line, where the floor above
 * has its title, and the underline right under them. The second floor rises
 * from below rather than replacing the first one in place, so nothing ties
 * the underline to the first floor's indicator, which can sit much lower
 * than its title.
 */
export const DRAWER_TAB_UNDERLINE_TOP =
  HOME_TOP_HEADER_SIZES.headerTitleCenterY + DRAWER_TAB_LABEL_TO_UNDERLINE;
/** The tab strip ends with its underline. Every page starts under it. */
export const DRAWER_TOP_BAR_HEIGHT =
  DRAWER_TAB_UNDERLINE_TOP + DRAWER_TAB_UNDERLINE_HEIGHT;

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
