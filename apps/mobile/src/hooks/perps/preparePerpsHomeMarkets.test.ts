import { AppState, Platform } from 'react-native';

const mockStopSnapshot = jest.fn();
const mockSubscribeSnapshot = jest.fn(() => ({
  unsubscribe: mockStopSnapshot,
}));
const mockFetchMetas = jest.fn(async () => [
  { universe: [{ name: 'BTC', maxLeverage: 10, szDecimals: 5 }] },
]);

jest.mock('react-native-haptic-feedback', () => ({ trigger: jest.fn() }));
jest.mock('@/core/utils/startupDiagnostics', () => ({
  traceStartupDiagnostic: jest.fn(),
}));
jest.mock('@/core/apis/perps', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getPerpDexs: async () => [null],
        getPerpsAllMetas: mockFetchMetas,
      },
      ws: { subscribeToAllDexsAssetCtxs: mockSubscribeSnapshot },
    }),
  },
}));
jest.mock('@/core/serviceApi/perps', () => ({
  perpsServiceApi: { setMarketDataCache: jest.fn(async () => undefined) },
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getPerpPermission: async () => ({ has_permission: false }),
    getPerpTokenCategories: async () => [{ name: 'Cryptos' }],
    getPerpTopTokenListV3: async () => [{ token_id: 0, name: 'BTC' }],
  },
}));
jest.mock('@/core/utils/startupScheduler', () => ({
  runStartupTask: jest.fn(() => ({ cancel: jest.fn() })),
  scheduleStartupTask: jest.fn(),
}));
jest.mock('@/utils/events', () => ({
  eventBus: { emit: jest.fn(), on: jest.fn(), removeAllListeners: jest.fn() },
  EVENTS: { PERPS: {} },
}));

import { runStartupTask } from '@/core/utils/startupScheduler';
import {
  apisPerpsStore,
  fetchMarketData,
  initialState,
  perpsStore,
  preparePerpsHomeMarkets,
} from './usePerpsStore';

const startup = jest.mocked(runStartupTask).mock;
const scheduled = (name: string) =>
  startup.results[startup.calls.findIndex(([task]) => task.name === name)]
    .value;
const snapshot = scheduled('startMarketSnapshotSubscription');
const catalogue = scheduled('fetchMarketDataIfNeeded');
const originalAppState = AppState.currentState;

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  AppState.currentState = 'active';
  perpsStore.setState({ ...initialState });
  jest.clearAllMocks();
});
afterEach(() => {
  AppState.currentState = originalAppState;
  jest.restoreAllMocks();
});

it('leaves startup alone when backgrounded, on iOS, or after a fetch', async () => {
  AppState.currentState = 'background';
  await preparePerpsHomeMarkets();
  AppState.currentState = 'active';
  jest.replaceProperty(Platform, 'OS', 'ios');
  await preparePerpsHomeMarkets();
  jest.replaceProperty(Platform, 'OS', 'android');
  perpsStore.setState({ marketDataStatus: 'success' });
  await preparePerpsHomeMarkets();
  expect(mockSubscribeSnapshot).not.toHaveBeenCalled();
  expect(mockFetchMetas).not.toHaveBeenCalled();
  expect(snapshot.cancel).not.toHaveBeenCalled();
  expect(catalogue.cancel).not.toHaveBeenCalled();
});

it('keeps both scheduled tasks if the snapshot cannot start', async () => {
  mockSubscribeSnapshot.mockImplementationOnce(() => {
    throw new Error('SDK unavailable');
  });
  await expect(preparePerpsHomeMarkets()).rejects.toThrow('SDK unavailable');
  expect(mockFetchMetas).not.toHaveBeenCalled();
  expect(snapshot.cancel).not.toHaveBeenCalled();
  expect(catalogue.cancel).not.toHaveBeenCalled();
});

it('shares the live request with login without publishing account readiness', async () => {
  await Promise.all([
    preparePerpsHomeMarkets(),
    preparePerpsHomeMarkets(),
    fetchMarketData(),
  ]);
  expect(mockSubscribeSnapshot).toHaveBeenCalledTimes(1);
  expect(mockFetchMetas).toHaveBeenCalledTimes(1);
  expect(snapshot.cancel).toHaveBeenCalledTimes(1);
  expect(catalogue.cancel).toHaveBeenCalledTimes(1);
  expect(perpsStore.getState()).toMatchObject({
    marketDataStatus: 'success',
    currentPerpsAccount: null,
    isMarketTickerReady: false,
    isUserDataReady: false,
    isInitialized: false,
  });
  apisPerpsStore.logout();
  expect(mockStopSnapshot).toHaveBeenCalledTimes(1);
});

it('retries an empty metadata response after consuming the Home startup tasks', async () => {
  jest.useFakeTimers();
  try {
    mockFetchMetas.mockResolvedValueOnce([]);
    const first = preparePerpsHomeMarkets();
    expect(snapshot.cancel).toHaveBeenCalledTimes(1);
    expect(catalogue.cancel).toHaveBeenCalledTimes(1);
    await first;
    expect(perpsStore.getState().marketDataStatus).toBe('error');
    expect(mockFetchMetas).toHaveBeenCalledTimes(1);

    // The store owns this recovery even if login has not yet started.
    await jest.advanceTimersByTimeAsync(0);
    expect(perpsStore.getState()).toMatchObject({
      marketDataStatus: 'success',
      marketData: [expect.objectContaining({ name: 'BTC' })],
      isMarketTickerReady: false,
      isInitialized: false,
    });
    await jest.advanceTimersByTimeAsync(30_000);
    expect(mockFetchMetas).toHaveBeenCalledTimes(2);
    expect(mockSubscribeSnapshot).toHaveBeenCalledTimes(1);
  } finally {
    apisPerpsStore.logout();
    jest.useRealTimers();
  }
});
