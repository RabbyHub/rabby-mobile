import { fetchPerpsEvents, type PerpsEvent } from '@/core/apis/perpsEvents';
import { zustandByMMKV } from '@/core/storage/mmkv';
import { zCreate } from '@/core/utils/reexports';
import {
  getPerpsAnnouncementScenarioSource,
  registerPerpsAnnouncementScenarioHandlers,
} from '@/devtools/perpsAnnouncementScenarios/source';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { pickPerpsAnnouncement } from '@/utils/perpsAnnouncement';
import { useFocusEffect } from '@react-navigation/native';
import i18next from 'i18next';
import { isEqual } from 'lodash';
import { useCallback, useMemo } from 'react';
import { AppState } from 'react-native';

/** The backend caches for 60s; refetching sooner cannot return new data. */
const REFRESH_INTERVAL_MS = 60 * 1000;
/** A failed request waits this long instead of retrying on every focus. */
const RETRY_INTERVAL_MS = 15 * 1000;

// Only the rendered list lives in the store: a refresh that changes nothing
// notifies no screen.
const eventsStore = zCreate<{ events: PerpsEvent[] }>(() => ({ events: [] }));

const dismissedStore = zustandByMMKV<{ ids: Record<string, true> }>(
  '@PerpsAnnouncementDismissed',
  { ids: {} },
);

let pending: Promise<void> | null = null;
/** The earliest time the list may be requested again for `lang`. */
let nextRefresh: { at: number; lang: string } | null = null;

export const refreshPerpsAnnouncements = () => {
  const lang = i18next.language || 'en-US';
  if (pending || (nextRefresh?.lang === lang && Date.now() < nextRefresh.at)) {
    return pending ?? Promise.resolve();
  }
  // Non-production builds may serve a local test scenario instead.
  const scenario = getPerpsAnnouncementScenarioSource();
  pending = (scenario ? scenario.load() : fetchPerpsEvents(lang))
    .then(events => {
      nextRefresh = { at: Date.now() + REFRESH_INTERVAL_MS, lang };
      eventsStore.setState(prev =>
        isEqual(prev.events, events) ? prev : { events },
      );
      // Ids of events the backend no longer returns can never show again.
      const liveIds = new Set(events.map(event => event.id));
      dismissedStore.setState(prev => {
        const ids = Object.keys(prev.ids).filter(id => liveIds.has(id));
        return ids.length === Object.keys(prev.ids).length
          ? prev
          : { ids: Object.fromEntries(ids.map(id => [id, true as const])) };
      });
    })
    .catch(() => {
      // The endpoint is optional for Perps; keep the last known list.
      nextRefresh = { at: Date.now() + RETRY_INTERVAL_MS, lang };
    })
    .finally(() => {
      pending = null;
    });
  return pending;
};

registerPerpsAnnouncementScenarioHandlers({
  refetch: async () => {
    await pending;
    nextRefresh = null;
    await refreshPerpsAnnouncements();
  },
  resetDismissed: () => dismissedStore.setState({ ids: {} }),
});

export const dismissPerpsAnnouncement = (id: string) => {
  dismissedStore.setState(prev =>
    prev.ids[id] ? prev : { ids: { ...prev.ids, [id]: true } },
  );
};

const selectHeldCoinsKey = (state: ReturnType<typeof perpsStore.getState>) =>
  (state.currentClearinghouseState?.assetPositions ?? [])
    .map(item => item.position.coin)
    .sort()
    .join('\n');

/**
 * The single Perps announcement for the focused screen. Refreshes on focus and
 * whenever the app returns to the foreground; events and dismissals are shared
 * by Simple, Pro and Market Detail. A listing for `currentCoin` is skipped:
 * the screen already shows that market.
 */
export const usePerpsAnnouncement = (
  currentCoin?: string,
): PerpsEvent | null => {
  useFocusEffect(
    useCallback(() => {
      refreshPerpsAnnouncements();
      const subscription = AppState.addEventListener('change', status => {
        if (status === 'active') {
          refreshPerpsAnnouncements();
        }
      });
      return () => subscription.remove();
    }, []),
  );
  const events = eventsStore(state => state.events);
  const dismissedIds = dismissedStore(state => state.ids);
  const heldCoinsKey = perpsStore(selectHeldCoinsKey);

  return useMemo(
    () =>
      pickPerpsAnnouncement({
        currentCoin,
        dismissedIds,
        events,
        heldCoins: new Set(heldCoinsKey ? heldCoinsKey.split('\n') : []),
      }),
    [currentCoin, dismissedIds, events, heldCoinsKey],
  );
};
