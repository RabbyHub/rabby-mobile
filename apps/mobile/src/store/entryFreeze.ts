import { zCreate } from '@/core/utils/reexports';

export type EntryFreezeSetting = {
  appVersion: string;
  enabled: boolean;
};

type EntryFreezeState = {
  entryFreeze: EntryFreezeSetting;
  hydrate: (setting: unknown, currentAppVersion: string) => void;
  setEnabled: (enabled: boolean) => void;
};

const defaultEntryFreezeSetting: EntryFreezeSetting = {
  appVersion: '',
  enabled: true,
};

function resolveEntryFreezeSetting(
  value: unknown,
  currentAppVersion: string,
): EntryFreezeSetting {
  if (!value || typeof value !== 'object') {
    return { appVersion: currentAppVersion, enabled: true };
  }

  const raw = value as Partial<EntryFreezeSetting>;
  if (raw.appVersion !== currentAppVersion) {
    return { appVersion: currentAppVersion, enabled: true };
  }

  return {
    appVersion: currentAppVersion,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
  };
}

/**
 * In-memory only: the navigation/HOC import graph must stay lightweight.
 * Persistence is a separate side-effect module loaded at app startup.
 */
export const entryFreezeStore = zCreate<EntryFreezeState>((set, get) => ({
  entryFreeze: defaultEntryFreezeSetting,

  hydrate(setting, currentAppVersion) {
    set({
      entryFreeze: resolveEntryFreezeSetting(setting, currentAppVersion),
    });
  },

  setEnabled(enabled) {
    set(state => ({
      entryFreeze: {
        ...state.entryFreeze,
        enabled,
      },
    }));
  },
}));

export function getEntryFreezeEnabled() {
  return entryFreezeStore.getState().entryFreeze.enabled;
}

export function setEntryFreezeEnabled(enabled: boolean) {
  entryFreezeStore.getState().setEnabled(enabled);
  return enabled;
}

export function useEntryFreezeEnabled() {
  return entryFreezeStore(state => state.entryFreeze.enabled);
}
