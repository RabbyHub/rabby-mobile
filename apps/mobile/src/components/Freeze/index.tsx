import React, { Suspense, useEffect, useRef, type ReactNode } from 'react';

/**
 * A never-resolving thenable is the actual render gate: while the screen is
 * frozen React suspends at the nearest boundary and renders the fallback
 * instead of mounting the children.
 */
const infiniteThenable = { then() {} };

export type FreezePhase = 'mount' | 'freeze' | 'unfreeze' | 'unmount';

export type FreezeEvent = {
  key: string;
  frozen: boolean;
  phase: FreezePhase;
  reason?: string;
};

export type FreezeHook = (event: FreezeEvent) => void;

const freezeHooks = new Set<FreezeHook>();

/**
 * AOP entry point. Hooks run for every Freeze instance and must stay
 * side-effect free with respect to page behaviour.
 */
export function registerFreezeHook(hook: FreezeHook) {
  freezeHooks.add(hook);

  return () => {
    freezeHooks.delete(hook);
  };
}

function emitFreezeEvent(event: FreezeEvent) {
  freezeHooks.forEach(hook => {
    try {
      hook(event);
    } catch {
      // Diagnostics/AOP must never affect the page.
    }
  });
}

function FreezeSuspender({
  frozen,
  children,
}: {
  frozen: boolean;
  children: ReactNode;
}) {
  if (frozen) {
    throw infiniteThenable;
  }

  return <>{children}</>;
}

type FreezeProps = {
  frozen: boolean;
  children: ReactNode;
  fallback?: ReactNode;
  freezeKey?: string;
  reason?: string;
  onFreeze?: (event: FreezeEvent) => void;
  onUnfreeze?: (event: FreezeEvent) => void;
};

/**
 * Local, AOP-friendly replacement for `react-freeze`.
 *
 * Semantics are intentionally identical: frozen children are never committed,
 * and unfreezing is the first render of the subtree. The local component adds
 * stable event phases and a global hook registry so later iterations can add
 * logging, metrics, policy or per-screen behaviour without touching the gate.
 */
export function Freeze({
  frozen,
  children,
  fallback = null,
  freezeKey = 'anonymous',
  reason,
  onFreeze,
  onUnfreeze,
}: FreezeProps) {
  const previousFrozen = useRef<boolean | null>(null);
  const latestRef = useRef({ frozen, reason });
  latestRef.current = { frozen, reason };

  useEffect(() => {
    if (previousFrozen.current === frozen) {
      return;
    }

    const phase: FreezePhase =
      previousFrozen.current === null
        ? 'mount'
        : frozen
        ? 'freeze'
        : 'unfreeze';

    previousFrozen.current = frozen;
    const event: FreezeEvent = { key: freezeKey, frozen, phase, reason };

    emitFreezeEvent(event);

    if (frozen) {
      onFreeze?.(event);
    } else {
      onUnfreeze?.(event);
    }
  }, [frozen, freezeKey, reason, onFreeze, onUnfreeze]);

  useEffect(() => {
    return () => {
      const latest = latestRef.current;
      emitFreezeEvent({
        key: freezeKey,
        frozen: latest.frozen,
        phase: 'unmount',
        reason: latest.reason,
      });
    };
  }, [freezeKey]);

  return (
    <Suspense fallback={fallback}>
      <FreezeSuspender frozen={frozen}>{children}</FreezeSuspender>
    </Suspense>
  );
}
