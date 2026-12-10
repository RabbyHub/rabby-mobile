import { recordRenderProbe } from '@/core/state/renderActivityAudit';

/**
 * Counts renders of the component that calls it.
 *
 * Unlike `RenderActivityAuditBoundary` (which counts every commit in the
 * subtree, including leaf updates), this is the page-level number: call it once
 * at the top of the page component whose render count you want to track. It is
 * a no-op outside non-production diagnostics builds.
 */
export function useRenderActivityProbe(label: string) {
  recordRenderProbe(label);
}
