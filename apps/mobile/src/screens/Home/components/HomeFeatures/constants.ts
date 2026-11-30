/**
 * Height of one feature card: 20 top padding + 28 icon + 12 gap + 20 title +
 * 16 bottom padding. The grid places cards by slot, so this has to be a
 * constant rather than whatever the content happens to measure.
 */
export const HOME_FEATURE_CARD_HEIGHT = 96;

/**
 * One step of a card move, in ms: the tapped card leaving the screen, then
 * the cards left behind closing the gap.
 */
export const HOME_FEATURE_MOVE_DURATION = 300;

/** Hint line + check button + their paddings, without the bottom inset. */
export const HOME_FEATURE_EDIT_FOOTER_HEIGHT = 147;
