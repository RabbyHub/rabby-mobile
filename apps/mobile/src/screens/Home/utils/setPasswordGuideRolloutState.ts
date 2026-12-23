import { isNonPublicProductionEnv } from '@/constant';
import { ensureDeviceUUID } from '@/core/apis/device';
import { APP_MMKV_WEAK_KEYS } from '@/core/storage/mmkvConstants';
import { appMMKV } from '@/core/storage/mmkvInstances';
import {
  getRolloutBucket,
  isInSetPasswordGuideRollout,
} from './setPasswordGuideRollout';

const JOINED_MANUALLY_KEY =
  APP_MMKV_WEAK_KEYS.SET_PASSWORD_GUIDE_JOINED_MANUALLY;

let cachedIsInRollout: boolean | null = null;

function getRolloutSeed() {
  try {
    return ensureDeviceUUID();
  } catch {
    // Without a stable id, keep the tip hidden rather than flicker.
    return '';
  }
}

function isJoinedManually() {
  return appMMKV.getBoolean(JOINED_MANUALLY_KEY) === true;
}

/**
 * Whether this install sees the Home "Set Password" tip. Decided once per
 * process from the persisted install id, unless it is joined by hand.
 */
export function getIsInSetPasswordGuideRollout() {
  if (cachedIsInRollout === null) {
    cachedIsInRollout = isInSetPasswordGuideRollout({
      seed: getRolloutSeed(),
      isNonProductionEnv: isNonPublicProductionEnv,
      joinedManually: isJoinedManually(),
    });
  }
  return cachedIsInRollout;
}

/**
 * Adds this install to the rollout for good, so support can turn the tip on
 * for a user outside the rollout share. Home picks it up on its next focus.
 */
export function joinSetPasswordGuideRollout() {
  appMMKV.set(JOINED_MANUALLY_KEY, true);
  cachedIsInRollout = true;
}

/** One line for the Settings build-info dialog. */
export function describeSetPasswordGuideRollout() {
  if (isNonPublicProductionEnv) {
    return 'Set Password Guide: on (non-production build)';
  }
  if (isJoinedManually()) {
    return 'Set Password Guide: on (joined manually)';
  }
  const seed = getRolloutSeed();
  if (!seed) {
    return 'Set Password Guide: off (no install id)';
  }
  const bucket = getRolloutBucket(seed);
  return `Set Password Guide: ${
    getIsInSetPasswordGuideRollout() ? 'on' : 'off'
  } (bucket ${bucket})`;
}
