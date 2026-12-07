import type { AssetPosition } from '@rabby-wallet/hyperliquid-sdk';

import {
  selectHomePerpsPositionAddresses,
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
