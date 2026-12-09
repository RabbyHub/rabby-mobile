import {
  BRIDGE_QUOTE_MAX_AGE_MS,
  getQuotePollingResumeDelay,
  hasQuotePollingPauseReason,
  isQuoteStale,
  shouldScheduleQuotePolling,
  SWAP_QUOTE_MAX_AGE_MS,
  updateQuotePollingPauseReason,
} from './quotePolling';

describe('quotePolling', () => {
  it('schedules polling only when enabled and not paused', () => {
    expect(shouldScheduleQuotePolling({ enabled: true, paused: false })).toBe(
      true,
    );
    expect(shouldScheduleQuotePolling({ enabled: true, paused: true })).toBe(
      false,
    );
    expect(shouldScheduleQuotePolling({ enabled: false, paused: false })).toBe(
      false,
    );
  });

  it('resumes polling at the existing deadline instead of immediately', () => {
    expect(
      getQuotePollingResumeDelay({
        deadline: 2000,
        now: 1250,
      }),
    ).toBe(750);

    expect(
      getQuotePollingResumeDelay({
        deadline: 2000,
        now: 2500,
      }),
    ).toBe(0);

    expect(
      getQuotePollingResumeDelay({
        deadline: null,
        now: 2500,
      }),
    ).toBeNull();
  });

  it('treats a quote as stale only after it exceeds 15s (Swap) or 30s (Bridge)', () => {
    expect(SWAP_QUOTE_MAX_AGE_MS).toBe(15000);
    expect(BRIDGE_QUOTE_MAX_AGE_MS).toBe(30000);
    expect(isQuoteStale({ quotedAt: 1000, now: 16000 })).toBe(false);
    expect(isQuoteStale({ quotedAt: 1000, now: 16001 })).toBe(true);
    expect(
      isQuoteStale({
        quotedAt: 1000,
        maxAge: BRIDGE_QUOTE_MAX_AGE_MS,
        now: 31000,
      }),
    ).toBe(false);
    expect(
      isQuoteStale({
        quotedAt: 1000,
        maxAge: BRIDGE_QUOTE_MAX_AGE_MS,
        now: 31001,
      }),
    ).toBe(true);
  });

  it('accepts a custom max age', () => {
    expect(isQuoteStale({ quotedAt: 1000, maxAge: 5000, now: 6000 })).toBe(
      false,
    );
    expect(isQuoteStale({ quotedAt: 1000, maxAge: 5000, now: 6001 })).toBe(
      true,
    );
  });

  it('treats a quote without a timestamp as stale', () => {
    expect(isQuoteStale({ now: 1000 })).toBe(true);
    expect(isQuoteStale({ quotedAt: null, now: 1000 })).toBe(true);
    expect(isQuoteStale({ quotedAt: 0, now: 1000 })).toBe(true);
  });

  it('keeps polling paused until all pause reasons are cleared', () => {
    let state = updateQuotePollingPauseReason({
      state: {},
      reason: 'slippage',
      paused: true,
    });

    state = updateQuotePollingPauseReason({
      state,
      reason: 'gas',
      paused: true,
    });

    expect(hasQuotePollingPauseReason(state)).toBe(true);

    state = updateQuotePollingPauseReason({
      state,
      reason: 'slippage',
      paused: false,
    });

    expect(hasQuotePollingPauseReason(state)).toBe(true);

    state = updateQuotePollingPauseReason({
      state,
      reason: 'gas',
      paused: false,
    });

    expect(hasQuotePollingPauseReason(state)).toBe(false);
  });
});
