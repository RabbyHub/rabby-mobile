import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

/**
 * Entry-freeze diagnostics use two clocks:
 *
 * - total: gate mounted/frozen -> first painted content
 * - post-entry: route/sheet entry signal -> first painted content
 *
 * The total clock includes the native transition (or the 700ms fallback when
 * `transitionEnd` never fires); the post-entry clock isolates the JS/React
 * delay after the surface reports that it has been entered. Either clock going
 * over its own budget is a slow white screen to report.
 */
export const ENTRY_FREEZE_TOTAL_WARN_MS = 500;
export const ENTRY_FREEZE_POST_ENTRY_WARN_MS = 200;

export type EntryFreezeSurface = 'screen' | 'bottom-sheet' | 'modal';

export type EntryFreezeTiming = {
  surface: EntryFreezeSurface;
  name: string;
  key: string;
  totalMs: number;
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
