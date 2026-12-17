import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  HOME_FEATURE_CHOICES_VERSION,
  HOME_FEATURES,
  canSwipeToSecondFloor,
  cancelHomeFeatureEditing,
  confirmHomeFeatureEditing,
  getEmptyHomeFeatureChoices,
  getHomeFeatureEditFloorSwitch,
  getHomeFeatureEditSession,
  getHomeFeatureLayout,
  getHomeFeatureLeaveOffset,
  isSameHomeFeatureChoices,
  moveHomeFeature,
  moveHomeFeatureInSession,
  normalizeHomeFeatureChoices,
  startHomeFeatureEditing,
  upgradeHomeFeatureChoices,
  type HomeFeaturePlace,
} from './homeFeatureLayout';

const {
  GasAccount,
  History,
  Watchlist,
  Approvals,
  Points,
  ConvertDust,
  MemeCoin,
  Settings,
  Support,
  Stocks,
  Swap,
  Bridge,
  Send,
  Receive,
  Perps,
  Lending,
} = MultiHomeFeatTitle;

const DEFAULT_HOME = [
  Swap,
  Bridge,
  Send,
  Receive,
  Perps,
  History,
  GasAccount,
  Approvals,
  Stocks,
  ConvertDust,
];
const DEFAULT_MORE = [Lending, Watchlist, MemeCoin, Points, Support, Settings];

describe('getHomeFeatureLayout', () => {
  it('starts with Lending, Watchlist, Memecoin, Rabby Points, Support and Settings on the second floor', () => {
    expect(getHomeFeatureLayout(getEmptyHomeFeatureChoices())).toEqual({
      home: [
        Swap,
        Bridge,
        Send,
        Receive,
        Perps,
        History,
        GasAccount,
        Approvals,
        Stocks,
        ConvertDust,
      ],
      more: [Lending, Watchlist, MemeCoin, Points, Support, Settings],
    });
  });

  it('lists the cards that start on Home first, then the others', () => {
    expect(HOME_FEATURES).toEqual([...DEFAULT_HOME, ...DEFAULT_MORE]);
  });

  it('takes a card the user sent away off Home', () => {
    const layout = getHomeFeatureLayout({ home: [], more: [History] });

    expect(layout.home).toEqual([
      Swap,
      Bridge,
      Send,
      Receive,
      Perps,
      GasAccount,
      Approvals,
      Stocks,
      ConvertDust,
    ]);
    expect(layout.more).toEqual([History, ...DEFAULT_MORE]);
  });

  it('puts a card the user chose on Home', () => {
    const layout = getHomeFeatureLayout({ home: [Watchlist], more: [] });

    expect(layout.home).toEqual([...DEFAULT_HOME, Watchlist]);
    expect(layout.more).toEqual([Lending, MemeCoin, Points, Support, Settings]);
  });

  it('shows each floor in the order of the full list, whatever the order of the choices', () => {
    const layout = getHomeFeatureLayout({
      home: [Points, Lending],
      more: [GasAccount, Swap, History],
    });

    expect(layout.home).toEqual([
      Bridge,
      Send,
      Receive,
      Perps,
      Approvals,
      Stocks,
      ConvertDust,
      Lending,
      Points,
    ]);
    expect(layout.more).toEqual([
      Swap,
      History,
      GasAccount,
      Watchlist,
      MemeCoin,
      Support,
      Settings,
    ]);
  });

  it('lets any card be sent away, the first ones included', () => {
    const layout = getHomeFeatureLayout({ home: [], more: [Swap, Perps] });

    expect(layout.home).toEqual([
      Bridge,
      Send,
      Receive,
      History,
      GasAccount,
      Approvals,
      Stocks,
      ConvertDust,
    ]);
    expect(layout.more).toEqual([Swap, Perps, ...DEFAULT_MORE]);
  });

  it('counts a card chosen for both floors as on Home', () => {
    const layout = getHomeFeatureLayout({
      home: [Watchlist],
      more: [Watchlist],
    });

    expect(layout.home).toContain(Watchlist);
    expect(layout.more).not.toContain(Watchlist);
  });

  it('can empty either floor', () => {
    expect(getHomeFeatureLayout({ home: DEFAULT_MORE, more: [] })).toEqual({
      home: [...HOME_FEATURES],
      more: [],
    });
    expect(getHomeFeatureLayout({ home: [], more: DEFAULT_HOME })).toEqual({
      home: [],
      more: [...HOME_FEATURES],
    });
  });

  it('always accounts for every card exactly once', () => {
    const layout = getHomeFeatureLayout({
      home: [MemeCoin],
      more: [History, Points],
    });
    const all = [...layout.home, ...layout.more];

    expect(all).toHaveLength(HOME_FEATURES.length);
    expect(new Set(all)).toEqual(new Set(HOME_FEATURES));
  });
});

describe('moveHomeFeature', () => {
  it("records the move as the user's choice", () => {
    const moved = moveHomeFeature(
      getEmptyHomeFeatureChoices(),
      History,
      'more',
    );

    expect(moved).toEqual({ home: [], more: [History] });
    expect(getHomeFeatureLayout(moved).more).toEqual([
      History,
      ...DEFAULT_MORE,
    ]);
  });

  it('keeps a card that is moved back as a choice for that floor', () => {
    const away = moveHomeFeature(getEmptyHomeFeatureChoices(), Stocks, 'more');
    expect(getHomeFeatureLayout(away).more).toEqual([Stocks, ...DEFAULT_MORE]);
    const back = moveHomeFeature(away, Stocks, 'home');

    // Not forgotten: the card stays on Home even if a later release starts
    // it on More Features.
    expect(back).toEqual({ home: [Stocks], more: [] });
    expect(getHomeFeatureLayout(back)).toEqual(
      getHomeFeatureLayout(getEmptyHomeFeatureChoices()),
    );
  });

  it('brings a card that starts on the second floor to Home', () => {
    const moved = moveHomeFeature(
      getEmptyHomeFeatureChoices(),
      Watchlist,
      'home',
    );

    expect(moved).toEqual({ home: [Watchlist], more: [] });
    expect(getHomeFeatureLayout(moved).more).toEqual([
      Lending,
      MemeCoin,
      Points,
      Support,
      Settings,
    ]);
  });

  it('keeps the choices in the order of the full list', () => {
    let choices = getEmptyHomeFeatureChoices();
    choices = moveHomeFeature(choices, GasAccount, 'more');
    choices = moveHomeFeature(choices, History, 'more');
    choices = moveHomeFeature(choices, Points, 'home');
    choices = moveHomeFeature(choices, Lending, 'home');

    expect(choices).toEqual({
      home: [Lending, Points],
      more: [History, GasAccount],
    });
  });

  it('returns the same choices when there is nothing to move', () => {
    const choices = getEmptyHomeFeatureChoices();

    // Not a feature card.
    expect(moveHomeFeature(choices, MultiHomeFeatTitle.Dapps, 'more')).toBe(
      choices,
    );
    // Already on the target floor.
    expect(moveHomeFeature(choices, History, 'home')).toBe(choices);
    expect(moveHomeFeature(choices, MemeCoin, 'more')).toBe(choices);
  });

  it('does not mutate its input', () => {
    const choices = { home: [Approvals], more: [History] };
    const snapshot = JSON.parse(JSON.stringify(choices));

    moveHomeFeature(choices, Swap, 'more');
    moveHomeFeature(choices, History, 'home');

    expect(choices).toEqual(snapshot);
  });
});

describe('normalizeHomeFeatureChoices', () => {
  it('keeps valid stored choices as they are', () => {
    const stored = { home: [Approvals, MemeCoin], more: [History, GasAccount] };

    expect(normalizeHomeFeatureChoices(stored)).toEqual(stored);
  });

  it('falls back to no choices for unusable input', () => {
    const none = getEmptyHomeFeatureChoices();

    expect(normalizeHomeFeatureChoices(undefined)).toEqual(none);
    expect(normalizeHomeFeatureChoices(null)).toEqual(none);
    expect(normalizeHomeFeatureChoices('broken')).toEqual(none);
    expect(normalizeHomeFeatureChoices({ home: 'x', more: 1 })).toEqual(none);
  });

  it('drops unknown and duplicated keys and puts the rest in order', () => {
    expect(
      normalizeHomeFeatureChoices({
        home: [Approvals, 'Removed Feature', MemeCoin, Approvals],
        more: [GasAccount, History, GasAccount],
      }),
    ).toEqual({ home: [Approvals, MemeCoin], more: [History, GasAccount] });
  });

  it('keeps a card stored on both sides as a choice for Home', () => {
    expect(
      normalizeHomeFeatureChoices({
        home: [Watchlist],
        more: [Watchlist, History],
      }),
    ).toEqual({ home: [Watchlist], more: [History] });
  });

  it('leaves a card without a stored choice to the default', () => {
    // As if the other cards shipped after these choices were saved: they
    // show where they start.
    const layout = getHomeFeatureLayout(
      normalizeHomeFeatureChoices({ home: [MemeCoin], more: [History] }),
    );

    expect(layout.home).toEqual([
      Swap,
      Bridge,
      Send,
      Receive,
      Perps,
      GasAccount,
      Approvals,
      Stocks,
      ConvertDust,
      MemeCoin,
    ]);
    expect(layout.more).toEqual([
      History,
      Lending,
      Watchlist,
      Points,
      Support,
      Settings,
    ]);
  });
});

describe('upgradeHomeFeatureChoices', () => {
  // As 0.7.3 and 0.7.4 stored them, when Memecoin started on Home and Gas
  // Deposit on More Features.
  const cardsOf074 = new Set([
    Swap,
    Bridge,
    Send,
    Receive,
    Perps,
    History,
    Stocks,
    Approvals,
    ConvertDust,
    MemeCoin,
    Lending,
    Watchlist,
    GasAccount,
    Points,
  ]);
  // Cards added since start where the defaults put them, also for someone
  // who had put every card on one floor.
  const startingPlaces = getHomeFeatureLayout(getEmptyHomeFeatureChoices());
  const addedSince = (place: HomeFeaturePlace) =>
    startingPlaces[place].filter(key => !cardsOf074.has(key));
  const everyCardOnHome = {
    home: [GasAccount, Lending, Watchlist, Points],
    more: [],
  };
  const noCardOnHome = {
    home: [],
    more: [
      Swap,
      Bridge,
      Send,
      Receive,
      Perps,
      History,
      Approvals,
      Stocks,
      ConvertDust,
      MemeCoin,
    ],
  };

  it('keeps every card on Home for someone who had put them all there', () => {
    const upgraded = upgradeHomeFeatureChoices(everyCardOnHome, 0);
    expect(upgraded.home).toContain(MemeCoin);
    expect(getHomeFeatureLayout(upgraded)).toEqual({
      home: HOME_FEATURES.filter(key => !addedSince('more').includes(key)),
      more: addedSince('more'),
    });
  });

  it('keeps the Home empty for someone who had sent every card away', () => {
    const upgraded = upgradeHomeFeatureChoices(noCardOnHome, 0);
    expect(upgraded.more).toContain(GasAccount);
    expect(getHomeFeatureLayout(upgraded)).toEqual({
      home: addedSince('home'),
      more: HOME_FEATURES.filter(key => !addedSince('home').includes(key)),
    });
  });

  it('lets the cards nobody moved follow the new defaults otherwise', () => {
    const choices = { home: [Lending], more: [Swap] };
    expect(upgradeHomeFeatureChoices(choices, 0)).toBe(choices);
    const layout = getHomeFeatureLayout(choices);
    expect(layout.home).toEqual(expect.arrayContaining([GasAccount, Lending]));
    expect(layout.more).toEqual(expect.arrayContaining([Swap, MemeCoin]));
  });

  it('changes nothing for someone who never moved a card', () => {
    const choices = getEmptyHomeFeatureChoices();
    expect(upgradeHomeFeatureChoices(choices, 0)).toBe(choices);
  });

  it('leaves choices stored with this version, or one it does not know, as they are', () => {
    const choices = { home: [Lending, Watchlist, Points], more: [] };
    expect(
      upgradeHomeFeatureChoices(choices, HOME_FEATURE_CHOICES_VERSION),
    ).toBe(choices);
    expect(upgradeHomeFeatureChoices(choices, 99)).toBe(choices);
  });

  it('changes nothing more when it runs again', () => {
    for (const choices of [everyCardOnHome, noCardOnHome]) {
      const once = upgradeHomeFeatureChoices(choices, 0);
      expect(upgradeHomeFeatureChoices(once, 0)).toBe(once);
    }
  });
});

describe('isSameHomeFeatureChoices', () => {
  it('compares both lists', () => {
    const choices = { home: [Approvals], more: [History] };

    expect(
      isSameHomeFeatureChoices({ home: [Approvals], more: [History] }, choices),
    ).toBe(true);
    expect(
      isSameHomeFeatureChoices({ home: [], more: [History] }, choices),
    ).toBe(false);
    expect(
      isSameHomeFeatureChoices(
        { home: [Approvals], more: [Watchlist] },
        choices,
      ),
    ).toBe(false);
  });

  it('is false for anything that is not a pair of lists', () => {
    const none = getEmptyHomeFeatureChoices();

    expect(isSameHomeFeatureChoices(undefined, none)).toBe(false);
    expect(isSameHomeFeatureChoices({ home: [] }, none)).toBe(false);
    expect(isSameHomeFeatureChoices({ home: 'x', more: [] }, none)).toBe(false);
  });
});

describe('edit session', () => {
  const saved = { home: [MemeCoin], more: [Watchlist] };
  const idle = () => getHomeFeatureEditSession(saved);
  const editing = () => startHomeFeatureEditing(idle());
  const FIRST = 1;
  const SECOND = 2;

  it('shows what is stored until the cards are edited', () => {
    expect(idle()).toEqual({
      isEditing: false,
      sessionId: 0,
      confirmedSessionId: 0,
      shown: saved,
      saved,
    });
  });

  it('numbers the sessions', () => {
    const first = editing();
    const second = startHomeFeatureEditing(cancelHomeFeatureEditing(first));

    expect(first.sessionId).toBe(FIRST);
    expect(second.sessionId).toBe(SECOND);
  });

  it("shows a session's moves without storing them", () => {
    const session = moveHomeFeatureInSession(editing(), History, 'more', FIRST);

    expect(session.isEditing).toBe(true);
    expect(session.shown).toEqual({
      home: [MemeCoin],
      more: [History, Watchlist],
    });
    expect(session.saved).toBe(saved);
  });

  it('stores what shows once the user confirms', () => {
    const moved = moveHomeFeatureInSession(editing(), History, 'more', FIRST);
    const session = confirmHomeFeatureEditing(moved);

    expect(session.isEditing).toBe(false);
    expect(session.shown).toBe(moved.shown);
    expect(session.saved).toBe(moved.shown);
  });

  it('goes back to what is stored when the session ends any other way', () => {
    const moved = moveHomeFeatureInSession(editing(), History, 'more', FIRST);
    const session = cancelHomeFeatureEditing(moved);

    expect(session.isEditing).toBe(false);
    expect(session.shown).toBe(saved);
    expect(session.saved).toBe(saved);
  });

  it('stores a move that lands after its session was confirmed', () => {
    const session = moveHomeFeatureInSession(
      confirmHomeFeatureEditing(editing()),
      History,
      'more',
      FIRST,
    );

    expect(session.isEditing).toBe(false);
    expect(session.shown).toEqual({
      home: [MemeCoin],
      more: [History, Watchlist],
    });
    expect(session.saved).toBe(session.shown);
  });

  it('drops a move that lands after its session was cancelled', () => {
    const cancelled = cancelHomeFeatureEditing(editing());

    expect(moveHomeFeatureInSession(cancelled, History, 'more', FIRST)).toBe(
      cancelled,
    );
  });

  it('keeps a cancelled move out of the session that follows', () => {
    // The arrow is tapped, editing is cancelled and started again, and only
    // then does the card finish its way out.
    const restarted = startHomeFeatureEditing(
      cancelHomeFeatureEditing(editing()),
    );
    const late = moveHomeFeatureInSession(restarted, History, 'more', FIRST);

    expect(late).toBe(restarted);
    // Confirming the new session stores nothing of the cancelled one.
    expect(confirmHomeFeatureEditing(late).saved).toBe(saved);
    // The new session's own moves still land.
    expect(
      moveHomeFeatureInSession(restarted, History, 'more', SECOND).shown,
    ).toEqual({ home: [MemeCoin], more: [History, Watchlist] });
  });

  it('stores a confirmed move that lands in the session that follows', () => {
    const restarted = startHomeFeatureEditing(
      confirmHomeFeatureEditing(editing()),
    );
    const late = moveHomeFeatureInSession(restarted, History, 'more', FIRST);
    const expected = { home: [MemeCoin], more: [History, Watchlist] };

    expect(late.isEditing).toBe(true);
    expect(late.saved).toEqual(expected);
    expect(late.shown).toEqual(expected);
    // Stored whatever becomes of the new session.
    expect(cancelHomeFeatureEditing(late).saved).toEqual(expected);
  });

  it('keeps a confirmed move apart from what the next session changed', () => {
    const restarted = moveHomeFeatureInSession(
      startHomeFeatureEditing(confirmHomeFeatureEditing(editing())),
      MemeCoin,
      'more',
      SECOND,
    );
    const late = moveHomeFeatureInSession(restarted, History, 'more', FIRST);

    expect(late.saved).toEqual({
      home: [MemeCoin],
      more: [History, Watchlist],
    });
    expect(late.shown).toEqual({
      home: [],
      more: [History, Watchlist, MemeCoin],
    });
  });

  it("stores a confirmed session's late move after a later one was cancelled", () => {
    const cancelled = cancelHomeFeatureEditing(
      startHomeFeatureEditing(confirmHomeFeatureEditing(editing())),
    );
    const late = moveHomeFeatureInSession(cancelled, History, 'more', FIRST);

    expect(late.saved).toEqual({
      home: [MemeCoin],
      more: [History, Watchlist],
    });
    expect(late.shown).toBe(late.saved);
    // The cancelled session's own late move is dropped.
    expect(moveHomeFeatureInSession(cancelled, History, 'more', SECOND)).toBe(
      cancelled,
    );
  });

  it('moves nothing before the first session', () => {
    const session = idle();

    expect(moveHomeFeatureInSession(session, History, 'more', 0)).toBe(session);
    expect(moveHomeFeatureInSession(session, History, 'more', FIRST)).toBe(
      session,
    );
  });

  it('returns the same session when nothing changes', () => {
    const session = editing();
    const notEditing = idle();

    expect(confirmHomeFeatureEditing(notEditing)).toBe(notEditing);
    expect(cancelHomeFeatureEditing(notEditing)).toBe(notEditing);
    expect(startHomeFeatureEditing(session)).toBe(session);
    // Already on that floor.
    expect(moveHomeFeatureInSession(session, Watchlist, 'more', FIRST)).toBe(
      session,
    );
    expect(moveHomeFeatureInSession(session, MemeCoin, 'home', FIRST)).toBe(
      session,
    );
  });
});

describe('canSwipeToSecondFloor', () => {
  it('always leads on outside edit mode', () => {
    expect(canSwipeToSecondFloor(false, true)).toBe(true);
    expect(canSwipeToSecondFloor(false, false)).toBe(true);
  });

  it('leads on in edit mode while More Features has a card', () => {
    expect(canSwipeToSecondFloor(true, true)).toBe(true);
  });

  it('does not in edit mode with every card on the Home', () => {
    expect(canSwipeToSecondFloor(true, false)).toBe(false);
  });
});

describe('getHomeFeatureEditFloorSwitch', () => {
  const editing = { editing: true, hasHomeCards: true, hasMoreCards: true };
  const idle = { ...editing, editing: false };

  it('stays when cards are left to edit on both floors', () => {
    expect(getHomeFeatureEditFloorSwitch(editing, editing)).toBeNull();
    expect(getHomeFeatureEditFloorSwitch(idle, editing)).toBeNull();
  });

  it('goes back to the Home once the last card of More Features is sent there', () => {
    expect(
      getHomeFeatureEditFloorSwitch(editing, {
        ...editing,
        hasMoreCards: false,
      }),
    ).toBe('home');
  });

  it("goes up to More Features once the Home's last card is sent away", () => {
    expect(
      getHomeFeatureEditFloorSwitch(editing, {
        ...editing,
        hasHomeCards: false,
      }),
    ).toBe('more');
  });

  it('goes up to More Features when editing starts on a Home without a card', () => {
    expect(
      getHomeFeatureEditFloorSwitch(
        { ...idle, hasHomeCards: false },
        { ...editing, hasHomeCards: false },
      ),
    ).toBe('more');
  });

  it('goes back to the Home when editing starts with More Features empty', () => {
    expect(
      getHomeFeatureEditFloorSwitch(
        { ...idle, hasMoreCards: false },
        { ...editing, hasMoreCards: false },
      ),
    ).toBe('home');
  });

  it('does not move again for a floor that was already empty', () => {
    const noHomeCards = { ...editing, hasHomeCards: false };
    const noMoreCards = { ...editing, hasMoreCards: false };
    expect(getHomeFeatureEditFloorSwitch(noHomeCards, noHomeCards)).toBeNull();
    expect(getHomeFeatureEditFloorSwitch(noMoreCards, noMoreCards)).toBeNull();
  });

  it('never moves outside edit mode', () => {
    expect(
      getHomeFeatureEditFloorSwitch(editing, {
        ...idle,
        hasHomeCards: false,
      }),
    ).toBeNull();
    expect(
      getHomeFeatureEditFloorSwitch(editing, {
        ...idle,
        hasMoreCards: false,
      }),
    ).toBeNull();
  });
});

describe('getHomeFeatureLeaveOffset', () => {
  const windowHeight = 852;
  const cardHeight = 96;

  it('sends a Home card down past the bottom edge by one card height', () => {
    // Top at 400: 452 to the bottom edge, then one more card height.
    expect(
      getHomeFeatureLeaveOffset('home', 400, windowHeight, cardHeight),
    ).toBe(452 + cardHeight);
  });

  it('sends a second-floor card up past the top edge by one card height', () => {
    // Top at 170: 266 until its bottom edge is off, then one more card height.
    expect(
      getHomeFeatureLeaveOffset('more', 170, windowHeight, cardHeight),
    ).toBe(-(266 + cardHeight));
  });

  it('still moves a card that is already past the edge', () => {
    expect(
      getHomeFeatureLeaveOffset('home', 900, windowHeight, cardHeight),
    ).toBe(cardHeight);
    expect(
      getHomeFeatureLeaveOffset('more', -200, windowHeight, cardHeight),
    ).toBe(-cardHeight);
  });

  it('crosses a whole window when the card could not be measured', () => {
    expect(
      getHomeFeatureLeaveOffset('home', null, windowHeight, cardHeight),
    ).toBe(windowHeight + cardHeight);
    expect(
      getHomeFeatureLeaveOffset('more', null, windowHeight, cardHeight),
    ).toBe(-(windowHeight + cardHeight));
  });
});
