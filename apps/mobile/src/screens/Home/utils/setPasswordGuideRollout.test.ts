import {
  SET_PASSWORD_GUIDE_ROLLOUT_PERCENT,
  getRolloutBucket,
  isInSetPasswordGuideRollout,
} from './setPasswordGuideRollout';

const makeSeeds = (count: number) =>
  Array.from(
    { length: count },
    (_, i) =>
      `${i.toString(16).padStart(8, '0')}-4b1c-4e2a-9f3d-${i
        .toString(16)
        .padStart(12, '0')}-ios-device${i}`,
  );

describe('set-password guide rollout', () => {
  it('rolls out to 5% of production installs', () => {
    expect(SET_PASSWORD_GUIDE_ROLLOUT_PERCENT).toBe(5);
  });

  it('shows the guide to every non-production install', () => {
    for (const seed of ['', ...makeSeeds(50)]) {
      expect(
        isInSetPasswordGuideRollout({ seed, isNonProductionEnv: true }),
      ).toBe(true);
    }
  });

  it('shows the guide to a production install joined by hand', () => {
    const seedOutsideRollout = makeSeeds(200).find(
      seed => getRolloutBucket(seed) >= SET_PASSWORD_GUIDE_ROLLOUT_PERCENT,
    )!;
    expect(
      isInSetPasswordGuideRollout({
        seed: seedOutsideRollout,
        isNonProductionEnv: false,
      }),
    ).toBe(false);
    for (const seed of ['', seedOutsideRollout]) {
      expect(
        isInSetPasswordGuideRollout({
          seed,
          isNonProductionEnv: false,
          joinedManually: true,
        }),
      ).toBe(true);
    }
  });

  it('keeps the guide hidden without a stable install id in production', () => {
    expect(
      isInSetPasswordGuideRollout({ seed: '', isNonProductionEnv: false }),
    ).toBe(false);
  });

  it('gives the same install the same decision every time', () => {
    for (const seed of makeSeeds(50)) {
      const first = isInSetPasswordGuideRollout({
        seed,
        isNonProductionEnv: false,
      });
      expect(
        isInSetPasswordGuideRollout({ seed, isNonProductionEnv: false }),
      ).toBe(first);
      expect(getRolloutBucket(seed)).toBe(getRolloutBucket(seed));
    }
  });

  it('admits exactly the buckets below the percentage', () => {
    for (const seed of makeSeeds(200)) {
      const bucket = getRolloutBucket(seed);
      expect(bucket).toBeGreaterThanOrEqual(0);
      expect(bucket).toBeLessThan(100);
      expect(
        isInSetPasswordGuideRollout({
          seed,
          isNonProductionEnv: false,
          percent: 5,
        }),
      ).toBe(bucket < 5);
    }
  });

  it('admits roughly the configured share of installs', () => {
    const seeds = makeSeeds(20000);
    const admitted = seeds.filter(seed =>
      isInSetPasswordGuideRollout({ seed, isNonProductionEnv: false }),
    ).length;
    const share = admitted / seeds.length;

    expect(share).toBeGreaterThan(0.04);
    expect(share).toBeLessThan(0.06);
  });
});
