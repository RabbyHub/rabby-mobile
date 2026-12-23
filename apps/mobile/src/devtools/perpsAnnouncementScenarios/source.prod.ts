import type {
  PerpsAnnouncementScenarioHandlers,
  PerpsAnnouncementScenarioSource,
} from './contracts';

/** Production: announcements always come from the backend. */
export const getPerpsAnnouncementScenarioSource =
  (): PerpsAnnouncementScenarioSource | null => null;

export const registerPerpsAnnouncementScenarioHandlers = (
  _handlers: PerpsAnnouncementScenarioHandlers,
) => {};
