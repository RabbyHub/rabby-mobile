/** Hyperliquid returns at most this many ledger rows, oldest first. */
export const PERPS_FUNDING_LEDGER_PAGE_LIMIT = 2_000;
const PERPS_FUNDING_LEDGER_RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1_000;
const PERPS_FUNDING_LEDGER_MAX_ATTEMPTS = 24;

export type PerpsFundingLedgerResult<LedgerItem> = {
  items: readonly LedgerItem[];
  /** Ledger start time the items cover; `0` means the full history. */
  startTime: number;
};

/**
 * Loads the full ledger when it fits in one response. A full response holds
 * only the oldest rows, so narrow the start toward `now` until the newest
 * window fits; recent settlements must never fall outside the result.
 * `skipFullHistory` starts from the recent window for a ledger already known
 * to overflow, instead of downloading its oldest page again.
 */
export const fetchLatestPerpsFundingLedger = async <
  LedgerItem extends { time: number },
>({
  fetchPage,
  now,
  skipFullHistory = false,
}: {
  fetchPage: (startTime: number) => Promise<readonly LedgerItem[]>;
  now: number;
  skipFullHistory?: boolean;
}): Promise<PerpsFundingLedgerResult<LedgerItem>> => {
  let startTime = skipFullHistory
    ? now - PERPS_FUNDING_LEDGER_RECENT_WINDOW_MS
    : 0;
  let items: readonly LedgerItem[] = [];
  for (
    let attempt = 0;
    attempt < PERPS_FUNDING_LEDGER_MAX_ATTEMPTS;
    attempt += 1
  ) {
    items = await fetchPage(startTime);
    if (items.length < PERPS_FUNDING_LEDGER_PAGE_LIMIT) {
      break;
    }
    const nextStart =
      startTime === 0
        ? now - PERPS_FUNDING_LEDGER_RECENT_WINDOW_MS
        : startTime + Math.floor((now - startTime) / 2);
    if (nextStart <= startTime || nextStart >= now) {
      break;
    }
    startTime = nextStart;
  }
  return { items, startTime };
};

const PERPS_FUNDING_PENDING_LEDGER_MAX_REQUESTS = 3;

/**
 * Covers every pending start with the ledger rows that follow it. A full page
 * stops short of `now`: continue from its newest row while it holds a newer
 * pending start, otherwise jump to the next start beyond it. The rows that
 * follow the oldest start's own page are left to WS updates, so polling never
 * downloads an unbounded range.
 */
export const fetchPendingPerpsFundingLedger = async <
  LedgerItem extends { time: number },
>({
  fetchPage,
  startTimes,
}: {
  fetchPage: (startTime: number) => Promise<readonly LedgerItem[]>;
  startTimes: readonly number[];
}): Promise<PerpsFundingLedgerResult<LedgerItem>[]> => {
  const starts = [...new Set(startTimes)].sort((a, b) => a - b);
  const segments: PerpsFundingLedgerResult<LedgerItem>[] = [];
  let cursor: number | undefined = starts[0];
  while (
    cursor !== undefined &&
    segments.length < PERPS_FUNDING_PENDING_LEDGER_MAX_REQUESTS
  ) {
    const startTime: number = cursor;
    const items = await fetchPage(startTime);
    segments.push({ items, startTime });
    if (items.length < PERPS_FUNDING_LEDGER_PAGE_LIMIT) {
      break;
    }
    const newest = items.reduce((max, row) => Math.max(max, row.time), 0);
    cursor = starts.some(start => start > startTime && start <= newest)
      ? newest
      : starts.find(start => start > newest);
    if (cursor !== undefined && cursor <= startTime) {
      break;
    }
  }
  return segments;
};

export type PerpsFundingLedgerRequest = {
  /** Fetch rows following these pending starts; omit to load the latest ledger. */
  startTimes?: readonly number[];
};

export const createPerpsFundingLedgerQuery = <Scope, LedgerResult>({
  applyLedger,
  fetchLedger,
  getScope,
  getScopeKey,
  onError,
}: {
  applyLedger: (result: LedgerResult, scope: Scope) => void;
  fetchLedger: (
    scope: Scope,
    request: PerpsFundingLedgerRequest,
  ) => Promise<LedgerResult>;
  getScope: () => Scope | null;
  getScopeKey: (scope: Scope) => string;
  onError?: (error: unknown) => void;
}) => {
  const flights = new Map<string, Promise<boolean>>();

  return (request: PerpsFundingLedgerRequest = {}): Promise<boolean> => {
    const expectedScope = getScope();
    if (!expectedScope) {
      return Promise.resolve(false);
    }
    const requestKey = `${getScopeKey(expectedScope)}::${
      request.startTimes?.join(',') ?? 'latest'
    }`;
    const existingFlight = flights.get(requestKey);
    if (existingFlight) {
      return existingFlight;
    }

    const flight = (async () => {
      try {
        const result = await fetchLedger(expectedScope, request);
        const activeScope = getScope();
        if (
          !activeScope ||
          getScopeKey(activeScope) !== getScopeKey(expectedScope)
        ) {
          return false;
        }
        applyLedger(result, expectedScope);
        return true;
      } catch (error) {
        onError?.(error);
        return false;
      }
    })();
    flights.set(requestKey, flight);
    flight.finally(() => {
      if (flights.get(requestKey) === flight) {
        flights.delete(requestKey);
      }
    });
    return flight;
  };
};
