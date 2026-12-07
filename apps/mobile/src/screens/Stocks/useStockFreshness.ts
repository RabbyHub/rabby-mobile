import { useEffect, useMemo, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

export const QUOTE_MAX_AGE = 15000;
export const CAP_MAX_AGE = 72 * 3600000;
export const DIRECTORY_MAX_AGE = 7 * 24 * 3600000;

// One deadline per resource, never one timer for each mounted market row.
export function useBeforeDeadline(deadline: number, active: boolean) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const delay = deadline - Date.now();
    if (!active || !(delay > 0) || !Number.isFinite(delay)) return;
    const timer = setTimeout(() => refresh(n => n + 1), delay + 1);
    return () => clearTimeout(timer);
  }, [deadline, active]);
  return Date.now() < deadline;
}

export function useStockNetwork(active: boolean) {
  const [network, setNetwork] = useState({ offline: false, since: -Infinity });
  useEffect(() => {
    if (!active) return;
    return NetInfo.addEventListener(state => {
      if (state.isConnected == null) return;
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
