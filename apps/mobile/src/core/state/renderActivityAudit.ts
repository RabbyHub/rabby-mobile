import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

const MAX_RECENT_EVENTS = 40;

export type RenderActivityAuditEvent = {
  type: 'inactive-parent-update' | 'inactive-subtree-commit';
  timestamp: number;
  phase?: 'mount' | 'update' | 'nested-update';
  actualDuration?: number;
  baseDuration?: number;
  startTime?: number;
  commitTime?: number;
};

export type RenderActivityAuditScopeDiagnostics = {
  label: string;
  active: boolean;
  activationCount: number;
  deactivationCount: number;
  /** Every Profiler commit of the audited subtree, including mount. */
  commitCount: number;
  /** Commits that are not the initial mount. */
  updateCommitCount: number;
  /** Update commits that happened while the scope was visible. */
  activeUpdateCommitCount: number;
  actualDuration: number;
  activeActualDuration: number;
  inactiveParentUpdateCount: number;
  inactiveSubtreeCommitCount: number;
  inactiveActualDuration: number;
  recentEvents: RenderActivityAuditEvent[];
};

export type RenderActivityAuditDiagnosticsSnapshot = {
  enabled: boolean;
  scopes: RenderActivityAuditScopeDiagnostics[];
  probes: RenderActivityAuditProbeDelta[];
  /** Data-cycle counters registered with `recordRenderActivityAuditCycle`. */
  cycles: RenderActivityAuditCycleDelta[];
  /** In-progress measurement window, if one was started and not closed. */
  window: { label: string; startedAt: number } | null;
};

export type RenderActivityAuditScopeDelta = {
  label: string;
  updateCommits: number;
  activeUpdateCommits: number;
  actualDuration: number;
};

export type RenderActivityAuditCycleDelta = {
  label: string;
  cycles: number;
};

export type RenderActivityAuditWindowResult = {
  label: string;
  startedAt: number;
  endedAt: number;
  scopes: RenderActivityAuditScopeDelta[];
  /** Function-level page render counts registered with `recordRenderProbe`. */
  probes: RenderActivityAuditProbeDelta[];
  /** Data cycles that ran inside the window. */
  cycles: RenderActivityAuditCycleDelta[];
};

export type RenderActivityAuditProbeDelta = {
  label: string;
  renders: number;
};

export type RenderActivityAuditIdleOptions = {
  label: string;
  /** Wait for the page to settle before the window opens. */
  settleMs?: number;
  /** How long the idle window stays open. */
  durationMs?: number;
  /**
   * Instead of a fixed settle, wait until no probe/cycle counters change for
   * this many ms (bounded by `maxSettleMs`). This keeps cold-start mount bursts
   * out of the measured window.
   */
  quietMs?: number;
  /** Upper bound for the quiet settle. */
  maxSettleMs?: number;
  /** Mark the result invalid when no data cycle ran during the window. */
  requireCycles?: boolean;
  /**
   * Optional data-cycle label used for validity and the per-cycle denominator.
   * The full cycle list is still returned as diagnostic output.
   */
  cycleLabel?: string;
};

export type RenderActivityAuditIdleScopeDelta =
  RenderActivityAuditScopeDelta & {
    updateCommitsPerMinute: number;
    activeUpdateCommitsPerMinute: number;
  };

export type RenderActivityAuditIdleResult = {
  label: string;
  settleMode: 'duration' | 'quiet';
  settleMs: number;
  settleTimedOut: boolean;
  durationMs: number;
  startedAt: number;
  endedAt: number;
  scopes: RenderActivityAuditIdleScopeDelta[];
  probes: Array<
    RenderActivityAuditProbeDelta & {
      rendersPerMinute: number;
      rendersPerCycle: number | null;
    }
  >;
  cycles: RenderActivityAuditCycleDelta[];
  summary: {
    pageRenders: number;
    subtreeCommits: number;
    cycles: number;
    rendersPerCycle: number | null;
    valid: boolean;
    reason?: 'no-cycles' | 'settle-timeout';
  };
};

export type RenderActivityAuditScope = {
  setActive: (active: boolean) => void;
  recordParentUpdate: () => void;
  recordSubtreeCommit: (event: {
    phase: 'mount' | 'update' | 'nested-update';
    actualDuration: number;
    baseDuration: number;
    startTime: number;
    commitTime: number;
    activityTransition: boolean;
  }) => void;
  getDiagnostics: () => RenderActivityAuditScopeDiagnostics;
  resetCounters: () => void;
};

type ScopeRegistration = {
  id: number;
  scope: RenderActivityAuditScope;
};

const registrations = isNonProductionDiagnosticsEnabled
  ? new Map<number, ScopeRegistration>()
  : null;

const probeCounters = isNonProductionDiagnosticsEnabled
  ? new Map<string, number>()
  : null;

const cycleCounters = isNonProductionDiagnosticsEnabled
  ? new Map<string, number>()
  : null;

let nextRegistrationId = 0;

/**
 * Count one render of the component that owns `label`. Call this from the top
 * of a page component; unlike the Profiler boundary it excludes leaf renders.
 */
export function recordRenderProbe(label: string) {
  if (!probeCounters) {
    return;
  }
  probeCounters.set(label, (probeCounters.get(label) ?? 0) + 1);
}

/**
 * Count one data cycle (one quote request, refresh, poll, etc.). Scenario
 * drivers call this at the start of each cycle so the idle audit can report
 * `rendersPerCycle` and reject a window that never actually ran a cycle.
 */
export function recordRenderActivityAuditCycle(label: string) {
  if (!cycleCounters) {
    return;
  }
  cycleCounters.set(label, (cycleCounters.get(label) ?? 0) + 1);
}

function appendRecentEvent(
  events: RenderActivityAuditEvent[],
  event: RenderActivityAuditEvent,
) {
  events.push(event);
  if (events.length > MAX_RECENT_EVENTS) {
    events.splice(0, events.length - MAX_RECENT_EVENTS);
  }
}

export function createRenderActivityAuditScope({
  active,
  label,
}: {
  active: boolean;
  label: string;
}): RenderActivityAuditScope {
  let currentActive = active;
  let activationCount = 0;
  let deactivationCount = 0;
  let commitCount = 0;
  let updateCommitCount = 0;
  let activeUpdateCommitCount = 0;
  let actualDuration = 0;
  let activeActualDuration = 0;
  let inactiveParentUpdateCount = 0;
  let inactiveSubtreeCommitCount = 0;
  let inactiveActualDuration = 0;
  const recentEvents: RenderActivityAuditEvent[] = [];

  return {
    setActive(nextActive) {
      if (currentActive === nextActive) {
        return;
      }
      currentActive = nextActive;
      if (nextActive) {
        activationCount += 1;
      } else {
        deactivationCount += 1;
      }
    },
    recordParentUpdate() {
      if (currentActive) {
        return;
      }
      inactiveParentUpdateCount += 1;
      appendRecentEvent(recentEvents, {
        type: 'inactive-parent-update',
        timestamp: Date.now(),
      });
    },
    recordSubtreeCommit(event) {
      commitCount += 1;
      actualDuration += event.actualDuration;
      if (event.phase !== 'mount') {
        updateCommitCount += 1;
        if (currentActive) {
          activeUpdateCommitCount += 1;
          activeActualDuration += event.actualDuration;
        }
      }
      if (
        currentActive ||
        event.activityTransition ||
        event.phase === 'mount'
      ) {
        return;
      }
      inactiveSubtreeCommitCount += 1;
      inactiveActualDuration += event.actualDuration;
      appendRecentEvent(recentEvents, {
        type: 'inactive-subtree-commit',
        timestamp: Date.now(),
        phase: event.phase,
        actualDuration: event.actualDuration,
        baseDuration: event.baseDuration,
        startTime: event.startTime,
        commitTime: event.commitTime,
      });
    },
    getDiagnostics() {
      return {
        label,
        active: currentActive,
        activationCount,
        deactivationCount,
        commitCount,
        updateCommitCount,
        activeUpdateCommitCount,
        actualDuration,
        activeActualDuration,
        inactiveParentUpdateCount,
        inactiveSubtreeCommitCount,
        inactiveActualDuration,
        recentEvents: [...recentEvents],
      };
    },
    resetCounters() {
      commitCount = 0;
      updateCommitCount = 0;
      activeUpdateCommitCount = 0;
      actualDuration = 0;
      activeActualDuration = 0;
      inactiveParentUpdateCount = 0;
      inactiveSubtreeCommitCount = 0;
      inactiveActualDuration = 0;
      recentEvents.length = 0;
    },
  };
}

export function registerRenderActivityAuditScope(
  scope: RenderActivityAuditScope,
) {
  if (!registrations) {
    return () => undefined;
  }

  const id = ++nextRegistrationId;
  registrations.set(id, { id, scope });

  return () => {
    registrations.delete(id);
  };
}

type RenderActivityAuditWindowBaseline = {
  updateCommitCount: number;
  activeUpdateCommitCount: number;
  actualDuration: number;
};

let currentWindow: {
  label: string;
  startedAt: number;
  baselines: Map<RenderActivityAuditScope, RenderActivityAuditWindowBaseline>;
  probeBaselines: Map<string, number>;
  cycleBaselines: Map<string, number>;
} | null = null;

export function beginRenderActivityAuditWindow(label: string) {
  if (!registrations) {
    return false;
  }
  const baselines = new Map<
    RenderActivityAuditScope,
    RenderActivityAuditWindowBaseline
  >();
  for (const { scope } of registrations.values()) {
    const diagnostics = scope.getDiagnostics();
    baselines.set(scope, {
      updateCommitCount: diagnostics.updateCommitCount,
      activeUpdateCommitCount: diagnostics.activeUpdateCommitCount,
      actualDuration: diagnostics.actualDuration,
    });
  }
  currentWindow = {
    label,
    startedAt: Date.now(),
    baselines,
    probeBaselines: new Map(probeCounters ?? []),
    cycleBaselines: new Map(cycleCounters ?? []),
  };
  return true;
}

export function endRenderActivityAuditWindow(): RenderActivityAuditWindowResult | null {
  if (!registrations || !currentWindow) {
    return null;
  }
  const { label, startedAt, baselines, probeBaselines, cycleBaselines } =
    currentWindow;
  currentWindow = null;
  const scopes: RenderActivityAuditScopeDelta[] = [
    ...registrations.values(),
  ].map(({ scope }) => {
    const diagnostics = scope.getDiagnostics();
    const baseline = baselines.get(scope) ?? {
      updateCommitCount: 0,
      activeUpdateCommitCount: 0,
      actualDuration: 0,
    };
    return {
      label: diagnostics.label,
      updateCommits: diagnostics.updateCommitCount - baseline.updateCommitCount,
      activeUpdateCommits:
        diagnostics.activeUpdateCommitCount - baseline.activeUpdateCommitCount,
      actualDuration: diagnostics.actualDuration - baseline.actualDuration,
    };
  });
  const probes: RenderActivityAuditProbeDelta[] = [
    ...(probeCounters ?? []),
  ].map(([probeLabel, renders]) => ({
    label: probeLabel,
    renders: renders - (probeBaselines.get(probeLabel) ?? 0),
  }));
  const cycles: RenderActivityAuditCycleDelta[] = [
    ...(cycleCounters ?? []),
  ].map(([cycleLabel, count]) => ({
    label: cycleLabel,
    cycles: count - (cycleBaselines.get(cycleLabel) ?? 0),
  }));
  return { label, startedAt, endedAt: Date.now(), scopes, probes, cycles };
}

export function resetRenderActivityAuditDiagnostics() {
  if (!registrations) {
    return false;
  }
  for (const { scope } of registrations.values()) {
    scope.resetCounters();
  }
  probeCounters?.clear();
  cycleCounters?.clear();
  currentWindow = null;
  return true;
}

const IDLE_SETTLE_MAX_MS = 60_000;
const IDLE_DURATION_MIN_MS = 1_000;
const IDLE_DURATION_MAX_MS = 10 * 60_000;
const QUIET_SETTLE_MIN_MS = 500;
const QUIET_SETTLE_MAX_MS = 10_000;
const QUIET_SETTLE_MAX_WAIT_MS = 60_000;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(Math.round(value), min), max);
}

function getAuditActivitySignature() {
  const parts: string[] = [];
  for (const [label, value] of probeCounters ?? []) {
    parts.push(`p:${label}:${value}`);
  }
  for (const [label, value] of cycleCounters ?? []) {
    parts.push(`c:${label}:${value}`);
  }
  for (const { scope } of registrations?.values() ?? []) {
    const diagnostics = scope.getDiagnostics();
    parts.push(`s:${diagnostics.label}:${diagnostics.updateCommitCount}`);
  }
  return parts.join('|');
}

/** One-shot idle audit: settle (fixed or quiet), open a window, then report. */
export function runRenderActivityAuditIdle(
  options: RenderActivityAuditIdleOptions,
): Promise<RenderActivityAuditIdleResult | null> {
  const durationMs = clamp(
    options.durationMs ?? 60_000,
    IDLE_DURATION_MIN_MS,
    IDLE_DURATION_MAX_MS,
  );
  const quietMs =
    options.quietMs == null
      ? undefined
      : clamp(options.quietMs, QUIET_SETTLE_MIN_MS, QUIET_SETTLE_MAX_MS);
  const maxSettleMs = clamp(
    options.maxSettleMs ?? 30_000,
    quietMs ?? QUIET_SETTLE_MIN_MS,
    QUIET_SETTLE_MAX_WAIT_MS,
  );
  const fixedSettleMs = clamp(options.settleMs ?? 5_000, 0, IDLE_SETTLE_MAX_MS);
  return new Promise(resolve => {
    const openWindow = (elapsedMs: number, timedOut: boolean) => {
      if (!beginRenderActivityAuditWindow(options.label)) {
        resolve(null);
        return;
      }
      setTimeout(() => {
        const result = endRenderActivityAuditWindow();
        if (!result) {
          resolve(null);
          return;
        }
        const actualDuration = Math.max(1, result.endedAt - result.startedAt);
        const targetCycles = options.cycleLabel
          ? result.cycles.filter(cycle => cycle.label === options.cycleLabel)
          : result.cycles;
        const totalCycles = targetCycles.reduce(
          (sum, cycle) => sum + cycle.cycles,
          0,
        );
        const targetProbe =
          result.probes.find(
            probe => probe.label === `${options.label}.render`,
          ) ?? result.probes.find(probe => probe.label.endsWith('.render'));
        const pageRenders = targetProbe?.renders ?? 0;
        const rendersPerCycle =
          totalCycles > 0
            ? Number((pageRenders / totalCycles).toFixed(2))
            : null;
        const reason = timedOut
          ? ('settle-timeout' as const)
          : options.requireCycles && totalCycles === 0
          ? ('no-cycles' as const)
          : undefined;
        const valid = reason === undefined;
        resolve({
          ...result,
          settleMode: quietMs ? 'quiet' : 'duration',
          settleMs: elapsedMs,
          settleTimedOut: timedOut,
          durationMs: actualDuration,
          probes: result.probes.map(probe => ({
            ...probe,
            rendersPerMinute: Number(
              ((probe.renders / actualDuration) * 60_000).toFixed(2),
            ),
            rendersPerCycle:
              totalCycles > 0
                ? Number((probe.renders / totalCycles).toFixed(2))
                : null,
          })),
          scopes: result.scopes.map(scope => ({
            ...scope,
            updateCommitsPerMinute: Number(
              ((scope.updateCommits / actualDuration) * 60_000).toFixed(2),
            ),
            activeUpdateCommitsPerMinute: Number(
              ((scope.activeUpdateCommits / actualDuration) * 60_000).toFixed(
                2,
              ),
            ),
          })),
          summary: {
            pageRenders,
            subtreeCommits: result.scopes.reduce(
              (sum, scope) => sum + scope.updateCommits,
              0,
            ),
            cycles: totalCycles,
            rendersPerCycle,
            valid,
            reason,
          },
        });
      }, durationMs);
    };

    if (!quietMs) {
      setTimeout(() => openWindow(fixedSettleMs, false), fixedSettleMs);
      return;
    }

    const startedAt = Date.now();
    let lastSignature = getAuditActivitySignature();
    let stableSince = startedAt;
    const timer = setInterval(() => {
      const now = Date.now();
      const signature = getAuditActivitySignature();
      if (signature !== lastSignature) {
        lastSignature = signature;
        stableSince = now;
      }
      if (now - stableSince >= quietMs) {
        clearInterval(timer);
        openWindow(now - startedAt, false);
        return;
      }
      if (now - startedAt >= maxSettleMs) {
        clearInterval(timer);
        openWindow(now - startedAt, true);
      }
    }, 200);
  });
}

export function getRenderActivityAuditDiagnosticsSnapshot(
  options: {
    eventLimit?: number;
    violationsOnly?: boolean;
  } = {},
): RenderActivityAuditDiagnosticsSnapshot {
  if (!registrations) {
    return {
      enabled: false,
      scopes: [],
      probes: [],
      cycles: [],
      window: null,
    };
  }

  const eventLimit = Math.min(
    Math.max(Math.round(options.eventLimit ?? MAX_RECENT_EVENTS), 0),
    MAX_RECENT_EVENTS,
  );
  const scopes = [...registrations.values()]
    .sort((left, right) => left.id - right.id)
    .map(registration => registration.scope.getDiagnostics())
    .filter(
      scope =>
        !options.violationsOnly ||
        scope.inactiveParentUpdateCount > 0 ||
        scope.inactiveSubtreeCommitCount > 0,
    )
    .map(scope => ({
      ...scope,
      recentEvents:
        eventLimit === 0 ? [] : scope.recentEvents.slice(-eventLimit),
    }));

  return {
    enabled: true,
    probes: [...(probeCounters ?? [])].map(([label, renders]) => ({
      label,
      renders,
    })),
    cycles: [...(cycleCounters ?? [])].map(([label, cycles]) => ({
      label,
      cycles,
    })),
    window: currentWindow
      ? { label: currentWindow.label, startedAt: currentWindow.startedAt }
      : null,
    scopes,
  };
}

export function getLatestRenderActivityAuditScopeDiagnostics(label: string) {
  const scopes = getRenderActivityAuditDiagnosticsSnapshot().scopes;

  for (let index = scopes.length - 1; index >= 0; index -= 1) {
    if (scopes[index]?.label === label) {
      return scopes[index]!;
    }
  }

  return null;
}
