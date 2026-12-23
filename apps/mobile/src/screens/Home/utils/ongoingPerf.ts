import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { logger } from '@/utils/logger';

type OngoingPerfSource = 'tab-press' | 'mount';
type OngoingPerfValue = string | number | boolean | null;

type OngoingPerfEvent = {
  name: string;
  atMs: number;
  data?: Record<string, OngoingPerfValue>;
};

type OngoingPerfRun = {
  id: number;
  source: OngoingPerfSource;
  startedAt: number;
  events: OngoingPerfEvent[];
  flushedTimer: ReturnType<typeof setTimeout> | null;
};

const FLUSH_DELAY_MS = 2500;
let runSequence = 0;
let currentRun: OngoingPerfRun | null = null;

function elapsedMs(startedAt: number) {
  return Math.round((performance.now() - startedAt) * 10) / 10;
}

function flushRun(runId: number) {
  if (!currentRun || currentRun.id !== runId) {
    return;
  }

  const run = currentRun;
  currentRun = null;
  run.flushedTimer = null;

  logger.info(
    '[ongoing-perf]',
    JSON.stringify({
      run: run.id,
      source: run.source,
      durationMs: elapsedMs(run.startedAt),
      events: run.events,
    }),
  );
}

function scheduleFlush(run: OngoingPerfRun) {
  if (run.flushedTimer) {
    return;
  }
  run.flushedTimer = setTimeout(() => flushRun(run.id), FLUSH_DELAY_MS);
}

export function beginOngoingPerfRun(source: OngoingPerfSource) {
  if (!isNonProductionDiagnosticsEnabled) {
    return;
  }

  if (currentRun) {
    if (currentRun.flushedTimer) {
      clearTimeout(currentRun.flushedTimer);
    }
    flushRun(currentRun.id);
  }

  currentRun = {
    id: ++runSequence,
    source,
    startedAt: performance.now(),
    events: [],
    flushedTimer: null,
  };
  scheduleFlush(currentRun);
}

export function ensureOngoingPerfRun(source: OngoingPerfSource) {
  if (!isNonProductionDiagnosticsEnabled || currentRun) {
    return;
  }
  beginOngoingPerfRun(source);
}

export function markOngoingPerf(
  name: string,
  data?: Record<string, OngoingPerfValue>,
) {
  if (!isNonProductionDiagnosticsEnabled || !currentRun) {
    return;
  }

  currentRun.events.push({
    name,
    atMs: elapsedMs(currentRun.startedAt),
    ...(data ? { data } : {}),
  });
  scheduleFlush(currentRun);
}
