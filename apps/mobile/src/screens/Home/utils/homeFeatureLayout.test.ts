import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  HOME_FEATURES,
  canSwipeToSecondFloor,
  cancelHomeFeatureEditing,
  confirmHomeFeatureEditing,
  getEmptyHomeFeatureChoices,
  getHomeFeatureEditFloorSwitch,
  getHomeFeatureEditSession,
  getHomeFeatureLayout,
  getHomeFeatureLeaveOffset,
  isHomeFeatureMovable,
  isSameHomeFeatureChoices,
  moveHomeFeature,
  moveHomeFeatureInSession,
  normalizeHomeFeatureChoices,
  startHomeFeatureEditing,
} from './homeFeatureLayout';

const {
  GasAccount,
  History,
  Watchlist,
  Approvals,
  Points,
  ConvertDust,
  MemeCoin,
  Swap,
  Bridge,
  Send,
  Receive,
  Perps,
  Lending,
  Stocks,
} = MultiHomeFeatTitle;

const PINNED = [Swap, Bridge, Send, Receive, Perps, Lending, Stocks];

describe('getHomeFeatureLayout', () => {
  it('starts with Gas deposit and Approvals on the second floor', () => {
    expect(getHomeFeatureLayout(getEmptyHomeFeatureChoices())).toEqual({
      home: [...PINNED, History, Watchlist, Points, ConvertDust, MemeCoin],
      more: [GasAccount, Approvals],
    });
  });

  it('keeps the Home grid order: Lending and Stocks after Perps, Memecoin last', () => {
    expect(getHomeFeatureLayout(getEmptyHomeFeatureChoices()).home).toEqual([
      Swap,
      Bridge,
      Send,
      Receive,
      Perps,
      Lending,
      Stocks,
      History,
      Watchlist,
      Points,
      ConvertDust,
      MemeCoin,
    ]);
  });

  it('takes a card the user sent away off Home', () => {
    const layout = getHomeFeatureLayout({ home: [], more: [Watchlist] });

    expect(layout.home).toEqual([
      ...PINNED,
      History,
      Points,
      ConvertDust,
      MemeCoin,
    ]);
    expect(layout.more).toEqual([GasAccount, Watchlist, Approvals]);
  });

  it('puts a card the user chose on Home', () => {
    const layout = getHomeFeatureLayout({ home: [Approvals], more: [] });

    expect(layout.home).toEqual([
      ...PINNED,
      History,
      Watchlist,
      Approvals,
      Points,
      ConvertDust,
      MemeCoin,
    ]);
    expect(layout.more).toEqual([GasAccount]);
  });

  it('shows each floor in the order of the full list, whatever the order of the choices', () => {
    const layout = getHomeFeatureLayout({
      home: [Approvals, GasAccount],
      more: [MemeCoin, History, Watchlist],
    });

    expect(layout.home).toEqual([
      ...PINNED,
      GasAccount,
      Approvals,
      Points,
      ConvertDust,
    ]);
    expect(layout.more).toEqual([History, Watchlist, MemeCoin]);
  });

  it("keeps a pinned card on Home against the user's choice", () => {
    // Stocks was a movable card in an earlier build of this branch, so a
    // stored choice for it can exist.
    const layout = getHomeFeatureLayout({
      home: [],
      more: [Swap, Lending, Stocks],
    });

    expect(layout.home.slice(0, PINNED.length)).toEqual(PINNED);
    expect(layout.more).toEqual([GasAccount, Approvals]);
  });

  it('counts a card chosen for both floors as on Home', () => {
    const layout = getHomeFeatureLayout({
      home: [Watchlist],
      more: [Watchlist],
    });

    expect(layout.home).toContain(Watchlist);
    expect(layout.more).not.toContain(Watchlist);
  });

  it('can empty either floor of movable cards', () => {
    expect(
      getHomeFeatureLayout({ home: [GasAccount, Approvals], more: [] }).more,
    ).toEqual([]);
    expect(
      getHomeFeatureLayout({
        home: [],
        more: [History, Watchlist, Points, ConvertDust, MemeCoin],
      }).home,
    ).toEqual(PINNED);
  });

  it('always accounts for every card exactly once', () => {
    const layout = getHomeFeatureLayout({
      home: [GasAccount],
      more: [History, Points],
    });
    const all = [...layout.home, ...layout.more];

    expect(all).toHaveLength(HOME_FEATURES.length);
    expect(new Set(all)).toEqual(new Set(HOME_FEATURES));
  });
});

describe('isHomeFeatureMovable', () => {
  it('keeps pinned and movable cards apart', () => {
    for (const key of PINNED) {
      expect(isHomeFeatureMovable(key)).toBe(false);
    }
    for (const key of HOME_FEATURES.filter(item => !PINNED.includes(item))) {
      expect(isHomeFeatureMovable(key)).toBe(true);
    }
  });

  it('does not let a card outside the list move', () => {
    expect(isHomeFeatureMovable(MultiHomeFeatTitle.Dapps)).toBe(false);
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
      GasAccount,
      History,
      Approvals,
    ]);
  });

  it('keeps a card that is moved back as a choice for that floor', () => {
    const away = moveHomeFeature(getEmptyHomeFeatureChoices(), History, 'more');
    const back = moveHomeFeature(away, History, 'home');

    // Not forgotten: the card stays on Home even if a later release starts
    // it on More Features.
    expect(back).toEqual({ home: [History], more: [] });
    expect(getHomeFeatureLayout(back)).toEqual(
      getHomeFeatureLayout(getEmptyHomeFeatureChoices()),
    );
  });

  it('brings a card that starts on the second floor to Home', () => {
    const moved = moveHomeFeature(
      getEmptyHomeFeatureChoices(),
      Approvals,
      'home',
    );

    expect(moved).toEqual({ home: [Approvals], more: [] });
    expect(getHomeFeatureLayout(moved).more).toEqual([GasAccount]);
  });

  it('keeps the choices in the order of the full list', () => {
    let choices = getEmptyHomeFeatureChoices();
    choices = moveHomeFeature(choices, MemeCoin, 'more');
    choices = moveHomeFeature(choices, History, 'more');
    choices = moveHomeFeature(choices, Approvals, 'home');
    choices = moveHomeFeature(choices, GasAccount, 'home');

    expect(choices).toEqual({
      home: [GasAccount, Approvals],
      more: [History, MemeCoin],
    });
  });

  it('returns the same choices when there is nothing to move', () => {
    const choices = getEmptyHomeFeatureChoices();

    // A pinned card never moves.
    expect(moveHomeFeature(choices, Swap, 'more')).toBe(choices);
    // Already on the target floor.
    expect(moveHomeFeature(choices, History, 'home')).toBe(choices);
    expect(moveHomeFeature(choices, GasAccount, 'more')).toBe(choices);
  });

  it('does not mutate its input', () => {
    const choices = { home: [Approvals], more: [History] };
    const snapshot = JSON.parse(JSON.stringify(choices));

    moveHomeFeature(choices, Watchlist, 'more');
    moveHomeFeature(choices, History, 'home');

    expect(choices).toEqual(snapshot);
  });
});

describe('normalizeHomeFeatureChoices', () => {
  it('keeps valid stored choices as they are', () => {
    const stored = { home: [GasAccount, Approvals], more: [History, MemeCoin] };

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
        home: [Approvals, 'Removed Feature', GasAccount, Approvals],
        more: [MemeCoin, History, MemeCoin],
      }),
    ).toEqual({ home: [GasAccount, Approvals], more: [History, MemeCoin] });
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
    // As if Points, Convert Dust, Memecoin and Approvals shipped after these
    // choices were saved: they show where they start.
    const layout = getHomeFeatureLayout(
      normalizeHomeFeatureChoices({ home: [GasAccount], more: [History] }),
    );

    expect(layout.home).toEqual([
      ...PINNED,
      GasAccount,
      Watchlist,
      Points,
      ConvertDust,
      MemeCoin,
    ]);
    expect(layout.more).toEqual([History, Approvals]);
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
  const saved = { home: [GasAccount], more: [Watchlist] };
  const editing = () =>
    startHomeFeatureEditing(getHomeFeatureEditSession(saved));

  it('shows what is stored until the cards are edited', () => {
    expect(getHomeFeatureEditSession(saved)).toEqual({
      isEditing: false,
      shown: saved,
      saved,
      keepsLateMoves: false,
    });
  });

  it("shows a session's moves without storing them", () => {
    const session = moveHomeFeatureInSession(editing(), History, 'more');

    expect(session.isEditing).toBe(true);
    expect(session.shown).toEqual({
      home: [GasAccount],
      more: [History, Watchlist],
    });
    expect(session.saved).toBe(saved);
  });

  it('stores what shows once the user confirms', () => {
    const moved = moveHomeFeatureInSession(editing(), History, 'more');
    const session = confirmHomeFeatureEditing(moved);

    expect(session.isEditing).toBe(false);
    expect(session.shown).toBe(moved.shown);
    expect(session.saved).toBe(moved.shown);
  });

  it('goes back to what is stored when the session ends any other way', () => {
    const moved = moveHomeFeatureInSession(editing(), History, 'more');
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
    );

    expect(session.isEditing).toBe(false);
    expect(session.shown).toEqual({
      home: [GasAccount],
      more: [History, Watchlist],
    });
    expect(session.saved).toBe(session.shown);
  });

  it('drops a move that lands after its session was cancelled', () => {
    const cancelled = cancelHomeFeatureEditing(editing());

    expect(moveHomeFeatureInSession(cancelled, History, 'more')).toBe(
      cancelled,
    );
  });

  it('drops a late move once a later session was cancelled', () => {
    const confirmed = confirmHomeFeatureEditing(editing());
    const cancelled = cancelHomeFeatureEditing(
      startHomeFeatureEditing(confirmed),
    );

    expect(moveHomeFeatureInSession(cancelled, History, 'more')).toBe(
      cancelled,
    );
  });

  it('moves nothing before the first session', () => {
    const session = getHomeFeatureEditSession(saved);

    expect(moveHomeFeatureInSession(session, History, 'more')).toBe(session);
  });

  it('returns the same session when nothing changes', () => {
    const idle = getHomeFeatureEditSession(saved);
    const session = editing();

    expect(confirmHomeFeatureEditing(idle)).toBe(idle);
    expect(cancelHomeFeatureEditing(idle)).toBe(idle);
    expect(startHomeFeatureEditing(session)).toBe(session);
    // Pinned, and already on that floor.
    expect(moveHomeFeatureInSession(session, Swap, 'more')).toBe(session);
    expect(moveHomeFeatureInSession(session, GasAccount, 'home')).toBe(session);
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

  it("goes up to More Features once the Home's last movable card is sent away", () => {
    expect(
      getHomeFeatureEditFloorSwitch(editing, {
        ...editing,
        hasHomeCards: false,
      }),
    ).toBe('more');
  });

  it('goes up to More Features when editing starts on a Home with nothing to move', () => {
    expect(
      getHomeFeatureEditFloorSwitch(
        { ...idle, hasHomeCards: false },
        { ...editing, hasHomeCards: false },
      ),
    ).toBe('more');
  });

  it('stays on the Home when editing starts with More Features empty', () => {
    expect(
      getHomeFeatureEditFloorSwitch(
        { ...idle, hasMoreCards: false },
        { ...editing, hasMoreCards: false },
      ),
    ).toBeNull();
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
