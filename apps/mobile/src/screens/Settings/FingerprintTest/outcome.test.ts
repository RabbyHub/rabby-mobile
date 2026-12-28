import { getKeyOutcome, getProbePlan, summarizeProbe } from './outcome';
import type { ProbeInfo, ProbeSteps } from './types';

const info = { hasStrongbox: false, passcodePrompt: true } as ProbeInfo;
const plan = getProbePlan(info);
const refused = { attempts: 5, stage: 'encrypt_begin', error: 'refused' };

describe('getProbePlan', () => {
  it('leaves out what the phone cannot do', () => {
    expect(getProbePlan(info)).toEqual(['app', 'fp', 'each', 'pin']);
    expect(
      getProbePlan({ ...info, hasStrongbox: true, passcodePrompt: false }),
    ).toEqual(['app', 'each', 'each_sb']);
  });
});

describe('getKeyOutcome', () => {
  it.each([
    [undefined, 'skipped'],
    [{ location: 'tee' }, 'skipped'],
    [{ createError: 'unavailable' }, 'no_key'],
    [{ okAtMs: 3, openBefore: true }, 'inconclusive'],
    [{ okAtMs: 3, openBefore: false }, 'ok'],
    [{ ...refused, okAtMs: 510 }, 'late'],
    [refused, 'fail'],
  ] as const)('reads %j as %s', (report, outcome) => {
    expect(getKeyOutcome(report)).toBe(outcome);
  });
});

describe('summarizeProbe', () => {
  const fingerprint = { method: 'biometric' };
  const app = { ...fingerprint, keys: { w5_any_tee: refused } };
  const fp = { ...fingerprint, keys: { w5_any_tee: refused } };
  const each = { ...fingerprint, keys: { each_tee: refused } };
  const pin = { method: 'credential', keys: { w5_any_tee: refused } };

  it('names what still works when the current way is refused', () => {
    const steps: ProbeSteps = {
      app,
      fp: { ...fingerprint, keys: { w5_any_tee: { okAtMs: 2 } } },
      each: { ...fingerprint, keys: { each_tee: { okAtMs: 0 } } },
      pin,
    };
    expect(summarizeProbe(plan, steps)).toMatchObject({
      verdict: 'other_works',
      works: ['fp.w5_any_tee', 'each.each_tee'],
      unfinished: false,
    });
  });

  it('only says nothing works after every step was answered', () => {
    expect(summarizeProbe(plan, { app, fp, each, pin }).verdict).toBe(
      'nothing_works',
    );
    const closed = { promptError: 13, keys: {} };
    for (const steps of [
      { app, fp, each: closed, pin },
      { app, fp, pin },
    ]) {
      expect(summarizeProbe(plan, steps)).toMatchObject({
        verdict: 'incomplete',
        unfinished: true,
      });
    }
  });

  it('does not count the screen lock as a fingerprint result', () => {
    const steps: ProbeSteps = {
      app: { method: 'credential', keys: { w5_any_tee: { okAtMs: 2 } } },
      fp,
      each,
      pin,
    };
    expect(summarizeProbe(plan, steps)).toMatchObject({
      verdict: 'incomplete',
      unfinished: true,
    });
  });

  it('asks for another run when a later step could not run', () => {
    const steps: ProbeSteps = {
      app: { ...fingerprint, keys: { w5_any_tee: { okAtMs: 5 } } },
      fp,
      each,
      pin: { stepError: 'busy', keys: {} },
    };
    expect(summarizeProbe(plan, steps)).toMatchObject({
      verdict: 'current_works',
      unfinished: true,
    });
  });

  it.each([
    [{ w5_any_tee: { okAtMs: 5 } }, 'current_works'],
    [{ w5_any_tee: { ...refused, okAtMs: 260 } }, 'current_works_late'],
    [{ w5_any_tee: { okAtMs: 5 }, w5_any_sb: refused }, 'strongbox_fails'],
    [{ w5_any_tee: { okAtMs: 5, openBefore: true } }, 'incomplete'],
    [{}, 'incomplete'],
  ] as const)('judges the first step %j as %s', (keys, verdict) => {
    expect(
      summarizeProbe(plan, { app: { ...fingerprint, keys } }).verdict,
    ).toBe(verdict);
  });
});
