import { INITIAL_OPENAPI_URL } from '@/constant';

/**
 * The host SRE merged into `api.rabby.io`.
 *
 * `OpenApiStore` persists `api.host` in MMKV and the persisted value wins over
 * the template default, so an installed app would keep talking to the retired
 * host after the constant changes. Only this exact legacy default is migrated;
 * a custom backend URL set by the user (or any other host) is left untouched.
 */
export const LEGACY_OPENAPI_HOST = 'https://app-api.rabby.io';

type HostHolder = {
  host: string;
};

/**
 * Rewrites the retired default host in place. Returns whether it changed
 * anything so callers can log/assert if they want to.
 */
export function migrateLegacyOpenApiHost(store: HostHolder): boolean {
  if (store.host !== LEGACY_OPENAPI_HOST) {
    return false;
  }
  store.host = INITIAL_OPENAPI_URL;
  return true;
}
