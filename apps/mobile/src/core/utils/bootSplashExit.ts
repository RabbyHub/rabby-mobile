import { perfEvents } from './perf';

let bootSplashExited = false;
let bootSplashExitRequested = false;

function requestBootSplashExitOnce() {
  if (bootSplashExitRequested) {
    return;
  }

  bootSplashExitRequested = true;
  perfEvents.emit('BOOT_SPLASH_EXIT_READY');
}

export function hasBootSplashExited() {
  return bootSplashExited;
}

export function isBootSplashExitRequested() {
  return bootSplashExitRequested;
}

/**
 * Emit the unified boot-splash exit signal from any entry surface that can
 * own the first post-splash frame (Home, Unlock, GetStarted). The first
 * mounted entry wins; later calls are no-ops because the splash exits once.
 */
export function markBootSplashEntryReady() {
  requestBootSplashExitOnce();
}

/**
 * Safety fallback only: lets a broken entry still request the same exit.
 */
export function requestBootSplashExit() {
  requestBootSplashExitOnce();
}

export function markBootSplashExited() {
  if (bootSplashExited) {
    return;
  }

  bootSplashExited = true;
  perfEvents.emit('BOOT_SPLASH_EXITED');
}
