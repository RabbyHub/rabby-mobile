import type {
  ProbeInfo,
  ProbeKeyReport,
  ProbeStepId,
  ProbeStepReport,
  ProbeSteps,
} from './types';

export type ProbeKeyOutcome =
  | 'ok'
  /** Refused at first, accepted a moment later. */
  | 'late'
  | 'fail'
  /** This phone cannot create the key at all. */
  | 'no_key'
  /** The key was usable before the prompt. */
  | 'inconclusive'
  | 'skipped';

export type ProbeVerdict =
  /** The key type used by the app today works, so the problem did not show up. */
  | 'current_works'
  | 'current_works_late'
  /** Today's key type works in the TEE but not in StrongBox. */
  | 'strongbox_fails'
  /** Today's key type fails and at least one alternative works. */
  | 'other_works'
  | 'nothing_works'
  | 'incomplete';

export function getProbePlan(info: ProbeInfo): ProbeStepId[] {
  return [
    'app',
    ...(info.passcodePrompt ? (['fp'] as const) : []),
    'each',
    ...(info.hasStrongbox ? (['each_sb'] as const) : []),
    ...(info.passcodePrompt ? (['pin'] as const) : []),
  ];
}

export function getKeyOutcome(
  report: ProbeKeyReport | undefined,
): ProbeKeyOutcome {
  if (!report) {
    return 'skipped';
  }
  if (report.createError) {
    return 'no_key';
  }
  if (report.openBefore) {
    return 'inconclusive';
  }
  if (typeof report.okAtMs === 'number') {
    return report.error ? 'late' : 'ok';
  }
  return report.error ? 'fail' : 'skipped';
}

/** `app.w5_any_tee`: which unlock was used, then which key it was tried on. */
export function getProbeOutcomes(steps: ProbeSteps) {
  const outcomes: Record<string, ProbeKeyOutcome> = {};
  for (const [step, report] of Object.entries(steps)) {
    for (const [key, value] of Object.entries(report.keys)) {
      outcomes[`${step}.${key}`] = getKeyOutcome(value);
    }
  }
  return outcomes;
}

const CURRENT = 'app.w5_any_tee';
const CURRENT_STRONGBOX = 'app.w5_any_sb';

function isUnfinished(step: ProbeStepId, report: ProbeStepReport | undefined) {
  return (
    !report ||
    !!report.stepError ||
    report.promptError !== undefined ||
    // This prompt also takes the screen lock, which says nothing about the
    // fingerprint.
    (step === 'app' && report.method === 'credential')
  );
}

export function summarizeProbe(plan: ProbeStepId[], steps: ProbeSteps) {
  const outcomes = getProbeOutcomes(steps);
  const unfinished = plan.some(step => isUnfinished(step, steps[step]));
  const works = Object.keys(outcomes).filter(
    key => outcomes[key] === 'ok' || outcomes[key] === 'late',
  );

  const getVerdict = (): ProbeVerdict => {
    if (isUnfinished('app', steps.app)) {
      return 'incomplete';
    }
    switch (outcomes[CURRENT]) {
      case 'ok':
        return outcomes[CURRENT_STRONGBOX] === 'fail'
          ? 'strongbox_fails'
          : 'current_works';
      case 'late':
        return 'current_works_late';
      case 'fail':
        if (works.length) {
          return 'other_works';
        }
        // "Nothing works" needs every alternative to have been tried.
        return unfinished ? 'incomplete' : 'nothing_works';
      default:
        return 'incomplete';
    }
  };

  return { verdict: getVerdict(), outcomes, works, unfinished };
}
