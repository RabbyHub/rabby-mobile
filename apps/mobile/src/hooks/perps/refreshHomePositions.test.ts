import type { Account } from '@/core/startupServices/preference';

/** What each dex answers over HTTP: its position size and snapshot time. */
let mockRemote: Record<string, { szi: string; time: number } | null> = {};
const mockStateOf = (coin: string, szi: string, time: number) => ({
  assetPositions: szi ? [{ position: { coin, szi, unrealizedPnl: '0' } }] : [],
  crossMaintenanceMarginUsed: '0',
  crossMarginSummary: { accountValue: '1' },
  marginSummary: { accountValue: '1' },
  time,
  withdrawable: '1',
});

jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('@/core/utils/startupDiagnostics', () => ({
  traceStartupDiagnostic: jest.fn(),
}));
jest.mock('@/core/apis/perps', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getClearingHouseState: async (_address: string, dex = '') => {
          const answer = mockRemote[dex];
          if (!answer) {
            throw new Error('Request timeout');
          }
          return mockStateOf(dex ? 'xyz:TSLA' : 'BTC', answer.szi, answer.time);
        },
        getPerpDexs: async () => [null, { name: 'xyz' }],
        getPerpsAllMetas: async () => [{ universe: [] }, { universe: [] }],
      },
    }),
  },
}));
jest.mock('@/core/serviceApi/perps', () => ({
  perpsServiceApi: {
    setCurrentAccount: jest.fn(async () => undefined),
    setMarketDataCache: jest.fn(async () => undefined),
  },
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getPerpTokenCategories: async () => [],
    getPerpTopTokenListV3: async () => [],
  },
}));
jest.mock('@/core/utils/startupScheduler', () => ({
  runStartupTask: jest.fn(),
  scheduleStartupTask: jest.fn(),
}));
jest.mock('@/utils/events', () => ({
  eventBus: { emit: jest.fn(), on: jest.fn(), removeAllListeners: jest.fn() },
  EVENTS: { PERPS: {} },
}));

import { runStartupTask } from '@/core/utils/startupScheduler';
import { formatAllDexsClearinghouseState } from '@/utils/perps';
import {
  initialState,
  perpsStore,
  refreshHomePositionsHttp,
  switchPerpsAccountBeforeNavigate,
} from './usePerpsStore';

const account = { address: '0xAbC', type: 'Simple Key Pair' } as Account;
const loadDexRoster = jest
  .mocked(runStartupTask)
  .mock.calls.map(([task]) => task)
  .find(task => task.name === 'fetchMarketDataIfNeeded')!;

const showOnHome = (time: number, dexes = ['', 'xyz']) =>
  perpsStore.setState({
    clearinghouseStateMap: {
      '0xabc': formatAllDexsClearinghouseState(
        dexes.map(dex => [
          dex,
          mockStateOf(dex ? `${dex}:TSLA` : 'BTC', '1', time),
        ]) as never,
      ),
    },
  });
const home = () => perpsStore.getState().clearinghouseStateMap['0xabc']!;
const shownCoins = () => home().assetPositions.map(item => item.position.coin);

// The empty catalogue below leaves a market retry timer behind.
beforeAll(() => {
  jest.useFakeTimers();
});
afterAll(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  perpsStore.setState({ ...initialState });
  switchPerpsAccountBeforeNavigate(account);
  showOnHome(10);
});
afterEach(() => jest.restoreAllMocks());

it('keeps the cards until the dex roster is known', async () => {
  mockRemote = { '': { szi: '', time: 20 } };
  await refreshHomePositionsHttp(account.address);
  expect(shownCoins()).toEqual(['BTC', 'xyz:TSLA']);
});

describe('with the dex roster', () => {
  beforeAll(async () => {
    await loadDexRoster();
  });

  it('drops a closed position and keeps the ones on other dexes', async () => {
    mockRemote = { '': { szi: '', time: 30 }, xyz: { szi: '1', time: 20 } };
    await refreshHomePositionsHttp(account.address);
    expect(shownCoins()).toEqual(['xyz:TSLA']);
    // The oldest dex, so that a stream update at 25 still gets through.
    expect(home().time).toBe(20);
  });

  it.each([
    ['a dex failed', { '': { szi: '', time: 20 }, xyz: null }],
    [
      'a dex is older than the stream',
      { '': { szi: '', time: 5 }, xyz: { szi: '1', time: 20 } },
    ],
  ])('keeps the cards when %s', async (_case, remote) => {
    mockRemote = remote;
    await refreshHomePositionsHttp(account.address);
    expect(shownCoins()).toEqual(['BTC', 'xyz:TSLA']);
  });

  it('keeps the cards when they show a dex the roster lacks', async () => {
    showOnHome(10, ['', 'xyz', 'new']);
    mockRemote = { '': { szi: '', time: 20 }, xyz: { szi: '1', time: 20 } };
    await refreshHomePositionsHttp(account.address);
    expect(shownCoins()).toEqual(['BTC', 'xyz:TSLA', 'new:TSLA']);
  });

  it('drops the answer once the account changed', async () => {
    mockRemote = { '': { szi: '', time: 20 }, xyz: { szi: '1', time: 20 } };
    const refresh = refreshHomePositionsHttp(account.address);
    switchPerpsAccountBeforeNavigate({ ...account, address: '0xdef' });
    await refresh;
    expect(shownCoins()).toEqual(['BTC', 'xyz:TSLA']);
  });
});
