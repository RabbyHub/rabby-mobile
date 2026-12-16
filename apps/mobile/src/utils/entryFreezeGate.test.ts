import { RootNames } from '@/constant/layout';
import { useScreenEntryStore } from '@/store/screenEntry';

import {
  isEntryFreezeRoute,
  markEntryFreezeTransition,
  markEntryFreezeTransitionStart,
} from './entryFreezeGate';

describe('entryFreezeGate', () => {
  beforeEach(() => {
    useScreenEntryStore.setState({
      enteredByRouteKey: {},
      enteredAtByRouteKey: {},
      transitionStartedAtByRouteKey: {},
    });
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
    expect(
      typeof useScreenEntryStore.getState().enteredAtByRouteKey['token-1'],
    ).toBe('number');

    markEntryFreezeTransition({ name: RootNames.Search, key: 'search-1' });
    expect(
      useScreenEntryStore.getState().enteredByRouteKey['search-1'],
    ).toBeUndefined();
    expect(
      useScreenEntryStore.getState().enteredAtByRouteKey['search-1'],
    ).toBeUndefined();

    markEntryFreezeTransition(
      { name: RootNames.TokenDetail, key: 'token-1' },
      true,
    );
    expect(
      useScreenEntryStore.getState().enteredByRouteKey['token-1'],
    ).toBeUndefined();
    expect(
      useScreenEntryStore.getState().enteredAtByRouteKey['token-1'],
    ).toBeUndefined();
    expect(
      useScreenEntryStore.getState().transitionStartedAtByRouteKey['token-1'],
    ).toBeUndefined();
  });

  it('records transition start only for entering gated routes', () => {
    markEntryFreezeTransitionStart({
      name: RootNames.TokenDetail,
      key: 'token-1',
    });
    expect(
      typeof useScreenEntryStore.getState().transitionStartedAtByRouteKey[
        'token-1'
      ],
    ).toBe('number');

    markEntryFreezeTransitionStart(
      { name: RootNames.TokenDetail, key: 'token-2' },
      true,
    );
    expect(
      useScreenEntryStore.getState().transitionStartedAtByRouteKey['token-2'],
    ).toBeUndefined();

    markEntryFreezeTransitionStart({ name: RootNames.Search, key: 'search-1' });
    expect(
      useScreenEntryStore.getState().transitionStartedAtByRouteKey['search-1'],
    ).toBeUndefined();

    markEntryFreezeTransition(
      { name: RootNames.TokenDetail, key: 'token-1' },
      true,
    );
    expect(
      useScreenEntryStore.getState().transitionStartedAtByRouteKey['token-1'],
    ).toBeUndefined();
  });
});
