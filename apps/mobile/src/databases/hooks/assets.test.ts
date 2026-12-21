import type {
  AppChainItem,
  ComplexProtocol,
} from '@rabby-wallet/rabby-api/dist/types';
import type { IAppChainItem } from '@/store/appchain';
import type { IProtocolItem } from '@/types/assets';

jest.mock('@/databases/entities/portocolItem', () => {
  const isExpired = jest.fn(async (_address: string) => false);
  return {
    ProtocolItemEntity: {
      batchQueryProtocols: jest.fn(),
      getExpirationByAddresses: jest.fn(async (addresses: string[]) =>
        Object.fromEntries(
          await Promise.all(
            addresses.map(
              async address => [address, await isExpired(address)] as const,
            ),
          ),
        ),
      ),
      isExpired,
    },
  };
});

jest.mock('../entities/tokenitem', () => ({
  TokenItemEntity: {},
}));

jest.mock('@/databases/sync/assets', () => ({
  syncRemoteProtocol: jest.fn(),
}));

jest.mock('@/databases/hooks/nft', () => ({
  batchQueryNFTSnapshotWithLocalCache: jest.fn(),
}));

jest.mock('@/core/apis/portfolio', () => ({
  batchLoadProjects: jest.fn(async () => []),
  loadPortfolioSnapshot: jest.fn(),
}));

jest.mock('@/store/appchain', () => ({
  loadAppChainsWithFallback: jest.fn(),
  loadAppChainsForAddressesWithFallback: jest.fn(),
}));

import { ProtocolItemEntity } from '@/databases/entities/portocolItem';
import { loadPortfolioSnapshot } from '@/core/apis/portfolio';
import { syncRemoteProtocol } from '@/databases/sync/assets';
import {
  loadAppChainsForAddressesWithFallback,
  loadAppChainsWithFallback,
} from '@/store/appchain';
import {
  loadAppChainComplexProtocols,
  loadProtocols,
  loadProtocolsForAddresses,
  syncSpecificProtocol,
} from './assets';

const mockedBatchQueryProtocols = jest.mocked(
  ProtocolItemEntity.batchQueryProtocols,
);
const mockedIsProtocolExpired = jest.mocked(ProtocolItemEntity.isExpired);
const mockedLoadPortfolioSnapshot = jest.mocked(loadPortfolioSnapshot);
const mockedSyncRemoteProtocol = jest.mocked(syncRemoteProtocol);
const mockedLoadAppChainsWithFallback = jest.mocked(loadAppChainsWithFallback);
const mockedLoadAppChainsForAddressesWithFallback = jest.mocked(
  loadAppChainsForAddressesWithFallback,
);

const createProtocolItem = (
  id: string,
  ownerAddr: string,
  chain = 'eth',
): IProtocolItem =>
  ({
    id,
    name: id,
    logo: '',
    chain,
    site_url: '',
    owner_addr: ownerAddr,
    netWorth: 100,
    _portfolios: [],
  } as IProtocolItem);

const createComplexProtocol = (id: string, chain = 'eth'): ComplexProtocol =>
  ({
    id,
    name: id,
    logo_url: '',
    chain,
    site_url: '',
    has_supported_portfolio: true,
    tvl: 0,
    portfolio_item_list: [],
  } as ComplexProtocol);

const createAppChain = (id: string, netWorth = 250): IAppChainItem => ({
  id,
  name: 'Hyperliquid',
  site_url: 'https://hyperliquid.xyz',
  logo_url: '',
  is_support_portfolio: true,
  is_visible: true,
  portfolio_item_list: [
    {
      name: 'Perp',
      detail_types: [],
      stats: {
        asset_usd_value: netWorth,
        debt_usd_value: 0,
        net_usd_value: netWorth,
      },
      asset_token_list: [],
    },
  ] as unknown as AppChainItem['portfolio_item_list'],
  netWorth,
});

describe('databases/hooks/assets protocol and appchain loading', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedIsProtocolExpired.mockResolvedValue(false);
    mockedBatchQueryProtocols.mockResolvedValue([]);
    mockedLoadPortfolioSnapshot.mockResolvedValue([]);
    mockedLoadAppChainsWithFallback.mockResolvedValue([]);
    mockedLoadAppChainsForAddressesWithFallback.mockResolvedValue({});
  });

  it('keeps AppChain protocols when mixed addresses are refreshed and one is not expired', async () => {
    const addrA = '0xAaaa';
    const addrB = '0xBbbb';
    const lowerA = addrA.toLowerCase();
    const lowerB = addrB.toLowerCase();

    mockedLoadAppChainsForAddressesWithFallback.mockResolvedValueOnce({
      [lowerA]: [createAppChain('hyperliquid', 500)],
      [lowerB]: [],
    });
    mockedIsProtocolExpired.mockImplementation(
      async (addr: string) => addr.toLowerCase() === lowerB,
    );
    mockedBatchQueryProtocols.mockResolvedValueOnce([
      createProtocolItem('aave3', lowerA),
    ]);
    mockedLoadPortfolioSnapshot.mockResolvedValueOnce([
      createComplexProtocol('uniswap3', 'arb'),
    ]);

    const result = await loadProtocolsForAddresses([addrA, addrB], false);

    expect(result.protocolMap[lowerA]?.map(p => p.id)).toEqual([
      'aave3',
      'hyperliquid',
    ]);
    expect(result.protocolMap[lowerA]?.[1]?.chain).toBe(
      'RABBY_APP_CHAIN_hyperliquid',
    );
    expect(result.protocolMap[lowerB]?.map(p => p.id)).toEqual(['uniswap3']);
    expect(result.remoteProtocolMap[lowerA]).toBeUndefined();
    expect(result.remoteProtocolMap[lowerB]?.map(p => p.id)).toEqual([
      'uniswap3',
    ]);
    expect(mockedLoadAppChainsForAddressesWithFallback).toHaveBeenCalledWith(
      [lowerA, lowerB],
      false,
    );
    expect(mockedLoadAppChainsWithFallback).not.toHaveBeenCalled();
  });

  it('reuses passed expirationByAddress without re-querying ProtocolItemEntity.isExpired', async () => {
    const addrA = '0xAaaa';
    const addrB = '0xBbbb';
    const lowerA = addrA.toLowerCase();
    const lowerB = addrB.toLowerCase();

    mockedLoadAppChainsForAddressesWithFallback.mockResolvedValueOnce({
      [lowerA]: [createAppChain('hyperliquid', 500)],
      [lowerB]: [],
    });
    mockedBatchQueryProtocols.mockResolvedValueOnce([
      createProtocolItem('aave3', lowerA),
    ]);
    mockedLoadPortfolioSnapshot.mockResolvedValueOnce([
      createComplexProtocol('uniswap3', 'arb'),
    ]);

    const result = await loadProtocolsForAddresses([addrA, addrB], false, {
      [lowerA]: false,
      [lowerB]: true,
    });

    expect(mockedIsProtocolExpired).not.toHaveBeenCalled();
    expect(ProtocolItemEntity.getExpirationByAddresses).not.toHaveBeenCalled();
    expect(result.protocolMap[lowerA]?.map(p => p.id)).toEqual([
      'aave3',
      'hyperliquid',
    ]);
    expect(result.protocolMap[lowerB]?.map(p => p.id)).toEqual(['uniswap3']);
  });

  it('includes AppChain protocols in loadProtocols when local protocols are not expired', async () => {
    const addr = '0xAbCd';
    const lowerAddr = addr.toLowerCase();
    mockedLoadAppChainsWithFallback.mockResolvedValueOnce([
      createAppChain('hyperliquid', 320),
    ]);
    mockedBatchQueryProtocols.mockResolvedValueOnce([
      createProtocolItem('morpho', lowerAddr),
    ]);

    const result = await loadProtocols(addr, false);

    expect(result.protocols.map(p => p.id)).toEqual(['morpho', 'hyperliquid']);
    expect(result.remoteProtocols).toBeUndefined();
  });

  it('formats AppChain items returned by loadAppChainsWithFallback', async () => {
    const addr = '0xCcDd';
    mockedLoadAppChainsWithFallback.mockResolvedValueOnce([
      createAppChain('hyperliquid', 120),
    ]);

    const result = await loadAppChainComplexProtocols(addr, false);

    expect(mockedLoadAppChainsWithFallback).toHaveBeenCalledWith(addr, false);
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('hyperliquid');
    expect(result[0]?.chain).toBe('RABBY_APP_CHAIN_hyperliquid');
  });

  it('falls back to local protocols per address without failing other addresses when remote snapshot throws', async () => {
    const warnError = jest.spyOn(console, 'error').mockImplementation();
    try {
      const addrA = '0xAaaa';
      const addrB = '0xBbbb';
      const lowerA = addrA.toLowerCase();
      const lowerB = addrB.toLowerCase();

      mockedIsProtocolExpired.mockResolvedValue(true);
      mockedLoadAppChainsForAddressesWithFallback.mockResolvedValueOnce({
        [lowerA]: [createAppChain('hyperliquid', 400)],
        [lowerB]: [],
      });
      mockedBatchQueryProtocols.mockResolvedValueOnce([
        createProtocolItem('cached-aave', lowerA),
      ]);
      mockedLoadPortfolioSnapshot.mockImplementation(async (addr: string) => {
        if (addr === lowerA) {
          throw new Error('network error');
        }
        return [createComplexProtocol('uniswap3', 'arb')];
      });

      const result = await loadProtocolsForAddresses([addrA, addrB], true);

      expect(result.protocolMap[lowerA]?.map(p => p.id)).toEqual([
        'cached-aave',
        'hyperliquid',
      ]);
      expect(result.remoteProtocolMap[lowerA]).toBeUndefined();
      expect(result.protocolMap[lowerB]?.map(p => p.id)).toEqual(['uniswap3']);
      expect(result.remoteProtocolMap[lowerB]?.map(p => p.id)).toEqual([
        'uniswap3',
      ]);
    } finally {
      warnError.mockRestore();
    }
  });

  it('fetches remote normal protocols and AppChain protocols in parallel', async () => {
    const addr = '0x1234';
    let resolveSnapshot!: (value: ComplexProtocol[]) => void;
    mockedIsProtocolExpired.mockResolvedValueOnce(true);
    mockedLoadPortfolioSnapshot.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveSnapshot = resolve;
        }),
    );

    const promise = loadProtocols(addr, false);
    await Promise.resolve();
    await Promise.resolve();

    expect(mockedLoadAppChainsWithFallback).toHaveBeenCalledWith(addr, false);

    resolveSnapshot([createComplexProtocol('aave3', 'eth')]);
    const res = await promise;
    expect(res.protocols.map(p => p.id)).toEqual(['aave3']);
  });

  it('forces AppChain refresh in syncSpecificProtocol and does not delete normal protocol DB on empty AppChain', async () => {
    const addr = '0x5678';
    mockedLoadAppChainsWithFallback.mockResolvedValueOnce([]);

    const result = await syncSpecificProtocol(
      addr,
      'hyperliquid',
      'RABBY_APP_CHAIN_hyperliquid',
    );

    expect(mockedLoadAppChainsWithFallback).toHaveBeenCalledWith(addr, true);
    expect(mockedSyncRemoteProtocol).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });
});
