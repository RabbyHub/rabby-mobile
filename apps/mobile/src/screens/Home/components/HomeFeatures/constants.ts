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

/**
 * A move the Home makes by itself while the cards are edited, in ms: going
 * to the other floor, or scrolling its list to the cards that can be edited.
 * Slower than a move the finger asked for, so the eye can follow it.
 */
export const HOME_FEATURE_AUTO_MOVE_DURATION = 450;

/**
 * How much the card under a long press grows while it is held. Edit mode
 * starts once the finger is up. The cards are 12 apart, so at this scale,
 * overshoot included, a lifted card stays clear of its neighbours.
 */
export const HOME_FEATURE_LIFT_SCALE = 1.06;

/** Hint line + check button + their paddings, without the bottom inset. */
export const HOME_FEATURE_EDIT_FOOTER_HEIGHT = 147;
