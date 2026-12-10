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
  /** In-progress measurement window, if one was started and not closed. */
  window: { label: string; startedAt: number } | null;
};

export type RenderActivityAuditScopeDelta = {
  label: string;
  updateCommits: number;
  activeUpdateCommits: number;
  actualDuration: number;
};

export type RenderActivityAuditWindowResult = {
  label: string;
  startedAt: number;
  endedAt: number;
  scopes: RenderActivityAuditScopeDelta[];
  /** Function-level page render counts registered with `recordRenderProbe`. */
  probes: RenderActivityAuditProbeDelta[];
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
};

export type RenderActivityAuditIdleScopeDelta =
  RenderActivityAuditScopeDelta & {
    updateCommitsPerMinute: number;
    activeUpdateCommitsPerMinute: number;
  };

export type RenderActivityAuditIdleResult = {
  label: string;
  settleMs: number;
  durationMs: number;
  startedAt: number;
  endedAt: number;
  scopes: RenderActivityAuditIdleScopeDelta[];
  probes: Array<RenderActivityAuditProbeDelta & { rendersPerMinute: number }>;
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

type RenderActivityAuditWindow = {
  label: string;
  startedAt: number;
  baselines: Map<RenderActivityAuditScope, RenderActivityAuditWindowBaseline>;
  probeBaselines: Map<string, number>;
};

let currentWindow: RenderActivityAuditWindow | null = null;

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
  };
  return true;
}

export function endRenderActivityAuditWindow(): RenderActivityAuditWindowResult | null {
  if (!registrations || !currentWindow) {
    return null;
  }
  const { label, startedAt, baselines, probeBaselines } = currentWindow;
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
  return { label, startedAt, endedAt: Date.now(), scopes, probes };
}

export function resetRenderActivityAuditDiagnostics() {
  cancelPendingIdleAudit();
  if (!registrations) {
    return false;
  }
  for (const { scope } of registrations.values()) {
    scope.resetCounters();
  }
  probeCounters?.clear();
  currentWindow = null;
  return true;
}

const IDLE_SETTLE_MAX_MS = 60_000;
const IDLE_DURATION_MIN_MS = 1_000;
const IDLE_DURATION_MAX_MS = 10 * 60_000;

let idleAuditToken = 0;
let idleAuditTimer: ReturnType<typeof setTimeout> | null = null;
let idleAuditWindow: RenderActivityAuditWindow | null = null;
let idleAuditResolve:
  | ((result: RenderActivityAuditIdleResult | null) => void)
  | null = null;

function cancelPendingIdleAudit() {
  idleAuditToken += 1;
  if (idleAuditTimer !== null) {
    clearTimeout(idleAuditTimer);
    idleAuditTimer = null;
  }
  const isCurrentWindowOwnedByIdle =
    !!idleAuditWindow && currentWindow === idleAuditWindow;
  if (isCurrentWindowOwnedByIdle) {
    currentWindow = null;
  }
  idleAuditWindow = null;
  if (idleAuditResolve) {
    const resolve = idleAuditResolve;
    idleAuditResolve = null;
    resolve(null);
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(Math.round(value), min), max);
}

/** One-shot idle audit: settle, open a window, wait, then report deltas. */
export function runRenderActivityAuditIdle(
  options: RenderActivityAuditIdleOptions,
): Promise<RenderActivityAuditIdleResult | null> {
  if (!registrations) {
    return Promise.resolve(null);
  }

  cancelPendingIdleAudit();
  const token = idleAuditToken;
  const settleMs = clamp(options.settleMs ?? 5_000, 0, IDLE_SETTLE_MAX_MS);
  const durationMs = clamp(
    options.durationMs ?? 60_000,
    IDLE_DURATION_MIN_MS,
    IDLE_DURATION_MAX_MS,
  );

  return new Promise(resolve => {
    idleAuditResolve = resolve;
    const finish = (result: RenderActivityAuditIdleResult | null) => {
      if (token !== idleAuditToken) {
        return;
      }
      idleAuditTimer = null;
      if (idleAuditResolve === resolve) {
        idleAuditResolve = null;
      }
      resolve(result);
    };

    idleAuditTimer = setTimeout(() => {
      const isIdleCancelledOrOccupied =
        token !== idleAuditToken || !!currentWindow;
      if (isIdleCancelledOrOccupied) {
        finish(null);
        return;
      }
      idleAuditTimer = null;
      if (!beginRenderActivityAuditWindow(options.label)) {
        finish(null);
        return;
      }
      const ownedWindow = currentWindow;
      idleAuditWindow = ownedWindow;
      idleAuditTimer = setTimeout(() => {
        // 若自动采样已被取消，或窗口已被手动采样替换，则不再关闭当前窗口
        const isWindowNoLongerOwned =
          token !== idleAuditToken || currentWindow !== ownedWindow;
        if (isWindowNoLongerOwned) {
          finish(null);
          return;
        }
        idleAuditWindow = null;
        const result = endRenderActivityAuditWindow();
        if (!result) {
          finish(null);
          return;
        }
        const actualDuration = Math.max(1, result.endedAt - result.startedAt);
        finish({
          ...result,
          settleMs,
          durationMs: actualDuration,
          probes: result.probes.map(probe => ({
            ...probe,
            rendersPerMinute: Number(
              ((probe.renders / actualDuration) * 60_000).toFixed(2),
            ),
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
        });
      }, durationMs);
    }, settleMs);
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
