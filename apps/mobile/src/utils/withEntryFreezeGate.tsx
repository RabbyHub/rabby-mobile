import { useIsFocused, useRoute } from '@react-navigation/native';
import React, {
  useEffect,
  useLayoutEffect,
  useState,
  type ComponentType,
} from 'react';

import { Freeze } from '@/components/Freeze';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { useEntryFreezeEnabled } from '@/store/entryFreeze';
import { useRouteEntered, useScreenEntryStore } from '@/store/screenEntry';
import { logger } from '@/utils/logger';

type EntryFreezeGateOptions = {
  /**
   * Bounded fallback for routes whose native `transitionEnd` does not fire
   * (for example an initial route or a route pushed with `animation: none`).
   * The primary signal is the navigator-level `transitionEnd` listener.
   */
  fallbackMs?: number;
};

const DEFAULT_FALLBACK_MS = 700;
const entryFreezeSupported = isNonProductionDiagnosticsEnabled;

function EntryMountedProbe({
  screenName,
  routeKey,
  children,
}: {
  screenName: string;
  routeKey: string;
  children: React.ReactNode;
}) {
  useLayoutEffect(() => {
    if (entryFreezeSupported) {
      logger.info('[EntryFreeze] mounted', { screenName, routeKey });
    }
  }, [routeKey, screenName]);

  return children;
}

function GatedScreen<Props extends object>({
  Screen,
  props,
  fallbackMs,
  screenName,
}: {
  Screen: ComponentType<Props>;
  props: Props;
  fallbackMs: number;
  screenName: string;
}) {
  const route = useRoute();
  const isFocused = useIsFocused();
  const entered = useRouteEntered(route.key);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (entered && !revealed) {
      if (entryFreezeSupported) {
        logger.info('[EntryFreeze] reveal', {
          screenName,
          routeKey: route.key,
        });
      }
      setRevealed(true);
    }
  }, [entered, revealed, route.key, screenName]);

  useEffect(() => {
    if (entryFreezeSupported) {
      logger.info('[EntryFreeze] frozen', {
        screenName,
        routeKey: route.key,
      });
    }

    return () => {
      useScreenEntryStore.getState().markExited(route.key);
    };
  }, [route.key, screenName]);

  useEffect(() => {
    if (!isFocused || entered || revealed) {
      return;
    }

    const timer = setTimeout(() => {
      useScreenEntryStore.getState().markEntered(route.key, 'fallback');
    }, fallbackMs);

    return () => clearTimeout(timer);
  }, [isFocused, entered, revealed, route.key, fallbackMs]);

  return (
    <Freeze frozen={!revealed} freezeKey={route.key} reason="route-entry">
      <EntryMountedProbe screenName={screenName} routeKey={route.key}>
        <Screen {...props} />
      </EntryMountedProbe>
    </Freeze>
  );
}

/**
 * Mount the native Screen/header shell immediately, but keep the screen's
 * React body suspended until the route has been entered.
 *
 * The entered signal is written by the navigator (`transitionEnd`) into a
 * route-keyed zustand field; this component only subscribes to its own key.
 * Production returns the original screen unchanged; non-production defaults
 * to enabled and exposes a persisted, app-version-scoped manual override.
 */
export function withEntryFreezeGate<Props extends object>(
  Screen: ComponentType<Props>,
  options: EntryFreezeGateOptions = {},
) {
  if (!entryFreezeSupported) {
    return Screen;
  }

  const fallbackMs = options.fallbackMs ?? DEFAULT_FALLBACK_MS;
  const screenName =
    Screen.displayName || Screen.name || 'EntryFreezeGateScreen';

  function EntryFreezeGate(props: Props) {
    const enabled = useEntryFreezeEnabled();

    if (!enabled) {
      return <Screen {...props} />;
    }

    return (
      <GatedScreen
        Screen={Screen}
        props={props}
        fallbackMs={fallbackMs}
        screenName={screenName}
      />
    );
  }

  EntryFreezeGate.displayName = `withEntryFreezeGate(${screenName})`;

  return EntryFreezeGate;
}
