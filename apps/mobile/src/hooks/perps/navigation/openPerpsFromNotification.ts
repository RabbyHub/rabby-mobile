import type { PerpsNotificationTarget } from '@/core/notifications/data';
import { findMyAccountByOwnerAddress } from '@/core/notifications/utils';
import { fetchMarketData, perpsStore } from '@/hooks/perps/usePerpsStore';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import {
  navigateToPreferredPerps,
  type PreferredPerpsNavigationRequest,
} from './navigateToPreferredPerps';

type PerpsAccount = NonNullable<PreferredPerpsNavigationRequest['account']>;

export type PerpsNotificationRequest = PerpsNotificationTarget & {
  navigation: PreferredPerpsNavigationRequest['navigation'];
  /**
   * Runs once the destination is known, right before its screens are pushed.
   * Returning false leaves the app where it is.
   */
  beforeNavigate: () => boolean;
};

export type PerpsNotificationResult =
  /** The market of the notification is on screen. */
  | 'market'
  /** Perps opened without a market: the coin is not listed (any more). */
  | 'home'
  /** The order's address is not one of the wallet's own. Nothing opened. */
  | 'unknown-address'
  /** Nothing opened: the payload is incomplete or Home cannot be shown. */
  | 'cancelled';

type PerpsNotificationDependencies = {
  findAccount: (address: string) => Promise<PerpsAccount | null>;
  getCurrentAddress: () => string | undefined;
  waitForRestoredAccount: () => Promise<void>;
  hasMarket: (coin: string) => boolean;
  refreshMarkets: () => Promise<unknown>;
  navigate: typeof navigateToPreferredPerps;
};

/** Home restores the last Perps account at most this long after it mounts. */
const ACCOUNT_RESTORE_TIMEOUT_MS = 5000;
const MARKET_REFRESH_TIMEOUT_MS = 6000;

const defaultDependencies: PerpsNotificationDependencies = {
  findAccount: findMyAccountByOwnerAddress,
  getCurrentAddress: () => perpsStore.getState().currentPerpsAccount?.address,
  waitForRestoredAccount: () =>
    new Promise<void>(resolve => {
      if (perpsStore.getState().currentPerpsAccount) {
        resolve();
        return;
      }
      const done = () => {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      };
      const timer = setTimeout(done, ACCOUNT_RESTORE_TIMEOUT_MS);
      const unsubscribe = perpsStore.subscribe(state => {
        if (state.currentPerpsAccount) {
          done();
        }
      });
    }),
  // `coin` comes from the push payload, so inherited keys must not match.
  hasMarket: coin =>
    Object.prototype.hasOwnProperty.call(
      perpsStore.getState().marketDataMap,
      coin,
    ),
  refreshMarkets: () =>
    Promise.race([
      fetchMarketData(),
      new Promise<void>(resolve =>
        setTimeout(resolve, MARKET_REFRESH_TIMEOUT_MS),
      ),
    ]).catch(error => {
      console.error('[perpsNotification] refresh markets failed', error);
    }),
  navigate: navigateToPreferredPerps,
};

const resolveListedMarket = async (
  coin: string,
  dependencies: PerpsNotificationDependencies,
) => {
  if (!dependencies.hasMarket(coin)) {
    // Not in the loaded list: listed after the last refresh, or the first
    // request of a cold start is still on its way.
    await dependencies.refreshMarkets();
  }
  return dependencies.hasMarket(coin) ? coin : undefined;
};

/**
 * Opens the market a Perps push notification is about, the way the Home
 * position cards do: Market Detail in Simple, the selected market in Pro.
 */
export const openPerpsFromNotification = async (
  request: PerpsNotificationRequest,
  dependencies: PerpsNotificationDependencies = defaultDependencies,
): Promise<PerpsNotificationResult> => {
  const { bizType, coin, ownerAddress } = request;
  if (!coin || (bizType === 'perps_position' && !ownerAddress)) {
    // Ruled out by the push contract. The tap has only opened the app.
    console.warn('[perpsNotification] incomplete payload', bizType);
    return 'cancelled';
  }
  const listedMarket = resolveListedMarket(coin, dependencies);

  let account: PerpsAccount | undefined;
  if (bizType === 'perps_position' && ownerAddress) {
    const owner = await dependencies.findAccount(ownerAddress);
    if (!owner) {
      return 'unknown-address';
    }
    // Right after a cold start, Home restores the last Perps account by
    // itself. Switching before that lands could be undone by it.
    await dependencies.waitForRestoredAccount();
    const currentAddress = dependencies.getCurrentAddress();
    // Switching resets the Perps session, so the account already in use stays.
    if (!currentAddress || !isSameAddress(currentAddress, owner.address)) {
      account = owner;
    }
  }

  const market = await listedMarket;
  if (!request.beforeNavigate()) {
    return 'cancelled';
  }

  const opened = await dependencies.navigate({
    account,
    navigation: request.navigation,
    source: 'push-notification',
    ...(market
      ? {
          canonicalMarket: market,
          simpleDetail: { market, showOpenPosition: false },
        }
      : undefined),
  });
  if (opened === false) {
    return 'cancelled';
  }
  return market ? 'market' : 'home';
};
