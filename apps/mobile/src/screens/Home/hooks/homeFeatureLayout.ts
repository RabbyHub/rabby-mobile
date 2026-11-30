import type { MultiHomeFeatTitle } from '@/constant/newStyle';
import { MMKVStorageStrategy, zustandByMMKV } from '@/core/storage/mmkv';
import { zCreate } from '@/core/utils/reexports';
import {
  getEmptyHomeFeatureChoices,
  getHomeFeatureLayout,
  isHomeFeatureMovable,
  isSameHomeFeatureChoices,
  moveHomeFeature,
  normalizeHomeFeatureChoices,
  type HomeFeatureChoices,
  type HomeFeatureLayout,
  type HomeFeaturePlace,
} from '../utils/homeFeatureLayout';

/** What the user chose by hand. Where the cards show is derived from it. */
const homeFeatureChoicesStore = zustandByMMKV<HomeFeatureChoices>(
  '@home.featureLayout',
  getEmptyHomeFeatureChoices(),
  { storage: MMKVStorageStrategy.compatJson },
);

// Clean what was stored once at load, so nothing has to guard against it
// later.
const storedChoices = homeFeatureChoicesStore.getState();
const normalizedChoices = normalizeHomeFeatureChoices(storedChoices);
if (!isSameHomeFeatureChoices(storedChoices, normalizedChoices)) {
  homeFeatureChoicesStore.setState(normalizedChoices, true);
}

// The two floors' card lists are worked out from the choices once per
// change, so every selector below hands out the same arrays until a card
// moves: stable references, no per-render filtering.
let layoutChoices: HomeFeatureChoices | null = null;
let layout: HomeFeatureLayout = { home: [], more: [] };
function selectLayout(choices: HomeFeatureChoices) {
  if (choices !== layoutChoices) {
    layoutChoices = choices;
    layout = getHomeFeatureLayout(choices);
  }
  return layout;
}

/** Every card of one floor, pinned ones included, in display order. */
export function useHomeFeatures(place: HomeFeaturePlace) {
  return homeFeatureChoicesStore(state => selectLayout(state)[place]);
}

export function useHasMoreHomeFeatures() {
  return homeFeatureChoicesStore(state => selectLayout(state).more.length > 0);
}

/** Whether the Home still has a card that can be sent to "More Features". */
export function useHasMovableFeaturesOnHome() {
  return homeFeatureChoicesStore(state =>
    selectLayout(state).home.some(isHomeFeatureMovable),
  );
}

/** Edit mode is a session state: it never survives a restart. */
const homeFeatureEditStore = zCreate<{ isEditing: boolean }>(() => ({
  isEditing: false,
}));

export function useIsHomeFeatureEditing() {
  return homeFeatureEditStore(state => state.isEditing);
}

export const homeFeatureLayoutApi = {
  move(key: MultiHomeFeatTitle, to: HomeFeaturePlace) {
    homeFeatureChoicesStore.setState(state => moveHomeFeature(state, key, to));
  },
  isEditing() {
    return homeFeatureEditStore.getState().isEditing;
  },
  startEditing() {
    if (!homeFeatureEditStore.getState().isEditing) {
      homeFeatureEditStore.setState({ isEditing: true });
    }
  },
  stopEditing() {
    if (homeFeatureEditStore.getState().isEditing) {
      homeFeatureEditStore.setState({ isEditing: false });
    }
  },
};
