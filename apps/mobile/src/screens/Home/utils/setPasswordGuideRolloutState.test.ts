// Unit contract for the persisted set-password guide rollout: the install id,
// build environment and MMKV storage are controlled boundaries.
const mockStorage = new Map<string, boolean>();
let mockIsNonPublicProductionEnv = false;
let mockDeviceUUID = '';

jest.mock('@/constant', () => ({
  get isNonPublicProductionEnv() {
    return mockIsNonPublicProductionEnv;
  },
}));
jest.mock('@/core/apis/device', () => ({
  ensureDeviceUUID: () => mockDeviceUUID,
}));
jest.mock('@/core/storage/mmkvInstances', () => ({
  appMMKV: {
    getBoolean: (key: string) => mockStorage.get(key),
    set: (key: string, value: boolean) => mockStorage.set(key, value),
  },
}));

import {
  SET_PASSWORD_GUIDE_ROLLOUT_PERCENT,
  getRolloutBucket,
} from './setPasswordGuideRollout';

type RolloutState = typeof import('./setPasswordGuideRolloutState');

/** A fresh process: the module-level rollout cache starts empty. */
function loadState(): RolloutState {
  let state: RolloutState | undefined;
  jest.isolateModules(() => {
    state = require('./setPasswordGuideRolloutState');
  });
  return state!;
}

function findSeed(inRollout: boolean) {
  for (let i = 0; i < 1000; i++) {
    const seed = `install-${i}`;
    if (
      getRolloutBucket(seed) < SET_PASSWORD_GUIDE_ROLLOUT_PERCENT ===
      inRollout
    ) {
      return seed;
    }
  }
  throw new Error('no seed found');
}

beforeEach(() => {
  mockStorage.clear();
  mockIsNonPublicProductionEnv = false;
  mockDeviceUUID = findSeed(false);
});

describe('set-password guide rollout state', () => {
  it('keeps a production install outside the share out of the rollout', () => {
    const state = loadState();

    expect(state.getIsInSetPasswordGuideRollout()).toBe(false);
    expect(state.describeSetPasswordGuideRollout()).toBe(
      `Set Password Guide: off (bucket ${getRolloutBucket(mockDeviceUUID)})`,
    );
  });

  it('joins at once and stays joined in later processes', () => {
    const state = loadState();
    expect(state.getIsInSetPasswordGuideRollout()).toBe(false);

    state.joinSetPasswordGuideRollout();

    expect(state.getIsInSetPasswordGuideRollout()).toBe(true);
    expect(state.getSetPasswordGuideCohort()).toBe('other');
    expect(state.describeSetPasswordGuideRollout()).toBe(
      'Set Password Guide: on (joined manually)',
    );

    const nextProcess = loadState();
    expect(nextProcess.getIsInSetPasswordGuideRollout()).toBe(true);
    expect(nextProcess.getSetPasswordGuideCohort()).toBe('other');
  });

  it.each([
    [4, true, 'existing'],
    [5, true, 'expanded'],
    [9, true, 'expanded'],
    [10, false, 'other'],
  ] as const)(
    'uses only the cached decision for bucket %i',
    (bucket, included, cohort) => {
      mockDeviceUUID = Array.from(
        { length: 1000 },
        (_, i) => `install-${i}`,
      ).find(seed => getRolloutBucket(seed) === bucket)!;
      const state = loadState();
      expect(state.getIsInSetPasswordGuideRollout()).toBe(included);
      mockDeviceUUID = '';
      expect(state.getSetPasswordGuideCohort()).toBe(cohort);
    },
  );

  it('reports an install inside the share as on', () => {
    mockDeviceUUID = findSeed(true);
    const state = loadState();

    expect(state.getIsInSetPasswordGuideRollout()).toBe(true);
    expect(state.describeSetPasswordGuideRollout()).toBe(
      `Set Password Guide: on (bucket ${getRolloutBucket(mockDeviceUUID)})`,
    );
  });

  it('keeps the tip on for every non-production build', () => {
    mockIsNonPublicProductionEnv = true;
    const state = loadState();

    expect(state.getIsInSetPasswordGuideRollout()).toBe(true);
    expect(state.getSetPasswordGuideCohort()).toBe('other');
    expect(state.describeSetPasswordGuideRollout()).toBe(
      'Set Password Guide: on (non-production build)',
    );
  });
});
