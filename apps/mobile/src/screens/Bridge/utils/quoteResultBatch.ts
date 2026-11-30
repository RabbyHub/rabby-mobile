import type { SelectedBridgeQuote } from '../types';

export const getBridgeQuoteKey = (quote: SelectedBridgeQuote) =>
  `${quote.aggregator.id}:${quote.bridge.id}`;

export function mergeBridgeQuoteBatch(
  current: SelectedBridgeQuote[],
  updates: SelectedBridgeQuote[],
) {
  if (!updates.length) {
    return current;
  }

  const updateMap = new Map<string, SelectedBridgeQuote>();
  updates.forEach(quote => {
    updateMap.set(getBridgeQuoteKey(quote), quote);
  });

  return [
    ...current.filter(quote => !updateMap.has(getBridgeQuoteKey(quote))),
    ...updateMap.values(),
  ];
}

export function getBridgeAllowanceRequestKey({
  chainId,
  tokenId,
  spender,
  account,
}: {
  chainId: string;
  tokenId: string;
  spender: string;
  account: string;
}) {
  return [chainId, tokenId, spender, account]
    .map(part => part.toLowerCase())
    .join(':');
}

export function getOrCreateBridgeAllowanceRequest(
  requests: Map<string, Promise<string>>,
  key: string,
  createRequest: () => Promise<string>,
  inFlight?: Map<string, Promise<string>>,
) {
  const existing = requests.get(key);
  if (existing) {
    return existing;
  }

  const request = createRequest();
  requests.set(key, request);
  if (inFlight) {
    inFlight.set(key, request);
    const release = () => {
      if (inFlight.get(key) === request) {
        inFlight.delete(key);
      }
    };
    request.then(release, release);
  }
  return request;
}
