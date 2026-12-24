// The entry point for Mixpanel event reporting. Call sites import track()
// from here, never the SDK client in ./mixpanel, so every event gets checked
// names and properties and the redaction below. GA is separate: its screen
// views stay in ./ga4, with their own event names.
import { mixpanel, type MixpanelEventProperties } from './mixpanel';

// Fails to compile if an event's properties are not MixpanelEventProperties.
type EventMap<T extends Record<string, MixpanelEventProperties>> = T;

/**
 * Ids of the Home's controls and feature cards. An id stays the same when the
 * entry is renamed, so its history carries on; `entry_name` follows the name.
 */
export type HomeEntryId =
  | 'balance_visibility'
  | 'header_feedback'
  | 'header_add'
  | 'header_settings'
  | 'header_edit'
  | 'portfolio_expand'
  | 'balance_change_24h'
  | 'wallet_selector'
  | 'deposit_assets_card'
  | 'swap'
  | 'bridge'
  | 'send'
  | 'receive'
  | 'perps'
  | 'transactions'
  | 'stocks'
  | 'approvals'
  | 'memecoin'
  | 'watchlist'
  | 'lending'
  | 'gas_deposit'
  | 'convert_dust'
  | 'rabby_points'
  | 'settings'
  | 'support'
  | 'perps_card'
  | 'perps_card_close'
  | 'bottom_home'
  | 'search_website';

export type HomeEntryClickedProperties = {
  /**
   * `home` is the Home's first floor, `home_more_features` the second.
   * `ongoing` is the Ongoing tab, which shows the same Perps cards.
   */
  screen_id: 'home' | 'home_more_features' | 'ongoing';
  entry_section:
    | 'header'
    | 'balance_card'
    | 'features'
    | 'perps_card'
    | 'bottom_bar';
  entry_id: HomeEntryId;
  /** The entry's English name. */
  entry_name: string;
  /** `balance_visibility` only: whether the balance shows after the click. */
  balance_visibility_after?: 'visible' | 'hidden';
  /** `balance_change_24h` only: whether the 24h chart is open after the click. */
  balance_change_24h_after?: 'expanded' | 'collapsed';
};

/**
 * Only the Perps cards of the Home and the Ongoing tab report so far; widen a
 * type when another entry starts to.
 */
export type PerpsCloseOrderPlacedProperties = {
  close_source: 'home_card' | 'ongoing_card';
  /** One position, as opposed to a close-all. */
  close_scope: 'single';
  order_type: 'market';
  order_status: 'filled';
  /** Whether the user asked to close 100% of the position. */
  is_full_close: boolean;
};

// Every event track() accepts, with the properties it must carry. Add new
// events here; a missing, misspelled or extra property fails to compile. Put
// what varies in a property, not the event name.
export type AnalyticsEvents = EventMap<{
  /** A tap on a Home control or feature card (`src/screens/Home/utils/homeEntryAnalytics.ts`). */
  home_entry_clicked: HomeEntryClickedProperties;
  /** The exchange accepted an order closing a Perps position. */
  perps_close_order_placed: PerpsCloseOrderPlacedProperties;
}>;

export type AnalyticsEvent = keyof AnalyticsEvents;

// Account addresses (40 hex digits) and transaction hashes (64) must never
// reach an analytics vendor. Call sites should not pass them; this catches any
// that slip through.
const HEX_ID_PATTERN = /0x[0-9a-f]{40,}/gi;

const redact = (props: MixpanelEventProperties): MixpanelEventProperties => {
  const redacted: MixpanelEventProperties = {};
  Object.entries(props).forEach(([key, value]) => {
    redacted[key] =
      typeof value === 'string'
        ? value.replace(HEX_ID_PATTERN, '[redacted]')
        : value;
  });
  return redacted;
};

export const track = <E extends AnalyticsEvent>(
  event: E,
  props: AnalyticsEvents[E],
) => {
  mixpanel.track(event, redact(props));
};
