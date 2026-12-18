import { perfEvents } from '@/core/utils/perf';
import {
  isBootSplashExitRequested,
  markBootSplashExited,
  requestBootSplashExit,
} from '@/core/utils/bootSplashExit';
import React from 'react';
import {
  Animated,
  type ImageRequireSource,
  Platform,
  StyleSheet,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import BootSplash, {
  type Manifest,
  useHideAnimation,
} from '@rabby-wallet/react-native-bootsplash';
import { releaseAppAppearanceHandoff } from '@/core/utils/appAppearanceHandoff';

const LIGHT_RABBIT = require('@/assets/images/bootsplash/rabbit-light.gif');
const DARK_RABBIT = require('@/assets/images/bootsplash/rabbit-dark.gif');

const NATIVE_HANDOFF_FALLBACK_MS = 2000;
const SPLASH_EXIT_FALLBACK_MS = 8000;
const RABBIT_ANIMATION_CYCLE_MS = 480;
const SPLASH_FADE_MS = 180;

const logoLayout = Platform.select({
  ios: { width: 119, height: 128, translateY: -33.5 },
  default: { width: 125, height: 134, translateY: -48 },
});

const manifest: Manifest = {
  background: '#FFFFFF',
  darkBackground: '#131416',
  logo: {
    width: logoLayout.width,
    height: logoLayout.height,
  },
};

function AnimatedBootSplashImpl() {
  const opacity = React.useRef(new Animated.Value(1)).current;
  const [visible, setVisible] = React.useState(true);
  const nativeHandoffAtRef = React.useRef<number | null>(null);
  const exitRequestedRef = React.useRef(isBootSplashExitRequested());
  const exitTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitScheduledRef = React.useRef(false);
  const fadeStartedRef = React.useRef(false);
  const exitReportedRef = React.useRef(false);

  const startExitIfReady = React.useCallback(() => {
    const nativeHandoffAt = nativeHandoffAtRef.current;
    if (
      nativeHandoffAt === null ||
      !exitRequestedRef.current ||
      exitScheduledRef.current ||
      fadeStartedRef.current
    ) {
      return;
    }

    const remainingCycleMs = Math.max(
      0,
      RABBIT_ANIMATION_CYCLE_MS - (Date.now() - nativeHandoffAt),
    );

    exitScheduledRef.current = true;
    exitTimerRef.current = setTimeout(() => {
      requestAnimationFrame(() => {
        // Keep the launch artwork on the captured system appearance, then prepare
        // the app appearance underneath it one frame before the splash fades.
        releaseAppAppearanceHandoff();
        requestAnimationFrame(() => {
          fadeStartedRef.current = true;
          Animated.timing(opacity, {
            toValue: 0,
            duration: SPLASH_FADE_MS,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) {
              setVisible(false);
            }
          });
        });
      });
    }, remainingCycleMs);
  }, [opacity]);

  const markNativeHandoffComplete = React.useCallback(() => {
    if (nativeHandoffAtRef.current === null) {
      nativeHandoffAtRef.current = Date.now();
    }
    startExitIfReady();
  }, [startExitIfReady]);

  const { container, logo } = useHideAnimation({
    manifest,
    logo: LIGHT_RABBIT,
    darkLogo: DARK_RABBIT,
    statusBarTranslucent: true,
    navigationBarTranslucent: true,
    animate: markNativeHandoffComplete,
  });

  React.useEffect(() => {
    const requestExit = () => {
      exitRequestedRef.current = true;
      startExitIfReady();
    };
    const exitReadySub = perfEvents.subscribe(
      'BOOT_SPLASH_EXIT_READY',
      requestExit,
    );
    const exitFallback = setTimeout(
      requestBootSplashExit,
      SPLASH_EXIT_FALLBACK_MS,
    );
    const handoffFallback = setTimeout(() => {
      BootSplash.hide({ fade: false })
        .catch(error => {
          console.error('AnimatedBootSplash::hideFallback::error', error);
        })
        .finally(markNativeHandoffComplete);
    }, NATIVE_HANDOFF_FALLBACK_MS);

    if (isBootSplashExitRequested()) {
      requestExit();
    }

    return () => {
      exitReadySub.remove();
      clearTimeout(exitFallback);
      clearTimeout(handoffFallback);
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
      }
      opacity.stopAnimation();
    };
  }, [markNativeHandoffComplete, opacity, startExitIfReady]);

  React.useEffect(() => {
    if (visible || !fadeStartedRef.current || exitReportedRef.current) {
      return;
    }

    exitReportedRef.current = true;
    markBootSplashExited();
  }, [visible]);

  if (!visible) {
    return null;
  }

  return (
    <Animated.View
      {...container}
      pointerEvents="none"
      style={[container.style, styles.container, { opacity }]}>
      <FastImage
        source={logo.source as ImageRequireSource}
        resizeMode={FastImage.resizeMode.contain}
        style={styles.logo}
        onLoadEnd={logo.onLoadEnd}
      />
    </Animated.View>
  );
}

export function AnimatedBootSplash() {
  return <AnimatedBootSplashImpl />;
}

const styles = StyleSheet.create({
  container: {
    zIndex: 10000,
  },
  logo: {
    width: logoLayout.width,
    height: logoLayout.height,
    transform: [{ translateY: logoLayout.translateY }],
  },
});
