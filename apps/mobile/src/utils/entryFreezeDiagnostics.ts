import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';

/**
 * Entry-freeze diagnostics use three base clocks plus one derived clock:
 *
 * - total: surface starts opening -> first painted content, or the surface's
 *   completed-open signal, whichever is later
 * - entry: destination surface starts appearing -> surface reports entered
 * - load: app-side setup plus reveal (defaults to total - entry; presentations
 *   pass an explicit load clock because their body is released at opening
 *   start and can finish mounting before the opening animation completes)
 * - post-entry: surface reports entered -> first painted content
 *
 * `entry` covers the native transition (or the 700ms fallback when
 * `transitionEnd` never fires); the surface body is frozen during it, so it is
 * part of the visible white screen, but not of the app's own load cost. The
 * report alarms on `load` (replacing the old total budget) and `post-entry`;
 * total alone never alarms because it includes the native transition.
 */
export const ENTRY_FREEZE_LOAD_WARN_MS = 500;
export const ENTRY_FREEZE_POST_ENTRY_WARN_MS = 200;

export type EntryFreezeSurface = 'screen' | 'bottom-sheet' | 'modal';

export type EntryFreezeTiming = {
  surface: EntryFreezeSurface;
  name: string;
  key: string;
  totalMs: number;
  entryMs: number;
  postEntryMs: number;
  /** Explicit app load clock; when omitted, derived as total - entry. */
  loadMs?: number;
};

export type EntryFreezeSlowReport = EntryFreezeTiming & {
  id: number;
  loadMs: number;
  loadThresholdMs: number;
  postEntryThresholdMs: number;
  loadExceeded: boolean;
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
  const rawLoadMs =
    timing.loadMs == null
      ? Math.max(0, rawTotalMs - rawEntryMs)
      : Math.max(0, timing.loadMs);
  const loadExceeded = rawLoadMs >= ENTRY_FREEZE_LOAD_WARN_MS;
  const postEntryExceeded = rawPostEntryMs >= ENTRY_FREEZE_POST_ENTRY_WARN_MS;

  if (!loadExceeded && !postEntryExceeded) {
    return null;
  }

  latestSlowReport = {
    ...timing,
    id: ++nextReportId,
    totalMs: Math.round(rawTotalMs),
    entryMs: Math.round(rawEntryMs),
    loadMs: Math.round(rawLoadMs),
    postEntryMs: Math.round(rawPostEntryMs),
    loadThresholdMs: ENTRY_FREEZE_LOAD_WARN_MS,
    postEntryThresholdMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS,
    loadExceeded,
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
