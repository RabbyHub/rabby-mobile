/**
 * Unlocking a persisted empty wallet from an onboarding action (custom
 * password / stored-credential fallback) emits `POST_UNLOCK_UI_READY`, whose
 * empty-wallet listener normally replaces the stack with GetStarted. While an
 * onboarding action is preparing the first account, that reset would unmount
 * SetupWallet and discard the in-flight preparation, so the action-time
 * unlock suppresses it until the unlock call settles.
 */
let suppressionDepth = 0;

export function isOnboardingActionUnlockSuppressed() {
  return suppressionDepth > 0;
}

export async function withOnboardingActionUnlockSuppressed<T>(
  fn: () => Promise<T>,
): Promise<T> {
  suppressionDepth += 1;
  try {
    return await fn();
  } finally {
    suppressionDepth = Math.max(0, suppressionDepth - 1);
  }
}
