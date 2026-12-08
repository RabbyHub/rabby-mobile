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

export const isQuoteStale = ({
  quotedAt,
  maxAge,
  now = Date.now(),
}: {
  quotedAt?: number | null;
  maxAge: number;
  now?: number;
}) => {
  if (!quotedAt) {
    return false;
  }

  return now - quotedAt > maxAge;
};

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
