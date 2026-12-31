import { apisPerps } from '@/core/apis';
import {
  fetchAllDexsClearinghouseStateHttp,
  fetchClearinghouseStateHttp,
  ensureCurrentPerpPermission,
  fetchPositionOpenOrdersHttp,
  getDexByCoin,
  getPerpsAccountRuntimeContext,
  perpsStore,
} from '@/hooks/perps/usePerpsStore';
import { runPerpsAction } from '@/hooks/perps/perpsActionError';
import { useMemoizedFn } from 'ahooks';
import * as Sentry from '@sentry/react-native';
import { Platform } from 'react-native';
import {
  PERPS_BUILDER_INFO,
  PERPS_LIMIT_TIF_DEFAULT,
  type PerpsOpenOrderType,
} from '@/constant/perps';
import { sleep } from '@/utils/async';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  AssetPosition,
  ClearinghouseState,
  OpenOrder,
} from '@rabby-wallet/hyperliquid-sdk';
import { showToast } from '@/hooks/perps/showToast';
import { formatPerpsCoin } from '@/utils/perps';
import { Text } from '@/components/Typography';
import { useTranslation } from 'react-i18next';
import { executePerpsStableCoinOrder } from '@/hooks/perps/funding/perpsStableCoinOrder';
import type { PerpsStableCoinOrderParams } from '@/hooks/perps/funding/types';
import {
  buildPerpsCancelOrdersCommand,
  executePerpsCancelOrders,
} from '@/hooks/perps/actions/cancelOrders';

const refreshTpSlOrders = async (coin: string) => {
  try {
    await fetchPositionOpenOrdersHttp(getDexByCoin(coin));
  } catch (error) {
    // Keep read-back failures separate from accepted exchange actions.
    Sentry.captureException(error);
  }
};

// Hyperliquid acknowledges trigger orders with bare "waitingForTrigger" /
// "waitingForFill" strings, which the SDK's OrderResponseStatus type omits.
const isAcceptedOrderStatus = (status: unknown) => {
  if (status === 'waitingForTrigger' || status === 'waitingForFill') {
    return true;
  }
  if (!status || typeof status !== 'object') return false;
  const value = status as {
    error?: unknown;
    filled?: { oid?: unknown };
    resting?: { oid?: unknown };
  };
  return (
    !value.error &&
    (typeof value.resting?.oid === 'number' ||
      typeof value.filled?.oid === 'number')
  );
};

const getOrderStatusError = (statuses: readonly unknown[] | undefined) => {
  for (const status of statuses ?? []) {
    const error =
      status && typeof status === 'object'
        ? (status as { error?: unknown }).error
        : undefined;
    if (typeof error === 'string' && error) return error;
  }
  return undefined;
};

export type PerpsOpenPositionTpSlStatus =
  | 'none'
  | 'set'
  | 'partial'
  | 'failed'
  | 'accountChanged';

export type PerpsOpenPositionResult = {
  totalSz: string;
  avgPx: string;
  oid: number;
  tpSlStatus?: PerpsOpenPositionTpSlStatus;
  tpSlErrorMessage?: string;
};

export const usePerpsPosition = () => {
  const currentPerpsAccount = perpsStore(s => s.currentPerpsAccount);
  const { t } = useTranslation();

  const formatTriggerPx = (px?: string) => {
    // avoid '.15' input error from hy validator
    // '.15' -> '0.15'
    return px ? Number(px).toString() : undefined;
  };

  const handleCancelOrder = useMemoizedFn(
    async (
      oids: readonly number[],
      coin: string,
      actionType: 'tp' | 'sl',
      isSceneCurrent?: () => boolean,
    ) => {
      const actionText = actionType === 'tp' ? 'Take profit' : 'Stop loss';
      const context = getPerpsAccountRuntimeContext();
      if (!oids.length || !context.account || isSceneCurrent?.() === false)
        return false;
      const isCurrent = () =>
        getPerpsAccountRuntimeContext().generation === context.generation;
      return runPerpsAction(
        {
          fallback: false,
          label: actionText + ' cancel',
          getToastMessage: () => actionText + ' cancel error',
        },
        async () => {
          let responded = false;
          try {
            const exchange = apisPerps.getPerpsSDK().exchange;
            if (!exchange)
              throw new Error('Hyperliquid exchange client unavailable');
            // One batch removes duplicate same-side legs, so the X never
            // reveals another hidden order with the same trigger.
            const res = await exchange.cancelOrder(
              oids.map(oid => ({ oid, coin })),
            );
            responded = true;
            if (!isCurrent()) return false;
            const statuses = res?.response?.data?.statuses;
            if (
              res?.status !== 'ok' ||
              statuses?.length !== oids.length ||
              !statuses.every(item => (item as unknown) === 'success')
            ) {
              throw new Error(actionText + ' cancel error');
            }
          } catch (error) {
            if (!isCurrent() || isSceneCurrent?.() === false) return false;
            // Some legs of an answered batch may be gone; show what remains.
            if (responded) await refreshTpSlOrders(coin);
            throw error;
          }
          // An accepted mutation stays successful if its read-back fails; WS
          // will converge the confirmed order projection. Never replay it.
          await refreshTpSlOrders(coin);
          if (!isCurrent() || isSceneCurrent?.() === false) return false;
          showToast(actionText + ' canceled successfully', 'success');
          return true;
        },
      );
    },
  );

  // Single round-trip for both single-cancel and "Cancel All". Returns the
  // oids that the SDK confirmed cancelled; callers use this to scope stats /
  // UI updates (empty array = all failed or agent expired).
  const handleCancelLimitOrders = useMemoizedFn(
    async (orders: OpenOrder[]): Promise<number[]> => {
      if (!orders.length) {
        return [];
      }
      return runPerpsAction(
        {
          fallback: [] as number[],
          label: 'cancel limit order',
          getToastMessage: () => t('page.perps.cancelOrderToast.failed'),
        },
        async () => {
          const account = perpsStore.getState().currentPerpsAccount;
          if (!account) {
            throw new Error('No currentPerpsAccount');
          }
          const command = buildPerpsCancelOrdersCommand(
            account,
            orders.map(order => ({ coin: order.coin, oid: order.oid })),
          );
          const result = await executePerpsCancelOrders(command);
          if (result.failureReason === 'userCancelled') {
            return [];
          }
          if (result.kind === 'staleContext') {
            throw new Error('Perps account changed');
          }
          const cancelledOids = result.items
            .filter(item => item.status === 'success')
            .map(item => item.oid);
          const okCount = cancelledOids.length;
          const failCount = result.items.length - okCount;

          if (okCount > 0 && failCount === 0) {
            showToast(
              orders.length === 1
                ? t('page.perps.cancelOrderToast.singleSuccess')
                : t('page.perps.cancelOrderToast.multiSuccess', {
                    count: okCount,
                  }),
              'success',
            );
            return cancelledOids;
          }
          if (okCount > 0) {
            showToast(
              t('page.perps.cancelOrderToast.partial', {
                okCount,
                failCount,
              }),
              'success',
            );
            Sentry.captureException(
              new Error(
                'cancel limit orders partial failure: ' +
                  JSON.stringify(result),
              ),
            );
            return cancelledOids;
          }
          throw new Error(
            result.items[0]?.error || t('page.perps.cancelOrderToast.failed'),
          );
        },
      );
    },
  );

  const handleUpdateMargin = useMemoizedFn(
    async (coin: string, action: 'add' | 'reduce', margin: number) => {
      const actionText = action === 'add' ? 'Add Margin' : 'Reduce Margin';
      return runPerpsAction(
        { fallback: undefined, label: actionText },
        async () => {
          const sdk = apisPerps.getPerpsSDK();
          const marginNormalized = action === 'add' ? margin : -margin;
          console.log('marginNormalized', marginNormalized);
          const res = await sdk.exchange?.updateIsolatedMargin({
            coin,
            value: marginNormalized,
          });
          if (res?.status === 'ok') {
            fetchClearinghouseStateHttp(getDexByCoin(coin));
            showToast(actionText + ' successfully', 'success');
          } else {
            showToast(
              res?.response?.data?.error || actionText + ' error',
              'error',
            );
            Sentry.captureException(
              new Error(actionText + ' error' + 'res: ' + JSON.stringify(res)),
            );
          }
        },
      );
    },
  );

  const handleSetAutoClose = useMemoizedFn(
    async (
      params: {
        coin: string;
        tpTriggerPx: string;
        slTriggerPx: string;
        direction: 'Long' | 'Short';
      },
      isSceneCurrent?: () => boolean,
    ) => {
      const autoCloseText = params.tpTriggerPx ? 'Take profit' : 'Stop loss';
      const context = getPerpsAccountRuntimeContext();
      if (!context.account || isSceneCurrent?.() === false) return false;
      const isCurrent = () =>
        getPerpsAccountRuntimeContext().generation === context.generation;
      return runPerpsAction(
        { fallback: false, label: autoCloseText + ' set', context: params },
        async () => {
          let responded = false;
          try {
            const exchange = apisPerps.getPerpsSDK().exchange;
            if (!exchange)
              throw new Error('Hyperliquid exchange client unavailable');
            const { coin, tpTriggerPx, slTriggerPx, direction } = params;
            const res = await exchange.bindTpslByOrderId({
              coin,
              isBuy: direction === 'Long',
              tpTriggerPx: formatTriggerPx(tpTriggerPx),
              slTriggerPx: formatTriggerPx(slTriggerPx),
              builder: PERPS_BUILDER_INFO,
            });
            responded = true;
            if (!isCurrent()) return false;
            const statuses = res?.response?.data?.statuses as
              | readonly unknown[]
              | undefined;
            if (
              res?.status !== 'ok' ||
              statuses?.length !==
                Number(!!tpTriggerPx) + Number(!!slTriggerPx) ||
              !statuses?.length ||
              !statuses.every(isAcceptedOrderStatus)
            ) {
              throw new Error(
                getOrderStatusError(statuses) || autoCloseText + ' set error',
              );
            }
          } catch (error) {
            if (!isCurrent() || isSceneCurrent?.() === false) return false;
            // The exchange answered, so some legs may still rest; show the
            // confirmed orders instead of inviting a duplicate retry.
            if (responded) await refreshTpSlOrders(params.coin);
            throw error;
          }
          await refreshTpSlOrders(params.coin);
          if (!isCurrent() || isSceneCurrent?.() === false) return false;
          showToast(autoCloseText + ' set successfully', 'success');
          return true;
        },
      );
    },
  );

  const handleClosePosition = useMemoizedFn(
    async (params: {
      coin: string;
      size: string;
      price: string;
      direction: 'Long' | 'Short';
      orderType?: PerpsOpenOrderType;
      limitPx?: string;
      silentToast?: boolean;
    }) => {
      return runPerpsAction(
        { fallback: null, label: 'close position', context: params },
        async () => {
          const sdk = apisPerps.getPerpsSDK();
          const { coin, direction, price, size, orderType, limitPx } = params;
          // Normalize like formatTriggerPx: the HL validator rejects
          // otherwise-valid inputs such as '.5' or '3000.'.
          const formattedLimitPx =
            orderType === 'limit' ? formatTriggerPx(limitPx) : undefined;
          if (orderType === 'limit' && !(Number(formattedLimitPx) > 0)) {
            // Fail loudly instead of silently degrading to a market close.
            throw new Error('Invalid Perps limit price');
          }
          // Close trades opposite the position: long -> sell, short -> buy.
          const res =
            orderType === 'limit' && formattedLimitPx
              ? await sdk.exchange?.limitOrderOpen({
                  coin,
                  isBuy: direction === 'Short',
                  size,
                  limitPx: formattedLimitPx,
                  tif: PERPS_LIMIT_TIF_DEFAULT,
                  reduceOnly: true,
                  builder: PERPS_BUILDER_INFO,
                })
              : await sdk.exchange?.marketOrderClose({
                  coin,
                  isBuy: direction === 'Short',
                  size,
                  midPx: price,
                  builder: PERPS_BUILDER_INFO,
                });

          const filled = res?.response?.data?.statuses[0]?.filled;
          const resting = res?.response?.data?.statuses[0]?.resting;
          if (orderType === 'limit' && resting) {
            // Limit closes usually rest in the book. Treat as success; fake an
            // avgPx from limitPx so callers' stats code keeps working, and set
            // `resting` so callers can tell nothing has filled yet.
            fetchPositionOpenOrdersHttp(getDexByCoin(coin));
            showToast(
              t(
                'page.perpsDetail.PerpsClosePositionPopup.limitClosePlacedToast',
                {
                  direction,
                  coin: formatPerpsCoin(coin),
                  size,
                  price: formattedLimitPx,
                },
              ),
              'success',
            );
            return {
              totalSz: size,
              avgPx: formattedLimitPx ?? '0',
              oid: resting.oid,
              resting: true,
            };
          }
          if (filled) {
            const { totalSz, avgPx } = filled;
            const msg = `Closed ${direction} ${formatPerpsCoin(
              coin,
            )}-USD: Size ${totalSz} at Price $${avgPx}`;
            fetchClearinghouseStateHttp(getDexByCoin(coin));
            showToast(msg, 'success');
            return res?.response?.data?.statuses[0]?.filled as {
              totalSz: string;
              avgPx: string;
              oid: number;
              resting?: boolean;
            };
          } else {
            const msg = res?.response?.data?.statuses[0]?.error;
            showToast(msg || 'close position error', 'error');
            Sentry.captureException(
              new Error(
                'PERPS close position noFills ' +
                  'params: ' +
                  JSON.stringify(params) +
                  'res: ' +
                  JSON.stringify(res),
              ),
            );
            return null;
          }
        },
      );
    },
  );

  const handleOpenPosition = useMemoizedFn(
    async (params: {
      coin: string;
      size: string;
      leverage: number;
      marginMode: 'cross' | 'isolated';
      direction: 'Long' | 'Short';
      midPx: string;
      tpTriggerPx?: string;
      slTriggerPx?: string;
      isAddingPosition?: boolean;
      orderType?: PerpsOpenOrderType;
      limitPx?: string;
      silentToast?: boolean;
    }): Promise<PerpsOpenPositionResult | undefined> => {
      return runPerpsAction(
        { fallback: undefined, label: 'open position', context: params },
        async () => {
          const runtimeContext = getPerpsAccountRuntimeContext();
          const account = perpsStore.getState().currentPerpsAccount;
          if (!account || !(await ensureCurrentPerpPermission(account))) {
            showToast(t('page.perps.regionNotSupport'), 'error');
            return;
          }
          const isSameOpenAccount = () => {
            const currentRuntime = getPerpsAccountRuntimeContext();
            const currentAccount = perpsStore.getState().currentPerpsAccount;
            const exchangeAddress = apisPerps.getPerpsSDK().exchange?.address;
            return (
              currentRuntime.generation === runtimeContext.generation &&
              !!currentRuntime.account &&
              isSameAddress(currentRuntime.account.address, account.address) &&
              !!currentAccount &&
              isSameAddress(currentAccount.address, account.address) &&
              (!exchangeAddress ||
                isSameAddress(exchangeAddress, account.address))
            );
          };
          if (!isSameOpenAccount()) {
            return;
          }
          const sdk = apisPerps.getPerpsSDK();
          const {
            coin,
            leverage,
            marginMode,
            direction,
            size,
            midPx,
            tpTriggerPx,
            slTriggerPx,
            orderType = 'market',
            limitPx,
          } = params;
          if (!params.isAddingPosition) {
            await sdk.exchange?.updateLeverage({
              coin,
              leverage,
              isCross: marginMode === 'cross',
            });
            if (!isSameOpenAccount()) {
              return;
            }
          }

          const formattedTpTriggerPx = formatTriggerPx(tpTriggerPx);
          const formattedSlTriggerPx = formatTriggerPx(slTriggerPx);

          const openCall =
            orderType === 'limit' && limitPx
              ? sdk.exchange?.limitOrderOpen({
                  coin,
                  isBuy: direction === 'Long',
                  size,
                  limitPx,
                  tif: PERPS_LIMIT_TIF_DEFAULT,
                  // Intentionally not forwarding tpTriggerPx / slTriggerPx in
                  // limit mode: TP/SL state may carry over from a previous
                  // market-mode session and the UI is hidden in limit mode, so
                  // the user has no chance to confirm them — passing them
                  // through would attach stale triggers to the limit order.
                  builder: PERPS_BUILDER_INFO,
                })
              : sdk.exchange?.marketOrderOpen({
                  coin,
                  isBuy: direction === 'Long',
                  size,
                  midPx,
                  builder: PERPS_BUILDER_INFO,
                });

          const res = await openCall;
          const firstStatus = res?.response?.data?.statuses?.[0];
          const filled = firstStatus?.filled;
          const resting = firstStatus?.resting;

          const dex = getDexByCoin(coin);
          if (filled) {
            const { totalSz, avgPx } = filled;
            const requestedLegCount =
              orderType === 'market'
                ? (formattedTpTriggerPx ? 1 : 0) +
                  (formattedSlTriggerPx ? 1 : 0)
                : 0;
            let tpSlStatus: PerpsOpenPositionTpSlStatus = 'none';
            let tpSlErrorMessage: string | undefined;

            // Market-open keeps the separate bindTpsl call, executed strictly
            // after the market order fills so the position already exists on
            // Hyperliquid and cannot race or collide nonces with marketOrderOpen.
            // Revalidate account generation & SDK binding before submitting TP/SL
            // so a mid-flight account switch can never sign TP/SL on the new account.
            if (requestedLegCount > 0) {
              if (!isSameOpenAccount()) {
                tpSlStatus = 'accountChanged';
                tpSlErrorMessage = t(
                  'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
                );
              } else {
                try {
                  await sleep(10); // ensure strictly increasing nonce
                  if (!isSameOpenAccount()) {
                    tpSlStatus = 'accountChanged';
                    tpSlErrorMessage = t(
                      'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
                    );
                  } else {
                    const exchange = apisPerps.getPerpsSDK().exchange;
                    if (
                      !exchange ||
                      (exchange.address &&
                        !isSameAddress(exchange.address, account.address))
                    ) {
                      tpSlStatus = 'accountChanged';
                      tpSlErrorMessage = t(
                        'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
                      );
                    } else {
                      const tpSlRes = await exchange.bindTpslByOrderId({
                        coin,
                        isBuy: direction === 'Long',
                        tpTriggerPx: formattedTpTriggerPx,
                        slTriggerPx: formattedSlTriggerPx,
                        builder: PERPS_BUILDER_INFO,
                      });
                      const statuses = tpSlRes?.response?.data?.statuses;
                      const acceptedCount = Array.isArray(statuses)
                        ? statuses.filter(isAcceptedOrderStatus).length
                        : 0;
                      const statusError = getOrderStatusError(statuses);
                      if (
                        Array.isArray(statuses) &&
                        statuses.length >= requestedLegCount &&
                        acceptedCount === requestedLegCount &&
                        !statusError
                      ) {
                        tpSlStatus = 'set';
                      } else {
                        tpSlStatus = acceptedCount > 0 ? 'partial' : 'failed';
                        tpSlErrorMessage =
                          statusError ||
                          t(
                            'page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet',
                          );
                        Sentry.captureException(
                          new Error(
                            'PERPS bind TP/SL after open incomplete: ' +
                              JSON.stringify({
                                requestedLegCount,
                                acceptedCount,
                                statuses,
                                params,
                                filled,
                              }),
                          ),
                          {
                            tags: { perps_action: 'bind tp/sl after open' },
                          },
                        );
                      }
                      if (isSameOpenAccount()) {
                        void fetchPositionOpenOrdersHttp(dex).catch(
                          () => undefined,
                        );
                      }
                    }
                  }
                } catch (tpSlError: any) {
                  tpSlStatus = 'failed';
                  tpSlErrorMessage = tpSlError?.message || 'TP/SL order error';
                  console.error(
                    'PERPS bind TP/SL after open position error',
                    tpSlError,
                  );
                  Sentry.captureException(
                    tpSlError instanceof Error
                      ? tpSlError
                      : new Error(String(tpSlError)),
                    {
                      tags: { perps_action: 'bind tp/sl after open' },
                      extra: { params, filled },
                    },
                  );
                }
              }
            }

            if (isSameOpenAccount()) {
              fetchClearinghouseStateHttp(dex);
            }
            const msg = `Opened ${direction} ${formatPerpsCoin(
              coin,
            )}: Size ${totalSz} at Price $${avgPx}`;
            if (!params.silentToast) {
              if (tpSlStatus !== 'none' && tpSlStatus !== 'set') {
                showToast(
                  t('page.perpsDetail.PerpsWalletOrderStatus.tpSlNotFullySet'),
                  'error',
                );
              } else {
                showToast(msg, 'success');
              }
            }
            return {
              totalSz: filled.totalSz,
              avgPx: filled.avgPx,
              oid: filled.oid,
              tpSlStatus,
              tpSlErrorMessage,
            };
          }

          if (orderType === 'limit' && resting) {
            // Limit orders frequently rest in the book instead of filling. Treat as
            // success and surface a "placed" toast; downstream stats code keys off
            // the returned shape so we fake an avgPx using limitPx.
            fetchPositionOpenOrdersHttp(dex);
            if (!params.silentToast) {
              showToast(
                t(
                  'page.perpsDetail.PerpsOpenPositionPopup.limitOrderPlacedToast',
                  {
                    direction,
                    coin: formatPerpsCoin(coin),
                    size,
                    price: limitPx,
                  },
                ),
                'success',
              );
            }
            return {
              totalSz: size,
              avgPx: limitPx ?? '0',
              oid: resting.oid,
            };
          }

          const msg = firstStatus?.error;
          showToast(msg || 'open position error', 'error');
          Sentry.captureException(
            new Error(
              'PERPS open position noFills' +
                'params: ' +
                JSON.stringify(params) +
                'res: ' +
                JSON.stringify(res),
            ),
          );
        },
      );
    },
  );

  const handleStableCoinOrder = useMemoizedFn(
    async (params: PerpsStableCoinOrderParams) =>
      executePerpsStableCoinOrder(currentPerpsAccount, params),
  );

  // One multiOrder of reduce-only IOC limits — one signature for all positions.
  const handleCloseAllPositions = useMemoizedFn(
    async (clearinghouseState: ClearinghouseState) => {
      return runPerpsAction(
        { fallback: null, label: 'close all positions' },
        async () => {
          const sdk = apisPerps.getPerpsSDK();
          const res = await sdk.exchange?.closeAllPositions(
            clearinghouseState,
            undefined,
            PERPS_BUILDER_INFO,
          );
          const statuses = res?.response?.data?.statuses ?? [];
          // SDK iterates assetPositions in order and skips szi === 0, so the
          // statuses array aligns 1:1 with this filtered list.
          const closableAssets: AssetPosition[] =
            clearinghouseState.assetPositions.filter(
              ap => parseFloat(ap.position.szi) !== 0,
            );
          const filledResults: {
            filled: { totalSz: string; avgPx: string; oid: number };
            position: AssetPosition['position'];
          }[] = [];
          statuses.forEach((s, i) => {
            const filled = (s as any).filled;
            const position = closableAssets[i]?.position;
            if (filled && position) {
              filledResults.push({ filled, position });
            }
          });

          if (filledResults.length === 0) {
            const firstErr = statuses.map(s => (s as any).error).find(Boolean);
            showToast(String(firstErr || 'close all error'), 'error');
            Sentry.captureException(
              new Error('PERPS close all noFills res: ' + JSON.stringify(res)),
            );
            return null;
          }

          // closeAllPositions can span all dexes — refresh the full set so
          // sub-dex positions also reflect the close.
          fetchAllDexsClearinghouseStateHttp();
          showToast('Closed all positions successfully', 'success');
          return filledResults;
        },
      );
    },
  );

  return {
    handleOpenPosition,
    handleClosePosition,
    handleCloseAllPositions,
    handleSetAutoClose,
    handleUpdateMargin,
    handleCancelOrder,
    handleCancelLimitOrders,
    handleStableCoinOrder,
  };
};
