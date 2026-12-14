import { Linking } from 'react-native';
import { stringUtils, urlUtils } from '@rabby-wallet/base-utils';
import { safeParseURL } from '@rabby-wallet/base-utils/dist/isomorphic/url';
import { isPossibleDomain } from '@/utils/url';

/**
 *
 * List of all protocols that our webview load unconditionally
 */
export const protocolAllowList = ['about:', 'http:', 'https:'];

export function isOrHasWithAllowedProtocol(input?: string) {
  if (!input) {
    return false;
  }
  if (protocolAllowList.includes(input)) {
    return true;
  }

  const { protocol } = urlUtils.safeParseURL(input) || {};
  return !!protocol && protocolAllowList.includes(protocol);
}

export const parsePossibleURL = (_str: string) => {
  const str = _str.trim();
  if (!str) {
    return null;
  }
  const parsedResult = safeParseURL(str);
  if (
    parsedResult?.protocol &&
    !isOrHasWithAllowedProtocol(parsedResult?.protocol)
  ) {
    return null;
  }

  if (isPossibleDomain(str)) {
    return stringUtils.ensurePrefix(str, 'https://');
  }
};

/**
 *
 * List of all trusted protocols for OS Linker to handle
 */
export const trustedProtocolToDeeplink = ['wc:', 'ethereum:', 'dapp:'];

/**
 * Returns translated warning message for the
 * warning dialog box the user sees when the to be loaded
 * website tries to automatically start an external
 * service
 *
 * @param protocol - String containing the url protocol
 * @returns - String corresponding to the warning message
 */
export const getAlertMessage = (protocol: string) => {
  const result = {
    needAlert: true,
    allowOpenLink: false,
    message: '',
  };
  switch (protocol) {
    case 'tel:': {
      result.needAlert = true;
      result.message =
        'This website has been blocked from automatically making a phone call';
      break;
    }
    case 'mailto:': {
      result.needAlert = true;
      result.message =
        'This website has been blocked from automatically composing an email.';
      break;
    }
    case 'blob:': {
      result.needAlert = false;
      result.allowOpenLink = true;
      result.message = '';
      break;
    }
    default: {
      result.needAlert = true;
      result.message =
        'This website has been blocked from automatically opening an external application';
      break;
    }
  }

  return result;
};

/**
 * Promps the Operating System for its ability
 * to open an URI outside the Webview
 * Executes it when a positive response is received.
 *
 * @param url - String containing url
 * @returns Promise<any>
 */
export const allowLinkOpen = (url: string, canOpen?: () => boolean) => {
  if (canOpen && !canOpen()) {
    return Promise.resolve(null);
  }

  return Linking.canOpenURL(url)
    .then(supported => {
      // The originating tab may have been hidden while the native query ran.
      if (canOpen && !canOpen()) {
        return null;
      }
      if (supported) {
        return Linking.openURL(url);
      }
      console.warn(`Can't open url: ${url}`);
      return null;
    })
    .catch(e => {
      console.warn(`Error opening URL: ${e}`);
    });
};
