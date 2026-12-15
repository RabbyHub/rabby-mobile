import { fetchPerpsEvents, type PerpsEvent } from '@/core/apis/perpsEvents';
import { zustandByMMKV } from '@/core/storage/mmkv';
import { zCreate } from '@/core/utils/reexports';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { pickPerpsAnnouncement } from '@/utils/perpsAnnouncement';
import { useFocusEffect } from '@react-navigation/native';
import i18next from 'i18next';
import { useCallback, useMemo } from 'react';

/** The backend caches for 60s; refetching sooner cannot return new data. */
const REFRESH_INTERVAL_MS = 60 * 1000;

type PerpsAnnouncementEventsState = {
  events: PerpsEvent[];
  fetchedAt: number;
  lang: string | null;
};

const eventsStore = zCreate<PerpsAnnouncementEventsState>(() => ({
  events: [],
  fetchedAt: 0,
  lang: null,
}));

const dismissedStore = zustandByMMKV<{ ids: Record<string, true> }>(
  '@PerpsAnnouncementDismissed',
  { ids: {} },
);

let pending: Promise<void> | null = null;

export const refreshPerpsAnnouncements = () => {
  const lang = i18next.language || 'en-US';
  const { fetchedAt, lang: fetchedLang } = eventsStore.getState();
  if (
    pending ||
    (fetchedLang === lang && Date.now() - fetchedAt < REFRESH_INTERVAL_MS)
  ) {
    return pending ?? Promise.resolve();
  }
  pending = fetchPerpsEvents(lang)
    .then(events => {
      eventsStore.setState({ events, fetchedAt: Date.now(), lang });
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
    })
    .finally(() => {
      pending = null;
    });
  return pending;
};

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
 * The single Perps announcement for the focused screen. Fetches on focus;
 * events and dismissals are shared by Simple, Pro and Market Detail.
 */
export const usePerpsAnnouncement = (): PerpsEvent | null => {
  useFocusEffect(
    useCallback(() => {
      refreshPerpsAnnouncements();
    }, []),
  );
  const events = eventsStore(state => state.events);
  const dismissedIds = dismissedStore(state => state.ids);
  const heldCoinsKey = perpsStore(selectHeldCoinsKey);

  return useMemo(
    () =>
      pickPerpsAnnouncement({
        dismissedIds,
        events,
        heldCoins: new Set(heldCoinsKey ? heldCoinsKey.split('\n') : []),
      }),
    [dismissedIds, events, heldCoinsKey],
  );
};
