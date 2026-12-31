import { renderHook, act } from '@testing-library/react-native';
import { HYPE_CORE_DEPOSIT_WALLET } from '@/constant/perps';
import {
  RELAY_HYPERLIQUID_SOLVER_ADDRESS,
  useWalletFundedOpenPosition,
  WALLET_DEPOSIT_TIMEOUT_MS,
} from './useWalletFundedOpenPosition';

const mockShowSuccessToast = jest.fn();
const mockShowErrorToast = jest.fn();
const mockHideLoadingToast = jest.fn();
const mockShowLoadingToast = jest.fn(() => mockHideLoadingToast);

jest.mock('./walletFundingToast', () => ({
  showWalletOrderLoadingToast: (...args: any[]) =>
    mockShowLoadingToast(...args),
  showWalletOrderSuccessToast: (...args: any[]) =>
    mockShowSuccessToast(...args),
  showWalletOrderErrorToast: (...args: any[]) => mockShowErrorToast(...args),
}));

const mockGetClearinghouseState = jest.fn();
const mockGetSpotClearinghouseState = jest.fn();
const mockGetUserNonFundingLedgerUpdates = jest.fn();
const mockRequestETHRpc = jest.fn();
const mockSetPerpsAgentUnifiedAccount = jest.fn(async () => ({ status: 'ok' }));
const mockFetchUserAbstraction = jest.fn(async () => undefined);
const mockInvalidateUserAbstractionCache = jest.fn(async () => undefined);
let mockUserAbstraction = 'disabled';
let mockMarketDataMap: Record<string, { markPx?: string; midPx?: string }> = {};
let mockLocalLoadingHistory: Array<{
  hash?: string;
  sourceHash?: string;
  status?: string;
}> = [];
let mockCompletedTxGroups: Array<{
  isFailed?: boolean;
  isSubmitFailed?: boolean;
  isWithdrawed?: boolean;
  txs: Array<{ hash?: string }>;
}> = [];

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryListSnapshot: () => ({
    pendings: [],
    completeds: mockCompletedTxGroups,
  }),
}));

jest.mock('@/core/apis/provider', () => ({
  requestETHRpc: (...args: any[]) => mockRequestETHRpc(...args),
}));

jest.mock('@/core/apis', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getClearingHouseState: (...args: any[]) =>
          mockGetClearinghouseState(...args),
        getSpotClearingHouseState: (...args: any[]) =>
          mockGetSpotClearinghouseState(...args),
        getUserNonFundingLedgerUpdates: (...args: any[]) =>
          mockGetUserNonFundingLedgerUpdates(...args),
      },
      exchange: {},
    }),
  },
}));

jest.mock('@/hooks/perps/actions/setAgentUnifiedAccount', () => ({
  setPerpsAgentUnifiedAccount: (...args: any[]) =>
    mockSetPerpsAgentUnifiedAccount(...args),
}));

jest.mock('@/hooks/perps/actions/enableUnifiedAccount', () => ({
  isPerpsUnifiedCollateralMode: (value: string) =>
    value === 'unifiedAccount' || value === 'portfolioMargin',
}));

const mockFetchClearinghouseStateHttp = jest.fn(async () => undefined);
let mockCurrentAccountAddress = '0x1111111111111111111111111111111111111111';
const mockPerpsStoreListeners = new Set<(state: any) => void>();
const getMockPerpsStoreState = () => ({
  currentPerpsAccount: mockCurrentAccountAddress
    ? {
        address: mockCurrentAccountAddress,
      }
    : null,
  userAbstraction: mockUserAbstraction,
  marketDataMap: mockMarketDataMap,
  localLoadingHistory: mockLocalLoadingHistory,
  hiddenLocalFundingHistory: [],
});
const setMockCurrentAccountAddress = (address: string) => {
  mockCurrentAccountAddress = address;
  const state = getMockPerpsStoreState();
  mockPerpsStoreListeners.forEach(listener => listener(state));
};

jest.mock('@/hooks/perps/usePerpsStore', () => ({
  fetchClearinghouseStateHttp: (...args: any[]) =>
    mockFetchClearinghouseStateHttp(...args),
  fetchUserAbstraction: (...args: any[]) => mockFetchUserAbstraction(...args),
  invalidateUserAbstractionCache: (...args: any[]) =>
    mockInvalidateUserAbstractionCache(...args),
  getDexByCoin: (coin: string) =>
    coin.includes(':') ? coin.split(':')[0] : '',
  perpsStore: {
    getState: () => getMockPerpsStoreState(),
    subscribe: (listener: (state: any) => void) => {
      mockPerpsStoreListeners.add(listener);
      return () => {
        mockPerpsStoreListeners.delete(listener);
      };
    },
  },
}));

jest.mock('@/utils/async', () => ({
  sleep: jest.fn(async () => undefined),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe('useWalletFundedOpenPosition', () => {
  const makeRelayCredit = (
    usdc: number | string,
    hash = '0xrelay-hl-hash',
    time = Date.now(),
    sender = RELAY_HYPERLIQUID_SOLVER_ADDRESS,
  ) => ({
    time,
    hash,
    delta: {
      type: 'send',
      user: sender,
      destination: '0x1111111111111111111111111111111111111111',
      token: 'USDC',
      usdcValue: String(usdc),
      amount: String(usdc),
    },
  });

  const makeArbDeposit = (
    usdc: number | string,
    hash: string,
    time = Date.now(),
  ) => ({
    time,
    hash,
    delta: {
      type: 'deposit',
      usdc: String(usdc),
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentAccountAddress = '0x1111111111111111111111111111111111111111';
    mockPerpsStoreListeners.clear();
    mockUserAbstraction = 'disabled';
    mockFetchUserAbstraction.mockImplementation(async () => undefined);
    mockGetSpotClearinghouseState.mockResolvedValue(null);
    mockRequestETHRpc.mockResolvedValue({ status: '0x1' });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // pre-broadcast baseline
      .mockResolvedValue([makeRelayCredit('9.00')]);
    mockLocalLoadingHistory = [];
    mockCompletedTxGroups = [];
    mockMarketDataMap = {
      ETH: { markPx: '2000' },
      'xyz:NVDA': { markPx: '100' },
    };
  });

  const baseOrder = {
    coin: 'ETH',
    targetMargin: 9,
    expectedReceiveUsd: 9,
    baselineAvailableUsd: 0,
    leverage: 10,
    bothFee: 0.0008,
    marginMode: 'isolated' as const,
    direction: 'Long' as const,
    midPx: '2000',
    effectivePx: 2000,
    szDecimals: 4,
  };

  it('transitions Depositing -> Submitting order -> Order submitted when funds arrive', async () => {
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValueOnce([]) // poll 1: not yet on ledger
      .mockResolvedValueOnce([makeRelayCredit('8.95')]); // poll 2: settled
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '8.95' });

    const handleOpenPosition = jest.fn(async () => ({
      oid: 1,
      avgPx: '2000',
      totalSz: '0.0443',
    }));
    const onEnsureApproveStatus = jest.fn(async () => undefined);
    const onDepositBroadcasted = jest.fn();

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onEnsureApproveStatus,
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash1',
        order: baseOrder,
        onDepositBroadcasted,
      });
    });

    expect(ok).toBe(true);
    expect(onDepositBroadcasted).toHaveBeenCalledTimes(1);
    expect(onEnsureApproveStatus).toHaveBeenCalledTimes(1);
    expect(mockShowLoadingToast).toHaveBeenNthCalledWith(
      1,
      'page.perpsDetail.PerpsWalletOrderStatus.depositing',
      expect.any(Number),
    );
    expect(mockShowLoadingToast).toHaveBeenNthCalledWith(
      2,
      'page.perpsDetail.PerpsWalletOrderStatus.submittingOrder',
      expect.any(Number),
    );
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'ETH',
        silentToast: true,
      }),
    );
    expect(mockShowSuccessToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
    );
  });

  it('shows timeout toast after 60s without submitting order', async () => {
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
      now += WALLET_DEPOSIT_TIMEOUT_MS + 1;
      return now;
    });
    mockGetUserNonFundingLedgerUpdates.mockReset().mockResolvedValue([]);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '0' });

    const handleOpenPosition = jest.fn();

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash2',
        order: baseOrder,
      });
    });

    nowSpy.mockRestore();
    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.timedOut',
    );
  });

  it('retries post-deposit Hyperliquid approval on transient failure and succeeds', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValue({ withdrawable: '9.00' });
    const onEnsureApproveStatus = jest
      .fn()
      .mockRejectedValueOnce(
        new Error('Must deposit before performing actions'),
      )
      .mockResolvedValueOnce(undefined);
    const handleOpenPosition = jest.fn(async () => ({
      oid: 2,
      avgPx: '2000',
      totalSz: '0.0445',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onEnsureApproveStatus,
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: true,
        broadcastDeposit: async () => '0xhash3',
        order: baseOrder,
      });
    });

    expect(ok).toBe(true);
    expect(onEnsureApproveStatus).toHaveBeenCalledTimes(2);
    expect(handleOpenPosition).toHaveBeenCalledTimes(1);
    expect(mockShowSuccessToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
    );
  });

  it('aborts order submission when post-deposit approval is rejected by user', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValue({ withdrawable: '9.00' });
    const onEnsureApproveStatus = jest
      .fn()
      .mockRejectedValue({ code: 4001, message: 'User rejected' });
    const handleOpenPosition = jest.fn();

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onEnsureApproveStatus,
        handleOpenPosition,
      }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: false,
        broadcastDeposit: async () => '0xhash4',
        order: baseOrder,
      });
    });

    expect(ok).toBe(false);
    expect(onEnsureApproveStatus).toHaveBeenCalledTimes(1);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).not.toHaveBeenCalled();
  });

  it('enables Unified Account via agent after deposit settles for HIP-3 markets', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValue({ withdrawable: '9.50' });
    mockGetSpotClearinghouseState.mockResolvedValue({
      balances: [{ coin: 'USDC', total: '9.50', hold: '0' }],
    });
    mockFetchUserAbstraction.mockImplementation(async () => {
      mockUserAbstraction = 'unifiedAccount';
      return undefined;
    });
    const onEnsureApproveStatus = jest.fn(async () => undefined);
    const onRequestConfirmEnableUnifiedAccount = jest.fn(async () => true);
    const handleOpenPosition = jest.fn(async () => ({
      oid: 3,
      avgPx: '100',
      totalSz: '0.9',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onEnsureApproveStatus,
        onRequestConfirmEnableUnifiedAccount,
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: true,
        broadcastDeposit: async () => '0xhash-hip3',
        order: {
          ...baseOrder,
          coin: 'xyz:NVDA',
          midPx: '100',
          effectivePx: 100,
          szDecimals: 2,
        },
      });
    });

    expect(ok).toBe(true);
    expect(onEnsureApproveStatus).toHaveBeenCalledTimes(1);
    expect(mockSetPerpsAgentUnifiedAccount).toHaveBeenCalledTimes(1);
    expect(onRequestConfirmEnableUnifiedAccount).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'xyz:NVDA',
        silentToast: true,
      }),
    );
  });

  it('requires explicit confirmation when HIP-3 agent enablement fails and aborts order on decline', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValue({ withdrawable: '9.50' });
    mockSetPerpsAgentUnifiedAccount.mockRejectedValueOnce(
      new Error('agent rejected'),
    );
    const onRequestConfirmEnableUnifiedAccount = jest.fn(async () => false);
    const handleOpenPosition = jest.fn();

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onRequestConfirmEnableUnifiedAccount,
        handleOpenPosition,
      }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: true,
        broadcastDeposit: async () => '0xhash-hip3-decline',
        order: {
          ...baseOrder,
          coin: 'xyz:NVDA',
          midPx: '100',
          effectivePx: 100,
          szDecimals: 2,
        },
      });
    });

    expect(ok).toBe(false);
    expect(onRequestConfirmEnableUnifiedAccount).toHaveBeenCalledTimes(1);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).not.toHaveBeenCalled();
  });

  it('keeps host mounted after deposit broadcast so HIP-3 Unified Account confirmation can succeed before navigating back', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValue({ withdrawable: '9.50' });
    mockGetSpotClearinghouseState.mockResolvedValue({
      balances: [{ coin: 'USDC', total: '9.50', hold: '0' }],
    });
    mockSetPerpsAgentUnifiedAccount.mockRejectedValueOnce(
      new Error('agent rejected'),
    );

    const events: string[] = [];
    const onCloseSheetOnly = jest.fn(() => {
      events.push('closeSheet');
    });
    const onNavigateBackAfterConfirm = jest.fn(() => {
      events.push('navigateBack');
    });
    const onRequestConfirmEnableUnifiedAccount = jest.fn(async () => {
      events.push('confirmUnifiedPopup');
      // Host screen is still mounted when fallback confirmation runs;
      // user confirms and enables Unified Account.
      expect(onNavigateBackAfterConfirm).not.toHaveBeenCalled();
      mockUserAbstraction = 'unifiedAccount';
      return true;
    });
    const handleOpenPosition = jest.fn(async () => {
      events.push('submitOrder');
      return {
        oid: 6,
        avgPx: '100',
        totalSz: '0.9',
      };
    });

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onRequestConfirmEnableUnifiedAccount,
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: true,
        broadcastDeposit: async () => '0xhash-hip3-confirm-fallback',
        order: {
          ...baseOrder,
          coin: 'xyz:NVDA',
          midPx: '100',
          effectivePx: 100,
          szDecimals: 2,
        },
        onDepositBroadcasted: onCloseSheetOnly,
      });
      if (ok) {
        onNavigateBackAfterConfirm();
      }
    });

    expect(ok).toBe(true);
    expect(events).toEqual([
      'closeSheet',
      'confirmUnifiedPopup',
      'submitOrder',
      'navigateBack',
    ]);
  });

  it('ignores pre-existing spot USDC in manual mode until default perps withdrawable increases', async () => {
    mockUserAbstraction = 'disabled';
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValue([makeRelayCredit('10')]);
    mockGetSpotClearinghouseState.mockResolvedValue({
      balances: [{ coin: 'USDC', total: '20', hold: '0' }],
    });
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // poll 1: clearinghouse not updated yet
      .mockResolvedValueOnce({ withdrawable: '10' }); // poll 2: arrived

    const handleOpenPosition = jest.fn(async () => ({
      oid: 5,
      avgPx: '2000',
      totalSz: '0.0445',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash-manual-spot',
        order: {
          ...baseOrder,
          targetMargin: 9,
          expectedReceiveUsd: 10,
        },
      });
    });

    expect(ok).toBe(true);
    // Must not stop on poll 1 despite 20 USDC in spot.
    expect(mockGetClearinghouseState).toHaveBeenCalledTimes(2);
    expect(mockGetSpotClearinghouseState).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledTimes(1);
  });

  it('aborts order submission when settled fee-buffered notional falls below $10 minimum', async () => {
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValueOnce([makeRelayCredit('10')]); // settled
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '10' });
    const handleOpenPosition = jest.fn();

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash-below-min-notional',
        order: {
          ...baseOrder,
          targetMargin: 10,
          expectedReceiveUsd: 10,
          leverage: 1,
          bothFee: 0.0008,
          effectivePx: 2000,
          szDecimals: 4,
        },
      });
    });

    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsOpenPositionPopup.minimumOrderSize',
    );
  });

  it('opens with $3 target margin after a $5 minimum deposit settles', async () => {
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValueOnce([makeRelayCredit('5.00')]); // settled
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '5.00' });
    const handleOpenPosition = jest.fn(async () => ({
      oid: 4,
      avgPx: '2000',
      totalSz: '0.0150',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash-min5-use3',
        order: {
          ...baseOrder,
          targetMargin: 3,
          expectedReceiveUsd: 5,
        },
      });
    });

    expect(ok).toBe(true);
    // 3 * 10 / 2000 = 0.0150 (uses $3 margin, leaves ~$2 in Perps balance)
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'ETH',
        size: '0.0150',
        silentToast: true,
      }),
    );
  });

  it.each([
    ['upward', 2021],
    ['downward', 1979],
  ])(
    'aborts order and shows priceChanged toast when WS price moves > 1%% %s before opening',
    async (_dir, movedPrice) => {
      mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });

      const handleOpenPosition = jest.fn();

      const { result } = renderHook(() =>
        useWalletFundedOpenPosition({
          handleOpenPosition,
          getLatestMarkPrice: () => movedPrice,
        }),
      );

      let ok = true;
      await act(async () => {
        ok = await result.current.executeWalletFundedOpen({
          accountAddress: '0x1111111111111111111111111111111111111111',
          broadcastDeposit: async () => '0xhash-price-changed',
          order: baseOrder,
        });
      });

      expect(ok).toBe(false);
      expect(handleOpenPosition).not.toHaveBeenCalled();
      expect(mockShowErrorToast).toHaveBeenCalledWith(
        'page.perpsDetail.PerpsWalletOrderStatus.priceChanged',
      );
    },
  );

  it('proceeds with updated WS midPx when price change is within 1%', async () => {
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });

    const handleOpenPosition = jest.fn(async () => ({
      oid: 7,
      avgPx: '2020',
      totalSz: '0.0441',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
        getLatestMarkPrice: () => 2020, // exactly +1.00%
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash-price-within-1pct',
        order: baseOrder,
      });
    });

    expect(ok).toBe(true);
    expect(mockShowErrorToast).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'ETH',
        midPx: '2020',
        silentToast: true,
      }),
    );
  });

  it('aborts promptly and shows depositFailed toast when source deposit tx fails on-chain', async () => {
    mockGetUserNonFundingLedgerUpdates.mockReset().mockResolvedValue([]);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '0' });
    mockCompletedTxGroups = [
      {
        isFailed: true,
        txs: [{ hash: '0x8be369813ac4' }],
      },
    ];
    const handleOpenPosition = jest.fn();

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0x8be369813ac4',
        order: baseOrder,
      });
    });

    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockHideLoadingToast).toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.gasAccount.depositFailed',
    );
  });

  it('continues polling and shows depositFailed toast even after host screen unmounts', async () => {
    let resolvePoll!: (value: any[]) => void;
    const pollPromise = new Promise<any[]>(resolve => {
      resolvePoll = resolve;
    });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockImplementationOnce(() => pollPromise); // poll 1: resolves after unmount

    const handleOpenPosition = jest.fn();

    const { result, unmount } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let runPromise!: Promise<boolean>;
    await act(async () => {
      runPromise = result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xfailed-after-unmount',
        order: baseOrder,
      });
      await Promise.resolve();
    });

    // Simulate user navigating back from PerpsMarketDetail while depositing
    unmount();
    expect(mockHideLoadingToast).not.toHaveBeenCalled();

    let ok = true;
    await act(async () => {
      mockLocalLoadingHistory = [
        { sourceHash: '0xfailed-after-unmount', status: 'failed' },
      ];
      resolvePoll([]);
      ok = await runPromise;
    });

    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockHideLoadingToast).toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.gasAccount.depositFailed',
    );
  });

  it('rejects a second hook before broadcast without abandoning the pending order', async () => {
    let signalPolling!: () => void;
    const polling = new Promise<void>(resolve => {
      signalPolling = resolve;
    });
    let settle!: (value: any[]) => void;
    const poll = new Promise<any[]>(resolve => {
      settle = resolve;
    });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([])
      .mockImplementationOnce(() => {
        signalPolling();
        return poll;
      });
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9' });
    const firstOpen = jest.fn().mockResolvedValue({ oid: 1 });
    const secondOpen = jest.fn();
    const first = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition: firstOpen }),
    );
    const params = {
      accountAddress: '0x1111111111111111111111111111111111111111',
      order: baseOrder,
    };
    const pending = first.result.current.executeWalletFundedOpen({
      ...params,
      broadcastDeposit: async () => '0xfirst',
    });
    await polling;
    expect(mockGetUserNonFundingLedgerUpdates).toHaveBeenCalledTimes(2);
    first.unmount();

    const second = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition: secondOpen }),
    );
    const secondBroadcast = jest.fn();
    await expect(
      second.result.current.executeWalletFundedOpen({
        ...params,
        order: { ...baseOrder, coin: 'BTC' },
        broadcastDeposit: secondBroadcast,
      }),
    ).resolves.toBe(false);
    second.unmount();
    expect(secondBroadcast).not.toHaveBeenCalled();
    expect(secondOpen).not.toHaveBeenCalled();
    expect(mockGetUserNonFundingLedgerUpdates).toHaveBeenCalledTimes(2);
    expect(mockHideLoadingToast).not.toHaveBeenCalled();

    settle([makeRelayCredit('9')]);
    await expect(pending).resolves.toBe(true);
    expect(firstOpen).toHaveBeenCalledTimes(1);
    expect(mockShowSuccessToast).toHaveBeenCalledTimes(1);
  });

  it('allows a retry after a cancelled broadcast throws', async () => {
    mockGetUserNonFundingLedgerUpdates.mockReset().mockResolvedValue([]);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '0' });
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition: jest.fn() }),
    );
    const broadcastDeposit = jest
      .fn()
      .mockRejectedValueOnce(new Error('User cancelled'))
      .mockResolvedValueOnce(undefined);
    const params = {
      accountAddress: '0x1111111111111111111111111111111111111111',
      order: baseOrder,
      broadcastDeposit,
    };
    await expect(
      result.current.executeWalletFundedOpen(params),
    ).rejects.toThrow('User cancelled');
    await expect(result.current.executeWalletFundedOpen(params)).resolves.toBe(
      false,
    );
    expect(broadcastDeposit).toHaveBeenCalledTimes(2);
  });

  it('completes order submission after host screen unmounts using live store markPrice', async () => {
    let resolvePoll!: (value: any[]) => void;
    const pollPromise = new Promise<any[]>(resolve => {
      resolvePoll = resolve;
    });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockImplementationOnce(() => pollPromise); // poll 1: resolves after unmount
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });

    const handleOpenPosition = jest.fn(async () => ({
      oid: 9,
      avgPx: '2010',
      totalSz: '0.0443',
    }));
    // Component ref would be frozen at 2500 (>1% away) if mistakenly read after unmount
    const staleComponentPrice = jest.fn(() => 2500);
    mockMarketDataMap = {
      ETH: { markPx: '2010' },
    };

    const { result, unmount } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
        getLatestMarkPrice: staleComponentPrice,
      }),
    );

    let runPromise!: Promise<boolean>;
    await act(async () => {
      runPromise = result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xsuccess-after-unmount',
        order: baseOrder,
      });
      await Promise.resolve();
    });

    // User navigates away from PerpsMarketDetail while deposit is still polling
    unmount();

    let ok = false;
    await act(async () => {
      resolvePoll([makeRelayCredit('9.00')]);
      ok = await runPromise;
    });

    expect(ok).toBe(true);
    expect(staleComponentPrice).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'ETH',
        midPx: '2010',
        silentToast: true,
      }),
    );
    expect(mockShowSuccessToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
    );
  });

  it('does not falsely trigger on margin release or unrelated deposits without a matching ledger credit', async () => {
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
      now += 25_000;
      return now;
    });
    const preExisting = makeRelayCredit('9.00', '0xold-deposit', 990_000);
    const selfTransfer = {
      time: 1_050_000,
      hash: '0xself-transfer',
      delta: {
        type: 'send',
        user: '0x1111111111111111111111111111111111111111',
        destination: '0x1111111111111111111111111111111111111111',
        token: 'USDC',
        usdcValue: '9.00',
        amount: '9.00',
      },
    };
    const unrelatedLargeDeposit = makeRelayCredit(
      '50.00',
      '0xother-deposit',
      1_060_000,
    );
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([preExisting]) // baseline already had an earlier $9 deposit
      .mockResolvedValue([preExisting, selfTransfer, unrelatedLargeDeposit]);
    // Available jumped from $0 -> $200 due to another position closing / margin release
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '200.00' });

    const handleOpenPosition = jest.fn();
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xour-bridge-tx',
        order: {
          ...baseOrder,
          depositRoute: 'bridge',
          depositUsdValue: 10,
          expectedReceiveUsd: 9,
        },
      });
    });

    nowSpy.mockRestore();
    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.timedOut',
    );
  });

  it('requires exact txHash match for arbDirect deposits and ignores other deposits', async () => {
    const otherArbDeposit = makeArbDeposit('9.00', '0xother-arb-tx');
    const ourArbDeposit = makeArbDeposit('9.00', '0xour-arb-tx');
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValueOnce([otherArbDeposit]) // poll 1: different hash must NOT match
      .mockResolvedValueOnce([otherArbDeposit, ourArbDeposit]); // poll 2: exact hash matches
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '18.00' });

    const handleOpenPosition = jest.fn(async () => ({
      oid: 10,
      avgPx: '2000',
      totalSz: '0.0445',
    }));
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xour-arb-tx',
        order: {
          ...baseOrder,
          depositRoute: 'arbDirect',
          depositUsdValue: 9,
          expectedReceiveUsd: 9,
        },
      });
    });

    expect(ok).toBe(true);
    expect(mockGetUserNonFundingLedgerUpdates).toHaveBeenCalledTimes(3);
    expect(handleOpenPosition).toHaveBeenCalledTimes(1);
    expect(mockShowSuccessToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
    );
  });

  it('ignores unrelated in-range credits ordered before the genuine Relay credit and preserves full confirmed margin sizing', async () => {
    const unrelated8 = makeRelayCredit(
      '8.00',
      '0xunrelated-8',
      Date.now(),
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    );
    const unrelated895 = makeRelayCredit(
      '8.95',
      '0xunrelated-895',
      Date.now(),
      '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    );
    const genuineRelay9 = makeRelayCredit(
      '9.00',
      '0xrelay-genuine-9',
      Date.now(),
      RELAY_HYPERLIQUID_SOLVER_ADDRESS,
    );

    mockRequestETHRpc
      .mockResolvedValueOnce(null) // poll 1: source tx not mined yet -> must not match anything
      .mockResolvedValueOnce({ status: '0x1' }); // poll 2: source tx confirmed on-chain
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValueOnce([unrelated8, unrelated895]) // poll 2: only unrelated credits -> keep waiting
      .mockResolvedValueOnce([unrelated8, unrelated895, genuineRelay9]); // poll 3: genuine Relay 9 USDC arrives
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '17.00' });

    const handleOpenPosition = jest.fn(async () => ({
      oid: 11,
      avgPx: '2000',
      totalSz: '0.0450',
    }));
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xrelay-source-tx',
        order: {
          ...baseOrder,
          targetMargin: 9,
          expectedReceiveUsd: 9,
          depositUsdValue: 10,
          depositRoute: 'bridge',
          sourceChainServerId: 'base',
          bridgeId: 'relay',
        },
      });
    });

    expect(ok).toBe(true);
    // Size must reflect confirmed 9 USDC margin (9 * 10 / 2000 = 0.0450), NOT 8 USDC (0.0400)
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'ETH',
        size: '0.0450',
        silentToast: true,
      }),
    );
  });

  it('keeps waiting when multiple ambiguous unattributed in-range credits arrive without a distinguishing bridge solver', async () => {
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
      now += 25_000;
      return now;
    });
    const creditA = makeRelayCredit(
      '8.95',
      '0xambig-a',
      1_030_000,
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    );
    const creditB = makeRelayCredit(
      '9.05',
      '0xambig-b',
      1_031_000,
      '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    );
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([])
      .mockResolvedValue([creditA, creditB]);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '18.00' });

    const handleOpenPosition = jest.fn();
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition }),
    );

    let ok = true;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xcustom-bridge-tx',
        order: {
          ...baseOrder,
          depositRoute: 'bridge',
          bridgeId: 'other-provider',
          expectedReceiveUsd: 9,
        },
      });
    });

    nowSpy.mockRestore();
    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.timedOut',
    );
  });

  it('matches hypeDirect strictly by HYPE_CORE_DEPOSIT_WALLET sender and fails fast on reverted source receipt', async () => {
    const nonHypeCredit = makeRelayCredit(
      '9.00',
      '0xrandom-send',
      Date.now(),
      '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    );
    const genuineHypeCredit = makeRelayCredit(
      '9.00',
      '0xhype-credit',
      Date.now(),
      HYPE_CORE_DEPOSIT_WALLET,
    );
    mockRequestETHRpc.mockResolvedValue({ status: '0x1' });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([nonHypeCredit]) // poll 1: wrong sender -> ignored
      .mockResolvedValueOnce([nonHypeCredit, genuineHypeCredit]); // poll 2: matches HYPE_CORE_DEPOSIT_WALLET
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });

    const handleOpenPosition = jest.fn(async () => ({
      oid: 12,
      avgPx: '2000',
      totalSz: '0.0445',
    }));
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhype-tx',
        order: {
          ...baseOrder,
          depositRoute: 'hypeDirect',
          sourceChainServerId: 'hyper',
          expectedReceiveUsd: 9,
        },
      });
    });

    expect(ok).toBe(true);
    expect(mockGetUserNonFundingLedgerUpdates).toHaveBeenCalledTimes(3);
    expect(handleOpenPosition).toHaveBeenCalledTimes(1);

    // Reverted receipt fails promptly with depositFailed
    mockRequestETHRpc.mockResolvedValueOnce({ status: '0x0' });
    const handleOpenPosition2 = jest.fn();
    const { result: result2 } = renderHook(() =>
      useWalletFundedOpenPosition({ handleOpenPosition: handleOpenPosition2 }),
    );
    let ok2 = true;
    await act(async () => {
      ok2 = await result2.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhype-reverted',
        order: {
          ...baseOrder,
          depositRoute: 'hypeDirect',
          sourceChainServerId: 'hyper',
          expectedReceiveUsd: 9,
        },
      });
    });
    expect(ok2).toBe(false);
    expect(handleOpenPosition2).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.gasAccount.depositFailed',
    );
  });

  it('recovers HIP-3 TP/SL order when agentSetAbstraction throws because post-approval sync already enabled Unified Account', async () => {
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockResolvedValue([makeRelayCredit('9.00')]);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });
    mockGetSpotClearinghouseState.mockResolvedValue({
      balances: [{ coin: 'USDC', total: '9.00', hold: '0' }],
    });
    // Simulate nonce collision / already-set rejection after post-approval sync
    mockSetPerpsAgentUnifiedAccount.mockRejectedValueOnce(
      new Error('Hyperliquid rejected Unified Account configuration'),
    );
    mockFetchUserAbstraction.mockImplementationOnce(async () => {
      mockUserAbstraction = 'unifiedAccount';
      return 'unifiedAccount' as any;
    });

    const onEnsureApproveStatus = jest.fn(async () => undefined);
    const onRequestConfirmEnableUnifiedAccount = jest.fn(async () => false);
    const handleOpenPosition = jest.fn(async () => ({
      oid: 13,
      avgPx: '100',
      totalSz: '0.9',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        onEnsureApproveStatus,
        onRequestConfirmEnableUnifiedAccount,
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: true,
        broadcastDeposit: async () => '0xhash-hip3-tpsl-race',
        order: {
          ...baseOrder,
          coin: 'xyz:NVDA',
          midPx: '100',
          effectivePx: 100,
          szDecimals: 2,
          tpTriggerPx: '120',
          slTriggerPx: '90',
        },
      });
    });

    expect(ok).toBe(true);
    expect(mockInvalidateUserAbstractionCache).toHaveBeenCalledWith(
      '0x1111111111111111111111111111111111111111',
    );
    expect(onRequestConfirmEnableUnifiedAccount).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'xyz:NVDA',
        tpTriggerPx: '120',
        slTriggerPx: '90',
        silentToast: true,
      }),
    );
    expect(mockShowSuccessToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
    );
  });

  it('shows openFailed toast instead of failing silently when HIP-3 Unified Account confirmation is unavailable after unmount', async () => {
    let resolvePoll!: (value: any[]) => void;
    const pollPromise = new Promise<any[]>(resolve => {
      resolvePoll = resolve;
    });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockImplementationOnce(() => pollPromise);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });
    mockSetPerpsAgentUnifiedAccount.mockRejectedValueOnce(
      new Error('agent rejected'),
    );

    const onRequestConfirmEnableUnifiedAccount = jest.fn(async () => false);
    const handleOpenPosition = jest.fn();

    const { result, unmount } = renderHook(() =>
      useWalletFundedOpenPosition({
        onRequestConfirmEnableUnifiedAccount,
        handleOpenPosition,
      }),
    );

    let runPromise!: Promise<boolean>;
    await act(async () => {
      runPromise = result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        isSelfSign: true,
        broadcastDeposit: async () => '0xhash-hip3-unmounted',
        order: {
          ...baseOrder,
          coin: 'xyz:NVDA',
          midPx: '100',
          effectivePx: 100,
          szDecimals: 2,
          tpTriggerPx: '120',
          slTriggerPx: '90',
        },
      });
      await Promise.resolve();
    });

    unmount();

    let ok = true;
    await act(async () => {
      resolvePoll([makeRelayCredit('9.00')]);
      ok = await runPromise;
    });

    expect(ok).toBe(false);
    expect(onRequestConfirmEnableUnifiedAccount).not.toHaveBeenCalled();
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.openFailed',
    );
  });

  it('aborts immediately and shows openFailed toast once when switching account during deposit flow', async () => {
    let resolvePoll!: (value: any[]) => void;
    const pollPromise = new Promise<any[]>(resolve => {
      resolvePoll = resolve;
    });
    mockGetUserNonFundingLedgerUpdates
      .mockReset()
      .mockResolvedValueOnce([]) // baseline
      .mockImplementationOnce(() => pollPromise);
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });

    const handleOpenPosition = jest.fn();
    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let runPromise!: Promise<boolean>;
    await act(async () => {
      runPromise = result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash-account-switch',
        order: baseOrder,
      });
      await Promise.resolve();
    });

    // Switch to another address while deposit polling is in-flight
    act(() => {
      setMockCurrentAccountAddress(
        '0x2222222222222222222222222222222222222222',
      );
    });

    expect(mockHideLoadingToast).toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledTimes(1);
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.openFailed',
    );

    // Switching back to original address before poll resolves must NOT
    // resume or place the order, nor double-toast.
    let ok = true;
    await act(async () => {
      setMockCurrentAccountAddress(
        '0x1111111111111111111111111111111111111111',
      );
      resolvePoll([makeRelayCredit('9.00')]);
      ok = await runPromise;
    });

    expect(ok).toBe(false);
    expect(handleOpenPosition).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledTimes(1);
    expect(mockShowSuccessToast).not.toHaveBeenCalled();
  });

  it('warns instead of showing Order submitted when market order fills but TP/SL was not fully set', async () => {
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });
    const handleOpenPosition = jest.fn(async () => ({
      oid: 14,
      avgPx: '2000',
      totalSz: '0.0445',
      tpSlStatus: 'failed' as const,
      tpSlErrorMessage: 'Invalid SL trigger',
    }));

    const { result } = renderHook(() =>
      useWalletFundedOpenPosition({
        handleOpenPosition,
      }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.executeWalletFundedOpen({
        accountAddress: '0x1111111111111111111111111111111111111111',
        broadcastDeposit: async () => '0xhash-partial-tpsl',
        order: {
          ...baseOrder,
          tpTriggerPx: '2200',
          slTriggerPx: '1800',
        },
      });
    });

    expect(ok).toBe(true);
    expect(mockShowSuccessToast).not.toHaveBeenCalled();
    expect(mockShowErrorToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
    );
  });
});
