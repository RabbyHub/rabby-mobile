import { openapi } from '@/core/request';

export type PerpsEventType =
  | 'transfer_pause'
  | 'delisting'
  | 'corporate_action'
  | 'maintenance'
  | 'listing';

/** One item of `GET /v1/token/hyperliquid_events`. */
export type PerpsEvent = {
  id: string;
  type: PerpsEventType | string;
  type_label: string;
  /** May contain `{time}` placeholders filled from `start_at`. */
  title: string;
  content: string;
  /** UTC seconds. */
  start_at: number | null;
  end_at: number | null;
  /** HL coin names, e.g. `BTC` or `xyz:SNXX`. */
  symbols: string[];
  source_url: string;
};

const SUPPORTED_LANGS = [
  'en-US',
  'zh-CN',
  'de-DE',
  'es-ES',
  'fr-FR',
  'pt-PT',
  'ru-RU',
] as const;

export const toPerpsEventsLang = (language?: string | null) =>
  SUPPORTED_LANGS.find(
    lang => lang.toLowerCase() === language?.replace('_', '-').toLowerCase(),
  ) ?? 'en-US';

const toText = (value: unknown) => (typeof value === 'string' ? value : '');

const toSeconds = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * The response is remote data. An item that cannot be keyed or titled is
 * dropped; every other field falls back to its empty value (production does
 * not return `type_label` yet).
 */
const toPerpsEvent = (raw: unknown): PerpsEvent | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const item = raw as Record<string, unknown>;
  if (
    typeof item.id !== 'string' ||
    !item.id ||
    typeof item.type !== 'string' ||
    typeof item.title !== 'string'
  ) {
    return null;
  }
  return {
    id: item.id,
    type: item.type,
    type_label: toText(item.type_label),
    title: item.title,
    content: toText(item.content),
    start_at: toSeconds(item.start_at),
    end_at: toSeconds(item.end_at),
    symbols: Array.isArray(item.symbols)
      ? item.symbols.filter(
          (symbol): symbol is string => typeof symbol === 'string',
        )
      : [],
    source_url: toText(item.source_url),
  };
};

/** Validates a `hyperliquid_events` response body. */
export const parsePerpsEvents = (data: unknown) => {
  // An unexpected body is a failure, not "no events": callers keep their
  // last list and the dismissals that belong to it.
  if (!Array.isArray(data)) {
    throw new Error('Unexpected hyperliquid_events response');
  }
  return data
    .map(toPerpsEvent)
    .filter((event): event is PerpsEvent => event !== null);
};

export async function fetchPerpsEvents(language?: string | null) {
  const { data } = await openapi.request.get<unknown>(
    '/v1/token/hyperliquid_events',
    { params: { lang: toPerpsEventsLang(language) }, timeout: 10000 },
  );
  return parsePerpsEvents(data);
}
