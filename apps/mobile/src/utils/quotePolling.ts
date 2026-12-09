export const shouldScheduleQuotePolling = ({
  enabled,
  paused,
}: {
  enabled: boolean;
  paused: boolean;
}) => enabled && !paused;

export const getQuotePollingResumeDelay = ({
  deadline,
  now = Date.now(),
}: {
  deadline?: number | null;
  now?: number;
}) => {
  if (!deadline) {
    return null;
  }

  return Math.max(deadline - now, 0);
};

// Same value as SWAP_QUOTE_MAX_AGE_MS in the Rabby extension.
export const SWAP_QUOTE_MAX_AGE_MS = 15 * 1000;
export const BRIDGE_QUOTE_MAX_AGE_MS = 30 * 1000;

// A quote with no known time counts as stale: refreshing once is cheaper than
// signing a quote of unknown age.
export const isQuoteStale = ({
  quotedAt,
  maxAge = SWAP_QUOTE_MAX_AGE_MS,
  now = Date.now(),
}: {
  quotedAt?: number | null;
  maxAge?: number;
  now?: number;
}) => !quotedAt || now - quotedAt > maxAge;

export type QuotePollingPauseReasonState = Record<string, true>;

export const updateQuotePollingPauseReason = ({
  state,
  reason,
  paused,
}: {
  state: QuotePollingPauseReasonState;
  reason: string;
  paused: boolean;
}): QuotePollingPauseReasonState => {
  const next = { ...state };

  if (paused) {
    next[reason] = true;
  } else {
    delete next[reason];
  }

  return next;
};

export const hasQuotePollingPauseReason = (
  state: QuotePollingPauseReasonState,
) => Object.keys(state).length > 0;
