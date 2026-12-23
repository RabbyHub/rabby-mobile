import { getStoreActivityDiagnosticsSnapshot } from '@/core/state/storeActivityDiagnostics';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { getEntryFreezeEnabled } from '@/store/entryFreeze';
import { logger } from '@/utils/logger';

export type HomeTabPerfKind = 'enter-ongoing' | 'leave-ongoing' | 'tab-switch';

export type HomeTabPerfSource = 'tab-select' | 'mount';
export type HomeTabPerfValue = string | number | boolean | null;

export type HomeTabPerfMark = {
  name: string;
  atMs: number;
  data?: Record<string, HomeTabPerfValue>;
};

export type HomeTabPerfReport = {
  id: number;
  kind: HomeTabPerfKind;
  source: HomeTabPerfSource;
  fromTab: string;
  toTab: string;
  totalMs: number;
  thresholdMs: number;
  firstMount: boolean;
  scopeCatchUps: number;
  marks: HomeTabPerfMark[];
};

type BeginHomeTabPerfArgs = {
  kind: HomeTabPerfKind;
  fromTab: string;
  toTab: string;
  source?: HomeTabPerfSource;
};

type HomeTabPerfRun = BeginHomeTabPerfArgs & {
  id: number;
  source: HomeTabPerfSource;
  startedAt: number;
  marks: HomeTabPerfMark[];
  startScopeCatchUps: Record<string, number>;
  finishedAt: number | null;
  fallbackTimer: ReturnType<typeof setTimeout> | null;
};

const FINISH_FALLBACK_MS = 1200;
const HOME_ACTIVITY_SCOPE_PREFIX = 'home-multi-assets-';
const DEFAULT_HOME_TAB_PERF_THRESHOLD_MS = 250;

export const HOME_TAB_PERF_PAGE_THRESHOLDS_MS: Record<string, number> = {
  overview: 250,
  token: 250,
  defi: 250,
  nft: 250,
  ongoing: 450,
};

export function getHomeTabPerfThresholdMs(toTab: string) {
  return (
    HOME_TAB_PERF_PAGE_THRESHOLDS_MS[toTab] ??
    DEFAULT_HOME_TAB_PERF_THRESHOLD_MS
  );
}

export function shouldShowHomeTabPerfReport(
  report: Pick<HomeTabPerfReport, 'totalMs' | 'thresholdMs'>,
) {
  return report.totalMs >= report.thresholdMs;
}

let runSequence = 0;
let currentRun: HomeTabPerfRun | null = null;
let latestReport: HomeTabPerfReport | null = null;
const reportListeners = new Set<() => void>();

function isEnabled() {
  return isNonProductionDiagnosticsEnabled && getEntryFreezeEnabled();
}

function elapsedMs(run: HomeTabPerfRun) {
  return Math.round((performance.now() - run.startedAt) * 10) / 10;
}

function snapshotHomeActivityCatchUps() {
  const snapshot = getStoreActivityDiagnosticsSnapshot();
  const result: Record<string, number> = {};

  snapshot.scopes.forEach(scope => {
    if (!scope.label.startsWith(HOME_ACTIVITY_SCOPE_PREFIX)) {
      return;
    }
    result[scope.label] = scope.stores.reduce(
      (sum, store) => sum + store.catchUpCount,
      0,
    );
  });

  return result;
}

function getRunScopeCatchUps(run: HomeTabPerfRun) {
  const end = snapshotHomeActivityCatchUps();
  return Object.keys(end).reduce((sum, label) => {
    const start = run.startScopeCatchUps[label] ?? 0;
    return sum + Math.max(0, end[label] - start);
  }, 0);
}

function buildReport(run: HomeTabPerfRun): HomeTabPerfReport {
  const totalMs = run.finishedAt ?? elapsedMs(run);
  return {
    id: run.id,
    kind: run.kind,
    source: run.source,
    fromTab: run.fromTab,
    toTab: run.toTab,
    totalMs,
    thresholdMs: getHomeTabPerfThresholdMs(run.toTab),
    firstMount: run.marks.some(mark => mark.name === 'page-committed'),
    scopeCatchUps: getRunScopeCatchUps(run),
    marks: run.marks.slice(),
  };
}

function publishReport(run: HomeTabPerfRun) {
  const report = buildReport(run);
  latestReport = report;
  reportListeners.forEach(listener => {
    try {
      listener();
    } catch {
      // Diagnostics must never affect the navigation path.
    }
  });
  return report;
}

function clearFallbackTimer(run: HomeTabPerfRun) {
  if (!run.fallbackTimer) {
    return;
  }
  clearTimeout(run.fallbackTimer);
  run.fallbackTimer = null;
}

export function beginHomeTabPerfRun(args: BeginHomeTabPerfArgs) {
  if (!isEnabled()) {
    return;
  }

  if (currentRun) {
    clearFallbackTimer(currentRun);
  }

  const run: HomeTabPerfRun = {
    id: ++runSequence,
    kind: args.kind,
    fromTab: args.fromTab,
    toTab: args.toTab,
    source: args.source ?? 'tab-select',
    startedAt: performance.now(),
    marks: [],
    startScopeCatchUps: snapshotHomeActivityCatchUps(),
    finishedAt: null,
    fallbackTimer: null,
  };

  run.fallbackTimer = setTimeout(() => {
    run.fallbackTimer = null;
    finishHomeTabPerfRun();
  }, FINISH_FALLBACK_MS);
  currentRun = run;
}

export function ensureHomeTabPerfRun(args: BeginHomeTabPerfArgs) {
  if (!isEnabled() || currentRun) {
    return;
  }
  beginHomeTabPerfRun(args);
}

export function markHomeTabPerf(
  name: string,
  data?: Record<string, HomeTabPerfValue>,
) {
  if (!isEnabled() || !currentRun) {
    return;
  }

  const run = currentRun;
  run.marks.push({
    name,
    atMs: elapsedMs(run),
    ...(data ? { data } : {}),
  });

  if (run.finishedAt != null) {
    publishReport(run);
  }
}

export function finishHomeTabPerfRun() {
  if (!isEnabled() || !currentRun || currentRun.finishedAt != null) {
    return;
  }

  const run = currentRun;
  run.finishedAt = elapsedMs(run);
  clearFallbackTimer(run);
  const report = publishReport(run);

  logger.info('[home-tab-perf]', JSON.stringify(report));
}

export function getCurrentHomeTabPerfKind() {
  if (!currentRun || currentRun.finishedAt != null) {
    return null;
  }
  return currentRun.kind;
}

export function getLatestHomeTabPerfReport() {
  return latestReport;
}

export function subscribeHomeTabPerfReport(listener: () => void) {
  reportListeners.add(listener);
  return () => {
    reportListeners.delete(listener);
  };
}

export function resetHomeTabPerfForTests() {
  if (currentRun) {
    clearFallbackTimer(currentRun);
  }
  currentRun = null;
  latestReport = null;
  reportListeners.clear();
  runSequence = 0;
}
