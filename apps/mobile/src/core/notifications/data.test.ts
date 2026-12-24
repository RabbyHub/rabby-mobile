import { parseRemoteData } from './data';

const common = { bizVersion: 'v20260122' } as const;

describe('core/notifications/data', () => {
  it('keeps parsing transaction notifications as before', () => {
    expect(
      parseRemoteData({
        ...common,
        bizType: 'transaction_created',
        bizJson:
          '{"ownerAddress":"0xabc","chainServerId":"eth","txHash":"0x1"}',
        _jsonTime: '{"timestamp":1769514273932,"seconds":1769514273}',
      }),
    ).toEqual({
      _parseSuccess: true,
      bizVersion: 'v20260122',
      sendTime: 1769514273932,
      bizType: 'transaction_created',
      txInfo: { ownerAddress: '0xabc', chainServerId: 'eth', txHash: '0x1' },
    });
  });

  it('reads the account and market of a Perps notification', () => {
    expect(
      parseRemoteData({
        ...common,
        bizType: 'perps_position',
        bizJson: '{"ownerAddress": "0xabc", "coin": "xyz:NVDA"}',
      }),
    ).toMatchObject({
      _parseSuccess: true,
      bizType: 'perps_position',
      perpsInfo: { ownerAddress: '0xabc', coin: 'xyz:NVDA' },
    });
    expect(
      parseRemoteData({
        ...common,
        bizType: 'perps_market',
        bizJson: '{"coin": "BTC"}',
      }).perpsInfo,
    ).toEqual({ ownerAddress: undefined, coin: 'BTC' });
  });

  it('leaves a malformed or unknown payload without a destination', () => {
    expect(
      parseRemoteData({
        ...common,
        bizType: 'perps_market',
        bizJson: '{"coin": 1',
      }).perpsInfo,
    ).toEqual({ ownerAddress: undefined, coin: undefined });

    const unknown = parseRemoteData({
      ...common,
      bizType: 'perps_future_type' as never,
      bizJson: '{"coin": "BTC"}',
    });
    expect(unknown._parseSuccess).toBe(true);
    expect(unknown.bizType).toBeUndefined();
    expect(unknown.perpsInfo).toBeUndefined();
  });
});
