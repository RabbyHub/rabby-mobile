import { useCallback, useEffect, useRef } from 'react';
import { useMemoizedFn } from 'ahooks';
import {
  getSwapQuoteFetchId,
  subscribeSwapQuoteLifecycle,
  swapQuoteStore,
  type SwapQuoteLifecycleEvent,
} from '../../Swap/hooks/swapQuoteSession';

const BUILD_DELAY_MS = 500;

export function useSwapQuotePrebuild({
  buildKey,
  enabled,
  manual,
  isPaused,
  hasBuildForKey,
  onCycleStart,
  onSchedule,
  build,
}: {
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
      requestId !== getSwapQuoteFetchId()
    ) {
      return;
    }
    if (!manual && !swapQuoteStore.getState().quoteRequestFinished) {
      earlyBuildStarted.current = true;
    }
    build(key);
  });

  const schedule = useMemoizedFn(() => {
    if (!enabled || !buildKey || isPaused() || timer.current !== null) {
      return;
    }
    const { quoteRequestId, quoteRequestFinished } = swapQuoteStore.getState();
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

  const onLifecycle = useMemoizedFn((event: SwapQuoteLifecycleEvent) => {
    if (event.type === 'cycle-start') {
      cancel();
      earlyBuildStarted.current = false;
      onCycleStart();
    } else if (!manual && event.requestId === getSwapQuoteFetchId()) {
      schedule();
    }
  });
  useEffect(() => subscribeSwapQuoteLifecycle(onLifecycle), [onLifecycle]);
  useEffect(() => {
    if (!buildKey) {
      earlyBuildStarted.current = false;
    }
    schedule();
    return cancel;
  }, [buildKey, cancel, enabled, manual, schedule]);

  return cancel;
}
