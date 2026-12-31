import { isNonPublicProductionEnv } from './';

const RABBY_GO_ENVS = {
  debug: {
    protocol: 'rabbygo-debug:',
    pathPrefix: '/mobile-debug/',
  },
  regression: {
    protocol: 'rabbygo-regression:',
    pathPrefix: '/mobile-regression/',
  },
  release: {
    protocol: 'rabbygo:',
    pathPrefix: '/mobile/',
  },
};

const UL_CONFIG = __DEV__
  ? RABBY_GO_ENVS.debug
  : isNonPublicProductionEnv
  ? RABBY_GO_ENVS.regression
  : RABBY_GO_ENVS.release;

export const UL_PROTOCOL = UL_CONFIG.protocol;
// Every build uses this host; the path prefix tells the builds apart.
export const UL_HOSTNAME = 'go.rabby.io';
export const UL_PATH_PREFIX = UL_CONFIG.pathPrefix;
export const WALLETCONNECT_REDIRECT_PATH = 'walletconnect';
export const MOBILE_HOME_COMPAT_URL =
  'https://go.rabby.io/fallback/mobile-home/index.html';

const UL_HTTP_DOMAIN = `https://${UL_HOSTNAME}`;
const UL_APP_DOMAIN = `${UL_PROTOCOL}//${UL_HOSTNAME}`;
export const WALLETCONNECT_REDIRECT_UNIVERSAL_LINK = `${UL_HTTP_DOMAIN}${UL_PATH_PREFIX}${WALLETCONNECT_REDIRECT_PATH}`;

export const ALLOWED_UL_DOMAINS = [UL_HTTP_DOMAIN, UL_APP_DOMAIN];

const MATCH_PREFIXES = {
  debug: `${RABBY_GO_ENVS.debug.pathPrefix}`,
  regression: `${RABBY_GO_ENVS.regression.pathPrefix}`,
  release: `${RABBY_GO_ENVS.release.pathPrefix}`,
} as const;
export const UL_MATCH_PREFIX = __DEV__
  ? MATCH_PREFIXES.debug
  : isNonPublicProductionEnv
  ? MATCH_PREFIXES.regression
  : MATCH_PREFIXES.release;
