import type { MarketData, PerpsState } from '@/hooks/perps/usePerpsStore';

type PositionMarketMetadata = Pick<
  MarketData,
  'quoteAsset' | 'logoUrl' | 'displayName'
>;

export type HomePerpsPositionSource = Pick<
  PerpsState,
  'clearinghouseStateMap' | 'marketDataMap'
>;

export type HomePerpsPositionSnapshot = {
  clearinghouseStateMap: HomePerpsPositionSource['clearinghouseStateMap'];
  marketMetadataByCoin: Record<string, PositionMarketMetadata | undefined>;
};

export function selectHomePerpsPositions(
  state: HomePerpsPositionSource,
): HomePerpsPositionSnapshot {
  const marketMetadataByCoin: HomePerpsPositionSnapshot['marketMetadataByCoin'] =
    {};

  Object.values(state.clearinghouseStateMap).forEach(accountState => {
    accountState?.assetPositions?.forEach(({ position }) => {
      const market = state.marketDataMap[position.coin];
      marketMetadataByCoin[position.coin] = market
        ? {
            quoteAsset: market.quoteAsset,
            logoUrl: market.logoUrl,
            displayName: market.displayName,
          }
        : undefined;
    });
  });

  return {
    clearinghouseStateMap: state.clearinghouseStateMap,
    marketMetadataByCoin,
  };
}

let lastPositionAddressesSource:
  | HomePerpsPositionSource['clearinghouseStateMap']
  | null = null;
let lastPositionAddresses = '';

/**
 * The addresses holding an open position, sorted and joined with commas: a
 * string, so the answer compares by value and a subscriber re-renders only
 * when an address gains its first position or closes its last. Worked out
 * once per position snapshot, not on every market tick.
 */
export function selectHomePerpsPositionAddresses(
  state: Pick<HomePerpsPositionSource, 'clearinghouseStateMap'>,
) {
  const map = state.clearinghouseStateMap;
  if (map !== lastPositionAddressesSource) {
    lastPositionAddressesSource = map;
    lastPositionAddresses = Object.keys(map)
      .filter(address => !!map[address]?.assetPositions?.length)
      .sort()
      .join(',');
  }
  return lastPositionAddresses;
}

export function areHomePerpsPositionsEqual(
  previous: HomePerpsPositionSnapshot,
  next: HomePerpsPositionSnapshot,
) {
  // Position snapshots drive PnL, sorting and the open risk popup. Never
  // suppress them; only market ticker fields are irrelevant to these cards.
  if (previous.clearinghouseStateMap !== next.clearinghouseStateMap) {
    return false;
  }

  const coins = Object.keys(previous.marketMetadataByCoin);
  if (coins.length !== Object.keys(next.marketMetadataByCoin).length) {
    return false;
  }
  return coins.every(coin => {
    const previousMarket = previous.marketMetadataByCoin[coin];
    const nextMarket = next.marketMetadataByCoin[coin];
    return (
      previousMarket?.quoteAsset === nextMarket?.quoteAsset &&
      previousMarket?.logoUrl === nextMarket?.logoUrl &&
      previousMarket?.displayName === nextMarket?.displayName
    );
  });
}
