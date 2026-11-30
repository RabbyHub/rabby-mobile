import { stringUtils } from '@rabby-wallet/base-utils';

// Labels exclude '.', so each label ends at a fixed dot and the regex cannot
// backtrack exponentially on inputs such as `!` + `!.!` repeated.
const domainRegex = /^(?:[^\s.](?:[^\s.]{0,61}[^\s.])?\.)+\S{2,}$/;

export const isPossibleDomain = (str: string) => {
  return domainRegex.test(str);
};

export function formatDappOriginToShow(dappOrigin: string) {
  return stringUtils.unPrefix(dappOrigin, 'https://');
}

const httpProtocolPattern = /^((http|https|ftp):\/\/)/;
export function withHttp(url: string, defaultProtocol = 'https') {
  if (!httpProtocolPattern.test(url)) {
    url = `${defaultProtocol}://${url}`;
  }
  return url;
}

export const isValidateUrl = (url: string) => {
  return /^(https?|http?):\/\/(localhost|\S)+/.test(url);
};
