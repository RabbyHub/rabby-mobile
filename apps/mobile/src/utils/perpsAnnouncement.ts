import type { PerpsEvent } from '@/core/apis/perpsEvents';
import dayjs from 'dayjs';

export type PerpsAnnouncementTone = 'danger' | 'warning' | 'success';

const TONE_BY_TYPE: Record<string, PerpsAnnouncementTone> = {
  delisting: 'danger',
  corporate_action: 'danger',
  transfer_pause: 'warning',
  maintenance: 'warning',
  listing: 'success',
};

const TONE_PRIORITY: Record<PerpsAnnouncementTone, number> = {
  danger: 0,
  warning: 1,
  success: 2,
};

/** Events only shown to accounts holding one of the event's symbols. */
const HOLDER_ONLY_TYPES = new Set(['delisting', 'corporate_action']);

export const getPerpsAnnouncementTone = (
  type: string,
): PerpsAnnouncementTone | null => TONE_BY_TYPE[type] ?? null;

/**
 * Picks the single announcement to show: known types only, not dismissed,
 * holder-only types restricted to held symbols, a listing skipped on the
 * screen already showing its market, then red > orange > green. Within a tone
 * the backend order (newest first) is kept.
 */
export const pickPerpsAnnouncement = ({
  currentCoin,
  dismissedIds,
  events,
  heldCoins,
}: {
  /** The market the screen shows; its listing has nothing to open. */
  currentCoin?: string;
  dismissedIds: Readonly<Record<string, true>>;
  events: readonly PerpsEvent[];
  heldCoins: ReadonlySet<string>;
}): PerpsEvent | null => {
  let picked: PerpsEvent | null = null;
  let pickedPriority = Number.POSITIVE_INFINITY;
  for (const event of events) {
    const tone = getPerpsAnnouncementTone(event.type);
    if (!tone || dismissedIds[event.id]) {
      continue;
    }
    if (
      HOLDER_ONLY_TYPES.has(event.type) &&
      !event.symbols.some(symbol => heldCoins.has(symbol))
    ) {
      continue;
    }
    if (
      event.type === 'listing' &&
      currentCoin &&
      event.symbols.includes(currentCoin)
    ) {
      continue;
    }
    const priority = TONE_PRIORITY[tone];
    if (priority < pickedPriority) {
      picked = event;
      pickedPriority = priority;
    }
  }
  return picked;
};

const formatPerpsAnnouncementTime = (seconds: number, language?: string) => {
  const date = new Date(seconds * 1000);
  try {
    return new Intl.DateTimeFormat(language || 'en-US', {
      day: 'numeric',
      hour: '2-digit',
      hourCycle: 'h23',
      minute: '2-digit',
      month: 'short',
    }).format(date);
  } catch {
    return dayjs(date).format('MMM D, HH:mm');
  }
};

/** Replaces every `{time}` with the user's local start time. */
export const formatPerpsAnnouncementTitle = (
  event: Pick<PerpsEvent, 'start_at' | 'title'>,
  language?: string,
) => {
  if (!event.title.includes('{time}') || event.start_at == null) {
    return event.title;
  }
  const time = formatPerpsAnnouncementTime(event.start_at, language);
  return event.title.split('{time}').join(time);
};
