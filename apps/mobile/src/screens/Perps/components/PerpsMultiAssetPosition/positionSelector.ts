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

function hasSameMetadata(
  metadata: PositionMarketMetadata | undefined,
  market: MarketData | undefined,
) {
  return (
    metadata?.quoteAsset === market?.quoteAsset &&
    metadata?.logoUrl === market?.logoUrl &&
    metadata?.displayName === market?.displayName
  );
}

/**
 * The market metadata of each held coin, in the order the coins are held.
 * A coin's previous entry is kept while its fields read the same, so a
 * snapshot only differs where a card would.
 */
function buildMarketMetadataByCoin(
  coins: string[],
  marketDataMap: HomePerpsPositionSource['marketDataMap'],
  previous: HomePerpsPositionSnapshot['marketMetadataByCoin'] | undefined,
) {
  const marketMetadataByCoin: HomePerpsPositionSnapshot['marketMetadataByCoin'] =
    {};
  for (const coin of coins) {
    const market = marketDataMap[coin];
    const previousMetadata = previous?.[coin];
    marketMetadataByCoin[coin] =
      previous && coin in previous && hasSameMetadata(previousMetadata, market)
        ? previousMetadata
        : market
        ? {
            quoteAsset: market.quoteAsset,
            logoUrl: market.logoUrl,
            displayName: market.displayName,
          }
        : undefined;
  }
  return marketMetadataByCoin;
}

let lastPositions: HomePerpsPositionSnapshot | null = null;
let lastPositionsMarketDataMap:
  | HomePerpsPositionSource['marketDataMap']
  | null = null;
let lastHeldCoins: string[] = [];

/**
 * The open positions and what the cards show of each held coin's market.
 *
 * Runs on every Perps store update, the market ticks included, inside the
 * update itself, so the answer is kept between calls. A tick that leaves the
 * held coins' quote asset, logo and name as they were costs a few string
 * comparisons and returns the previous snapshot, allocating nothing; only a
 * new positions map walks the positions again.
 */
export function selectHomePerpsPositions(
  state: HomePerpsPositionSource,
): HomePerpsPositionSnapshot {
  const { clearinghouseStateMap, marketDataMap } = state;
  const previous = lastPositions;

  if (previous && previous.clearinghouseStateMap === clearinghouseStateMap) {
    if (marketDataMap === lastPositionsMarketDataMap) {
      return previous;
    }
    lastPositionsMarketDataMap = marketDataMap;
    let metadataChanged = false;
    // An index loop: no iterator on the tick path.
    for (let index = 0; index < lastHeldCoins.length; index++) {
      const coin = lastHeldCoins[index];
      if (
        !hasSameMetadata(
          previous.marketMetadataByCoin[coin],
          marketDataMap[coin],
        )
      ) {
        metadataChanged = true;
        break;
      }
    }
    if (!metadataChanged) {
      return previous;
    }
    lastPositions = {
      clearinghouseStateMap,
      marketMetadataByCoin: buildMarketMetadataByCoin(
        lastHeldCoins,
        marketDataMap,
        previous.marketMetadataByCoin,
      ),
    };
    return lastPositions;
  }

  const heldCoins: string[] = [];
  const seen = new Set<string>();
  for (const address in clearinghouseStateMap) {
    const assetPositions = clearinghouseStateMap[address]?.assetPositions;
    if (!assetPositions) {
      continue;
    }
    for (const { position } of assetPositions) {
      if (!seen.has(position.coin)) {
        seen.add(position.coin);
        heldCoins.push(position.coin);
      }
    }
  }

  lastHeldCoins = heldCoins;
  lastPositionsMarketDataMap = marketDataMap;
  lastPositions = {
    clearinghouseStateMap,
    marketMetadataByCoin: buildMarketMetadataByCoin(
      heldCoins,
      marketDataMap,
      previous?.marketMetadataByCoin,
    ),
  };
  return lastPositions;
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
  if (previous === next) {
    return true;
  }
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
