import { useEffect } from 'react';

import { markBootSplashEntryReady } from '@/core/utils/bootSplashExit';

/**
 * Entry surfaces that can own the first post-splash frame call this after they
 * mount. The first mounted entry emits the unified splash-exit signal; later
 * mounts are no-ops.
 */
export function useBootSplashEntryReadyOnMount() {
  useEffect(() => {
    markBootSplashEntryReady();
  }, []);
}
