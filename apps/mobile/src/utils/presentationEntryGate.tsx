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
 * Non-production only: the caller marks it started when the opening action
 * begins (the body is released immediately so the gate does not create an
 * artificial blank window), marks it opened when the surface reports that the
 * opening animation completed (kept as a diagnostic reference clock), and
 * marks it closed when it closes or dismisses.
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

  const [revealed, setRevealed] = useState(false);
  const [presentationStartedAt, setPresentationStartedAt] = useState<
    number | null
  >(null);
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const [presentationGeneration, setPresentationGeneration] = useState(0);
  const activePresentationRef = useRef(false);

  const markStarted = useCallback(() => {
    if (!supported || activePresentationRef.current) {
      return;
    }
    activePresentationRef.current = true;
    setRevealed(true);
    setPresentationStartedAt(performance.now());
    setOpenedAt(null);
    setPresentationGeneration(prev => prev + 1);
  }, [supported]);

  const markOpened = useCallback(() => {
    if (!supported) {
      return;
    }
    if (!activePresentationRef.current) {
      // Defensive fallback for a surface that reports opened without an
      // opening-start signal. Never leave the body frozen in that case.
      activePresentationRef.current = true;
      const now = performance.now();
      setRevealed(true);
      setPresentationStartedAt(now);
      setOpenedAt(now);
      setPresentationGeneration(prev => prev + 1);
      return;
    }
    setOpenedAt(prev => prev ?? performance.now());
  }, [supported]);

  const markClosed = useCallback(
    (markOptions?: { force?: boolean }) => {
      if (!supported) {
        return;
      }
      activePresentationRef.current = false;
      if (!freezeOnClose && !markOptions?.force) {
        // Retained surfaces stay mounted and warm; do not suspend the body.
        // The next markStarted starts a fresh diagnostic generation.
        return;
      }
      setRevealed(false);
      setPresentationStartedAt(null);
      setOpenedAt(null);
    },
    [freezeOnClose, supported],
  );

  useEffect(() => {
    if (!supported) {
      activePresentationRef.current = false;
      setRevealed(false);
      setPresentationStartedAt(null);
      setOpenedAt(null);
    }
  }, [supported]);

  return {
    supported,
    opened: revealed,
    revealed,
    openedAt,
    presentationStartedAt,
    presentationGeneration,
    frozen: supported && !revealed,
    freezeKey,
    markStarted,
    markOpened,
    markClosed,
  };
}

export type PresentationEntryGate = ReturnType<typeof usePresentationEntryGate>;

function PresentationMountedProbe({
  surface,
  name,
  freezeKey,
  presentationGeneration,
  startedAt,
  openedAt,
  children,
}: {
  surface: PresentationSurface;
  name?: string;
  freezeKey: string;
  presentationGeneration: number;
  startedAt: number | null;
  openedAt: number | null;
  children: ReactNode;
}) {
  const reportedRef = useRef(false);
  const firstPaintAtRef = useRef<number | null>(null);
  const generationRef = useRef(presentationGeneration);
  const startedAtRef = useRef(startedAt);
  const openedAtRef = useRef(openedAt);
  startedAtRef.current = startedAt;
  openedAtRef.current = openedAt;
  if (generationRef.current !== presentationGeneration) {
    generationRef.current = presentationGeneration;
    reportedRef.current = false;
    firstPaintAtRef.current = null;
  }

  const tryReport = useCallback(() => {
    if (!isNonProductionDiagnosticsEnabled || reportedRef.current) {
      return;
    }

    const firstPaintAt = firstPaintAtRef.current;
    const presentationStartedAt = startedAtRef.current;
    const presentationOpenedAt = openedAtRef.current;
    if (
      firstPaintAt == null ||
      presentationStartedAt == null ||
      presentationOpenedAt == null
    ) {
      return;
    }

    reportedRef.current = true;
    const contentMountMs = Math.max(0, firstPaintAt - presentationStartedAt);
    const entryMs = Math.max(0, presentationOpenedAt - presentationStartedAt);
    const postEntryMs = Math.max(0, firstPaintAt - presentationOpenedAt);
    const report = reportEntryFreezeTiming({
      surface,
      name: name || 'presentation',
      key: freezeKey,
      totalMs: Math.max(contentMountMs, entryMs),
      entryMs,
      loadMs: contentMountMs,
      postEntryMs,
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
  }, [freezeKey, name, surface]);

  useLayoutEffect(() => {
    logPresentationFreeze('[PresentationFreeze] mounted', {
      surface,
      name,
      freezeKey,
    });
  }, [freezeKey, name, presentationGeneration, surface]);

  useLayoutEffect(() => {
    if (!isNonProductionDiagnosticsEnabled || reportedRef.current) {
      return;
    }

    if (firstPaintAtRef.current != null) {
      tryReport();
      return;
    }

    const frame = requestAnimationFrame(() => {
      firstPaintAtRef.current = performance.now();
      tryReport();
    });

    return () => cancelAnimationFrame(frame);
  }, [freezeKey, presentationGeneration, startedAt, tryReport]);

  useLayoutEffect(() => {
    tryReport();
  }, [openedAt, presentationGeneration, tryReport]);

  return <>{children}</>;
}

/**
 * Holds the presentation body until the opening action starts, then releases
 * it so content mounting can overlap the opening animation. The surface's
 * completed-open signal (`BottomSheetModal` `onChange(index >= 0)` / RN Modal
 * `onShow`) is recorded separately as a diagnostic reference clock.
 * Production renders children unchanged.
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
        presentationGeneration={gate.presentationGeneration}
        startedAt={gate.presentationStartedAt}
        openedAt={gate.openedAt}>
        {children}
      </PresentationMountedProbe>
    </Freeze>
  );
}
