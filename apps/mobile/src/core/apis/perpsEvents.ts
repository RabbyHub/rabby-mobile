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

export async function fetchPerpsEvents(language?: string | null) {
  const { data } = await openapi.request.get<PerpsEvent[]>(
    '/v1/token/hyperliquid_events',
    { params: { lang: toPerpsEventsLang(language) }, timeout: 10000 },
  );
  return Array.isArray(data) ? data : [];
}
