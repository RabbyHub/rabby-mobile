import { serverIdToChainEnum, supportedChainToChain } from './chain';

describe('serverIdToChainEnum', () => {
  it('keeps the older enum names that user data stores', () => {
    expect(serverIdToChainEnum('xdai')).toBe('GNOSIS');
    expect(serverIdToChainEnum('matic')).toBe('POLYGON');
    expect(serverIdToChainEnum('arb')).toBe('ARBITRUM');
    expect(serverIdToChainEnum('mtr')).toBe('METER');
    expect(serverIdToChainEnum('pls')).toBe('PULSE');
    expect(serverIdToChainEnum('ron')).toBe('RONIN');
    expect(serverIdToChainEnum('mnt')).toBe('MANTLE');
  });

  it('upper-cases every other serverId, including chains added later', () => {
    expect(serverIdToChainEnum('eth')).toBe('ETH');
    expect(serverIdToChainEnum('scrl')).toBe('SCRL');
    expect(serverIdToChainEnum('monad')).toBe('MONAD');
  });

  it('gives supported chains the same enum', () => {
    expect(
      supportedChainToChain({
        id: 'xdai',
        community_id: 100,
        name: 'Gnosis Chain',
        native_token: {
          id: 'xdai',
          symbol: 'xDai',
          logo: '',
          decimals: 18,
        },
        logo_url: '',
        white_logo_url: '',
        eip_1559: true,
        is_disabled: false,
        explorer_host: 'https://gnosisscan.io',
        need_estimate_gas: false,
        severity: 0,
      } as Parameters<typeof supportedChainToChain>[0]),
    ).toMatchObject({ enum: 'GNOSIS', serverId: 'xdai', hex: '0x64' });
  });
});
