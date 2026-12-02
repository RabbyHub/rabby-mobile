import { HOME_TOP_HEADER_SIZES } from '@/constant/home';

/** Title row plus the two-segment indicator, as on the first floor. */
export const DRAWER_TOP_BAR_HEIGHT = HOME_TOP_HEADER_SIZES.topHeaderHeight;
/** Space between the indicator and the website category strip. */
export const DRAWER_CATEGORY_BAR_GAP = 12;
/** One chip of the website category strip. */
export const DRAWER_CATEGORY_CHIP_HEIGHT = 30;
/** The strip: its chips, with 6 of padding above and below them. */
export const DRAWER_CATEGORY_BAR_HEIGHT = DRAWER_CATEGORY_CHIP_HEIGHT + 12;

/** From the indicator to the first row of "More Features" cards. */
export const DRAWER_MORE_CONTENT_GAP = 12;
/** Where a website page starts: under the category strip. */
export const DRAWER_WEBSITES_CONTENT_TOP =
  DRAWER_TOP_BAR_HEIGHT + DRAWER_CATEGORY_BAR_GAP + DRAWER_CATEGORY_BAR_HEIGHT;
/** From the category strip to the first dapp card, and between two cards. */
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
