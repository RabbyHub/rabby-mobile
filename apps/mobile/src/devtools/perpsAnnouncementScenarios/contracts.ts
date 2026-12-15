import type { PerpsEvent } from '@/core/apis/perpsEvents';

/** Replaces `GET /v1/token/hyperliquid_events` while a scenario is active. */
export type PerpsAnnouncementScenarioSource = {
  load: () => Promise<PerpsEvent[]>;
};

/** Registered by the announcement store so scenario actions apply at once. */
export type PerpsAnnouncementScenarioHandlers = {
  refetch: () => Promise<void>;
  resetDismissed: () => void;
};
