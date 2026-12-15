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
  } = {},
) {
  const entryFreezeEnabled = useEntryFreezeEnabled();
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

  const [opened, setOpened] = useState(false);

  const markOpened = useCallback(() => {
    if (!supported) {
      return;
    }
    setOpened(true);
  }, [supported]);

  const markClosed = useCallback(() => {
    setOpened(false);
  }, []);

  useEffect(() => {
    if (!supported) {
      setOpened(false);
    }
  }, [supported]);

  return {
    supported,
    opened,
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
  children,
}: {
  surface: PresentationSurface;
  name?: string;
  freezeKey: string;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    logPresentationFreeze('[PresentationFreeze] mounted', {
      surface,
      name,
      freezeKey,
    });
  }, [surface, name, freezeKey]);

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
        freezeKey={gate.freezeKey}>
        {children}
      </PresentationMountedProbe>
    </Freeze>
  );
}
