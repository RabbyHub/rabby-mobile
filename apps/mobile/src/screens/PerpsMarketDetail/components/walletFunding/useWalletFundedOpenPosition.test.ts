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
const mockExecuteEnablePerpsUnifiedAccount = jest.fn(async () => undefined);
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
  executeEnablePerpsUnifiedAccount: (...args: any[]) =>
    mockExecuteEnablePerpsUnifiedAccount(...args),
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
      .mockResolvedValueOnce({ withdrawable: '0' })
      .mockResolvedValueOnce({ withdrawable: '8.95' });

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
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });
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
    mockGetClearinghouseState.mockResolvedValue({ withdrawable: '9.00' });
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

  it('silently enables Unified Account after deposit settles for HIP-3 markets', async () => {
    mockGetClearinghouseState.mockImplementation(
      async (_addr: string, dex?: string) =>
        dex ? { withdrawable: '0' } : { withdrawable: '9.50' },
    );
    mockFetchUserAbstraction.mockImplementation(async () => {
      mockUserAbstraction = 'unifiedAccount';
      return undefined;
    });
    const onEnsureApproveStatus = jest.fn(async () => undefined);
    const handleOpenPosition = jest.fn(async () => ({
      oid: 3,
      avgPx: '100',
      totalSz: '0.9',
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
    expect(mockExecuteEnablePerpsUnifiedAccount).not.toHaveBeenCalled();
    expect(handleOpenPosition).toHaveBeenCalledWith(
      expect.objectContaining({
        coin: 'xyz:NVDA',
        silentToast: true,
      }),
    );
  });

  it('opens with $3 target margin after a $5 minimum deposit settles', async () => {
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
});
