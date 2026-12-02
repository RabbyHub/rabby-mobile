import type { RegressionScenarioCommand } from '@/devtools/regressionScenarios/contracts';
import type { PerpsProInfoScrollBridgeController } from '../components/info/usePerpsProInfoScrollBridge';
import type { usePerpsProAndroidSceneScrollCoordinator } from './usePerpsProAndroidSceneScrollCoordinator';
import type { usePerpsProAndroidScenePresentation } from './usePerpsProAndroidScenePresentation';

export type PerpsProScrollDiagnosticsInput = {
  controller: PerpsProInfoScrollBridgeController;
  coordinator: ReturnType<typeof usePerpsProAndroidSceneScrollCoordinator>;
  geometry: ReturnType<typeof usePerpsProAndroidScenePresentation>['geometry'];
  layout: readonly [number, number, number, number, number, number];
};

export type PerpsProPageMetricsObserver = (
  index: number,
  contentHeight: number,
  viewportHeight: number,
) => void;

export const PERPS_SCROLL_CAPTURE_MS = 30_000;
export const PERPS_SCROLL_MAX_FRAMES = 3600;

// Numeric columns keep UI-runtime allocations and exported log volume bounded.
export const PERPS_SCROLL_COLUMNS = [
  'frameTimestampMs',
  'frameDeltaMs',
  'activeIndex',
  'epoch',
  'touchSessionId',
  'touchIntent',
  'panIntent',
  'sessionActive',
  'sessionEpoch',
  'sessionTargetIndex',
  'touchStartAbsoluteX',
  'touchStartAbsoluteY',
  'panLastAbsoluteY',
  'driverOffset',
  'visualOffset',
  'nativeEventOffset',
  'maxOffset',
  'headerY',
  'headerOpacity',
  'marketY',
  'regionY',
  'tradeY',
  'tabsY',
  'contentHeight',
  'viewportHeight',
  'pageLayoutRevision',
  'tradeRowHeight',
  'mainColumnHeight',
  'sceneViewportHeight',
  'regionAlertExtent',
  'sceneLeadInHeight',
  'tabsAnchorY',
] as const;

export function isPerpsProScrollCaptureCommand(
  enabled: boolean,
  command: RegressionScenarioCommand | null,
  now: number,
) {
  return !!(
    enabled &&
    command?.scenario === 'perps-entry' &&
    command.screen === 'Perps' &&
    command.action === 'observe' &&
    !command.persistAcrossLaunches &&
    command.params.probe === 'perps-pro-scroll' &&
    ['positions', 'orderbook'].includes(command.params.region) &&
    command.expiresAt > now
  );
}

export type PerpsProScrollBuffer = {
  id: string;
  deadline: number;
  rows: number[][];
};

export function appendPerpsProScrollFrame(
  buffer: PerpsProScrollBuffer,
  row: number[],
  now: number,
): 'timeout' | 'capacity' | null {
  'worklet';
  if (now >= buffer.deadline) {
    return 'timeout';
  }
  if (buffer.rows.length >= PERPS_SCROLL_MAX_FRAMES) {
    return 'capacity';
  }
  buffer.rows.push(row);
  return buffer.rows.length === PERPS_SCROLL_MAX_FRAMES ? 'capacity' : null;
}
