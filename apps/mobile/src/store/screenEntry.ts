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
  /**
   * Time (performance.now()) at which the destination screen started its
   * native transition. The white-screen clock starts here, not at route mount,
   * because the outgoing screen is still visible until the transition begins.
   */
  transitionStartedAtByRouteKey: Record<string, number>;
  markEntered: (routeKey: string, source?: ScreenEntrySource) => void;
  markTransitionStarted: (routeKey: string) => void;
  markExited: (routeKey: string) => void;
};

export const useScreenEntryStore = zCreate<ScreenEntryState>((set, get) => ({
  enteredByRouteKey: {},
  enteredAtByRouteKey: {},
  transitionStartedAtByRouteKey: {},

  markTransitionStarted(routeKey) {
    if (get().transitionStartedAtByRouteKey[routeKey] != null) {
      return;
    }

    const transitionStartedAt = performance.now();

    set(state => ({
      transitionStartedAtByRouteKey: {
        ...state.transitionStartedAtByRouteKey,
        [routeKey]: transitionStartedAt,
      },
    }));
  },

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
    if (
      !get().enteredByRouteKey[routeKey] &&
      get().transitionStartedAtByRouteKey[routeKey] == null
    ) {
      return;
    }

    set(state => {
      const next = { ...state.enteredByRouteKey };
      delete next[routeKey];
      const nextEnteredAt = { ...state.enteredAtByRouteKey };
      delete nextEnteredAt[routeKey];
      const nextTransitionStartedAt = {
        ...state.transitionStartedAtByRouteKey,
      };
      delete nextTransitionStartedAt[routeKey];
      return {
        enteredByRouteKey: next,
        enteredAtByRouteKey: nextEnteredAt,
        transitionStartedAtByRouteKey: nextTransitionStartedAt,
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

export function useRouteTransitionStartedAt(routeKey: string) {
  return useScreenEntryStore(
    state => state.transitionStartedAtByRouteKey[routeKey],
  );
}
