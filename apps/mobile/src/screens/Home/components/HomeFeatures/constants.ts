import { IS_ANDROID } from '@/core/native/utils';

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
 * to the other floor, or scrolling its list clear of the edit footer.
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

/**
 * The edit footer's height on the screen. The bottom inset is part of the
 * footer's own bottom padding on iOS and comes on top of it on Android
 * (`getBottomButtonBottomOffset`).
 */
export function getHomeFeatureEditFooterHeight(bottomInset: number) {
  'worklet';
  return HOME_FEATURE_EDIT_FOOTER_HEIGHT + (IS_ANDROID ? bottomInset : 0);
}

/**
 * How far above the edit footer a card rests, as in the design: the last row
 * with the Home scrolled to its end, and the card a long press picked if the
 * footer would otherwise come up over it.
 */
export const HOME_FEATURE_EDIT_CARD_GAP = 22;

/**
 * Where a floor's swipe hint rests while the cards are edited: its last line
 * ends this far below the top of the edit footer. The footer's fade covers
 * the line and leaves the arrow above it showing, over the footer's own hint,
 * as in the design. The line comes out from under the footer as the floors
 * are dragged.
 */
export const HOME_FEATURE_EDIT_HINT_UNDER_FOOTER = 42;
