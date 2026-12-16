import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { Freeze } from '@/components/Freeze';
import { isNonProductionDiagnosticsEnabled } from '@/core/utils/diagnosticEnv';
import { useEntryFreezeEnabled } from '@/store/entryFreeze';
import { reportEntryFreezeTiming } from '@/utils/entryFreezeDiagnostics';

export type PresentationSurface = 'bottom-sheet' | 'modal';

type PresentationLogger = typeof import('@/utils/logger')['logger'];
let cachedPresentationLogger: PresentationLogger | null = null;

/**
 * Load the logger lazily: tests that partially mock `@/core/utils/reexports`
 * (and never unfreeze a surface) must not pull the logger's storage graph.
 */
function logPresentationFreeze(
  message: string,
  payload: Record<string, unknown>,
) {
  if (!isNonProductionDiagnosticsEnabled) {
    return;
  }

  try {
    if (!cachedPresentationLogger) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      cachedPresentationLogger = require('@/utils/logger').logger;
    }
    cachedPresentationLogger?.info(message, payload);
  } catch {
    // Diagnostics must never affect presentation behaviour.
  }
}

let presentationGateSeq = 0;

/**
 * Per-presentation entry gate. Unlike screens, the component that owns the
 * presentation surface (BottomSheetModal / RN Modal) also receives the
 * "opened" signal from the modal itself, so the state stays local instead of
 * going through a route-keyed store.
 *
 * Non-production only: the caller marks it opened when the surface reports
 * that it has actually finished opening, and marks it closed when it closes
 * or dismisses.
 */
export function usePresentationEntryGate(
  options: {
    enabled?: boolean;
    name?: string;
    /**
     * Retained surfaces (`enableDismissOnClose=false`) keep their children
     * mounted after close. Re-arming the gate on close would suspend that
     * already-mounted subtree and leave its hidden effects reacting with stale
     * props, so only the first open is gated. A real dismiss still re-arms it
     * for the next fresh mount.
     */
    freezeOnClose?: boolean;
  } = {},
) {
  const entryFreezeEnabled = useEntryFreezeEnabled();
  const freezeOnClose = options.freezeOnClose !== false;
  const supported =
    isNonProductionDiagnosticsEnabled &&
    entryFreezeEnabled &&
    options.enabled !== false;

  const instanceKeyRef = useRef<string | null>(null);
  if (!instanceKeyRef.current) {
    instanceKeyRef.current = `presentation-${++presentationGateSeq}`;
  }
  const freezeKey = options.name
    ? `${options.name}:${instanceKeyRef.current}`
    : instanceKeyRef.current;

  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const opened = openedAt != null;

  const markOpened = useCallback(() => {
    if (!supported) {
      return;
    }
    setOpenedAt(prev => prev ?? performance.now());
  }, [supported]);

  const markClosed = useCallback(
    (markOptions?: { force?: boolean }) => {
      if (!freezeOnClose && !markOptions?.force) {
        return;
      }
      setOpenedAt(null);
    },
    [freezeOnClose],
  );

  useEffect(() => {
    if (!supported) {
      setOpenedAt(null);
    }
  }, [supported]);

  return {
    supported,
    opened,
    openedAt,
    frozen: supported && !opened,
    freezeKey,
    markOpened,
    markClosed,
  };
}

export type PresentationEntryGate = ReturnType<typeof usePresentationEntryGate>;

function PresentationMountedProbe({
  surface,
  name,
  freezeKey,
  startedAt,
  openedAt,
  children,
}: {
  surface: PresentationSurface;
  name?: string;
  freezeKey: string;
  startedAt: number;
  openedAt: number | null;
  children: ReactNode;
}) {
  const reportedRef = useRef(false);

  useLayoutEffect(() => {
    logPresentationFreeze('[PresentationFreeze] mounted', {
      surface,
      name,
      freezeKey,
    });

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
        surface,
        name: name || 'presentation',
        key: freezeKey,
        totalMs: firstPaintAt - startedAt,
        entryMs: openedAt == null ? 0 : Math.max(0, openedAt - startedAt),
        postEntryMs: openedAt == null ? 0 : firstPaintAt - openedAt,
      });

      if (report) {
        logPresentationFreeze('[PresentationFreeze] slow', {
          surface,
          name,
          freezeKey,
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
  }, [freezeKey, name, openedAt, startedAt, surface]);

  return <>{children}</>;
}

/**
 * Holds the presentation body until the owning surface reports that it has
 * actually opened (BottomSheetModal `onChange(index >= 0)` / RN Modal
 * `onShow`). Production renders children unchanged.
 */
export function PresentationEntryFreeze({
  gate,
  surface,
  name,
  children,
}: {
  gate: PresentationEntryGate;
  surface: PresentationSurface;
  name?: string;
  children: ReactNode;
}) {
  const [startedAt] = useState(() => performance.now());
  const wasFrozenRef = useRef(gate.frozen);

  useEffect(() => {
    if (wasFrozenRef.current && !gate.frozen) {
      logPresentationFreeze('[PresentationFreeze] reveal', {
        surface,
        name,
        freezeKey: gate.freezeKey,
      });
    }
    wasFrozenRef.current = gate.frozen;
  }, [gate.frozen, gate.freezeKey, name, surface]);

  if (!gate.supported) {
    return <>{children}</>;
  }

  return (
    <Freeze
      frozen={gate.frozen}
      freezeKey={gate.freezeKey}
      reason={`${surface}-entry`}>
      <PresentationMountedProbe
        surface={surface}
        name={name}
        freezeKey={gate.freezeKey}
        startedAt={startedAt}
        openedAt={gate.openedAt}>
        {children}
      </PresentationMountedProbe>
    </Freeze>
  );
}
