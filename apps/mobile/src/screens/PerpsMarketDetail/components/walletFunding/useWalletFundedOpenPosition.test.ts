import { renderHook, act } from '@testing-library/react-native';
import {
  useWalletFundedOpenPosition,
  WALLET_DEPOSIT_TIMEOUT_MS,
} from './useWalletFundedOpenPosition';

const mockToastSuccess = jest.fn();
const mockToastError = jest.fn();
const mockHideIndicator = jest.fn();
const mockToastIndicator = jest.fn(() => mockHideIndicator);

jest.mock('@/components2024/Toast', () => ({
  toast: {
    success: (...args: any[]) => mockToastSuccess(...args),
    error: (...args: any[]) => mockToastError(...args),
    positions: { TOP: 20, CENTER: 0 },
  },
  toastIndicator: (...args: any[]) => mockToastIndicator(...args),
}));

const mockGetClearinghouseState = jest.fn();
const mockGetSpotClearinghouseState = jest.fn();
const mockSetPerpsAgentUnifiedAccount = jest.fn(async () => ({ status: 'ok' }));
const mockFetchUserAbstraction = jest.fn(async () => undefined);
const mockInvalidateUserAbstractionCache = jest.fn(async () => undefined);
let mockUserAbstraction = 'disabled';

jest.mock('@/core/apis', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      info: {
        getClearingHouseState: (...args: any[]) =>
          mockGetClearinghouseState(...args),
        getSpotClearingHouseState: (...args: any[]) =>
          mockGetSpotClearinghouseState(...args),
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

jest.mock('@/hooks/perps/usePerpsStore', () => ({
  fetchClearinghouseStateHttp: (...args: any[]) =>
    mockFetchClearinghouseStateHttp(...args),
  fetchUserAbstraction: (...args: any[]) => mockFetchUserAbstraction(...args),
  invalidateUserAbstractionCache: (...args: any[]) =>
    mockInvalidateUserAbstractionCache(...args),
  getDexByCoin: (coin: string) =>
    coin.includes(':') ? coin.split(':')[0] : '',
  perpsStore: {
    getState: () => ({
      currentPerpsAccount: {
        address: '0x1111111111111111111111111111111111111111',
      },
      userAbstraction: mockUserAbstraction,
    }),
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
  beforeEach(() => {
    jest.clearAllMocks();
    mockUserAbstraction = 'disabled';
    mockGetSpotClearinghouseState.mockResolvedValue(null);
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
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValueOnce({ withdrawable: '0' }) // poll 1
      .mockResolvedValueOnce({ withdrawable: '8.95' }); // poll 2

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
    expect(mockToastIndicator).toHaveBeenNthCalledWith(
      1,
      'page.perpsDetail.PerpsWalletOrderStatus.depositing',
      expect.objectContaining({ isTop: true }),
    );
    expect(mockToastIndicator).toHaveBeenNthCalledWith(
      2,
      'page.perpsDetail.PerpsWalletOrderStatus.submittingOrder',
      expect.objectContaining({ isTop: true }),
    );
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'ETH',
        silentToast: true,
      }),
    );
    expect(mockToastSuccess).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
      expect.any(Object),
    );
  });

  it('shows timeout toast after 60s without submitting order', async () => {
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
      now += WALLET_DEPOSIT_TIMEOUT_MS + 1;
      return now;
    });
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
    expect(mockToastError).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.timedOut',
      expect.any(Object),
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
    expect(mockToastSuccess).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.submitted',
      expect.any(Object),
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
    expect(mockToastError).not.toHaveBeenCalled();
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
    expect(mockToastError).not.toHaveBeenCalled();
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
    mockGetSpotClearinghouseState.mockResolvedValue({
      balances: [{ coin: 'USDC', total: '20', hold: '0' }],
    });
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValueOnce({ withdrawable: '0' }) // poll 1: still pending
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
    expect(mockGetClearinghouseState).toHaveBeenCalledTimes(3);
    expect(mockGetSpotClearinghouseState).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledTimes(1);
  });

  it('aborts order submission when settled fee-buffered notional falls below $10 minimum', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValueOnce({ withdrawable: '10' }); // settled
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
    expect(mockToastError).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsOpenPositionPopup.minimumOrderSize',
      expect.any(Object),
    );
  });

  it('opens with $3 target margin after a $5 minimum deposit settles', async () => {
    mockGetClearinghouseState
      .mockResolvedValueOnce({ withdrawable: '0' }) // baseline
      .mockResolvedValueOnce({ withdrawable: '5.00' }); // settled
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
});
