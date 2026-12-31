import { renderHook, act } from '@testing-library/react-native';

const mockUpdateLeverage = jest.fn();
const mockMarketOrderOpen = jest.fn();
const mockBindTpslByOrderId = jest.fn();
const mockFetchClearinghouseStateHttp = jest.fn();
const mockFetchPositionOpenOrdersHttp = jest.fn(async () => undefined);
const mockShowToast = jest.fn();
const mockCaptureException = jest.fn();

let mockAccountAddress = '0x1111111111111111111111111111111111111111';
let mockRuntimeGeneration = 1;
let mockExchangeAddress = '0x1111111111111111111111111111111111111111';

jest.mock('@/core/apis', () => ({
  apisPerps: {
    getPerpsSDK: () => ({
      exchange: {
        get address() {
          return mockExchangeAddress;
        },
        updateLeverage: (...args: any[]) => mockUpdateLeverage(...args),
        marketOrderOpen: (...args: any[]) => mockMarketOrderOpen(...args),
        bindTpslByOrderId: (...args: any[]) => mockBindTpslByOrderId(...args),
      },
    }),
  },
}));

jest.mock('@/hooks/perps/usePerpsStore', () => ({
  ensureCurrentPerpPermission: jest.fn(async () => true),
  fetchAllDexsClearinghouseStateHttp: jest.fn(),
  fetchClearinghouseStateHttp: (...args: any[]) =>
    mockFetchClearinghouseStateHttp(...args),
  fetchPositionOpenOrdersHttp: (...args: any[]) =>
    mockFetchPositionOpenOrdersHttp(...args),
  getDexByCoin: (coin: string) =>
    coin.includes(':') ? coin.split(':')[0] : '',
  getPerpsAccountRuntimeContext: () => ({
    account: mockAccountAddress ? { address: mockAccountAddress } : null,
    generation: mockRuntimeGeneration,
  }),
  perpsStore: Object.assign(
    (selector: any) =>
      selector({
        currentPerpsAccount: mockAccountAddress
          ? {
              address: mockAccountAddress,
            }
          : null,
      }),
    {
      getState: () => ({
        currentPerpsAccount: mockAccountAddress
          ? {
              address: mockAccountAddress,
            }
          : null,
      }),
    },
  ),
}));

jest.mock('@/hooks/perps/perpsActionError', () => ({
  runPerpsAction: async (config: any, action: () => Promise<any>) => {
    try {
      return await action();
    } catch (error: any) {
      mockShowToast(error?.message || `${config.label} error`, 'error');
      return config.fallback;
    }
  },
}));

jest.mock('@/hooks/perps/showToast', () => ({
  showToast: (...args: any[]) => mockShowToast(...args),
}));

jest.mock('@/utils/async', () => ({
  sleep: jest.fn(async () => undefined),
}));

jest.mock('@sentry/react-native', () => ({
  captureException: (...args: any[]) => mockCaptureException(...args),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('@/utils/perps', () => ({
  formatPerpsCoin: (coin: string) =>
    coin.includes(':') ? coin.split(':')[1] : coin,
}));

jest.mock('@/components/Typography', () => ({
  Text: 'Text',
}));

jest.mock('@/hooks/perps/funding/perpsStableCoinOrder', () => ({
  executePerpsStableCoinOrder: jest.fn(),
}));

jest.mock('@/hooks/perps/actions/cancelOrders', () => ({
  buildPerpsCancelOrdersCommand: jest.fn(),
  executePerpsCancelOrders: jest.fn(),
}));

import { usePerpsPosition } from './usePerpsPosition';

describe('usePerpsPosition handleOpenPosition', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccountAddress = '0x1111111111111111111111111111111111111111';
    mockExchangeAddress = '0x1111111111111111111111111111111111111111';
    mockRuntimeGeneration = 1;
    mockUpdateLeverage.mockResolvedValue({ status: 'ok' });
  });

  it('binds TP/SL strictly after marketOrderOpen fills and validates every requested leg status', async () => {
    const events: string[] = [];
    let resolveMarketOpen!: (value: any) => void;
    mockMarketOrderOpen.mockImplementationOnce(() => {
      events.push('marketOrderOpen:start');
      return new Promise(resolve => {
        resolveMarketOpen = resolve;
      });
    });
    mockBindTpslByOrderId.mockImplementationOnce(async () => {
      events.push('bindTpslByOrderId');
      return {
        status: 'ok',
        response: {
          data: {
            statuses: ['waitingForTrigger', { resting: { oid: 101 } }],
          },
        },
      };
    });

    const { result } = renderHook(() => usePerpsPosition());

    let openPromise!: Promise<any>;
    await act(async () => {
      openPromise = result.current.handleOpenPosition({
        coin: 'xyz:NVDA',
        size: '0.9',
        leverage: 5,
        marginMode: 'isolated',
        direction: 'Long',
        midPx: '100',
        tpTriggerPx: '120',
        slTriggerPx: '90',
        orderType: 'market',
        silentToast: true,
      });
      await Promise.resolve();
    });

    // Must NOT call bindTpslByOrderId while marketOrderOpen is still in-flight
    expect(mockMarketOrderOpen).toHaveBeenCalledTimes(1);
    expect(mockBindTpslByOrderId).not.toHaveBeenCalled();

    let filled: any;
    await act(async () => {
      events.push('marketOrderOpen:resolve');
      resolveMarketOpen({
        response: {
          data: {
            statuses: [
              {
                filled: {
                  oid: 99,
                  avgPx: '100',
                  totalSz: '0.9',
                },
              },
            ],
          },
        },
      });
      filled = await openPromise;
    });

    expect(events).toEqual([
      'marketOrderOpen:start',
      'marketOrderOpen:resolve',
      'bindTpslByOrderId',
    ]);
    expect(filled).toEqual({
      oid: 99,
      avgPx: '100',
      totalSz: '0.9',
      tpSlStatus: 'set',
      tpSlErrorMessage: undefined,
    });
    expect(mockFetchClearinghouseStateHttp).toHaveBeenCalledWith('xyz');
    expect(mockFetchPositionOpenOrdersHttp).toHaveBeenCalledWith('xyz');
  });

  it('skips follow-up TP/SL submission if Perps account changes while market fill is pending', async () => {
    let resolveMarketOpen!: (value: any) => void;
    mockMarketOrderOpen.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveMarketOpen = resolve;
        }),
    );

    const { result } = renderHook(() => usePerpsPosition());

    let openPromise!: Promise<any>;
    await act(async () => {
      openPromise = result.current.handleOpenPosition({
        coin: 'xyz:NVDA',
        size: '0.9',
        leverage: 5,
        marginMode: 'isolated',
        direction: 'Long',
        midPx: '100',
        tpTriggerPx: '120',
        slTriggerPx: '90',
        orderType: 'market',
        silentToast: true,
      });
      await Promise.resolve();
    });

    // User switches Perps account before market order resolves
    mockAccountAddress = '0x2222222222222222222222222222222222222222';
    mockExchangeAddress = '0x2222222222222222222222222222222222222222';
    mockRuntimeGeneration = 2;

    let filled: any;
    await act(async () => {
      resolveMarketOpen({
        response: {
          data: {
            statuses: [
              {
                filled: {
                  oid: 99,
                  avgPx: '100',
                  totalSz: '0.9',
                },
              },
            ],
          },
        },
      });
      filled = await openPromise;
    });

    expect(mockBindTpslByOrderId).not.toHaveBeenCalled();
    expect(mockFetchClearinghouseStateHttp).not.toHaveBeenCalled();
    expect(mockFetchPositionOpenOrdersHttp).not.toHaveBeenCalled();
    expect(filled).toEqual({
      oid: 99,
      avgPx: '100',
      totalSz: '0.9',
      tpSlStatus: 'accountChanged',
      tpSlErrorMessage:
        'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
    });
  });

  it('reports partial TP/SL outcome and logs only allowlisted metadata to Sentry without trade details', async () => {
    mockMarketOrderOpen.mockResolvedValueOnce({
      response: {
        data: {
          statuses: [
            {
              filled: {
                oid: 102,
                avgPx: '100',
                totalSz: '0.9',
              },
            },
          ],
        },
      },
    });
    mockBindTpslByOrderId.mockResolvedValueOnce({
      status: 'ok',
      response: {
        data: {
          statuses: ['waitingForTrigger', { error: 'SL trigger invalid' }],
        },
      },
    });

    const { result } = renderHook(() => usePerpsPosition());

    let res: any;
    await act(async () => {
      res = await result.current.handleOpenPosition({
        coin: 'xyz:NVDA',
        size: '0.9',
        leverage: 5,
        marginMode: 'isolated',
        direction: 'Long',
        midPx: '100',
        tpTriggerPx: '120',
        slTriggerPx: '90',
        orderType: 'market',
      });
    });

    expect(res).toEqual({
      oid: 102,
      avgPx: '100',
      totalSz: '0.9',
      tpSlStatus: 'partial',
      tpSlErrorMessage: 'SL trigger invalid',
    });
    expect(mockShowToast).toHaveBeenCalledWith(
      'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
      'error',
    );
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    const [sentryErr, sentryOpts] = mockCaptureException.mock.calls[0];
    expect(sentryErr.message).toBe('PERPS bind TP/SL after open incomplete');
    expect(sentryOpts).toEqual({
      tags: { perps_action: 'bind tp/sl after open' },
      extra: {
        outcome: 'partial',
        requestedLegCount: 2,
        acceptedCount: 1,
      },
    });
  });

  it('does not call bindTpslByOrderId when marketOrderOpen fails and reports failed tpSlStatus when bind rejects', async () => {
    mockMarketOrderOpen.mockRejectedValueOnce(new Error('Insufficient margin'));
    const { result } = renderHook(() => usePerpsPosition());

    let failedRes: any;
    await act(async () => {
      failedRes = await result.current.handleOpenPosition({
        coin: 'xyz:NVDA',
        size: '0.9',
        leverage: 5,
        marginMode: 'isolated',
        direction: 'Long',
        midPx: '100',
        tpTriggerPx: '120',
        slTriggerPx: '90',
        orderType: 'market',
        silentToast: true,
      });
    });

    expect(failedRes).toBeUndefined();
    expect(mockBindTpslByOrderId).not.toHaveBeenCalled();
    expect(mockShowToast).toHaveBeenCalledWith('Insufficient margin', 'error');

    // If parent order fills but TP/SL bind rejects, parent fill is preserved
    // with explicit failed tpSlStatus and allowlisted Sentry payload only.
    mockMarketOrderOpen.mockResolvedValueOnce({
      response: {
        data: {
          statuses: [
            {
              filled: {
                oid: 100,
                avgPx: '100',
                totalSz: '0.9',
              },
            },
          ],
        },
      },
    });
    mockBindTpslByOrderId.mockRejectedValueOnce(new Error('Invalid TP price'));

    let filledRes: any;
    await act(async () => {
      filledRes = await result.current.handleOpenPosition({
        coin: 'xyz:NVDA',
        size: '0.9',
        leverage: 5,
        marginMode: 'isolated',
        direction: 'Long',
        midPx: '100',
        tpTriggerPx: '120',
        slTriggerPx: '90',
        orderType: 'market',
        silentToast: true,
      });
    });

    expect(filledRes).toEqual({
      oid: 100,
      avgPx: '100',
      totalSz: '0.9',
      tpSlStatus: 'failed',
      tpSlErrorMessage: 'Invalid TP price',
    });
    const [failedErr, failedOpts] = mockCaptureException.mock.calls[0];
    expect(failedErr.message).toBe('PERPS bind TP/SL after open failed');
    expect(failedOpts).toEqual({
      tags: { perps_action: 'bind tp/sl after open' },
      extra: {
        outcome: 'failed',
        requestedLegCount: 2,
      },
    });
  });
});
