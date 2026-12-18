import { useIsFocused } from '@react-navigation/native';
import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

import { Freeze } from '@/components/Freeze';
import { RootNames } from '@/constant/layout';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { useEntryFreezeEnabled } from '@/store/entryFreeze';
import {
  useRouteEntered,
  useRouteEnteredAt,
  useRouteTransitionStartedAt,
  useScreenEntryStore,
} from '@/store/screenEntry';
import { reportEntryFreezeTiming } from '@/utils/entryFreezeDiagnostics';
import { logger } from '@/utils/logger';

const DEFAULT_FALLBACK_MS = 700;

type EntryFreezeRouteName = (typeof RootNames)[keyof typeof RootNames];

/**
 * Routes whose page body waits for the route-entry signal in non-production.
 * This is the one list to edit when a screen is opted in or out; every
 * navigator's `entryFreezeScreenLayout` reads it by route name.
 *
 * Covers the Home entry surfaces: Send / Swap / Bridge / Perps, the Home
 * feature cards, the Home list rows (TokenDetail, NftDetail, AddressDetail)
 * and the Home header/history entries.
 */
export const ENTRY_FREEZE_ROUTE_NAMES: ReadonlySet<EntryFreezeRouteName> =
  new Set<EntryFreezeRouteName>([
    // Transaction flow (first prototype set)
    RootNames.Send,
    RootNames.MultiSend,
    RootNames.SwapBridge,
    RootNames.MultiSwapBridge,
    RootNames.Perps,
    // Home feature cards, header and list rows
    RootNames.TokenDetail,
    RootNames.NftDetail,
    RootNames.History,
    RootNames.MultiAddressHistory,
    RootNames.AddressDetail,
    RootNames.MemeCoin,
    RootNames.Lending,
    RootNames.Stocks,
    RootNames.Watchlist,
    RootNames.Approvals,
    RootNames.ApprovalAddressList,
    RootNames.GasAccount,
    RootNames.ConvertDust,
    RootNames.GnosisTransactionQueue,
    RootNames.Points,
  ]);

export function isEntryFreezeRoute(routeName: string) {
  return ENTRY_FREEZE_ROUTE_NAMES.has(routeName as EntryFreezeRouteName);
}

function EntryMountedProbe({
  screenName,
  routeKey,
  startedAt,
  entryStartedAt,
  enteredAt,
  children,
}: {
  screenName: string;
  routeKey: string;
  startedAt: number;
  entryStartedAt: number;
  enteredAt?: number;
  children: ReactNode;
}) {
  const reportedRef = useRef(false);

  useLayoutEffect(() => {
    if (isNonProductionDiagnosticsEnabled) {
      logger.info('[EntryFreeze] mounted', { screenName, routeKey });
    }

    if (!isNonProductionDiagnosticsEnabled || reportedRef.current) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      if (reportedRef.current) {
        return;
      }
      reportedRef.current = true;

      const firstPaintAt = performance.now();
      const report = reportEntryFreezeTiming({
        surface: 'screen',
        name: screenName,
        key: routeKey,
        totalMs: firstPaintAt - startedAt,
        entryMs:
          enteredAt == null ? 0 : Math.max(0, enteredAt - entryStartedAt),
        postEntryMs: enteredAt == null ? 0 : firstPaintAt - enteredAt,
      });

      if (report) {
        logger.info('[EntryFreeze] slow', {
          screenName,
          routeKey,
          totalMs: report.totalMs,
          entryMs: report.entryMs,
          loadMs: report.loadMs,
          postEntryMs: report.postEntryMs,
          loadExceeded: report.loadExceeded,
          postEntryExceeded: report.postEntryExceeded,
        });
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [enteredAt, entryStartedAt, routeKey, screenName, startedAt]);

  return <>{children}</>;
}

function GatedRouteBody({
  routeKey,
  screenName,
  fallbackMs,
  fallback,
  children,
}: {
  routeKey: string;
  screenName: string;
  fallbackMs: number;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const isFocused = useIsFocused();
  const entered = useRouteEntered(routeKey);
  const enteredAt = useRouteEnteredAt(routeKey);
  const transitionStartedAt = useRouteTransitionStartedAt(routeKey);
  const [startedAt] = useState(() => performance.now());
  const [revealed, setRevealed] = useState(false);
  const entryStartedAt = transitionStartedAt ?? startedAt;

  useEffect(() => {
    if (entered && !revealed) {
      if (isNonProductionDiagnosticsEnabled) {
        logger.info('[EntryFreeze] reveal', { screenName, routeKey });
      }
      setRevealed(true);
    }
  }, [entered, revealed, routeKey, screenName]);

  useEffect(() => {
    if (isNonProductionDiagnosticsEnabled) {
      logger.info('[EntryFreeze] frozen', { screenName, routeKey });
    }

    return () => {
      useScreenEntryStore.getState().markExited(routeKey);
    };
  }, [routeKey, screenName]);

  useEffect(() => {
    if (!isFocused || entered || revealed) {
      return;
    }

    const timer = setTimeout(() => {
      useScreenEntryStore.getState().markEntered(routeKey, 'fallback');
    }, fallbackMs);

    return () => clearTimeout(timer);
  }, [isFocused, entered, revealed, routeKey, fallbackMs]);

  return (
    <Freeze
      frozen={!revealed}
      freezeKey={routeKey}
      reason="route-entry"
      fallback={fallback}>
      <EntryMountedProbe
        screenName={screenName}
        routeKey={routeKey}
        startedAt={startedAt}
        entryStartedAt={entryStartedAt}
        enteredAt={enteredAt}>
        {children}
      </EntryMountedProbe>
    </Freeze>
  );
}

function EntryFreezeGate({
  routeKey,
  screenName,
  fallbackMs,
  fallback,
  children,
}: {
  routeKey: string;
  screenName: string;
  fallbackMs: number;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const enabled = useEntryFreezeEnabled();

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <GatedRouteBody
      routeKey={routeKey}
      screenName={screenName}
      fallbackMs={fallbackMs}
      fallback={fallback}>
      {children}
    </GatedRouteBody>
  );
}

const ENTRY_FREEZE_LOADING_FALLBACK_ROUTES = new Set<string>([
  RootNames.SwapBridge,
  RootNames.MultiSwapBridge,
]);

/**
 * Default loading fallback for the Swap/Bridge entry: replaces the blank
 * `null` fallback with a skeleton while the native transition settles.
 * Loaded lazily because Entry Freeze runs only in non-production builds and
 * must not add to the root navigator's startup module graph.
 */
function getEntryFreezeFallback(routeName: string): ReactNode {
  if (!ENTRY_FREEZE_LOADING_FALLBACK_ROUTES.has(routeName)) {
    return undefined;
  }
  const { DefaultLoading } = require('@/components2024/DefaultLoading');
  return <DefaultLoading />;
}

type EntryFreezeScreenLayoutArgs = {
  route: { name: string; key: string };
  children: ReactElement;
};

type EntryFreezeRouteParams = {
  route: { name: string; key: string };
};

type EntryFreezeTransitionEndEvent = {
  data?: { closing?: boolean };
};

/**
 * Reads the route-keyed entry signal written by the navigator on
 * `transitionEnd` and releases the frozen page body once the native screen
 * has appeared.
 */
export function markEntryFreezeTransition(
  route: { name: string; key: string },
  closing?: boolean,
) {
  if (!isNonProductionDiagnosticsEnabled || !isEntryFreezeRoute(route.name)) {
    return;
  }

  if (closing) {
    useScreenEntryStore.getState().markExited(route.key);
  } else {
    useScreenEntryStore.getState().markEntered(route.key, 'transitionEnd');
  }
}

/**
 * Records when the destination screen starts its native transition. This is
 * the start of the visible white-screen clock; route mount can happen earlier
 * while the outgoing screen is still on screen.
 */
export function markEntryFreezeTransitionStart(
  route: { name: string; key: string },
  closing?: boolean,
) {
  if (
    !isNonProductionDiagnosticsEnabled ||
    !isEntryFreezeRoute(route.name) ||
    closing
  ) {
    return;
  }

  useScreenEntryStore.getState().markTransitionStarted(route.key);
}

/**
 * Shared navigator `screenListeners` factory. In production it resolves to
 * undefined so no entry listener is registered at all.
 */
export const entryFreezeScreenListeners = isNonProductionDiagnosticsEnabled
  ? ({ route }: EntryFreezeRouteParams) => ({
      transitionStart: (event: EntryFreezeTransitionEndEvent) => {
        markEntryFreezeTransitionStart(route, event.data?.closing);
      },
      transitionEnd: (event: EntryFreezeTransitionEndEvent) => {
        markEntryFreezeTransition(route, event.data?.closing);
      },
    })
  : undefined;

/**
 * Shared navigator `screenLayout` wrapper: only routes listed in
 * `ENTRY_FREEZE_ROUTE_NAMES` are gated; all other screens render through
 * unchanged. Production gets undefined, keeping the navigator identical.
 */
export const entryFreezeScreenLayout = isNonProductionDiagnosticsEnabled
  ? ({ route, children }: EntryFreezeScreenLayoutArgs): ReactElement => {
      if (!isEntryFreezeRoute(route.name)) {
        return children;
      }

      return (
        <EntryFreezeGate
          routeKey={route.key}
          screenName={route.name}
          fallbackMs={DEFAULT_FALLBACK_MS}
          fallback={getEntryFreezeFallback(route.name)}>
          {children}
        </EntryFreezeGate>
      );
    }
  : undefined;
