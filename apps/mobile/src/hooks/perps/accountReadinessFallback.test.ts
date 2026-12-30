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
  },
}));
jest.mock('@/core/request', () => ({ openapi: {} }));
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
  fetchUserNonFundingLedgerUpdates,
  initialState,
  perpsStore,
  subscribeToUserData,
  switchPerpsAccountBeforeNavigate,
} from './usePerpsStore';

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
