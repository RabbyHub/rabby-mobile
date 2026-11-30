import { useCallback, useEffect, useRef } from 'react';
import { useMemoizedFn } from 'ahooks';
import type { SwapQuoteSession } from '../../Swap/hooks/swapQuoteSession';

const BUILD_DELAY_MS = 500;

export function useSwapQuotePrebuild({
  session,
  buildKey,
  enabled,
  manual,
  isPaused,
  hasBuildForKey,
  onCycleStart,
  onSchedule,
  build,
}: {
  session: SwapQuoteSession;
  buildKey: string;
  enabled: boolean;
  manual: boolean;
  isPaused: () => boolean;
  hasBuildForKey: (key: string) => boolean;
  onCycleStart: () => void;
  onSchedule: () => void;
  build: (key: string) => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const earlyBuildStarted = useRef(false);
  const cancel = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const run = useMemoizedFn((key: string, requestId: number) => {
    timer.current = null;
    if (
      !enabled ||
      isPaused() ||
      hasBuildForKey(key) ||
      key !== buildKey ||
      !session.isCurrent(requestId)
    ) {
      return;
    }
    if (!manual && !session.store.getState().quoteRequestFinished) {
      earlyBuildStarted.current = true;
    }
    build(key);
  });

  const schedule = useMemoizedFn(() => {
    if (!enabled || !buildKey || isPaused() || timer.current !== null) {
      return;
    }
    const { quoteRequestId, quoteRequestFinished } = session.store.getState();
    // Build at most one early automatic quote. At the end, reuse it only
    // when the final winner has the same transaction inputs.
    if (
      hasBuildForKey(buildKey) ||
      (!manual && !quoteRequestFinished && earlyBuildStarted.current)
    ) {
      return;
    }
    onSchedule();
    timer.current = setTimeout(
      () => run(buildKey, quoteRequestId),
      BUILD_DELAY_MS,
    );
  });

  const resetCycle = useMemoizedFn(() => {
    cancel();
    earlyBuildStarted.current = false;
    onCycleStart();
  });
  const scheduleFinal = useMemoizedFn(() => {
    if (!manual) schedule();
  });
  useEffect(
    () =>
      session.store.subscribe((next, previous) => {
        if (next.quoteRequestId !== previous.quoteRequestId) {
          resetCycle();
        } else if (
          next.quoteRequestFinished &&
          !previous.quoteRequestFinished
        ) {
          scheduleFinal();
        }
      }),
    [session, resetCycle, scheduleFinal],
  );
  useEffect(() => {
    if (!buildKey) {
      earlyBuildStarted.current = false;
    }
    schedule();
    return cancel;
  }, [buildKey, cancel, enabled, manual, schedule]);

  return cancel;
}
