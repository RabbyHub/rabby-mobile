import type { AssetPosition } from '@rabby-wallet/hyperliquid-sdk';

import {
  areHomePerpsPositionsEqual,
  selectHomePerpsPositionAddresses,
  selectHomePerpsPositions,
  type HomePerpsPositionSource,
} from './positionSelector';

function makePosition(coin = 'ETH') {
  return { type: 'oneWay', position: { coin } } as AssetPosition;
}

describe('selectHomePerpsPositionAddresses', () => {
  it('lists the addresses holding a position, sorted', () => {
    const clearinghouseStateMap = {
      '0xdef': { assetPositions: [makePosition('BTC')], time: 1 },
      '0xabc': { assetPositions: [makePosition()], time: 1 },
      '0x111': { assetPositions: [], time: 1 },
      '0x222': null,
    } as HomePerpsPositionSource['clearinghouseStateMap'];

    expect(selectHomePerpsPositionAddresses({ clearinghouseStateMap })).toBe(
      '0xabc,0xdef',
    );
  });

  it('answers the same string for a new snapshot of the same holders', () => {
    const first = selectHomePerpsPositionAddresses({
      clearinghouseStateMap: {
        '0xabc': { assetPositions: [makePosition()], time: 1 },
      } as HomePerpsPositionSource['clearinghouseStateMap'],
    });
    const next = selectHomePerpsPositionAddresses({
      clearinghouseStateMap: {
        '0xabc': { assetPositions: [makePosition(), makePosition('BTC')] },
      } as HomePerpsPositionSource['clearinghouseStateMap'],
    });

    expect(next).toBe(first);
    expect(
      selectHomePerpsPositionAddresses({ clearinghouseStateMap: {} }),
    ).toBe('');
  });
});

function makeMarket(name: string, markPx = '1') {
  return {
    quoteAsset: 'USDC',
    logoUrl: `${name}.png`,
    displayName: name,
    markPx,
  };
}

function makeSource(
  coins = ['ETH', 'BTC'],
  markets = ['ETH', 'BTC'],
): HomePerpsPositionSource {
  return {
    clearinghouseStateMap: {
      '0xabc': { assetPositions: coins.map(makePosition), time: 1 },
    },
    marketDataMap: Object.fromEntries(
      markets.map(name => [name, makeMarket(name)]),
    ),
  } as HomePerpsPositionSource;
}

describe('selectHomePerpsPositions', () => {
  it('returns the previous snapshot for ticks that leave the held coins as they were', () => {
    const source = makeSource();
    const snapshot = selectHomePerpsPositions(source);

    expect(selectHomePerpsPositions({ ...source })).toBe(snapshot);
    const ticked = {
      ...source,
      marketDataMap: {
        ...source.marketDataMap,
        ETH: makeMarket('ETH', '2'),
        SOL: makeMarket('SOL'),
      },
    } as HomePerpsPositionSource;
    expect(selectHomePerpsPositions(ticked)).toBe(snapshot);
    expect(areHomePerpsPositionsEqual(snapshot, snapshot)).toBe(true);
  });

  it('keeps the metadata of unchanged coins across metadata and position updates', () => {
    const source = makeSource();
    const snapshot = selectHomePerpsPositions(source);

    const renamed = selectHomePerpsPositions({
      ...source,
      marketDataMap: {
        ...source.marketDataMap,
        ETH: { ...makeMarket('ETH'), displayName: 'Ether' },
      },
    } as HomePerpsPositionSource);
    expect(renamed).not.toBe(snapshot);
    expect(renamed.clearinghouseStateMap).toBe(source.clearinghouseStateMap);
    expect(renamed.marketMetadataByCoin.ETH?.displayName).toBe('Ether');
    expect(renamed.marketMetadataByCoin.BTC).toBe(
      snapshot.marketMetadataByCoin.BTC,
    );

    const pushed = makeSource(['BTC', 'ETH']);
    const next = selectHomePerpsPositions({
      ...pushed,
      marketDataMap: {
        ...pushed.marketDataMap,
        ETH: { ...makeMarket('ETH'), displayName: 'Ether' },
      },
    } as HomePerpsPositionSource);
    expect(next.clearinghouseStateMap).toBe(pushed.clearinghouseStateMap);
    expect(Object.keys(next.marketMetadataByCoin)).toEqual(['BTC', 'ETH']);
    expect(next.marketMetadataByCoin.ETH).toBe(
      renamed.marketMetadataByCoin.ETH,
    );
    expect(next.marketMetadataByCoin.BTC).toBe(
      snapshot.marketMetadataByCoin.BTC,
    );
  });

  it('picks up metadata that arrives after the position', () => {
    const source = makeSource(['SOL'], []);
    const snapshot = selectHomePerpsPositions(source);
    expect(snapshot.marketMetadataByCoin).toEqual({ SOL: undefined });

    const arrived = selectHomePerpsPositions({
      ...source,
      marketDataMap: { SOL: makeMarket('SOL') },
    } as HomePerpsPositionSource);
    expect(arrived).not.toBe(snapshot);
    expect(arrived.marketMetadataByCoin.SOL).toEqual({
      quoteAsset: 'USDC',
      logoUrl: 'SOL.png',
      displayName: 'SOL',
    });
  });
});
