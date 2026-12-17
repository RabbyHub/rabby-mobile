import {
  ENTRY_FREEZE_LOAD_WARN_MS,
  ENTRY_FREEZE_POST_ENTRY_WARN_MS,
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

  it('does not report when both alarms are below their budgets', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeEntryFreezeSlowReport(listener);

    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: ENTRY_FREEZE_LOAD_WARN_MS - 1,
      entryMs: 120,
      postEntryMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS - 1,
    });

    expect(report).toBeNull();
    expect(getEntryFreezeSlowReport()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('does not alarm on a long total when the transition explains it', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: 1500,
      entryMs: 1400,
      postEntryMs: 40,
    });

    expect(report).toBeNull();
  });

  it('reports and marks only load when the derived load clock exceeds', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeEntryFreezeSlowReport(listener);

    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: 900,
      entryMs: 200,
      postEntryMs: 20,
    });

    expect(report).toMatchObject({
      totalMs: 900,
      entryMs: 200,
      loadMs: 700,
      postEntryMs: 20,
      loadThresholdMs: ENTRY_FREEZE_LOAD_WARN_MS,
      postEntryThresholdMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS,
      loadExceeded: true,
      postEntryExceeded: false,
    });
    expect(getEntryFreezeSlowReport()).toBe(report);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('uses an explicit load clock when supplied', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: 800,
      entryMs: 500,
      loadMs: 650,
      postEntryMs: 370,
    });

    expect(report).toMatchObject({
      totalMs: 800,
      entryMs: 500,
      loadMs: 650,
      postEntryMs: 370,
      loadExceeded: true,
      postEntryExceeded: true,
    });
  });

  it('reports and marks only post-entry when that clock exceeds', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: 700,
      entryMs: 400,
      postEntryMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS + 1,
    });

    expect(report).toMatchObject({
      loadMs: 300,
      loadExceeded: false,
      postEntryExceeded: true,
    });
  });

  it('reports both alarms when both exceed', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: 1000,
      entryMs: 200,
      postEntryMs: ENTRY_FREEZE_POST_ENTRY_WARN_MS + 50,
    });

    expect(report).toMatchObject({
      loadMs: 800,
      loadExceeded: true,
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

  it('rounds the derived load and transition clocks before display', () => {
    const report = reportEntryFreezeTiming({
      ...baseTiming,
      totalMs: 900.6,
      entryMs: 389.6,
      postEntryMs: 44.4,
    });

    expect(report).toMatchObject({
      totalMs: 901,
      entryMs: 390,
      loadMs: 511,
      postEntryMs: 44,
    });
  });
});
