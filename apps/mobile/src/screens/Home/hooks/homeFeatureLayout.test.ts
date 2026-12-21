import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  HOME_FEATURE_CHOICES_VERSION,
  getHomeFeatureLayout,
} from '../utils/homeFeatureLayout';

const STORAGE_KEY = '@home.featureLayout';

// What MMKV holds, by key: the stores' JSON as persist writes it.
const mockStorage = new Map<string, string>();

jest.mock('@/core/utils/reexports', () => ({
  zCreate: jest.requireActual('zustand').create,
}));

// The real persist middleware over the map above, with the options the
// layout store passes.
jest.mock('@/core/storage/mmkv', () => {
  const { create } = jest.requireActual('zustand');
  const { persist, createJSONStorage } =
    jest.requireActual('zustand/middleware');
  return {
    MMKVStorageStrategy: { compatJson: 'compatJson' },
    zustandByMMKV: (
      key: string,
      initialState: object,
      options: { version?: number; migrate?: (...args: any[]) => any },
    ) =>
      create(
        persist(() => initialState, {
          name: key,
          ...(options.version !== undefined && { version: options.version }),
          ...(options.migrate && { migrate: options.migrate }),
          storage: createJSONStorage(() => ({
            getItem: (name: string) => mockStorage.get(name) ?? null,
            setItem: (name: string, value: string) => {
              mockStorage.set(name, value);
            },
            removeItem: (name: string) => {
              mockStorage.delete(name);
            },
          })),
        }),
      ),
  };
});

type LayoutModule = typeof import('./homeFeatureLayout');

/** Starts the app on what was stored, as a fresh module. */
function launchWith(stored: { state: unknown; version: number } | null) {
  mockStorage.clear();
  if (stored) {
    mockStorage.set(STORAGE_KEY, JSON.stringify(stored));
  }
  let loaded: LayoutModule | undefined;
  jest.isolateModules(() => {
    loaded = require('./homeFeatureLayout');
  });
  return loaded!;
}

function readStored() {
  const raw = mockStorage.get(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

const { GasAccount, Lending, Watchlist, Points, MemeCoin } = MultiHomeFeatTitle;

describe('stored home feature choices', () => {
  it('keeps every card on Home after the upgrade for someone who had put them all there', () => {
    launchWith({
      state: { home: [GasAccount, Lending, Watchlist, Points], more: [] },
      version: 0,
    });
    const after = readStored();

    expect(after.version).toBe(HOME_FEATURE_CHOICES_VERSION);
    expect(after.state.home).toContain(MemeCoin);
    expect(getHomeFeatureLayout(after.state).more).not.toContain(MemeCoin);
  });

  it('upgrades only once: choices stored with this version are kept', () => {
    const state = { home: [Lending, Watchlist, Points], more: [] };
    launchWith({ state, version: HOME_FEATURE_CHOICES_VERSION });
    const after = readStored();

    expect(after).toEqual({ state, version: HOME_FEATURE_CHOICES_VERSION });
    expect(getHomeFeatureLayout(after.state).more).toContain(MemeCoin);
  });

  it("stores a new install's first choices with this version", () => {
    const { homeFeatureLayoutApi } = launchWith(null);
    expect(readStored()).toBeNull();

    homeFeatureLayoutApi.startEditing();
    homeFeatureLayoutApi.move(MemeCoin, 'home');
    homeFeatureLayoutApi.confirmEditing();

    expect(readStored()).toEqual({
      state: { home: [MemeCoin], more: [] },
      version: HOME_FEATURE_CHOICES_VERSION,
    });
  });
});
