import type { MultiHomeFeatTitle } from '@/constant/newStyle';
import { MMKVStorageStrategy, zustandByMMKV } from '@/core/storage/mmkv';
import { zCreate } from '@/core/utils/reexports';
import {
  cancelHomeFeatureEditing,
  confirmHomeFeatureEditing,
  getEmptyHomeFeatureChoices,
  getHomeFeatureEditSession,
  getHomeFeatureLayout,
  isHomeFeatureMovable,
  isSameHomeFeatureChoices,
  moveHomeFeatureInSession,
  normalizeHomeFeatureChoices,
  startHomeFeatureEditing,
  type HomeFeatureChoices,
  type HomeFeatureEditSession,
  type HomeFeatureLayout,
  type HomeFeaturePlace,
} from '../utils/homeFeatureLayout';

/**
 * What the user chose by hand, as last confirmed. This is the storage; the
 * screen reads `homeFeatureStore` below.
 */
const savedChoicesStore = zustandByMMKV<HomeFeatureChoices>(
  '@home.featureLayout',
  getEmptyHomeFeatureChoices(),
  { storage: MMKVStorageStrategy.compatJson },
);

// Clean what was stored once at load, so nothing has to guard against it
// later.
const storedChoices = savedChoicesStore.getState();
const normalizedChoices = normalizeHomeFeatureChoices(storedChoices);
if (!isSameHomeFeatureChoices(storedChoices, normalizedChoices)) {
  savedChoicesStore.setState(normalizedChoices, true);
}

/**
 * What is on screen: the choices the cards are laid out from, and whether
 * they are being edited. A session state: it starts from what is stored and
 * never survives a restart.
 */
const homeFeatureStore = zCreate<HomeFeatureEditSession>(() =>
  getHomeFeatureEditSession(savedChoicesStore.getState()),
);

// Only what the user confirmed reaches the storage.
homeFeatureStore.subscribe(state => {
  if (state.saved !== savedChoicesStore.getState()) {
    savedChoicesStore.setState(state.saved, true);
  }
});

// The two floors' card lists are worked out from the choices once per
// change, so every selector below hands out the same arrays until a card
// moves: stable references, no per-render filtering.
let layoutChoices: HomeFeatureChoices | null = null;
let layout: HomeFeatureLayout = { home: [], more: [] };
function selectLayout(session: HomeFeatureEditSession) {
  if (session.shown !== layoutChoices) {
    layoutChoices = session.shown;
    layout = getHomeFeatureLayout(session.shown);
  }
  return layout;
}

/** Every card of one floor, pinned ones included, in display order. */
export function useHomeFeatures(place: HomeFeaturePlace) {
  return homeFeatureStore(state => selectLayout(state)[place]);
}

export function useHasMoreHomeFeatures() {
  return homeFeatureStore(state => selectLayout(state).more.length > 0);
}

/** Whether the Home still has a card that can be sent to "More Features". */
export function useHasMovableFeaturesOnHome() {
  return homeFeatureStore(state =>
    selectLayout(state).home.some(isHomeFeatureMovable),
  );
}

export function useIsHomeFeatureEditing() {
  return homeFeatureStore(state => state.isEditing);
}

export const homeFeatureLayoutApi = {
  /**
   * Move a card to the other floor. Returns false when the card stays where
   * it is: its session ended unconfirmed while it was on its way.
   */
  move(key: MultiHomeFeatTitle, to: HomeFeaturePlace) {
    const before = homeFeatureStore.getState().shown;
    homeFeatureStore.setState(state =>
      moveHomeFeatureInSession(state, key, to),
    );
    return homeFeatureStore.getState().shown !== before;
  },
  isEditing() {
    return homeFeatureStore.getState().isEditing;
  },
  startEditing() {
    homeFeatureStore.setState(startHomeFeatureEditing);
  },
  /** The check button: keep the session's moves. */
  confirmEditing() {
    homeFeatureStore.setState(confirmHomeFeatureEditing);
  },
  /** Any other way out of the session: drop its moves. */
  cancelEditing() {
    homeFeatureStore.setState(cancelHomeFeatureEditing);
  },
};
