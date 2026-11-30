import { MultiHomeFeatTitle } from '@/constant/newStyle';

/**
 * Where a Home feature card lives: the first floor ("home") or the "More
 * Features" tab of the second floor ("more").
 */
export type HomeFeaturePlace = 'home' | 'more';

/** Every card of each floor, pinned ones included, in display order. */
export type HomeFeatureLayout = Record<HomeFeaturePlace, MultiHomeFeatTitle[]>;

/**
 * What the user decided by hand: the cards they put on Home and the cards
 * they sent to More Features. A card in neither list follows the default.
 * This is what is stored; where a card shows is worked out from it by
 * `getHomeFeatureLayout`.
 */
export type HomeFeatureChoices = Record<HomeFeaturePlace, MultiHomeFeatTitle[]>;

/**
 * Every feature card, in display order. Each floor shows its own cards in
 * this order: Lending and Stocks follow Perps and Memecoin closes the grid.
 */
export const HOME_FEATURES: readonly MultiHomeFeatTitle[] = [
  MultiHomeFeatTitle.Swap,
  MultiHomeFeatTitle.Bridge,
  MultiHomeFeatTitle.Send,
  MultiHomeFeatTitle.Receive,
  MultiHomeFeatTitle.Perps,
  MultiHomeFeatTitle.Lending,
  MultiHomeFeatTitle.Stocks,
  MultiHomeFeatTitle.GasAccount,
  MultiHomeFeatTitle.History,
  MultiHomeFeatTitle.Market,
  MultiHomeFeatTitle.Approvals,
  MultiHomeFeatTitle.Points,
  MultiHomeFeatTitle.ConvertDust,
  MultiHomeFeatTitle.MemeCoin,
];

/** Always on Home and never editable, whatever the user chose. */
const PINNED_FEATURES = new Set<MultiHomeFeatTitle>([
  MultiHomeFeatTitle.Swap,
  MultiHomeFeatTitle.Bridge,
  MultiHomeFeatTitle.Send,
  MultiHomeFeatTitle.Receive,
  MultiHomeFeatTitle.Perps,
  MultiHomeFeatTitle.Lending,
  MultiHomeFeatTitle.Stocks,
]);

/**
 * On Home until the user sends them to More Features. A card that is neither
 * here nor pinned starts on More Features.
 */
const DEFAULT_HOME_FEATURES = new Set<MultiHomeFeatTitle>([
  MultiHomeFeatTitle.History,
  MultiHomeFeatTitle.Market,
  MultiHomeFeatTitle.Points,
  MultiHomeFeatTitle.ConvertDust,
  MultiHomeFeatTitle.MemeCoin,
]);

const KNOWN_FEATURES = new Set<MultiHomeFeatTitle>(HOME_FEATURES);

/** Whether the user can move the card between the two floors. */
export function isHomeFeatureMovable(key: MultiHomeFeatTitle) {
  return KNOWN_FEATURES.has(key) && !PINNED_FEATURES.has(key);
}

/** Nothing chosen yet: every card is where it starts. */
export function getEmptyHomeFeatureChoices(): HomeFeatureChoices {
  return { home: [], more: [] };
}

/**
 * Where every card shows. A card is on Home when it is pinned, when the user
 * put it there, or when it starts there and the user did not send it away:
 *
 *   home = pinned | (default home - chosen more) | chosen home
 *   more = every card - home
 *
 * So pinned outranks the user's choices, and those outrank the defaults. A
 * default changed by a later release reaches every card the user never
 * moved.
 */
export function getHomeFeatureLayout(
  choices: HomeFeatureChoices,
): HomeFeatureLayout {
  const chosenHome = new Set(choices.home);
  const chosenMore = new Set(choices.more);
  const layout: HomeFeatureLayout = { home: [], more: [] };

  for (const key of HOME_FEATURES) {
    const onHome =
      PINNED_FEATURES.has(key) ||
      chosenHome.has(key) ||
      (DEFAULT_HOME_FEATURES.has(key) && !chosenMore.has(key));
    layout[onHome ? 'home' : 'more'].push(key);
  }

  return layout;
}

/** The known keys of a stored list, once each, in display order. */
function pickKnownKeys(input: unknown, taken?: Set<MultiHomeFeatTitle>) {
  if (!Array.isArray(input)) {
    return [];
  }

  const picked = new Set<MultiHomeFeatTitle>(input);
  return HOME_FEATURES.filter(key => picked.has(key) && !taken?.has(key));
}

/**
 * Make stored choices safe to use: keys this release does not know and
 * duplicates are dropped, and a card stored on both sides counts as put on
 * Home. A choice for a pinned card is kept; it has no effect while the card
 * is pinned.
 */
export function normalizeHomeFeatureChoices(
  input: unknown,
): HomeFeatureChoices {
  const stored = (input && typeof input === 'object' ? input : {}) as Partial<
    Record<HomeFeaturePlace, unknown>
  >;
  const home = pickKnownKeys(stored.home);

  return { home, more: pickKnownKeys(stored.more, new Set(home)) };
}

export function isSameHomeFeatureChoices(a: unknown, b: HomeFeatureChoices) {
  const stored = (a && typeof a === 'object' ? a : {}) as Partial<
    Record<HomeFeaturePlace, unknown>
  >;

  return (['home', 'more'] as const).every(place => {
    const list = stored[place];
    return (
      Array.isArray(list) &&
      list.length === b[place].length &&
      list.every((key, index) => key === b[place][index])
    );
  });
}

/**
 * Move a card to the other floor, as the user's own choice: it is recorded
 * for the floor it goes to and taken back from the other. The card shows
 * there at its place in `HOME_FEATURES`. Returns the same object when
 * nothing changes so store subscribers are not notified.
 */
export function moveHomeFeature(
  choices: HomeFeatureChoices,
  key: MultiHomeFeatTitle,
  to: HomeFeaturePlace,
): HomeFeatureChoices {
  if (
    !isHomeFeatureMovable(key) ||
    getHomeFeatureLayout(choices)[to].includes(key)
  ) {
    return choices;
  }

  const from: HomeFeaturePlace = to === 'home' ? 'more' : 'home';
  return normalizeHomeFeatureChoices({
    [to]: [...choices[to], key],
    [from]: choices[from].filter(item => item !== key),
  });
}

/** What decides where the cards are being edited. */
export type HomeFeatureEditState = {
  editing: boolean;
  /** The Home has a card that can be sent to "More Features". */
  hasHomeCards: boolean;
  /** "More Features" has a card. */
  hasMoreCards: boolean;
};

/**
 * The floor editing has to go on at by itself after a change, or null to
 * stay. Editing follows the cards that can be edited:
 * - the last card of "More Features" was sent to the Home: the Home;
 * - the Home's last movable card was sent away, or editing starts on a Home
 *   that has none: "More Features".
 * Only those moments count, not a floor that has been empty all along.
 */
export function getHomeFeatureEditFloorSwitch(
  prev: HomeFeatureEditState,
  next: HomeFeatureEditState,
): HomeFeaturePlace | null {
  if (!next.editing) {
    return null;
  }
  if (prev.hasMoreCards && !next.hasMoreCards) {
    return 'home';
  }
  if ((prev.hasHomeCards || !prev.editing) && !next.hasHomeCards) {
    return 'more';
  }
  return null;
}

/**
 * How far a card travels when it is sent to the other floor: straight
 * towards that floor until it is off the screen, and one card height
 * further, as in the design's motion. Positive (down) from Home, negative
 * (up) from the second floor.
 *
 * `cardTop` is the card's top edge in the window, or null when it could not
 * be measured: the card then travels a whole window, which clears the screen
 * from anywhere.
 */
export function getHomeFeatureLeaveOffset(
  place: HomeFeaturePlace,
  cardTop: number | null,
  windowHeight: number,
  cardHeight: number,
) {
  'worklet';
  if (place === 'home') {
    const toBottomEdge =
      cardTop === null ? windowHeight : windowHeight - cardTop;
    return Math.max(0, toBottomEdge) + cardHeight;
  }

  const toTopEdge = cardTop === null ? windowHeight : cardTop + cardHeight;
  return -(Math.max(0, toTopEdge) + cardHeight);
}
