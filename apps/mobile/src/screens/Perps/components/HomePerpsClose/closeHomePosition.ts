import { apisPerps } from '@/core/apis/perps';
import type { Account } from '@/core/startupServices/preference';
import { isSamePerpsActionAccount } from '@/hooks/perps/actions/accountGuard';
import { isPerpsActionUserCancelled } from '@/hooks/perps/actions/actionError';
import {
  buildPerpsClosePositionCommand,
  defaultClosePositionDependencies,
  executePerpsClosePosition,
  isPerpsCloseMinimumNotionalError,
} from '@/hooks/perps/actions/closePosition';
import type { PerpsConfirmedOrder } from '@/hooks/perps/actions/confirmedOrder';
import { ensurePerpsActionApproval } from '@/hooks/perps/actions/perpsActionApproval';
import {
  fetchSpotStateHttp,
  getDexByCoin,
  perpsStore,
  refreshHomePositionsHttp,
  seedClearinghouseStateFromHome,
  switchPerpsAccountBeforeNavigate,
} from '@/hooks/perps/usePerpsStore';
import { closeQuantitySummary } from '@/screens/PerpsMarketDetail/components/account/model';
import type { AssetPosition } from '@rabby-wallet/hyperliquid-sdk';
import BigNumber from 'bignumber.js';

type Position = AssetPosition['position'];

export type HomePerpsCloseOutcome =
  | { kind: 'closed'; fill: PerpsConfirmedOrder }
  | { kind: 'cancelled' }
  /** The position is no longer the one shown; nothing was ordered. */
  | { kind: 'changed' }
  | { kind: 'unknown'; refreshError?: string }
  | { kind: 'failed'; error: string; belowMinimum: boolean };

const failed = (error: string): HomePerpsCloseOutcome => ({
  belowMinimum: isPerpsCloseMinimumNotionalError(error),
  error,
  kind: 'failed',
});

/**
 * The approval sheet of a Trezor or Keystone reports a signature the user
 * rejected as an EIP-1193 4001 error, not as a Perps cancel.
 */
const isApprovalSheetRejection = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 4001;

const findSignedSize = (
  assetPositions: AssetPosition[] | undefined,
  coin: string,
) =>
  assetPositions?.find(item => item.position.coin === coin)?.position.szi ?? 0;

const getCurrentSignedSize = (coin: string) =>
  findSignedSize(
    perpsStore.getState().currentClearinghouseState?.assetPositions,
    coin,
  );

/**
 * Market-closes a position of any of the wallet's accounts from the Home.
 * The Perps SDK signs for one account at a time, so the position's account
 * becomes the current Perps account first, as opening its card does.
 */
export const closeHomePosition = async ({
  account,
  closePercent,
  position,
}: {
  account: Account;
  closePercent: number;
  /** The position as the user saw it when confirming. */
  position: Position;
}): Promise<HomePerpsCloseOutcome> => {
  const { coin } = position;
  const { address } = account;
  const isUnchanged = (signedSize: string | number) =>
    new BigNumber(signedSize).eq(position.szi);

  try {
    if (
      !isSamePerpsActionAccount(
        perpsStore.getState().currentPerpsAccount,
        account,
      )
    ) {
      switchPerpsAccountBeforeNavigate(account);
    }
    // The approval needs an exchange client, which only exists once an account
    // was initialized; on the Home the Perps screens may never have opened.
    const sdk = apisPerps.getPerpsSDK();
    if (!sdk.exchange) {
      sdk.initAccount(address);
    }
    // The Home stream already keeps this position live; waiting for HTTP
    // snapshots here would hold the order back by the slowest dex.
    seedClearinghouseStateFromHome(address);
    if (!isUnchanged(getCurrentSignedSize(coin))) {
      return { kind: 'changed' };
    }

    await ensurePerpsActionApproval(account);

    // Approving can take as long as the user needs to sign.
    if (!isUnchanged(getCurrentSignedSize(coin))) {
      return { kind: 'changed' };
    }
    if (!sdk.isWebSocketConnected) {
      // Nothing keeps the position live. Compare without storing: this one dex
      // must not replace the account's positions on the others.
      const remote = await sdk.info
        .getClearingHouseState(address, getDexByCoin(coin) || undefined)
        .catch(() => null);
      if (!remote) {
        return failed('');
      }
      if (!isUnchanged(findSignedSize(remote.assetPositions, coin))) {
        return { kind: 'changed' };
      }
    }

    const market = perpsStore.getState().marketDataMap[coin];
    if (!market?.midPx) {
      return failed('');
    }
    const positionSize = new BigNumber(position.szi).abs().toFixed();
    const result = await executePerpsClosePosition(
      buildPerpsClosePositionCommand({
        account,
        coin,
        direction: new BigNumber(position.szi).gt(0) ? 'long' : 'short',
        expectedPositionSize: positionSize,
        limitPrice: null,
        midPrice: market.midPx,
        orderType: 'market',
        pxDecimals: market.pxDecimals,
        reportingFacts: {
          leverage: position.leverage.value,
          marginMode: position.leverage.type === 'cross' ? 'cross' : 'isolated',
        },
        // The quantity the sheet shows for this percent.
        size: closeQuantitySummary(
          positionSize,
          closePercent,
          market.szDecimals,
          Number(market.midPx),
        ).quantity,
        szDecimals: market.szDecimals,
      }),
      {
        ...defaultClosePositionDependencies,
        // Every dex: switching accounts emptied the per-dex cache, and
        // refreshing one alone would drop the positions on the others.
        refreshClearinghouse: () => refreshHomePositionsHttp(address),
      },
      { refreshFillInBackground: true },
    );

    // A fill is final, even if the account changed while it was reported.
    if (result.confirmed?.acceptance === 'filled') {
      void fetchSpotStateHttp(address).catch(() => undefined);
      return { fill: result.confirmed, kind: 'closed' };
    }
    if (result.failureReason === 'userCancelled') {
      return { kind: 'cancelled' };
    }
    if (result.kind === 'staleContext') {
      return { kind: 'changed' };
    }
    if (result.kind === 'failed') {
      return failed(result.error || '');
    }
    return { kind: 'unknown', refreshError: result.refreshError };
  } catch (error) {
    if (isPerpsActionUserCancelled(error) || isApprovalSheetRejection(error)) {
      return { kind: 'cancelled' };
    }
    return failed(error instanceof Error ? error.message : String(error));
  }
};
