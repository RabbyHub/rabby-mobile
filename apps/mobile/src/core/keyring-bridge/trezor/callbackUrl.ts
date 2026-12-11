import {
  ALLOWED_UL_DOMAINS,
  UL_HOSTNAME,
  UL_MATCH_PREFIX,
  UL_PATH_PREFIX,
} from '@/constant/universalLink';

export const TREZOR_CONNECT_CALLBACK_PATH = 'connect-trezor';

/**
 * Trezor Suite opens this link to hand a Connect result back to Rabby.
 * `@trezor/connect-mobile` appends `id` and Suite appends `response`.
 */
export const TREZOR_CONNECT_CALLBACK_URL = `https://${UL_HOSTNAME}${UL_PATH_PREFIX}${TREZOR_CONNECT_CALLBACK_PATH}`;

// React Native's built-in URL only parses http(s) hosts and does not write
// `searchParams.set` back into `toString()`, so the callback is split by hand.
const URL_PARTS_RE =
  /^([a-z][a-z0-9+.-]*:)\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i;

function splitUrl(url: string) {
  const match = URL_PARTS_RE.exec(url);
  if (!match) {
    return null;
  }
  const [, protocol, host, pathname, search = '', hash = ''] = match;
  return {
    origin: `${protocol.toLowerCase()}//${host.toLowerCase()}`,
    pathname: pathname || '/',
    search,
    hash,
  };
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

/**
 * `TrezorConnect.handleDeeplink` settles every pending call with an error when
 * it gets a URL without `id`, so only Trezor's own return link may reach it.
 */
export function isTrezorConnectCallbackUrl(url: string) {
  const parts = splitUrl(url);
  return (
    !!parts &&
    ALLOWED_UL_DOMAINS.includes(parts.origin) &&
    parts.pathname === `${UL_MATCH_PREFIX}${TREZOR_CONNECT_CALLBACK_PATH}`
  );
}

/**
 * Suite answers a failed Connect 10 call with `{ success: false, error }`, but
 * `@trezor/connect-mobile` 10.0.1 forwards only `success` and `payload`, so the
 * caller would lose the error (trezor/trezor-suite#34035). Copy `error` into
 * `payload` so the keyring can still show Trezor's message and code.
 */
export function withTrezorErrorInPayload(url: string) {
  const parts = splitUrl(url);
  if (!parts?.search) {
    return url;
  }

  let changed = false;
  const pairs = parts.search
    .slice(1)
    .split('&')
    .map(pair => {
      const eq = pair.indexOf('=');
      if (changed || eq < 0 || pair.slice(0, eq) !== 'response') {
        return pair;
      }

      const raw = safeDecode(pair.slice(eq + 1));
      let response: unknown;
      try {
        response = raw ? JSON.parse(raw) : null;
      } catch {
        return pair;
      }
      if (
        !response ||
        typeof response !== 'object' ||
        Array.isArray(response) ||
        !('error' in response) ||
        (response as { payload?: unknown }).payload
      ) {
        return pair;
      }

      changed = true;
      const patched = {
        ...response,
        payload: (response as { error: unknown }).error,
      };
      return `response=${encodeURIComponent(JSON.stringify(patched))}`;
    });

  if (!changed) {
    return url;
  }
  return url.replace(
    /^([^?#]*)\?[^#]*/,
    (_, base: string) => `${base}?${pairs.join('&')}`,
  );
}
