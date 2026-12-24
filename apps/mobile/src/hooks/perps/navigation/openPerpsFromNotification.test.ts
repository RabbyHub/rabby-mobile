jest.mock('@/core/notifications/utils', () => ({
  findMyAccountByOwnerAddress: jest.fn(),
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  fetchMarketData: jest.fn(),
  perpsStore: { getState: jest.fn(), subscribe: jest.fn() },
}));
jest.mock('./navigateToPreferredPerps', () => ({
  navigateToPreferredPerps: jest.fn(),
}));

import { openPerpsFromNotification } from './openPerpsFromNotification';

const owner = {
  address: '0x341a1fBD51825E5a107DB54cCb3166DeBA145479',
  type: 'HdKeyring',
};
const navigation = { push: jest.fn() } as never;

const createHarness = ({
  currentAddress = '0x0000000000000000000000000000000000000001',
  listed = ['BTC', 'xyz:NVDA'],
  listedAfterRefresh = listed,
  myAccounts = [owner],
}: {
  currentAddress?: string;
  listed?: string[];
  listedAfterRefresh?: string[];
  myAccounts?: (typeof owner)[];
} = {}) => {
  let markets = listed;
  const dependencies = {
    findAccount: jest.fn(
      async (address: string) =>
        myAccounts.find(
          item => item.address.toLowerCase() === address.toLowerCase(),
        ) ?? null,
    ),
    getCurrentAddress: jest.fn(() => currentAddress),
    waitForRestoredAccount: jest.fn(async () => undefined),
    hasMarket: jest.fn((coin: string) => markets.includes(coin)),
    refreshMarkets: jest.fn(async () => {
      markets = listedAfterRefresh;
    }),
    navigate: jest.fn(async () => 'simple' as const),
  };
  return {
    beforeNavigate: jest.fn(() => true),
    dependencies: dependencies as never,
    raw: dependencies,
  };
};

describe('open Perps from a push notification', () => {
  it('switches to the order account and opens its market', async () => {
    const { beforeNavigate, dependencies, raw } = createHarness();

    await expect(
      openPerpsFromNotification(
        {
          bizType: 'perps_position',
          coin: 'xyz:NVDA',
          ownerAddress: owner.address.toLowerCase(),
          navigation,
          beforeNavigate,
        },
        dependencies,
      ),
    ).resolves.toBe('market');

    expect(raw.waitForRestoredAccount).toHaveBeenCalledTimes(1);
    expect(raw.refreshMarkets).not.toHaveBeenCalled();
    expect(raw.navigate).toHaveBeenCalledWith({
      account: owner,
      canonicalMarket: 'xyz:NVDA',
      navigation,
      simpleDetail: { market: 'xyz:NVDA', showOpenPosition: false },
      source: 'push-notification',
    });
    expect(beforeNavigate.mock.invocationCallOrder[0]).toBeLessThan(
      raw.navigate.mock.invocationCallOrder[0]!,
    );
  });

  it('keeps the Perps account already in use', async () => {
    const { beforeNavigate, dependencies, raw } = createHarness({
      currentAddress: owner.address.toLowerCase(),
    });

    await openPerpsFromNotification(
      {
        bizType: 'perps_position',
        coin: 'BTC',
        ownerAddress: owner.address,
        navigation,
        beforeNavigate,
      },
      dependencies,
    );

    expect(raw.navigate).toHaveBeenCalledWith(
      expect.objectContaining({ account: undefined, canonicalMarket: 'BTC' }),
    );
  });

  it('opens nothing for an address the wallet does not own', async () => {
    const { beforeNavigate, dependencies, raw } = createHarness({
      myAccounts: [],
    });

    await expect(
      openPerpsFromNotification(
        {
          bizType: 'perps_position',
          coin: 'BTC',
          ownerAddress: owner.address,
          navigation,
          beforeNavigate,
        },
        dependencies,
      ),
    ).resolves.toBe('unknown-address');

    expect(beforeNavigate).not.toHaveBeenCalled();
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  it('refreshes the market list for a coin listed after the last load', async () => {
    const { beforeNavigate, dependencies, raw } = createHarness({
      listed: ['BTC'],
      listedAfterRefresh: ['BTC', 'NEW'],
    });

    await expect(
      openPerpsFromNotification(
        { bizType: 'perps_market', coin: 'NEW', navigation, beforeNavigate },
        dependencies,
      ),
    ).resolves.toBe('market');

    expect(raw.refreshMarkets).toHaveBeenCalledTimes(1);
    expect(raw.findAccount).not.toHaveBeenCalled();
    expect(raw.navigate).toHaveBeenCalledWith(
      expect.objectContaining({ account: undefined, canonicalMarket: 'NEW' }),
    );
  });

  it('falls back to the Perps home for a coin that is not listed', async () => {
    const { beforeNavigate, dependencies, raw } = createHarness();

    await expect(
      openPerpsFromNotification(
        { bizType: 'perps_market', coin: 'GONE', navigation, beforeNavigate },
        dependencies,
      ),
    ).resolves.toBe('home');

    expect(raw.refreshMarkets).toHaveBeenCalledTimes(1);

    expect(raw.navigate).toHaveBeenCalledWith({
      account: undefined,
      navigation,
      source: 'push-notification',
    });
  });

  it('opens nothing for a payload without its coin or owner', async () => {
    const { beforeNavigate, dependencies, raw } = createHarness();

    await expect(
      openPerpsFromNotification(
        { bizType: 'perps_market', navigation, beforeNavigate },
        dependencies,
      ),
    ).resolves.toBe('cancelled');
    await expect(
      openPerpsFromNotification(
        { bizType: 'perps_position', coin: 'BTC', navigation, beforeNavigate },
        dependencies,
      ),
    ).resolves.toBe('cancelled');

    expect(raw.refreshMarkets).not.toHaveBeenCalled();
    expect(raw.navigate).not.toHaveBeenCalled();
  });
});
