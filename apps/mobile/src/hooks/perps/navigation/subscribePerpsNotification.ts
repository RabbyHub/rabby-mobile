import i18next from 'i18next';

import { toast } from '@/components2024/Toast';
import { RootNames } from '@/constant/layout';
import * as apisLock from '@/core/apis/lock';
import {
  notificationEvents,
  type PerpsNotificationTarget,
} from '@/core/notifications/data';
import { perfEvents } from '@/core/utils/perf';
import {
  requestExpireUnlockSessionAndBackToUnlockScreen,
  resetNavigationTo,
  UnlockUIManager,
} from '@/hooks/navigation';
import {
  getLatestNavigationName,
  getReadyNavigationInstance,
  naviPush,
} from '@/utils/navigation';
import { canResetRootToHome } from '@/utils/universalLinkOpenHome';

/**
 * Leaves Home alone on the stack, so the Perps screens open once and right
 * above it whatever was open before. False when Home cannot be shown.
 */
const showHomeOnly = () => {
  const navigation = getReadyNavigationInstance();
  const rootState = navigation?.getRootState();
  if (!navigation || !rootState || !canResetRootToHome(rootState)) {
    return false;
  }

  perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
  if (
    rootState.routes.length !== 1 ||
    rootState.routes[0]?.name !== RootNames.StackRoot ||
    navigation.getCurrentRoute()?.name !== RootNames.Home
  ) {
    resetNavigationTo(navigation, 'Home');
  }
  return true;
};

const openPerps = async (target: PerpsNotificationTarget) => {
  try {
    // Loaded on the first tap: this file starts with the app, Perps does not.
    const { openPerpsFromNotification } = await import(
      './openPerpsFromNotification'
    );
    const result = await openPerpsFromNotification({
      ...target,
      navigation: { push: naviPush },
      beforeNavigate: showHomeOnly,
    });
    if (result === 'unknown-address') {
      toast.error(i18next.t('notifications.perpsAddressNotFound'), {
        duration: 8 * 1000,
        hideOnPress: true,
      });
    }
  } catch (error) {
    console.error('[notifications] open Perps failed', error);
  }
};

const handlePerpsTap = async (target: PerpsNotificationTarget) => {
  const atUnlock = getLatestNavigationName() === RootNames.Unlock;
  if (!atUnlock && (apisLock.isUnlocked() || apisLock.isUnlockSessionValid())) {
    await openPerps(target);
    return;
  }

  UnlockUIManager.queueResetNaviOnTopOfHomeWhenUnlock(
    async ctx => {
      await ctx.defaultAction?.();
      // Not awaited: the unlock must not wait for accounts and markets.
      void openPerps(target);
    },
    { forceWaitUnlock: true },
  );
  // Already there on a cold start; sending the user back again would restart
  // the unlock they may be in the middle of.
  if (!atUnlock) {
    await requestExpireUnlockSessionAndBackToUnlockScreen();
    UnlockUIManager.triggerAutoUnlock();
  }
};

/** Opens the market of a tapped Perps push notification. */
export function startSubscribePerpsNotification() {
  // One tap at a time, so two navigations cannot interleave.
  let previous: Promise<void> = Promise.resolve();

  notificationEvents.subscribe('onParsedReceivedData', ({ parsedData }) => {
    const { bizType, perpsInfo } = parsedData;
    if (bizType !== 'perps_position' && bizType !== 'perps_market') {
      return;
    }

    previous = previous
      .then(() => handlePerpsTap({ bizType, ...perpsInfo }))
      .catch(error => {
        console.error('[notifications] handle Perps tap failed', error);
      });
  });
}
