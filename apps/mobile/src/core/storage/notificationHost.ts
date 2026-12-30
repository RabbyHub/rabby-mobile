import { INITIAL_OPENAPI_URL } from '@/constant';

export const ALPHA_NOTIFICATION_HOST = 'https://alpha.rabby.io';

// The main API accepts arbitrary custom URLs. Never forward a push token or
// wallet address list there, even if the URL starts with an official domain.
export function resolveNotificationHost(host: string) {
  return /^https:\/\/alpha\.rabby\.io\/?$/i.test(host)
    ? ALPHA_NOTIFICATION_HOST
    : INITIAL_OPENAPI_URL;
}

export function notificationCacheKey(host: string) {
  return host === ALPHA_NOTIFICATION_HOST
    ? 'alphaSettings'
    : 'productionSettings';
}
