import {
  ENTRY_FREEZE_POST_ENTRY_WARN_MS,
  ENTRY_FREEZE_TOTAL_WARN_MS,
  getEntryFreezeSlowReport,
  reportEntryFreezeTiming,
  resetEntryFreezeSlowReportForTests,
  subscribeEntryFreezeSlowReport,
} from './entryFreezeDiagnostics';

const baseTiming = {
  surface: 'screen' as const,
  name: 'TokenDetail',
  key: 'token-1',
};

describe('entryFreezeDiagnostics', () => {
  beforeEach(() => {
    resetEntryFreezeSlowReportForTests();
  });

  it('does not report when both clocks are below their budgets', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeEntryFreezeSlowReport(listener);

    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS - 1,
      entryMs: 120,
      postEntryMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS - 1,
    });

    expect(report).toBeNull();
    expect(getEntryFreezeSlowReport()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('reports and marks only total when the total clock exceeds', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeEntryFreezeSlowReport(listener);

    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS + 20,
      entryMs: 120,
      postEntryMs: 20,
    });

    expect(report).toMatchObject({
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS + 20,
      entryMs: 120,
      postEntryMs: 20,
      totalThresholdMs: ENTRY_FREEZE_TOTAL_WARN_MS,
      postEntryThresholdMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS,
      totalExceeded: true,
      postEntryExceeded: false,
    });
    expect(getEntryFreezeSlowReport()).toBe(report);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('reports and marks only post-entry when that clock exceeds', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS - 1,
      entryMs: 120,
      postEntryMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS + 1,
    });

    expect(report).toMatchObject({
      totalExceeded: false,
      postEntryExceeded: true,
    });
  });

  it('reports both clocks when both exceed', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS + 50,
      entryMs: 120,
      postEntryMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS + 50,
    });

    expect(report).toMatchObject({
      totalExceeded: true,
      postEntryExceeded: true,
    });
  });

  it('clamps negative durations before thresholding and display', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: -20,
      entryMs: -20,
      postEntryMs: -20,
    });

    expect(report).toBeNull();
  });

  it('rounds and clamps the entry transition clock before display', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS + 20,
      entryMs: 389.6,
      postEntryMs: 44.4,
    });

    expect(report).toMatchObject({
      totalMs: ENTRY_FREEZE_TOTAL_WARN_MS + 20,
      entryMs: 390,
      postEntryMs: 44,
    });
  });
});
