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
  MultiHomeFeatTitle.Watchlist,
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
  MultiHomeFeatTitle.Watchlist,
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

/**
 * The cards as they show and as they are stored. Outside an edit session the
 * two are the same. A session's moves only change what shows: they are
 * stored when the user confirms, and dropped when the session ends any other
 * way. The app being killed is one of those ways, since only `saved` is ever
 * written to the storage.
 */
export type HomeFeatureEditSession = {
  isEditing: boolean;
  /** What the cards are laid out from. */
  shown: HomeFeatureChoices;
  /** What is stored: the choices as last confirmed. */
  saved: HomeFeatureChoices;
  /**
   * Whether the last session to end was confirmed. A card can still be
   * travelling off the screen when its session ends; its move lands
   * afterwards and follows how that session ended.
   */
  keepsLateMoves: boolean;
};

export function getHomeFeatureEditSession(
  saved: HomeFeatureChoices,
): HomeFeatureEditSession {
  return { isEditing: false, shown: saved, saved, keepsLateMoves: false };
}

export function startHomeFeatureEditing(
  session: HomeFeatureEditSession,
): HomeFeatureEditSession {
  return session.isEditing ? session : { ...session, isEditing: true };
}

/** The check button: what shows becomes what is stored. */
export function confirmHomeFeatureEditing(
  session: HomeFeatureEditSession,
): HomeFeatureEditSession {
  if (!session.isEditing) {
    return session;
  }
  return {
    isEditing: false,
    shown: session.shown,
    saved: session.shown,
    keepsLateMoves: true,
  };
}

/** Any other way out of a session: the cards go back to what is stored. */
export function cancelHomeFeatureEditing(
  session: HomeFeatureEditSession,
): HomeFeatureEditSession {
  if (!session.isEditing) {
    return session;
  }
  return {
    isEditing: false,
    shown: session.saved,
    saved: session.saved,
    keepsLateMoves: false,
  };
}

/**
 * Move a card to the other floor. Inside a session only what shows changes.
 * After one, a move is a late one (see `keepsLateMoves`): stored too if the
 * session was confirmed, dropped if it was not. Returns the same object when
 * nothing changes.
 */
export function moveHomeFeatureInSession(
  session: HomeFeatureEditSession,
  key: MultiHomeFeatTitle,
  to: HomeFeaturePlace,
): HomeFeatureEditSession {
  if (!session.isEditing && !session.keepsLateMoves) {
    return session;
  }

  const shown = moveHomeFeature(session.shown, key, to);
  if (shown === session.shown) {
    return session;
  }
  return {
    ...session,
    shown,
    saved: session.isEditing ? session.saved : shown,
  };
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
 * Whether the Home leads on to the second floor: always outside edit mode,
 * and while the cards are edited only if "More Features" has a card. With
 * every card on the Home there is nothing up there to edit, so the swipe-up
 * hint is not shown and the swipe does not pull the floor.
 */
export function canSwipeToSecondFloor(editing: boolean, hasMoreCards: boolean) {
  return !editing || hasMoreCards;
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
