import { apisPerps } from '@/core/apis/perps';
import type { Account } from '@/core/startupServices/preference';
import { isSamePerpsActionAccount } from '@/hooks/perps/actions/accountGuard';
import { isPerpsActionUserCancelled } from '@/hooks/perps/actions/actionError';
import {
  buildPerpsClosePositionCommand,
  executePerpsClosePosition,
  isPerpsCloseMinimumNotionalError,
} from '@/hooks/perps/actions/closePosition';
import type { PerpsConfirmedOrder } from '@/hooks/perps/actions/confirmedOrder';
import { ensurePerpsActionApproval } from '@/hooks/perps/actions/perpsActionApproval';
import {
  fetchAllDexsClearinghouseStateHttp,
  fetchClearinghouseStateHttp,
  fetchSpotStateHttp,
  fetchUserAbstraction,
  getDexByCoin,
  perpsStore,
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

const getCurrentSignedSize = (coin: string) =>
  perpsStore
    .getState()
    .currentClearinghouseState?.assetPositions.find(
      item => item.position.coin === coin,
    )?.position.szi ?? 0;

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
  const dex = getDexByCoin(coin);
  const isUnchanged = () =>
    new BigNumber(getCurrentSignedSize(coin)).eq(position.szi);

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
    // Only the account value on the result page depends on the account mode.
    void fetchUserAbstraction(account).catch(() => undefined);

    // Every dex, so that the account is not left with this one's positions
    // only; the position's own dex must succeed.
    const [isFresh] = await Promise.all([
      fetchClearinghouseStateHttp(dex, address),
      fetchAllDexsClearinghouseStateHttp(),
    ]);
    if (!isFresh) {
      return failed('');
    }
    if (!isUnchanged()) {
      return { kind: 'changed' };
    }

    await ensurePerpsActionApproval(account);

    // Approving can take as long as the user needs to sign.
    if (!(await fetchClearinghouseStateHttp(dex, address))) {
      return failed('');
    }
    if (!isUnchanged()) {
      return { kind: 'changed' };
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
    if (isPerpsActionUserCancelled(error)) {
      return { kind: 'cancelled' };
    }
    return failed(error instanceof Error ? error.message : String(error));
  }
};
