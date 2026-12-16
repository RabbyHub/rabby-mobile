import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

/**
 * Entry-freeze diagnostics use three clocks:
 *
 * - total white: destination surface starts appearing -> first painted content
 * - entry: destination surface starts appearing -> surface reports entered
 * - post-entry: surface reports entered -> first painted content
 *
 * `entry` covers the native transition (or the 700ms fallback when
 * `transitionEnd` never fires); the surface body is frozen during it, so it is
 * part of the visible white screen. `post-entry` isolates the JS/React delay
 * after the surface reports that it has been entered. Total is measured from
 * when the destination actually starts appearing, not from route mount (where
 * the outgoing screen is still visible), so the animation is included exactly
 * once.
 */
export const ENTRY_FREEZE_TOTAL_WARN_MS = 500;
export const ENTRY_FREEZE_POST_ENTRY_WARN_MS = 200;

export type EntryFreezeSurface = 'screen' | 'bottom-sheet' | 'modal';

export type EntryFreezeTiming = {
  surface: EntryFreezeSurface;
  name: string;
  key: string;
  totalMs: number;
  entryMs: number;
  postEntryMs: number;
};

export type EntryFreezeSlowReport = EntryFreezeTiming & {
  id: number;
  totalThresholdMs: number;
  postEntryThresholdMs: number;
  totalExceeded: boolean;
  postEntryExceeded: boolean;
};

let nextReportId = 0;
let latestSlowReport: EntryFreezeSlowReport | null = null;
const slowReportListeners = new Set<() => void>();

export function getEntryFreezeSlowReport() {
  return latestSlowReport;
}

export function subscribeEntryFreezeSlowReport(listener: () => void) {
  slowReportListeners.add(listener);

  return () => {
    slowReportListeners.delete(listener);
  };
}

export function reportEntryFreezeTiming(timing: EntryFreezeTiming) {
  if (!isNonProductionDiagnosticsEnabled) {
    return null;
  }

  const rawTotalMs = Math.max(0, timing.totalMs);
  const rawEntryMs = Math.max(0, timing.entryMs);
  const rawPostEntryMs = Math.max(0, timing.postEntryMs);
  const totalExceeded = rawTotalMs >= ENTRY_FREEZE_TOTAL_WARN_MS;
  const postEntryExceeded = rawPostEntryMs >= ENTRY_FREEZE_POST_ENTRY_WARN_MS;

  if (!totalExceeded && !postEntryExceeded) {
    return null;
  }

  latestSlowReport = {
    ...timing,
    id: ++nextReportId,
    totalMs: Math.round(rawTotalMs),
    entryMs: Math.round(rawEntryMs),
    postEntryMs: Math.round(rawPostEntryMs),
    totalThresholdMs: ENTRY_FREEZE_TOTAL_WARN_MS,
    postEntryThresholdMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS,
    totalExceeded,
    postEntryExceeded,
  };

  slowReportListeners.forEach(listener => {
    try {
      listener();
    } catch {
      // Diagnostics must never affect the screen entry path.
    }
  });

  return latestSlowReport;
}

export function resetEntryFreezeSlowReportForTests() {
  latestSlowReport = null;
  nextReportId = 0;
  slowReportListeners.clear();
}
