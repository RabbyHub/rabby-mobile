import { useEffect, useMemo, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import type { MarketState, Session } from './types';

export const QUOTE_MAX_AGE = 15000;
export const CAP_MAX_AGE = 72 * 3600000;
export const DIRECTORY_MAX_AGE = 7 * 24 * 3600000;
// A returning screen keeps its last data while the first refresh (10s timeout)
// is in flight; a live session never reuses data older than RESUME_MAX_AGE.
export const RESUME_GRACE = 12000;
export const RESUME_MAX_AGE = 5 * 60000;

// One deadline per resource, never one timer for each mounted market row.
export function useBeforeDeadline(deadline: number, active: boolean) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const delay = deadline - Date.now();
    if (!active || !(delay > 0) || !Number.isFinite(delay)) {
      return;
    }
    const timer = setTimeout(() => refresh(n => n + 1), delay + 1);
    return () => clearTimeout(timer);
  }, [deadline, active]);
  return Date.now() < deadline;
}

export function useStockNetwork(active: boolean) {
  const [network, setNetwork] = useState({ offline: false, since: -Infinity });
  useEffect(() => {
    if (!active) {
      return;
    }
    return NetInfo.addEventListener(state => {
      if (state.isConnected == null) {
        return;
      }
      const offline = !state.isConnected;
      setNetwork(prev =>
        prev.offline === offline ? prev : { offline, since: performance.now() },
      );
    });
  }, [active]);
  return network;
}

export function useFreshStockResponse(
  time: number | undefined,
  received: number | undefined,
  active: boolean,
  since: number,
) {
  const deadline = useMemo(
    () =>
      Math.min(
        (time ?? 0) * 1000 + QUOTE_MAX_AGE,
        Date.now() +
          (received ?? -Infinity) -
          performance.now() +
          QUOTE_MAX_AGE,
      ),
    [time, received],
  );
  const fresh = useBeforeDeadline(deadline, active);
  return active && fresh && received != null && received >= since;
}

// True from the moment an inactive screen becomes active again until the grace
// deadline. A first mount is not a resume.
export function useResumeGrace(active: boolean) {
  const [resume, setResume] = useState({ active, at: -Infinity });
  let at = resume.at;
  if (resume.active !== active) {
    at = active ? Date.now() : -Infinity;
    setResume({ active, at });
  }
  return useBeforeDeadline(at + RESUME_GRACE, active);
}

// A blurred screen can still be visible, e.g. under an interactive back swipe.
// It keeps presenting its last active frame instead of an offline one; work
// stays paused and the resume grace revalidates the data once focused.
export function useRetainedWhileInactive<T>(value: T, active: boolean): T {
  const last = useRef(value);
  useEffect(() => {
    if (active) {
      last.current = value;
    }
  });
  return active ? value : last.current;
}

// Data retained across a pause is shown only while it still belongs to the
// current market session; the caller replaces it when the refresh arrives.
export function reusableAfterResume(
  data: { session: Session; server_time: number } | undefined,
  market: MarketState | undefined,
) {
  return (
    !!data &&
    !!market &&
    data.session === market.session &&
    data.server_time >= market.session_start_at &&
    (market.session === 'closed' ||
      Date.now() - data.server_time * 1000 <= RESUME_MAX_AGE)
  );
}
