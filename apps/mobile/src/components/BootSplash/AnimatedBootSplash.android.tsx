import BootSplash from '@rabby-wallet/react-native-bootsplash';
import React from 'react';

import { perfEvents } from '@/core/utils/perf';
import {
  isBootSplashExitRequested,
  markBootSplashExited,
  requestBootSplashExit,
} from '@/core/utils/bootSplashExit';

const SPLASH_EXIT_FALLBACK_MS = 8000;

export function AnimatedBootSplash() {
  React.useEffect(() => {
    let hideRequested = false;

    const hideNativeSplash = () => {
      if (hideRequested) {
        return;
      }

      hideRequested = true;
      BootSplash.hide({ fade: false })
        .then(markBootSplashExited)
        .catch(error => {
          console.error('AnimatedBootSplash::hideNativeSplash::error', error);
        });
    };

    const exitReadySub = perfEvents.subscribe(
      'BOOT_SPLASH_EXIT_READY',
      hideNativeSplash,
    );
    const exitFallback = setTimeout(
      requestBootSplashExit,
      SPLASH_EXIT_FALLBACK_MS,
    );

    if (isBootSplashExitRequested()) {
      hideNativeSplash();
    }

    return () => {
      exitReadySub.remove();
      clearTimeout(exitFallback);
    };
  }, []);

  return null;
}
