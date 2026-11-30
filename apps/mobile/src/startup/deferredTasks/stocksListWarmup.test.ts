import { AppState } from 'react-native';
import { RootNames } from '@/constant/layout';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { storeApiLock } from '@/hooks/appLockState';
import { startStocksListWarmup } from './stocksListWarmup';

let mockRoute: string = RootNames.Home;
const mockPrefetch = jest.fn(async () => undefined);
jest.mock('@/utils/navigation', () => ({
  getLatestNavigationName: () => mockRoute,
}));
jest.mock('@/screens/Stocks/stockListResource', () => ({
  prefetchStockList: () => mockPrefetch(),
}));

afterEach(() => {
  storeApiLock.setAppLock({ appUnlocked: false });
  jest.clearAllMocks();
});

it('only runs a single demand on unlocked foreground Home after the idle stage', async () => {
  expect(STARTUP_TASKS.stocksListWarmup).toMatchObject({
    stage: 'homePostStartupIdle',
    priority: 'low',
  });
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  storeApiLock.setAppLock({ appUnlocked: false });
  await startStocksListWarmup();
  storeApiLock.setAppLock({ appUnlocked: true });
  mockRoute = RootNames.Perps;
  await startStocksListWarmup();
  mockRoute = RootNames.Home;
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'background',
  });
  await startStocksListWarmup();
  expect(mockPrefetch).not.toHaveBeenCalled();
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  await startStocksListWarmup();
  expect(mockPrefetch).toHaveBeenCalledTimes(1);
});
