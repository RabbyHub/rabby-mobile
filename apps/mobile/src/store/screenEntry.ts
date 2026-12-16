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
  /**
   * Time (performance.now()) at which the route-entry signal arrived. Kept
   * separately from the boolean map so diagnostics can measure the delay
   * between the native entry event and the first rendered frame.
   */
  enteredAtByRouteKey: Record<string, number>;
  markEntered: (routeKey: string, source?: ScreenEntrySource) => void;
  markExited: (routeKey: string) => void;
};

export const useScreenEntryStore = zCreate<ScreenEntryState>((set, get) => ({
  enteredByRouteKey: {},
  enteredAtByRouteKey: {},

  markEntered(routeKey, source = 'unknown') {
    if (get().enteredByRouteKey[routeKey]) {
      return;
    }

    const enteredAt = performance.now();

    if (isNonProductionDiagnosticsEnabled) {
      logger.info('[ScreenEntry] entered', { routeKey, source });
    }

    set(state => ({
      enteredByRouteKey: {
        ...state.enteredByRouteKey,
        [routeKey]: true,
      },
      enteredAtByRouteKey: {
        ...state.enteredAtByRouteKey,
        [routeKey]: enteredAt,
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
      const nextEnteredAt = { ...state.enteredAtByRouteKey };
      delete nextEnteredAt[routeKey];
      return {
        enteredByRouteKey: next,
        enteredAtByRouteKey: nextEnteredAt,
      };
    });
  },
}));

export function useRouteEntered(routeKey: string) {
  return useScreenEntryStore(
    state => state.enteredByRouteKey[routeKey] === true,
  );
}

export function useRouteEnteredAt(routeKey: string) {
  return useScreenEntryStore(state => state.enteredAtByRouteKey[routeKey]);
}
