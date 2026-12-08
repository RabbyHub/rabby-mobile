// The entry point for Mixpanel event reporting. Call sites import track()
// from here, never the SDK client in ./mixpanel, so every event gets checked
// names and properties and the redaction below. GA is separate: its screen
// views stay in ./ga4, with their own event names.
import { mixpanel, type MixpanelEventProperties } from './mixpanel';

// Fails to compile if an event's properties are not MixpanelEventProperties.
type EventMap<T extends Record<string, MixpanelEventProperties>> = T;

// Every event track() accepts, with the properties it must carry. Add new
// events here; a missing, misspelled or extra property fails to compile. Put
// what varies in a property, not the event name.
export type AnalyticsEvents = EventMap<Record<never, never>>;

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
