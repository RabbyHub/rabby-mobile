import type { Account } from '@/core/startupServices/preference';
import {
  HYPE_EVM_BRIDGE_ADDRESS_MAP,
  HYPE_SEND_ASSET_TOKEN_MAP,
} from '@/constant/perps';
import {
  UserAbstractionResp,
  type ClearinghouseState,
  type UserNonFundingLedgerUpdates,
} from '@rabby-wallet/hyperliquid-sdk';

const mockGetClearingHouseState = jest.fn();
const mockGetSpotClearingHouseState = jest.fn();
const mockGetUserAbstraction = jest.fn();
const mockGetLedger = jest.fn();
const mockMetaAndAssetCtxs = jest.fn();
const mockGetPerpsAllMetas = jest.fn();
const mockGetPerpDexs = jest.fn();
const mockGetMarketDataCache = jest.fn();
const mockSetMarketDataCache = jest.fn();
const mockGetPerpTopTokenListV3 = jest.fn();
const mockGetPerpTokenCategories = jest.fn();
const mockWsSubscribe = jest.fn();

const wsSubscription = (name: string) =>
  jest.fn((...args: unknown[]) => {
    mockWsSubscribe(name, ...args);
    return { unsubscribe: jest.fn() };
  });

jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));
jest.mock('@/core/utils/startupDiagnostics', () => ({
  traceStartupDiagnostic: jest.fn(),
}));
jest.mock('@/core/apis/perps', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getUserNonFundingLedgerUpdates: mockGetLedger,
        getClearingHouseState: (...args: unknown[]) =>
          mockGetClearingHouseState(...args),
        getSpotClearingHouseState: (...args: unknown[]) =>
          mockGetSpotClearingHouseState(...args),
        getUserAbstraction: (...args: unknown[]) =>
          mockGetUserAbstraction(...args),
        metaAndAssetCtxs: (...args: unknown[]) => mockMetaAndAssetCtxs(...args),
        getPerpsAllMetas: (...args: unknown[]) => mockGetPerpsAllMetas(...args),
        getPerpDexs: (...args: unknown[]) => mockGetPerpDexs(...args),
        getDelegatorSummary: jest.fn(async () => ({
          delegated: '0',
          undelegated: '0',
          totalPendingWithdrawal: '0',
          nPendingWithdrawals: 0,
        })),
      },
      ws: {
        subscribeToAllDexsAssetCtxs: wsSubscription('allDexsAssetCtxs'),
        subscribeToFastAssetCtxs: wsSubscription('fastAssetCtxs'),
        subscribeToAllDexsClearinghouseState: wsSubscription(
          'allDexsClearinghouseState',
        ),
        subscribeToSpotState: wsSubscription('spotState'),
        subscribeToOpenOrders: wsSubscription('openOrders'),
        subscribeToUserFills: wsSubscription('userFills'),
        subscribeToUserNonFundingLedgerUpdates: wsSubscription(
          'userNonFundingLedgerUpdates',
        ),
      },
    }),
  },
}));
jest.mock('@/core/serviceApi/perps', () => ({
  perpsServiceApi: {
    getPerpsFundingJournal: jest.fn(async () => []),
    getUserAbstractionForAddress: jest.fn(async () => null),
    setUserAbstractionForAddress: jest.fn(async () => undefined),
    clearUserAbstractionForAddress: jest.fn(async () => undefined),
    setCurrentAccount: jest.fn(async () => undefined),
    getMarketDataCache: (...args: unknown[]) => mockGetMarketDataCache(...args),
    setMarketDataCache: (...args: unknown[]) => mockSetMarketDataCache(...args),
  },
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getPerpPermission: jest.fn(async () => ({ has_permission: true })),
    getPerpTopTokenListV3: (...args: unknown[]) =>
      mockGetPerpTopTokenListV3(...args),
    getPerpTokenCategories: (...args: unknown[]) =>
      mockGetPerpTokenCategories(...args),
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

import { PERPS_FUNDING_LEDGER_PAGE_LIMIT } from './funding/fundingHistoryLedgerQuery';
import {
  apisPerpsStore,
  fetchHomePerpsSnapshotHttp,
  fetchMarketData,
  fetchUserNonFundingLedgerUpdates,
  initialState,
  type MarketData,
  perpsStore,
  subscribeToUserData,
  switchPerpsAccountBeforeNavigate,
} from './usePerpsStore';
import { runStartupTask } from '@/core/utils/startupScheduler';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import { AppState } from 'react-native';

const hydrateMarketDataCacheTask = (
  runStartupTask as jest.Mock
).mock.calls.find(
  ([, task]: unknown[]) => task === STARTUP_TASKS.perpsHydrateMarketDataCache,
)?.[0] as (() => Promise<void>) | undefined;

const ACCOUNT_A = {
  address: '0x1111111111111111111111111111111111111111',
  brandName: 'Rabby',
  type: 'PrivateKeyring',
} as Account;
const ACCOUNT_B = {
  address: '0x2222222222222222222222222222222222222222',
  brandName: 'Rabby',
  type: 'PrivateKeyring',
} as Account;

const buildClearinghouseState = (
  accountValue: string,
  time: number,
): ClearinghouseState => ({
  assetPositions: [],
  crossMaintenanceMarginUsed: '0',
  crossMarginSummary: {
    accountValue,
    totalMarginUsed: '0',
    totalNtlPos: '0',
    totalRawUsd: accountValue,
  },
  marginSummary: {
    accountValue,
    totalMarginUsed: '0',
    totalNtlPos: '0',
    totalRawUsd: accountValue,
  },
  time,
  withdrawable: accountValue,
});

const SPOT_STATE = {
  balances: [{ coin: 'USDC', token: 0, total: '5', hold: '0', entryNtl: '0' }],
};

const httpCalls = () => ({
  mode: mockGetUserAbstraction.mock.calls.length,
  user: mockGetClearingHouseState.mock.calls.length,
  spot: mockGetSpotClearingHouseState.mock.calls.length,
});

describe('account readiness fallback', () => {
  let consoleWarn: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    perpsStore.setState({ ...initialState });
    mockGetClearingHouseState.mockResolvedValue(
      buildClearinghouseState('12.5', 10),
    );
    mockGetSpotClearingHouseState.mockResolvedValue(SPOT_STATE);
    mockGetUserAbstraction.mockResolvedValue(UserAbstractionResp.default);
  });

  afterEach(() => {
    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    consoleWarn.mockRestore();
    jest.useRealTimers();
  });

  it('binds every user stream to the account address, not the SDK master', () => {
    perpsStore.setState({ currentPerpsAccount: ACCOUNT_A });

    subscribeToUserData(ACCOUNT_A);

    for (const name of [
      'spotState',
      'openOrders',
      'userFills',
      'userNonFundingLedgerUpdates',
    ]) {
      const call = mockWsSubscribe.mock.calls.find(([n]) => n === name);
      expect(call?.[2]).toBe(ACCOUNT_A.address);
    }
  });

  it('pulls http snapshots for whatever is still missing after the first frames never arrive', async () => {
    perpsStore.setState({ currentPerpsAccount: ACCOUNT_A });
    subscribeToUserData(ACCOUNT_A);
    expect(httpCalls()).toEqual({ mode: 0, user: 0, spot: 0 });

    await jest.advanceTimersByTimeAsync(8_000);

    // Mode unknown -> spot is pulled too, it may still be spot-collateral.
    expect(httpCalls()).toEqual({ mode: 1, user: 1, spot: 1 });
    const state = perpsStore.getState();
    expect(state.userAbstractionReady).toBe(true);
    expect(state.isUserDataReady).toBe(true);
    expect(state.isSpotStateReady).toBe(true);

    await jest.advanceTimersByTimeAsync(120_000);
    expect(httpCalls()).toEqual({ mode: 1, user: 1, spot: 1 });
  });

  it('stays idle when the streams delivered in time', async () => {
    perpsStore.setState({ currentPerpsAccount: ACCOUNT_A });
    subscribeToUserData(ACCOUNT_A);
    perpsStore.setState({
      isUserDataReady: true,
      isSpotStateReady: true,
      userAbstraction: UserAbstractionResp.unifiedAccount,
      userAbstractionReady: true,
      userAbstractionOwnerAddress: ACCOUNT_A.address,
    });

    await jest.advanceTimersByTimeAsync(120_000);

    expect(httpCalls()).toEqual({ mode: 0, user: 0, spot: 0 });
  });

  it('skips the spot snapshot for a resolved manual account', async () => {
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      userAbstraction: UserAbstractionResp.default,
      userAbstractionReady: true,
      userAbstractionOwnerAddress: ACCOUNT_A.address,
    });
    subscribeToUserData(ACCOUNT_A);

    await jest.advanceTimersByTimeAsync(8_000);

    expect(httpCalls()).toEqual({ mode: 0, user: 1, spot: 0 });
    expect(perpsStore.getState().isUserDataReady).toBe(true);
  });

  it('is cancelled by an account switch', async () => {
    perpsStore.setState({ currentPerpsAccount: ACCOUNT_A });
    subscribeToUserData(ACCOUNT_A);

    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    await jest.advanceTimersByTimeAsync(120_000);

    expect(httpCalls()).toEqual({ mode: 0, user: 0, spot: 0 });
  });

  it('keeps retrying with backoff while the fallback itself fails', async () => {
    perpsStore.setState({ currentPerpsAccount: ACCOUNT_A });
    mockGetUserAbstraction.mockRejectedValue(new Error('offline'));
    mockGetClearingHouseState.mockRejectedValue(new Error('offline'));
    mockGetSpotClearingHouseState.mockRejectedValue(new Error('offline'));
    subscribeToUserData(ACCOUNT_A);

    await jest.advanceTimersByTimeAsync(8_000);
    expect(httpCalls()).toEqual({ mode: 1, user: 1, spot: 1 });

    await jest.advanceTimersByTimeAsync(15_000);
    expect(httpCalls()).toEqual({ mode: 2, user: 2, spot: 2 });

    // Network back: the next tick resolves everything and the loop ends.
    mockGetUserAbstraction.mockResolvedValue(UserAbstractionResp.default);
    mockGetClearingHouseState.mockResolvedValue(
      buildClearinghouseState('12.5', 10),
    );
    mockGetSpotClearingHouseState.mockResolvedValue(SPOT_STATE);
    await jest.advanceTimersByTimeAsync(30_000);
    expect(httpCalls()).toEqual({ mode: 3, user: 3, spot: 3 });
    expect(perpsStore.getState().isUserDataReady).toBe(true);

    await jest.advanceTimersByTimeAsync(300_000);
    expect(httpCalls()).toEqual({ mode: 3, user: 3, spot: 3 });
  });
});

describe('market ticker HTTP fallback', () => {
  let consoleWarn: jest.SpyInstance;
  const originalAppState = AppState.currentState;

  const makeBlankMarket = (
    name: string,
    index: number,
    dexId = '',
  ): MarketData => ({
    index,
    dexId,
    name,
    displayName: name,
    logoUrl: '',
    quoteAsset: 'USDC',
    maxLeverage: 20,
    minLeverage: 1,
    maxUsdValueSize: '1000000',
    maintenanceMarginTiers: [],
    szDecimals: 2,
    pxDecimals: 2,
    dayBaseVlm: '0',
    dayNtlVlm: '0',
    funding: '0',
    markPx: '',
    midPx: '',
    openInterest: '0',
    oraclePx: '',
    premium: '0',
    prevDayPx: '',
  });

  const makeAssetCtx = (markPx: string, funding = '0.0001') => ({
    dayBaseVlm: '100',
    dayNtlVlm: '100000',
    funding,
    impactPxs: [markPx, markPx] as [string, string],
    markPx,
    midPx: markPx,
    openInterest: '50',
    oraclePx: markPx,
    premium: '0',
    prevDayPx: '90000',
  });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
    });
    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    apisPerpsStore.logout();
    perpsStore.setState({ ...initialState });
    mockGetClearingHouseState.mockResolvedValue(
      buildClearinghouseState('12.5', 10),
    );
    mockGetSpotClearingHouseState.mockResolvedValue(SPOT_STATE);
    mockGetUserAbstraction.mockResolvedValue(UserAbstractionResp.default);
    mockMetaAndAssetCtxs.mockResolvedValue([
      { universe: [{ name: 'BTC' }, { name: 'AERO' }] },
      [makeAssetCtx('95000', '0.00012'), makeAssetCtx('0.42', '0.00005')],
    ]);
    mockGetPerpsAllMetas.mockResolvedValue([
      {
        universe: [
          {
            name: 'BTC',
            szDecimals: 5,
            maxLeverage: 40,
            marginTableId: 40,
          },
          {
            name: 'AERO',
            szDecimals: 1,
            maxLeverage: 10,
            marginTableId: 10,
          },
        ],
        marginTables: [],
        collateralToken: 0,
      },
    ]);
    mockGetPerpDexs.mockResolvedValue([null]);
    mockGetPerpTopTokenListV3.mockResolvedValue([
      {
        name: 'BTC',
        token_id: 0,
        dex_id: '',
        logo_url: 'https://example.test/btc.png',
        brief: 'Bitcoin',
      },
    ]);
    mockGetPerpTokenCategories.mockResolvedValue([
      {
        id: 'crypto',
        name: 'Crypto',
      },
    ]);
    mockGetMarketDataCache.mockResolvedValue(null);
    mockSetMarketDataCache.mockResolvedValue(undefined);
  });

  afterEach(() => {
    apisPerpsStore.logout();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: originalAppState,
    });
    consoleWarn.mockRestore();
    jest.useRealTimers();
  });

  it('populates blank marketData ticker fields over HTTP when WS allDexsAssetCtxs never arrives', async () => {
    const btc = makeBlankMarket('BTC', 0);
    const aero = makeBlankMarket('AERO', 1);
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc, aero],
      marketDataMap: { BTC: btc, AERO: aero },
    });

    subscribeToUserData(ACCOUNT_A);
    expect(mockMetaAndAssetCtxs).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(5_000);

    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledWith(undefined);
    const state = perpsStore.getState();
    expect(state.marketDataMap.BTC?.markPx).toBe('95000');
    expect(state.marketDataMap.BTC?.funding).toBe('0.00012');
    expect(state.marketDataMap.AERO?.markPx).toBe('0.42');
    // HTTP fallback fills display prices without claiming WS ticker readiness.
    expect(state.isMarketTickerReady).toBe(false);

    // Stops polling once the main dex fallback landed.
    await jest.advanceTimersByTimeAsync(120_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);
  });

  it('does not overwrite live WS prices when WS arrives before HTTP settles', async () => {
    let resolveHttp!: (value: unknown) => void;
    mockMetaAndAssetCtxs.mockReturnValueOnce(
      new Promise(resolve => {
        resolveHttp = resolve;
      }),
    );
    const btc = makeBlankMarket('BTC', 0);
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc],
      marketDataMap: { BTC: btc },
    });

    subscribeToUserData(ACCOUNT_A);
    const wsAssetCtxCallback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'allDexsAssetCtxs',
    )![1];

    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);

    wsAssetCtxCallback({ ctxs: [['', [makeAssetCtx('99999', '0.0002')]]] });
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99999');
    expect(perpsStore.getState().isMarketTickerReady).toBe(true);

    resolveHttp([{ universe: [{ name: 'BTC' }] }, [makeAssetCtx('88888')]]);
    await jest.advanceTimersByTimeAsync(0);

    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99999');
  });

  it('preserves live fastAssetCtxs prices when deferred HTTP fallback resolves before allDexsAssetCtxs', async () => {
    let resolveHttp!: (value: unknown) => void;
    mockMetaAndAssetCtxs.mockReturnValueOnce(
      new Promise(resolve => {
        resolveHttp = resolve;
      }),
    );
    const btc = makeBlankMarket('BTC', 0);
    const aero = makeBlankMarket('AERO', 1);
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc, aero],
      marketDataMap: { BTC: btc, AERO: aero },
    });

    subscribeToUserData(ACCOUNT_A);
    const fastCtxCallback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'fastAssetCtxs',
    )![1];

    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);

    // Live fast stream delivers prices while HTTP fallback is still pending
    // and before any allDexsAssetCtxs frame arrives.
    fastCtxCallback({ BTC: { markPx: '99999', midPx: '99998' } });
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99999');
    expect(perpsStore.getState().marketDataMap.BTC?.midPx).toBe('99998');
    expect(perpsStore.getState().isMarketTickerReady).toBe(false);

    // Deferred HTTP resolves with older BTC price + non-price fields and AERO.
    resolveHttp([
      { universe: [{ name: 'BTC' }, { name: 'AERO' }] },
      [makeAssetCtx('88888', '0.00015'), makeAssetCtx('0.42', '0.00005')],
    ]);
    await jest.advanceTimersByTimeAsync(0);

    const state = perpsStore.getState();
    expect(state.marketDataMap.BTC?.markPx).toBe('99999');
    expect(state.marketDataMap.BTC?.midPx).toBe('99998');
    expect(state.marketDataMap.BTC?.funding).toBe('0.00015');
    expect(state.marketDataMap.AERO?.markPx).toBe('0.42');
    expect(state.isMarketTickerReady).toBe(false);
  });

  it('preserves fastAssetCtxs prices across HIP-3 dex fallback, metadata refresh, and cache hydration', async () => {
    const btc = makeBlankMarket('BTC', 0, '');
    const silver = makeBlankMarket('xyz:SILVER', 0, 'xyz');
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc, silver],
      marketDataMap: { BTC: btc, 'xyz:SILVER': silver },
    });
    mockMetaAndAssetCtxs.mockImplementation(async (dex?: string) =>
      dex === 'xyz'
        ? [{ universe: [{ name: 'xyz:SILVER' }] }, [makeAssetCtx('43.5')]]
        : [{ universe: [{ name: 'BTC' }] }, [makeAssetCtx('95000', '0.00012')]],
    );
    mockGetClearingHouseState.mockResolvedValue({
      ...buildClearinghouseState('500', 20),
      assetPositions: [
        {
          type: 'oneWay',
          position: {
            coin: 'xyz:SILVER',
            szi: '10',
            entryPx: '42',
            positionValue: '435',
            unrealizedPnl: '15',
            returnOnEquity: '0.1',
            liquidationPx: '30',
            marginUsed: '50',
            maxLeverage: 10,
            leverage: { type: 'cross', value: 10 },
          },
        },
      ],
    });

    subscribeToUserData(ACCOUNT_A);
    const fastCtxCallback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'fastAssetCtxs',
    )![1];

    // 5s: main dex fallback lands at 95000.
    await jest.advanceTimersByTimeAsync(5_000);
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('95000');

    // Live fast stream advances BTC to 99500.
    fastCtxCallback({ BTC: { markPx: '99500', midPx: '99501' } });
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99500');

    // 8s: HIP-3 dex fallback runs for xyz only and must not roll back BTC.
    await jest.advanceTimersByTimeAsync(3_000);
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99500');
    expect(perpsStore.getState().marketDataMap.BTC?.midPx).toBe('99501');
    expect(perpsStore.getState().marketDataMap['xyz:SILVER']?.markPx).toBe(
      '43.5',
    );

    // Metadata refresh while still in fallback mode publishes fresh meta
    // (maxLeverage: 40) while preserving fast-stream BTC prices and HTTP funding.
    await fetchMarketData();
    expect(perpsStore.getState().marketDataMap.BTC?.maxLeverage).toBe(40);
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99500');
    expect(perpsStore.getState().marketDataMap.BTC?.midPx).toBe('99501');
    expect(perpsStore.getState().marketDataMap.BTC?.funding).toBe('0.00012');

    // Cache hydration into empty marketData also preserves fast-stream BTC.
    expect(hydrateMarketDataCacheTask).toBeDefined();
    perpsStore.setState({ marketData: [], marketDataMap: {} });
    mockGetMarketDataCache.mockResolvedValueOnce({
      v: 3,
      updatedAt: Date.now(),
      list: [makeBlankMarket('BTC', 0, '')],
    });
    await hydrateMarketDataCacheTask!();
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99500');
    expect(perpsStore.getState().marketDataMap.BTC?.midPx).toBe('99501');
    expect(perpsStore.getState().marketDataMap.BTC?.funding).toBe('0.00012');
  });

  it('does not trigger HTTP ticker fallback or mutate marketData from Home fetchHomePerpsSnapshotHttp', async () => {
    const btc = makeBlankMarket('BTC', 0, '');
    const silver = makeBlankMarket('xyz:SILVER', 0, 'xyz');
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc, silver],
      marketDataMap: { BTC: btc, 'xyz:SILVER': silver },
    });

    // Establish fast market subscription and let initial Perps timers finish.
    subscribeToUserData(ACCOUNT_A);
    await jest.advanceTimersByTimeAsync(8_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);

    // Simulate returning to Home and Home's badge fallback discovering a HIP-3 position.
    mockGetClearingHouseState.mockResolvedValueOnce({
      ...buildClearinghouseState('500', 30),
      assetPositions: [
        {
          type: 'oneWay',
          position: {
            coin: 'xyz:SILVER',
            szi: '10',
            entryPx: '42',
            positionValue: '435',
            unrealizedPnl: '15',
            returnOnEquity: '0.1',
            liquidationPx: '30',
            marginUsed: '50',
            maxLeverage: 10,
            leverage: { type: 'cross', value: 10 },
          },
        },
      ],
    });
    perpsStore.setState({ isUserDataReady: false });
    const marketDataBefore = perpsStore.getState().marketData;

    await fetchHomePerpsSnapshotHttp(ACCOUNT_A.address);

    expect(
      perpsStore.getState().currentClearinghouseState?.assetPositions[0]
        ?.position.coin,
    ).toBe('xyz:SILVER');
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);
    expect(perpsStore.getState().marketData).toBe(marketDataBefore);
  });

  it('pulls a sub-dex ticker on demand when HTTP positions reveal a HIP-3 position', async () => {
    const btc = makeBlankMarket('BTC', 0, '');
    const silver = makeBlankMarket('xyz:SILVER', 0, 'xyz');
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc, silver],
      marketDataMap: { BTC: btc, 'xyz:SILVER': silver },
    });
    mockMetaAndAssetCtxs.mockImplementation(async (dex?: string) =>
      dex === 'xyz'
        ? [{ universe: [{ name: 'xyz:SILVER' }] }, [makeAssetCtx('43.5')]]
        : [{ universe: [{ name: 'BTC' }] }, [makeAssetCtx('95000')]],
    );
    mockGetClearingHouseState.mockResolvedValue({
      ...buildClearinghouseState('500', 20),
      assetPositions: [
        {
          type: 'oneWay',
          position: {
            coin: 'xyz:SILVER',
            szi: '10',
            entryPx: '42',
            positionValue: '435',
            unrealizedPnl: '15',
            returnOnEquity: '0.1',
            liquidationPx: '30',
            marginUsed: '50',
            maxLeverage: 10,
            leverage: { type: 'cross', value: 10 },
          },
        },
      ],
    });

    subscribeToUserData(ACCOUNT_A);

    // 5s: main dex fallback runs first.
    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);
    expect(mockMetaAndAssetCtxs).toHaveBeenLastCalledWith(undefined);
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('95000');
    expect(perpsStore.getState().marketDataMap['xyz:SILVER']?.markPx).toBe('');

    // 8s: account readiness fallback brings in xyz:SILVER -> triggers xyz ticker fallback only.
    await jest.advanceTimersByTimeAsync(3_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(2);
    expect(mockMetaAndAssetCtxs).toHaveBeenLastCalledWith('xyz');
    expect(perpsStore.getState().marketDataMap['xyz:SILVER']?.markPx).toBe(
      '43.5',
    );
  });

  it('pulls a sub-dex ticker when a late Perps user WS frame delivers a HIP-3 position after main HTTP fallback', async () => {
    const btc = makeBlankMarket('BTC', 0, '');
    const silver = makeBlankMarket('xyz:SILVER', 0, 'xyz');
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      userAbstraction: UserAbstractionResp.default,
      userAbstractionReady: true,
      userAbstractionOwnerAddress: ACCOUNT_A.address,
      isSpotStateReady: true,
      marketData: [btc, silver],
      marketDataMap: { BTC: btc, 'xyz:SILVER': silver },
    });
    mockMetaAndAssetCtxs.mockImplementation(async (dex?: string) =>
      dex === 'xyz'
        ? [{ universe: [{ name: 'xyz:SILVER' }] }, [makeAssetCtx('43.5')]]
        : [{ universe: [{ name: 'BTC' }] }, [makeAssetCtx('95000')]],
    );

    subscribeToUserData(ACCOUNT_A);
    const userWsCallback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'allDexsClearinghouseState',
    )![2];
    const fastCtxCallback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'fastAssetCtxs',
    )![1];

    // 5s: main dex HTTP fallback succeeds with no HIP-3 positions yet and stops scheduling.
    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(1);
    expect(mockMetaAndAssetCtxs).toHaveBeenLastCalledWith(undefined);
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('95000');
    expect(perpsStore.getState().marketDataMap['xyz:SILVER']?.markPx).toBe('');

    // Fast stream updates BTC while allDexsAssetCtxs is still missing.
    fastCtxCallback({ BTC: { markPx: '99500', midPx: '99501' } });

    // 6s: late user WS frame delivers a HIP-3 position and marks userData ready,
    // without re-entering Perps.
    await jest.advanceTimersByTimeAsync(1_000);
    userWsCallback({
      user: ACCOUNT_A.address,
      clearinghouseStates: [
        [
          'xyz',
          {
            ...buildClearinghouseState('500', 25),
            assetPositions: [
              {
                type: 'oneWay',
                position: {
                  coin: 'xyz:SILVER',
                  szi: '10',
                  entryPx: '42',
                  positionValue: '435',
                  unrealizedPnl: '15',
                  returnOnEquity: '0.1',
                  liquidationPx: '30',
                  marginUsed: '50',
                  maxLeverage: 10,
                  leverage: { type: 'cross', value: 10 },
                },
              },
            ],
          },
        ],
      ],
    });
    await jest.advanceTimersByTimeAsync(0);

    expect(perpsStore.getState().isUserDataReady).toBe(true);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(2);
    expect(mockMetaAndAssetCtxs).toHaveBeenLastCalledWith('xyz');
    expect(perpsStore.getState().marketDataMap['xyz:SILVER']?.markPx).toBe(
      '43.5',
    );
    // Main-dex fast-stream price remains untouched.
    expect(perpsStore.getState().marketDataMap.BTC?.markPx).toBe('99500');

    // Past the 8s readiness tick and beyond: no redundant HTTP requests.
    await jest.advanceTimersByTimeAsync(60_000);
    expect(mockMetaAndAssetCtxs).toHaveBeenCalledTimes(2);
  });

  it('skips HTTP ticker fallback while backgrounded and cancels on logout', async () => {
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'background',
    });
    const btc = makeBlankMarket('BTC', 0);
    perpsStore.setState({
      currentPerpsAccount: ACCOUNT_A,
      marketData: [btc],
      marketDataMap: { BTC: btc },
    });

    subscribeToUserData(ACCOUNT_A);
    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockMetaAndAssetCtxs).not.toHaveBeenCalled();

    apisPerpsStore.logout();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
    });
    await jest.advanceTimersByTimeAsync(60_000);
    expect(mockMetaAndAssetCtxs).not.toHaveBeenCalled();
  });
});

describe('simple account history ledger deliveries', () => {
  const nonce = 1796293779280;
  const withdrawal: UserNonFundingLedgerUpdates = {
    time: 1796294010907,
    hash: '0x25604774c89b5da54c8a6e6db2616c722b0695b168ce8f70091e5f575fefed88',
    delta: { type: 'withdraw', usdc: '4.0', fee: '1.0', nonce: nonce * 1000 },
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: withdrawal.time });
    jest.clearAllMocks();
    perpsStore.setState({
      ...initialState,
      currentPerpsAccount: ACCOUNT_A,
      localLoadingHistory: [
        {
          time: nonce,
          hash: `hl-nonce:${nonce}`,
          settlementNonce: nonce,
          operationId: 'withdrawal-1',
          type: 'withdraw',
          status: 'pending',
          amount: '4',
          asset: 'USDC',
          usdValue: '4',
        },
      ],
    });
    subscribeToUserData(ACCOUNT_A);
  });

  afterEach(() => {
    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    jest.useRealTimers();
  });

  function push(items: UserNonFundingLedgerUpdates[]) {
    const callback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'userNonFundingLedgerUpdates',
    )![1];
    callback({
      user: ACCOUNT_A.address,
      isSnapshot: false,
      nonFundingLedgerUpdates: items,
    });
  }

  it.each(['HTTP then WS', 'WS then HTTP', 'WS replay'])(
    'shows one settled withdrawal with its local metadata after %s',
    async sequence => {
      mockGetLedger.mockResolvedValue([withdrawal]);
      if (sequence === 'HTTP then WS') {
        await fetchUserNonFundingLedgerUpdates();
      } else {
        push([withdrawal]);
      }
      if (sequence === 'WS then HTTP') {
        await fetchUserNonFundingLedgerUpdates();
      } else {
        push([withdrawal]);
      }
      const { userAccountHistory, localLoadingHistory } = perpsStore.getState();
      expect(localLoadingHistory).toHaveLength(0);
      expect(userAccountHistory).toEqual([
        expect.objectContaining({
          hash: withdrawal.hash,
          status: 'success',
          operationId: 'withdrawal-1',
        }),
      ]);
    },
  );

  it('deduplicates a batch and keeps distinct ledger facts with the same amount, time and hash', async () => {
    const other = {
      ...withdrawal,
      delta: { ...withdrawal.delta, nonce: (nonce + 1) * 1000 },
    };
    mockGetLedger.mockResolvedValue([withdrawal, withdrawal]);
    await fetchUserNonFundingLedgerUpdates();
    expect(perpsStore.getState().userAccountHistory).toHaveLength(1);
    push([other, other, withdrawal]);
    expect(
      perpsStore.getState().userAccountHistory.map(row => row.settlementNonce),
    ).toEqual([nonce + 1, nonce]);
    mockGetLedger.mockResolvedValue([other]);
    await fetchUserNonFundingLedgerUpdates();
    expect(
      perpsStore.getState().userAccountHistory.map(row => row.settlementNonce),
    ).toEqual([nonce + 1]);
  });

  it('accepts equivalent decimal amounts, hash case and nonce units across transports', async () => {
    mockGetLedger.mockResolvedValue([withdrawal]);
    await fetchUserNonFundingLedgerUpdates();
    push([
      {
        ...withdrawal,
        hash: withdrawal.hash.toUpperCase(),
        delta: { ...withdrawal.delta, nonce, usdc: '4.00', fee: '1' },
      },
    ]);
    expect(perpsStore.getState().userAccountHistory).toEqual([
      expect.objectContaining({
        operationId: 'withdrawal-1',
        status: 'success',
      }),
    ]);
  });

  it.each([
    ['another hash', { ...withdrawal, hash: '0x' + 'a'.repeat(64) }],
    [
      'conflicting amount',
      {
        ...withdrawal,
        delta: { ...withdrawal.delta, usdc: '4.000000000000000001' },
      },
    ],
    [
      'conflicting fee',
      { ...withdrawal, delta: { ...withdrawal.delta, fee: '2' } },
    ],
    [
      'conflicting asset',
      { ...withdrawal, delta: { ...withdrawal.delta, token: 'USDT' } },
    ],
  ] as const)('retains both withdrawals with %s', (_name, other) => {
    push([withdrawal, other]);
    expect(perpsStore.getState().userAccountHistory).toHaveLength(2);
  });

  it.each([
    { ...withdrawal, hash: '' },
    { ...withdrawal, hash: '0x1234' },
    { ...withdrawal, hash: '0x' + '0'.repeat(64) },
    { ...withdrawal, delta: { type: 'withdraw', usdc: '4' } },
    { ...withdrawal, delta: { ...withdrawal.delta, nonce: 0 } },
    {
      ...withdrawal,
      delta: { ...withdrawal.delta, nonce: Number.MAX_SAFE_INTEGER + 1 },
    },
  ])(
    'leaves a replay visible when its hash or nonce is unusable (case %#)',
    fact => {
      push([fact, fact]);
      expect(perpsStore.getState().userAccountHistory).toHaveLength(2);
    },
  );

  const bridge = {
    type: 'send',
    user: ACCOUNT_A.address,
    destination: HYPE_EVM_BRIDGE_ADDRESS_MAP.USDE,
    token: 'USDE',
    amount: '4.0',
    usdcValue: '4.0',
    sourceDex: '',
    destinationDex: 'spot',
    nonce,
  };
  it('deduplicates the matching outgoing bridge transfer, but keeps other ledger facts', () => {
    const send = { ...withdrawal, delta: bridge };
    const repeated = {
      ...send,
      delta: {
        ...bridge,
        destination: bridge.destination.toUpperCase(),
        amount: '4.00',
      },
    };
    const otherRoute = { ...send, delta: { ...bridge, sourceDex: 'spot' } };
    push([send, repeated, otherRoute, withdrawal]);
    expect(perpsStore.getState().userAccountHistory).toHaveLength(3);
    expect(
      perpsStore.getState().userAccountHistory.map(row => row.type),
    ).toEqual(['withdraw', 'withdraw', 'withdraw']);
  });

  it('recognizes the ledger symbol and the full bridge token ID on a replay', () => {
    const usdt = {
      ...bridge,
      destination: HYPE_EVM_BRIDGE_ADDRESS_MAP.USDT,
      token: 'USDT0',
    };
    push([{ ...withdrawal, delta: usdt }]);
    push([
      {
        ...withdrawal,
        delta: { ...usdt, token: HYPE_SEND_ASSET_TOKEN_MAP.USDT },
      },
    ]);
    expect(perpsStore.getState().userAccountHistory).toHaveLength(1);
  });

  it.each([
    { ...bridge, user: ACCOUNT_B.address },
    { ...bridge, source: ACCOUNT_A.address, user: ACCOUNT_B.address },
    { ...bridge, token: undefined },
    { ...bridge, amount: 'invalid' },
    { ...bridge, token: 'USDC' },
    { ...bridge, destination: ACCOUNT_B.address },
    { ...bridge, user: undefined },
    {
      type: 'internalTransfer',
      usdc: '4',
      user: ACCOUNT_B.address,
      destination: ACCOUNT_A.address,
    },
    { type: 'accountClassTransfer', usdc: '4', toPerp: false },
  ])(
    'preserves existing handling outside confirmed withdrawal routes (case %#)',
    delta => {
      const other = { ...withdrawal, delta };
      push([other, other]);
      expect(perpsStore.getState().userAccountHistory).toHaveLength(2);
    },
  );

  it('preserves opposite-direction spot/Perps transfers', () => {
    const transfer = { ...bridge, destination: ACCOUNT_A.address };
    push([
      { ...withdrawal, delta: transfer },
      {
        ...withdrawal,
        delta: { ...transfer, sourceDex: 'spot', destinationDex: '' },
      },
    ]);
    expect(
      perpsStore.getState().userAccountHistory.map(row => row.destinationDex),
    ).toEqual(['spot', '']);
  });

  it('keeps a WS settlement newer than an HTTP snapshot that resolves later', async () => {
    const older: UserNonFundingLedgerUpdates = {
      time: withdrawal.time - 60_000,
      hash: '0x' + 'b'.repeat(64),
      delta: { ...withdrawal.delta, nonce: (nonce - 1) * 1000 },
    };
    let resolve!: (items: UserNonFundingLedgerUpdates[]) => void;
    mockGetLedger.mockReturnValueOnce(
      new Promise(done => {
        resolve = done;
      }),
    );
    const request = fetchUserNonFundingLedgerUpdates();
    push([withdrawal]);
    resolve([older]);
    await expect(request).resolves.toBe(true);
    expect(perpsStore.getState().userAccountHistory).toEqual([
      expect.objectContaining({ settlementNonce: nonce - 1 }),
      expect.objectContaining({
        operationId: 'withdrawal-1',
        settlementNonce: nonce,
        status: 'success',
      }),
    ]);
  });

  it('replaces only the polled range and skips a known overflowing oldest page', async () => {
    const older: UserNonFundingLedgerUpdates = {
      time: withdrawal.time - 60_000,
      hash: '0x' + 'b'.repeat(64),
      delta: { ...withdrawal.delta, nonce: (nonce - 1) * 1000 },
    };
    push([older]);
    mockGetLedger.mockResolvedValueOnce([withdrawal]);
    await fetchUserNonFundingLedgerUpdates({
      startTimes: [withdrawal.time],
    });
    expect(mockGetLedger).toHaveBeenLastCalledWith(
      ACCOUNT_A.address,
      withdrawal.time,
    );
    expect(
      perpsStore.getState().userAccountHistory.map(row => row.settlementNonce),
    ).toEqual([nonce, nonce - 1]);

    mockGetLedger.mockResolvedValueOnce(
      Array.from({ length: PERPS_FUNDING_LEDGER_PAGE_LIMIT }, () => older),
    );
    mockGetLedger.mockResolvedValue([withdrawal]);
    await fetchUserNonFundingLedgerUpdates();
    await fetchUserNonFundingLedgerUpdates();
    expect(
      mockGetLedger.mock.calls.slice(-3).map(([, start]) => start),
    ).toEqual([
      0,
      withdrawal.time - 30 * 24 * 60 * 60 * 1000,
      withdrawal.time - 30 * 24 * 60 * 60 * 1000,
    ]);
  });

  it('drops late HTTP and WS withdrawals after an account switch', async () => {
    let resolve!: (items: UserNonFundingLedgerUpdates[]) => void;
    mockGetLedger.mockReturnValueOnce(
      new Promise(done => {
        resolve = done;
      }),
    );
    const oldRequest = fetchUserNonFundingLedgerUpdates();
    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    resolve([withdrawal]);
    await expect(oldRequest).resolves.toBe(false);
    push([withdrawal]);
    expect(perpsStore.getState().userAccountHistory).toEqual([]);
  });
});

// Shapes captured from the public Hyperliquid ledger (HTTP and WS agree).
describe('simple account history deposit deliveries', () => {
  const deposit: UserNonFundingLedgerUpdates = {
    time: 1796793340805,
    hash: '0xd14abdab20c62d41357af354b479cbc9733b521745db12d0f81bed9eb8b4ba66',
    delta: { type: 'deposit', usdc: '5.0' },
  };
  const inbound = (user: string, sourceDex: string) => ({
    ...deposit,
    hash: '0xf29b71b334867c53f415044706d0e00000d68998cf899b2696641d05f38a563e',
    delta: {
      type: 'send',
      user,
      destination: ACCOUNT_A.address,
      sourceDex,
      destinationDex: '',
      token: 'USDC',
      amount: '5.0',
      usdcValue: '5.0',
      fee: '0.0',
      nativeTokenFee: '0.0',
      nonce: 4374551,
      feeToken: '',
    },
  });
  const hyperEvmDeposit = inbound(
    '0x6b9e773128f453f5c2c60935ee2de2cbc5390a24',
    'spot',
  );
  const providerDeposit = inbound(
    '0xf70da97812cb96acdf810712aa562db8dfa3dbef',
    '',
  );

  beforeEach(() => {
    jest.useFakeTimers({ now: deposit.time });
    jest.clearAllMocks();
    perpsStore.setState({ ...initialState, currentPerpsAccount: ACCOUNT_A });
    subscribeToUserData(ACCOUNT_A);
  });

  afterEach(() => {
    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    jest.useRealTimers();
  });

  function push(items: UserNonFundingLedgerUpdates[]) {
    const callback = mockWsSubscribe.mock.calls.find(
      ([name]) => name === 'userNonFundingLedgerUpdates',
    )![1];
    callback({
      user: ACCOUNT_A.address,
      isSnapshot: false,
      nonFundingLedgerUpdates: items,
    });
  }

  it.each(['HTTP then WS', 'WS then HTTP', 'WS replay'])(
    'shows one settled direct deposit with its local metadata after %s',
    async sequence => {
      perpsStore.setState({
        localLoadingHistory: [
          {
            time: deposit.time - 60_000,
            hash: deposit.hash,
            sourceHash: deposit.hash,
            operationId: 'deposit-1',
            type: 'deposit',
            status: 'pending',
            amount: '5',
            asset: 'USDC',
            usdValue: '5',
          },
        ],
      });
      mockGetLedger.mockResolvedValue([deposit]);
      if (sequence === 'HTTP then WS') {
        await fetchUserNonFundingLedgerUpdates();
      } else {
        push([deposit]);
      }
      if (sequence === 'WS then HTTP') {
        await fetchUserNonFundingLedgerUpdates();
      } else {
        push([deposit]);
      }
      const { userAccountHistory, localLoadingHistory } = perpsStore.getState();
      expect(localLoadingHistory).toHaveLength(0);
      expect(userAccountHistory).toEqual([
        expect.objectContaining({
          hash: deposit.hash,
          operationId: 'deposit-1',
          status: 'success',
          type: 'deposit',
        }),
      ]);
    },
  );

  it.each([
    ['HyperEVM', hyperEvmDeposit],
    ['provider', providerDeposit],
  ] as const)(
    'shows one %s deposit after HTTP then a WS replay',
    async (_name, fact) => {
      mockGetLedger.mockResolvedValue([fact]);
      await fetchUserNonFundingLedgerUpdates();
      push([fact]);
      expect(perpsStore.getState().userAccountHistory).toEqual([
        expect.objectContaining({ hash: fact.hash, type: 'receive' }),
      ]);
    },
  );

  it('keeps distinct deposits, including identical ones settled by one batch', async () => {
    const other = { ...deposit, delta: { type: 'deposit', usdc: '6.0' } };
    mockGetLedger.mockResolvedValue([deposit, deposit, other]);
    await fetchUserNonFundingLedgerUpdates();
    push([deposit, deposit, other]);
    expect(perpsStore.getState().userAccountHistory).toHaveLength(3);
    push([deposit]);
    expect(perpsStore.getState().userAccountHistory).toHaveLength(3);
    const unusable = { ...deposit, hash: '0x' + '0'.repeat(64) };
    push([unusable, unusable]);
    expect(perpsStore.getState().userAccountHistory).toHaveLength(5);
  });

  it('clears previous account funding history on switch so stale rows never leak into the next account', async () => {
    const oldDeposit = {
      ...deposit,
      time: deposit.time - 3600_000,
    };
    mockGetLedger.mockResolvedValue([oldDeposit]);
    await fetchUserNonFundingLedgerUpdates();
    expect(perpsStore.getState().userAccountHistory).toHaveLength(1);

    // Switch to ACCOUNT_B: old account's deposit/transfer rows must be cleared immediately.
    switchPerpsAccountBeforeNavigate(ACCOUNT_B);
    expect(perpsStore.getState().userAccountHistory).toEqual([]);
    expect(perpsStore.getState().localLoadingHistory).toEqual([]);

    // Even when ACCOUNT_B's ledger fetch returns empty or only newer rows, ACCOUNT_A's rows never reappear.
    mockGetLedger.mockResolvedValue([]);
    await fetchUserNonFundingLedgerUpdates();
    expect(perpsStore.getState().userAccountHistory).toEqual([]);
  });
});
