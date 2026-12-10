import { zCreate } from '@/core/utils/reexports';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { logger } from '@/utils/logger';

type ScreenEntrySource = 'transitionEnd' | 'fallback' | 'unknown';

type ScreenEntryState = {
  /**
   * Route-keyed set of screens whose native screen has reported "appeared".
   * The value is intentionally an object, not a Map, so zustand selectors can
   * subscribe to one key without replacing the whole store.
   */
  enteredByRouteKey: Record<string, true>;
  markEntered: (routeKey: string, source?: ScreenEntrySource) => void;
  markExited: (routeKey: string) => void;
};

export const useScreenEntryStore = zCreate<ScreenEntryState>((set, get) => ({
  enteredByRouteKey: {},

  markEntered(routeKey, source = 'unknown') {
    if (get().enteredByRouteKey[routeKey]) {
      return;
    }

    if (isNonProductionDiagnosticsEnabled) {
      logger.info('[ScreenEntry] entered', { routeKey, source });
    }

    set(state => ({
      enteredByRouteKey: {
        ...state.enteredByRouteKey,
        [routeKey]: true,
      },
    }));
  },

  markExited(routeKey) {
    if (!get().enteredByRouteKey[routeKey]) {
      return;
    }

    set(state => {
      const next = { ...state.enteredByRouteKey };
      delete next[routeKey];
      return { enteredByRouteKey: next };
    });
  },
}));

export function useRouteEntered(routeKey: string) {
  return useScreenEntryStore(
    state => state.enteredByRouteKey[routeKey] === true,
  );
}
