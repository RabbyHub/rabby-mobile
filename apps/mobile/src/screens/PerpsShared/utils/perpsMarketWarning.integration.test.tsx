import { act, cleanupAsync, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import {
  InfoClient,
  type WsActiveAssetCtx,
} from '@rabby-wallet/hyperliquid-sdk';
import { resolvePerpsMarketWarning } from './perpsMarketWarning';

jest.mock('react-native-inappbrowser-reborn', () => ({ InAppBrowser: {} }));
jest.mock('@ledgerhq/react-native-hw-transport-ble', () => ({}));
jest.useFakeTimers();
// Install the fake clock before the real Store registers startup timers.
const { apisPerps } =
  require('@/core/apis/perps') as typeof import('@/core/apis/perps');
const { perpsStore } =
  require('@/hooks/perps/usePerpsStore') as typeof import('@/hooks/perps/usePerpsStore');
const { useActiveAssetSubscription } =
  require('@/hooks/perps/subscriptions/useActiveAssetSubscription') as typeof import('@/hooks/perps/subscriptions/useActiveAssetSubscription');

it('uses only the current live display context across switching, reconnecting and inactivity', async () => {
  const previousAccount = perpsStore.getState().currentPerpsAccount;
  perpsStore.setState({ currentPerpsAccount: null });
  const previousAppState = AppState.currentState;
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  // The SDK also requests metadata when first constructed for a WS feed.
  jest
    .spyOn(InfoClient.prototype, 'getPerpsAllMetas')
    .mockResolvedValue([
      { collateralToken: 0, universe: [], marginTables: [] },
    ]);
  const ws = apisPerps.getPerpsSDK().ws;
  const subscriptions: Array<{
    coin: string;
    listener: (frame: WsActiveAssetCtx) => void;
    unsubscribe: jest.Mock;
  }> = [];
  // Replace only the external SDK transport; keep the hook and resolver real.
  jest
    .spyOn(ws, 'subscribeToActiveAssetCtx')
    .mockImplementation((coin, listener) => {
      const subscription = { coin, listener, unsubscribe: jest.fn() };
      subscriptions.push(subscription);
      return subscription;
    });
  const emit = (index: number, dayNtlVlm: string) =>
    act(() => {
      const { coin, listener } = subscriptions[index];
      listener({
        coin,
        ctx: {
          dayNtlVlm,
          funding: '0',
          markPx: '1',
          midPx: '1',
          oraclePx: '1',
          openInterest: '0',
          prevDayPx: '1',
          impactPxs: ['1', '1'],
        },
      });
    });
  try {
    const view = renderHook(
      ({ coin, enabled }) => {
        const { displayAssetCtx } = useActiveAssetSubscription(coin, {
          enabled,
          trackContextFreshness: true,
        });
        return resolvePerpsMarketWarning({
          hasPermission: true,
          dayNtlVlm: displayAssetCtx?.dayNtlVlm,
        });
      },
      { initialProps: { coin: 'BTC', enabled: true } },
    );

    expect(view.result.current).toBeNull();
    emit(0, '0');
    expect(view.result.current).toBeNull();
    emit(0, '100');
    expect(view.result.current).toBe('lowVolume');
    emit(0, '50000');
    expect(view.result.current).toBeNull();
    emit(0, '100');

    view.rerender({ coin: 'xyz:AAPL', enabled: true });
    expect(view.result.current).toBeNull();
    expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
    emit(0, '100');
    expect(view.result.current).toBeNull();
    emit(1, '100');
    expect(view.result.current).toBe('lowVolume');
    act(() => {
      ws.emit('close');
    });
    expect(view.result.current).toBeNull();
    emit(1, '100');
    expect(view.result.current).toBe('lowVolume');

    view.rerender({ coin: 'xyz:AAPL', enabled: false });
    expect(view.result.current).toBeNull();
    emit(1, '100');
    expect(view.result.current).toBeNull();
    view.rerender({ coin: 'xyz:AAPL', enabled: true });
    expect(view.result.current).toBeNull();
    emit(2, '100');
    expect(view.result.current).toBe('lowVolume');
  } finally {
    await cleanupAsync();
    apisPerps.destroyPerpsSDK();
    perpsStore.setState({ currentPerpsAccount: previousAccount });
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: previousAppState,
    });
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});
