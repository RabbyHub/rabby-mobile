import { perfEvents } from '@/core/utils/perf';
import { refreshAppLockAccountFlags } from './useLock';
import { replace } from '@/utils/navigation';
import { RootNames } from '@/constant/layout';
import { isOnboardingActionUnlockSuppressed } from '@/utils/onboardingUnlockNavigation';

export function subscribeUnlockToFetchAccounts() {
  perfEvents.subscribe('POST_UNLOCK_UI_READY', async () => {
    // An onboarding action can unlock a persisted empty wallet (custom
    // password / stored-credential fallback) while it is preparing the first
    // account. That unlock must not replace SetupWallet with GetStarted and
    // discard the in-flight preparation.
    if (isOnboardingActionUnlockSuppressed()) {
      return;
    }
    const accountFlags = await refreshAppLockAccountFlags();
    if (accountFlags.accountState === 'empty') {
      replace(RootNames.StackGetStarted, {
        screen: RootNames.GetStarted,
      });
    }
  });
}
