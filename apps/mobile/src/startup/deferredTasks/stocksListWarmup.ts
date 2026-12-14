import { AppState } from 'react-native';
import { RootNames } from '@/constant/layout';
import { getAppLockStateSnapshot } from '@/hooks/appLockState';
import { getLatestNavigationName } from '@/utils/navigation';

const mayWarm = () => {
  const route = getLatestNavigationName();
  return (
    AppState.currentState === 'active' &&
    getAppLockStateSnapshot().appUnlocked &&
    (route === RootNames.Home || route === RootNames.SingleAddressHome)
  );
};

export async function startStocksListWarmup() {
  if (!mayWarm()) {
    return;
  }
  const { prefetchStockList } = await import(
    '@/screens/Stocks/stockListResource'
  );
  if (mayWarm()) {
    await prefetchStockList();
  }
}
