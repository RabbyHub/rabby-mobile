import { useEffect } from 'react';
import { InteractionManager, Platform } from 'react-native';

import { zCreate, zMutative } from '@/core/utils/reexports';
import { traceAndroidInstant } from './androidTrace';
import { isNonProductionDiagnosticsEnabled } from './diagnosticEnv';

const APP_ENTRY_CRITICAL_READY_DELAY_MS = 32;
const APP_ENTRY_POST_STARTUP_DEFER_MS = 450;
const isAndroid = Platform.OS === 'android';

export type AppEntrySurface = 'home' | 'unlock' | 'get-started';

export type AppEntryPostStartupReadySnapshot = {
  ready: boolean;
  readyAt: number;
  surface: AppEntrySurface | null;
  reason: string;
};

type AppEntryPostStartupReadyState = AppEntryPostStartupReadySnapshot & {
  generation: number;
};

type RunAfterAppEntryPostStartupReadyOptions = {
  fallbackMs?: number;
  label?: string;
};

type AppEntryPostStartupReadyListener = () => void;

const appEntryPostStartupReadyStore = zCreate(
  zMutative<AppEntryPostStartupReadyState>(
    () => ({
      ready: false,
      readyAt: 0,
      surface: null,
      reason: '',
      generation: 0,
    }),
    {
      strict: __DEV__,
    },
  ),
);

const onceListeners = new Set<AppEntryPostStartupReadyListener>();
const handledOnceKeys = new Set<string>();

function traceAppEntryStartup(
  event: string,
  data: Record<string, unknown> = {},
) {
  if (!isAndroid || !isNonProductionDiagnosticsEnabled) {
    return;
  }

  console.info(`[RabbyUnlockPerf:app] ${event}`, data);
  traceAndroidInstant(`app_entry.${event}`, data);
}

export function useAppEntryPostStartupReady() {
  return appEntryPostStartupReadyStore(state => state.ready);
}

export function getAppEntryPostStartupReady() {
  return appEntryPostStartupReadyStore.getState().ready;
}

export function getAppEntryPostStartupReadySnapshot(): AppEntryPostStartupReadySnapshot {
  const state = appEntryPostStartupReadyStore.getState();
  return {
    ready: state.ready,
    readyAt: state.readyAt,
    surface: state.surface,
    reason: state.reason,
  };
}

function notifyOnceListeners() {
  const listeners = Array.from(onceListeners);
  onceListeners.clear();
  listeners.forEach(listener => {
    try {
      listener();
    } catch (error) {
      console.error('[appEntryPostStartupReady] once listener error', error);
    }
  });
}

/**
 * Marks the neutral app-entry post-startup signal once per process.
 *
 * This means the first visible entry surface (Home, Unlock, or GetStarted) has
 * settled. It deliberately carries no Home entry/content semantics; Home-only
 * work must keep using `homeStartupReady` / `homeStartupMilestones`.
 */
export function emitAppEntryPostStartupReadyOnce(
  surface: AppEntrySurface,
  reason: string,
) {
  const current = appEntryPostStartupReadyStore.getState();
  if (current.ready) {
    traceAppEntryStartup('post_startup_ready_skipped', {
      surface,
      reason,
      readySurface: current.surface,
      readyReason: current.reason,
    });
    return false;
  }

  traceAppEntryStartup('post_startup_ready', {
    surface,
    reason,
  });
  appEntryPostStartupReadyStore.setState(state => {
    state.ready = true;
    state.readyAt = Date.now();
    state.surface = surface;
    state.reason = reason;
  });
  notifyOnceListeners();
  return true;
}

/**
 * Strict edge subscription for the one-shot neutral entry signal.
 *
 * If the signal has already emitted, the listener is not replayed. Use
 * `getAppEntryPostStartupReadySnapshot()` for late-mount state.
 */
export function subscribeAppEntryPostStartupReadyOnce(
  listener: AppEntryPostStartupReadyListener,
) {
  const current = appEntryPostStartupReadyStore.getState();
  if (current.ready) {
    traceAppEntryStartup('post_startup_ready_subscribe_once_skipped', {
      readySurface: current.surface,
      readyReason: current.reason,
    });
    return () => undefined;
  }

  onceListeners.add(listener);

  return () => {
    onceListeners.delete(listener);
  };
}

/**
 * Legacy when-ready helper: runs once when the event fires, but also invokes
 * the callback immediately when the signal is already ready.
 *
 * Prefer `subscribeAppEntryPostStartupReadyOnce` for edge callbacks and
 * `runAppEntryPostStartupOnce` for process-wide side effects.
 */
export function runAfterAppEntryPostStartupReady(
  callback: () => void,
  options: RunAfterAppEntryPostStartupReadyOptions = {},
) {
  if (appEntryPostStartupReadyStore.getState().ready) {
    traceAppEntryStartup('post_startup_ready_callback_now', {
      label: options.label,
    });
    callback();
    return () => undefined;
  }

  let disposed = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  traceAppEntryStartup('post_startup_ready_callback_wait', {
    label: options.label,
    fallbackMs: options.fallbackMs,
  });

  const unsubscribe = appEntryPostStartupReadyStore.subscribe(state => {
    if (disposed || !state.ready) {
      return;
    }

    disposed = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    unsubscribe();
    traceAppEntryStartup('post_startup_ready_callback_run', {
      label: options.label,
      source: 'app_entry_post_ready',
    });
    callback();
  });

  if (typeof options.fallbackMs === 'number') {
    timeoutId = setTimeout(() => {
      if (disposed) {
        return;
      }

      disposed = true;
      unsubscribe();
      traceAppEntryStartup('post_startup_ready_callback_run', {
        label: options.label,
        source: 'fallback',
      });
      callback();
    }, options.fallbackMs);
  }

  return () => {
    disposed = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    unsubscribe();
  };
}

/**
 * Runs a process-wide side effect at most once per process for a stable key.
 *
 * Safe across remounts and re-registration: whether the entry signal is
 * already ready or still pending, the callback is still guarded by `key`.
 */
export function runAppEntryPostStartupOnce(
  key: string,
  callback: () => void,
  options: RunAfterAppEntryPostStartupReadyOptions = {},
) {
  if (handledOnceKeys.has(key)) {
    traceAppEntryStartup('post_startup_once_skipped', { key });
    return () => undefined;
  }

  return runAfterAppEntryPostStartupReady(
    () => {
      if (handledOnceKeys.has(key)) {
        return;
      }
      handledOnceKeys.add(key);
      callback();
    },
    {
      ...options,
      label: options.label ?? `once:${key}`,
    },
  );
}

export function resetAppEntryPostStartupReady() {
  onceListeners.clear();
  handledOnceKeys.clear();
  appEntryPostStartupReadyStore.setState(state => {
    state.ready = false;
    state.readyAt = 0;
    state.surface = null;
    state.reason = '';
    state.generation += 1;
  });
}

/**
 * Schedules the neutral post-startup signal for an entry surface that does not
 * already own a Home startup-ready scheduler (Unlock and GetStarted).
 */
export function scheduleAppEntryPostStartupReady(
  surface: AppEntrySurface,
  reason = 'entry_surface_settled',
) {
  if (getAppEntryPostStartupReady()) {
    traceAppEntryStartup('post_startup_schedule_skipped', {
      surface,
      reason,
    });
    return () => undefined;
  }

  let disposed = false;
  let frameId: number | null = null;
  let secondFrameId: number | null = null;
  let criticalTimeoutId: ReturnType<typeof setTimeout> | null = null;
  let interactionHandle: ReturnType<
    typeof InteractionManager.runAfterInteractions
  > | null = null;
  let postTimeoutId: ReturnType<typeof setTimeout> | null = null;

  traceAppEntryStartup('post_startup_schedule', {
    surface,
    reason,
    criticalDelayMs: APP_ENTRY_CRITICAL_READY_DELAY_MS,
    postStartupDeferMs: APP_ENTRY_POST_STARTUP_DEFER_MS,
  });

  frameId = requestAnimationFrame(() => {
    secondFrameId = requestAnimationFrame(() => {
      criticalTimeoutId = setTimeout(() => {
        interactionHandle = InteractionManager.runAfterInteractions(() => {
          postTimeoutId = setTimeout(() => {
            if (disposed) {
              return;
            }
            emitAppEntryPostStartupReadyOnce(surface, reason);
          }, APP_ENTRY_POST_STARTUP_DEFER_MS);
        });
      }, APP_ENTRY_CRITICAL_READY_DELAY_MS);
    });
  });

  return () => {
    disposed = true;
    interactionHandle?.cancel?.();
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
    }
    if (secondFrameId !== null) {
      cancelAnimationFrame(secondFrameId);
    }
    if (criticalTimeoutId) {
      clearTimeout(criticalTimeoutId);
    }
    if (postTimeoutId) {
      clearTimeout(postTimeoutId);
    }
  };
}

export function useScheduleAppEntryPostStartupReady(
  surface: AppEntrySurface,
  reason = 'entry_surface_settled',
) {
  useEffect(() => {
    return scheduleAppEntryPostStartupReady(surface, reason);
  }, [reason, surface]);
}
