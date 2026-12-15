import { RootNames } from '@/constant/layout';
import { useScreenEntryStore } from '@/store/screenEntry';

import {
  isEntryFreezeRoute,
  markEntryFreezeTransition,
} from './entryFreezeGate';

describe('entryFreezeGate', () => {
  beforeEach(() => {
    useScreenEntryStore.setState({ enteredByRouteKey: {} });
  });

  it('gates the Home-entry screens but leaves unrelated routes unchanged', () => {
    [
      RootNames.Send,
      RootNames.SwapBridge,
      RootNames.Perps,
      RootNames.TokenDetail,
      RootNames.History,
      RootNames.MultiAddressHistory,
      RootNames.MemeCoin,
      RootNames.Lending,
      RootNames.Stocks,
      RootNames.AddressDetail,
      RootNames.Approvals,
      RootNames.GasAccount,
      RootNames.ConvertDust,
      RootNames.GnosisTransactionQueue,
      RootNames.Watchlist,
      RootNames.Points,
      RootNames.NftDetail,
    ].forEach(routeName => {
      expect(isEntryFreezeRoute(routeName)).toBe(true);
    });

    expect(isEntryFreezeRoute(RootNames.Search)).toBe(false);
    expect(isEntryFreezeRoute(RootNames.HistoryDetail)).toBe(false);
  });

  it('only writes entry signals for gated routes and clears them on close', () => {
    markEntryFreezeTransition({ name: RootNames.TokenDetail, key: 'token-1' });
    expect(useScreenEntryStore.getState().enteredByRouteKey['token-1']).toBe(
      true,
    );

    markEntryFreezeTransition({ name: RootNames.Search, key: 'search-1' });
    expect(
      useScreenEntryStore.getState().enteredByRouteKey['search-1'],
    ).toBeUndefined();

    markEntryFreezeTransition(
      { name: RootNames.TokenDetail, key: 'token-1' },
      true,
    );
    expect(
      useScreenEntryStore.getState().enteredByRouteKey['token-1'],
    ).toBeUndefined();
  });
});
