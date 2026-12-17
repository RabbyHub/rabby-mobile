import { MultiHomeFeatTitle } from '@/constant/newStyle';

/**
 * Where a Home feature card lives: the first floor ("home") or the "More
 * Features" tab of the second floor ("more").
 */
export type HomeFeaturePlace = 'home' | 'more';

/** Every card of each floor, in display order. */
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
 * this order, and the user can move any of them to the other floor.
 */
export const HOME_FEATURES: readonly MultiHomeFeatTitle[] = [
  MultiHomeFeatTitle.Swap,
  MultiHomeFeatTitle.Bridge,
  MultiHomeFeatTitle.Send,
  MultiHomeFeatTitle.Receive,
  MultiHomeFeatTitle.Perps,
  MultiHomeFeatTitle.History,
  MultiHomeFeatTitle.GasAccount,
  MultiHomeFeatTitle.Approvals,
  MultiHomeFeatTitle.Stocks,
  MultiHomeFeatTitle.ConvertDust,
  MultiHomeFeatTitle.Lending,
  MultiHomeFeatTitle.Watchlist,
  MultiHomeFeatTitle.MemeCoin,
  MultiHomeFeatTitle.Points,
  MultiHomeFeatTitle.Support,
  MultiHomeFeatTitle.Settings,
];

/**
 * On Home until the user sends them to More Features. The other cards start
 * on More Features.
 *
 * A card added later starts where this puts it for everybody, also for
 * someone who had moved every other card to one floor: decide its place here
 * when adding it.
 */
const DEFAULT_HOME_FEATURES = new Set<MultiHomeFeatTitle>([
  MultiHomeFeatTitle.Swap,
  MultiHomeFeatTitle.Bridge,
  MultiHomeFeatTitle.Send,
  MultiHomeFeatTitle.Receive,
  MultiHomeFeatTitle.Perps,
  MultiHomeFeatTitle.History,
  MultiHomeFeatTitle.GasAccount,
  MultiHomeFeatTitle.Approvals,
  MultiHomeFeatTitle.Stocks,
  MultiHomeFeatTitle.ConvertDust,
]);

const KNOWN_FEATURES = new Set<MultiHomeFeatTitle>(HOME_FEATURES);

/**
 * The version the choices are stored with. Choices only say which cards the
 * user moved, so they mean something against the cards and defaults of the
 * release that stored them: a release that changes `DEFAULT_HOME_FEATURES`
 * bumps this, and records what it leaves in `EARLIER_HOME_FEATURES` under
 * the old number.
 *
 * - 0: 0.7.3 and 0.7.4, Memecoin on Home and Gas Deposit on More Features.
 * - 1: Gas Deposit on Home and Memecoin on More Features.
 */
export const HOME_FEATURE_CHOICES_VERSION = 1;

/** The cards, and those that started on Home, of every earlier version. */
const EARLIER_HOME_FEATURES: Partial<
  Record<
    number,
    {
      features: readonly MultiHomeFeatTitle[];
      defaultHome: ReadonlySet<MultiHomeFeatTitle>;
    }
  >
> = {
  0: {
    features: [
      MultiHomeFeatTitle.Swap,
      MultiHomeFeatTitle.Bridge,
      MultiHomeFeatTitle.Send,
      MultiHomeFeatTitle.Receive,
      MultiHomeFeatTitle.Perps,
      MultiHomeFeatTitle.History,
      MultiHomeFeatTitle.Stocks,
      MultiHomeFeatTitle.Approvals,
      MultiHomeFeatTitle.ConvertDust,
      MultiHomeFeatTitle.MemeCoin,
      MultiHomeFeatTitle.Lending,
      MultiHomeFeatTitle.Watchlist,
      MultiHomeFeatTitle.GasAccount,
      MultiHomeFeatTitle.Points,
    ],
    defaultHome: new Set([
      MultiHomeFeatTitle.Swap,
      MultiHomeFeatTitle.Bridge,
      MultiHomeFeatTitle.Send,
      MultiHomeFeatTitle.Receive,
      MultiHomeFeatTitle.Perps,
      MultiHomeFeatTitle.History,
      MultiHomeFeatTitle.Stocks,
      MultiHomeFeatTitle.Approvals,
      MultiHomeFeatTitle.ConvertDust,
      MultiHomeFeatTitle.MemeCoin,
    ]),
  },
};

/** Nothing chosen yet: every card is where it starts. */
export function getEmptyHomeFeatureChoices(): HomeFeatureChoices {
  return { home: [], more: [] };
}

/**
 * Where every card shows. A card is on Home when the user put it there, or
 * when it starts there and the user did not send it away:
 *
 *   home = (default home - chosen more) | chosen home
 *   more = every card - home
 *
 * So the user's choices outrank the defaults, and either floor can end up
 * without a card. A default changed by a later release reaches every card
 * the user never moved.
 */
export function getHomeFeatureLayout(
  choices: HomeFeatureChoices,
): HomeFeatureLayout {
  return getLayoutFromDefaults(choices, HOME_FEATURES, DEFAULT_HOME_FEATURES);
}

function getLayoutFromDefaults(
  choices: HomeFeatureChoices,
  features: readonly MultiHomeFeatTitle[],
  defaultHome: ReadonlySet<MultiHomeFeatTitle>,
): HomeFeatureLayout {
  const chosenHome = new Set(choices.home);
  const chosenMore = new Set(choices.more);
  const layout: HomeFeatureLayout = { home: [], more: [] };

  for (const key of features) {
    const onHome =
      chosenHome.has(key) || (defaultHome.has(key) && !chosenMore.has(key));
    layout[onHome ? 'home' : 'more'].push(key);
  }

  return layout;
}

/**
 * Choices stored with an earlier version, made to fit this release's
 * defaults.
 *
 * The cards the user never moved follow the new defaults, except onto a
 * floor the user had emptied: someone who put every card on one floor still
 * finds them all there. The cards of that release the new defaults would
 * put on that floor are recorded as moved to the other one, as if the user
 * had moved them too. A card added since was not there to be placed, so it
 * starts where `DEFAULT_HOME_FEATURES` puts it, as it does for everybody.
 * Any other choices are kept as they are.
 */
export function upgradeHomeFeatureChoices(
  choices: HomeFeatureChoices,
  storedVersion: number,
): HomeFeatureChoices {
  const earlier = EARLIER_HOME_FEATURES[storedVersion];
  if (!earlier) {
    return choices;
  }

  // Laid out as that release showed them: cards added since were not there
  // to sit on either floor.
  const before = getLayoutFromDefaults(
    choices,
    earlier.features,
    earlier.defaultHome,
  );
  const emptied: HomeFeaturePlace | null = !before.home.length
    ? 'home'
    : !before.more.length
    ? 'more'
    : null;
  if (!emptied) {
    return choices;
  }

  const kept: HomeFeaturePlace = emptied === 'home' ? 'more' : 'home';
  const hadThem = new Set(earlier.features);
  return getHomeFeatureLayout(choices)
    [emptied].filter(key => hadThem.has(key))
    .reduce((next, key) => moveHomeFeature(next, key, kept), choices);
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
 * Home.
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
    !KNOWN_FEATURES.has(key) ||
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
  /**
   * The number of the session that is on, or of the last one to end; 0
   * before the first. A card's move carries the number of the session it was
   * asked in: the card travels off the screen first, and its session can be
   * over, and another one on, by the time the move lands.
   */
  sessionId: number;
  /**
   * The number of the last session the user confirmed, 0 when there is none.
   * A move that lands after its session follows how that session ended.
   */
  confirmedSessionId: number;
  /** What the cards are laid out from. */
  shown: HomeFeatureChoices;
  /** What is stored: the choices as last confirmed. */
  saved: HomeFeatureChoices;
};

export function getHomeFeatureEditSession(
  saved: HomeFeatureChoices,
): HomeFeatureEditSession {
  return {
    isEditing: false,
    sessionId: 0,
    confirmedSessionId: 0,
    shown: saved,
    saved,
  };
}

export function startHomeFeatureEditing(
  session: HomeFeatureEditSession,
): HomeFeatureEditSession {
  return session.isEditing
    ? session
    : { ...session, isEditing: true, sessionId: session.sessionId + 1 };
}

/** The check button: what shows becomes what is stored. */
export function confirmHomeFeatureEditing(
  session: HomeFeatureEditSession,
): HomeFeatureEditSession {
  if (!session.isEditing) {
    return session;
  }
  return {
    ...session,
    isEditing: false,
    confirmedSessionId: session.sessionId,
    saved: session.shown,
  };
}

/** Any other way out of a session: the cards go back to what is stored. */
export function cancelHomeFeatureEditing(
  session: HomeFeatureEditSession,
): HomeFeatureEditSession {
  if (!session.isEditing) {
    return session;
  }
  return { ...session, isEditing: false, shown: session.saved };
}

/**
 * Move a card to the other floor, for the session the move was asked in
 * (`moveSessionId`).
 *
 * While that session is on, only what shows changes. Once it is over the
 * move is a late one and follows how the session ended: stored if it was
 * confirmed, dropped if it was not. Another session being on by then does
 * not make the move its own: a move the user cancelled must not come back
 * through the next session, where a confirm would store it.
 *
 * Returns the same object when nothing changes.
 */
export function moveHomeFeatureInSession(
  session: HomeFeatureEditSession,
  key: MultiHomeFeatTitle,
  to: HomeFeaturePlace,
  moveSessionId: number,
): HomeFeatureEditSession {
  if (session.isEditing && moveSessionId === session.sessionId) {
    const shown = moveHomeFeature(session.shown, key, to);
    return shown === session.shown ? session : { ...session, shown };
  }

  if (moveSessionId <= 0 || moveSessionId !== session.confirmedSessionId) {
    return session;
  }

  // Confirmed by the user, so it belongs to what is stored. It also shows:
  // outside a session what shows is what is stored, and a session that has
  // started since is laid out from it.
  const saved = moveHomeFeature(session.saved, key, to);
  const shown =
    session.shown === session.saved
      ? saved
      : moveHomeFeature(session.shown, key, to);
  if (saved === session.saved && shown === session.shown) {
    return session;
  }
  return { ...session, shown, saved };
}

/** What decides where the cards are being edited. */
export type HomeFeatureEditState = {
  editing: boolean;
  /** The Home has a card. */
  hasHomeCards: boolean;
  /** "More Features" has a card. */
  hasMoreCards: boolean;
};

/**
 * The floor editing has to go on at by itself after a change, or null to
 * stay. Editing follows the cards:
 * - the last card of "More Features" was sent to the Home, or editing starts
 *   with "More Features" empty: the Home;
 * - the Home's last card was sent away, or editing starts on a Home that has
 *   none: "More Features".
 * Only those moments count, not a floor that has been empty all along. When
 * editing starts, the floor on screen may be that floor already; it then
 * stays where it is.
 */
export function getHomeFeatureEditFloorSwitch(
  prev: HomeFeatureEditState,
  next: HomeFeatureEditState,
): HomeFeaturePlace | null {
  if (!next.editing) {
    return null;
  }
  if ((prev.hasMoreCards || !prev.editing) && !next.hasMoreCards) {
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
