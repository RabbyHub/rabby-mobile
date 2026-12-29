/**
 * Share of eligible production installs that see the Home "Set Password" tip.
 * Non-production builds always see it so QA can verify the flow.
 */
export const SET_PASSWORD_GUIDE_ROLLOUT_PERCENT = 10;

const BUCKET_COUNT = 100;

/**
 * Maps a stable per-install seed to a bucket in [0, 100) with 32-bit FNV-1a,
 * so the same install keeps the same rollout decision across launches.
 */
export function getRolloutBucket(seed: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    // eslint-disable-next-line no-bitwise
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // eslint-disable-next-line no-bitwise
  return (hash >>> 0) % BUCKET_COUNT;
}

export function isInSetPasswordGuideRollout({
  seed,
  isNonProductionEnv,
  joinedManually = false,
  percent = SET_PASSWORD_GUIDE_ROLLOUT_PERCENT,
}: {
  seed: string;
  isNonProductionEnv: boolean;
  /** This install was added by hand from the Settings build-info dialog. */
  joinedManually?: boolean;
  percent?: number;
}) {
  if (isNonProductionEnv || joinedManually) {
    return true;
  }
  if (!seed) {
    return false;
  }
  return getRolloutBucket(seed) < percent;
}
