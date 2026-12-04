import type {
  AppChainItem,
  ComplexProtocol,
} from '@rabby-wallet/rabby-api/dist/types';
import type { IAppChainItem } from '@/store/appchain';
import type { IProtocolItem } from '@/types/assets';

jest.mock('@/databases/entities/portocolItem', () => ({
  ProtocolItemEntity: {
    batchQueryProtocols: jest.fn(),
    isExpired: jest.fn(),
  },
}));

jest.mock('../entities/appchain', () => ({
  AppChainEntity: {
    queryByOwner: jest.fn(),
  },
}));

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

const mockAppChainState = {
  appChainMap: {} as Record<string, IAppChainItem[]>,
  getAppChains: jest.fn(),
};

jest.mock('@/store/appchain', () => ({
  ensureAppChainStoreInitialized: jest.fn(),
  useAppChainStore: {
    getState: () => mockAppChainState,
  },
}));

import { ProtocolItemEntity } from '@/databases/entities/portocolItem';
import { loadPortfolioSnapshot } from '@/core/apis/portfolio';
import { ensureAppChainStoreInitialized } from '@/store/appchain';
import { AppChainEntity } from '../entities/appchain';
import {
  loadAppChainComplexProtocols,
  loadProtocols,
  loadProtocolsForAddresses,
} from './assets';

const mockedBatchQueryProtocols = jest.mocked(
  ProtocolItemEntity.batchQueryProtocols,
);
const mockedIsProtocolExpired = jest.mocked(ProtocolItemEntity.isExpired);
const mockedQueryAppChainByOwner = jest.mocked(AppChainEntity.queryByOwner);
const mockedLoadPortfolioSnapshot = jest.mocked(loadPortfolioSnapshot);
const mockedEnsureAppChainStoreInitialized = jest.mocked(
  ensureAppChainStoreInitialized,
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
    mockAppChainState.appChainMap = {};
    mockedEnsureAppChainStoreInitialized.mockResolvedValue(undefined);
    mockedIsProtocolExpired.mockResolvedValue(false);
    mockedBatchQueryProtocols.mockResolvedValue([]);
    mockedQueryAppChainByOwner.mockResolvedValue([]);
    mockedLoadPortfolioSnapshot.mockResolvedValue([]);
    mockAppChainState.getAppChains.mockImplementation(async (addr: string) => {
      return mockAppChainState.appChainMap[addr.toLowerCase()] || [];
    });
  });

  it('keeps AppChain protocols when mixed addresses are refreshed and one is not expired', async () => {
    const addrA = '0xAaaa';
    const addrB = '0xBbbb';
    const lowerA = addrA.toLowerCase();
    const lowerB = addrB.toLowerCase();

    mockAppChainState.appChainMap = {
      [lowerA]: [createAppChain('hyperliquid', 500)],
      [lowerB]: [],
    };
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

    expect(result.protocolMap[lowerA].map(p => p.id)).toEqual([
      'aave3',
      'hyperliquid',
    ]);
    expect(result.protocolMap[lowerA][1].chain).toBe(
      'RABBY_APP_CHAIN_hyperliquid',
    );
    expect(result.protocolMap[lowerB].map(p => p.id)).toEqual(['uniswap3']);
    expect(result.remoteProtocolMap[lowerA]).toBeUndefined();
    expect(result.remoteProtocolMap[lowerB]?.map(p => p.id)).toEqual([
      'uniswap3',
    ]);
    expect(mockedEnsureAppChainStoreInitialized).toHaveBeenCalled();
  });

  it('includes AppChain protocols in loadProtocols when local protocols are not expired', async () => {
    const addr = '0xAbCd';
    const lowerAddr = addr.toLowerCase();
    mockAppChainState.appChainMap = {
      [lowerAddr]: [createAppChain('hyperliquid', 320)],
    };
    mockedBatchQueryProtocols.mockResolvedValueOnce([
      createProtocolItem('morpho', lowerAddr),
    ]);

    const result = await loadProtocols(addr, false);

    expect(result.protocols.map(p => p.id)).toEqual(['morpho', 'hyperliquid']);
    expect(result.remoteProtocols).toBeUndefined();
  });

  it('falls back to AppChainEntity.queryByOwner when getAppChains fails and memory has no snapshot', async () => {
    const addr = '0xCcDd';
    const lowerAddr = addr.toLowerCase();
    mockAppChainState.getAppChains.mockResolvedValueOnce(undefined);
    mockedQueryAppChainByOwner.mockResolvedValueOnce([
      createAppChain('hyperliquid', 120) as unknown as AppChainItem,
    ]);

    const result = await loadAppChainComplexProtocols(addr, false);

    expect(mockedEnsureAppChainStoreInitialized).toHaveBeenCalledTimes(1);
    expect(mockedQueryAppChainByOwner).toHaveBeenCalledWith(lowerAddr);
    expect(result.protocols).toHaveLength(1);
    expect(result.protocols[0].id).toBe('hyperliquid');
    expect(result.protocols[0].chain).toBe('RABBY_APP_CHAIN_hyperliquid');
  });
});
