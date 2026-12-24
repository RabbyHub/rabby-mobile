let mockEntryFreezeEnabled = true;
let mockScopeCatchUps = 0;

jest.mock('@/core/utils/diagnosticEnv', () => ({
  isNonProductionDiagnosticsEnabled: true,
}));
jest.mock('@/store/entryFreeze', () => ({
  getEntryFreezeEnabled: () => mockEntryFreezeEnabled,
}));
jest.mock('@/core/state/storeActivityDiagnostics', () => ({
  getStoreActivityDiagnosticsSnapshot: () => ({
    enabled: true,
    scopes: [
      {
        label: 'home-multi-assets-ongoing',
        active: true,
        stores: [{ catchUpCount: mockScopeCatchUps }],
      },
    ],
  }),
}));
jest.mock('@/utils/logger', () => ({
  logger: { info: jest.fn() },
}));

import {
  beginHomeTabPerfRun,
  finishHomeTabPerfRun,
  getCurrentHomeTabPerfKind,
  getHomeTabPerfThresholdMs,
  getLatestHomeTabPerfReport,
  markHomeTabPerf,
  resetHomeTabPerfForTests,
  shouldShowHomeTabPerfReport,
  subscribeHomeTabPerfReport,
} from './homeTabPerf';

describe('homeTabPerf', () => {
  beforeEach(() => {
    resetHomeTabPerfForTests();
    mockEntryFreezeEnabled = true;
    mockScopeCatchUps = 0;
  });

  it('records an Ongoing enter transition and reports late marks', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeHomeTabPerfReport(listener);

    beginHomeTabPerfRun({
      kind: 'enter-ongoing',
      fromTab: 'overview',
      toTab: 'ongoing',
      source: 'tab-select',
    });
    expect(getCurrentHomeTabPerfKind()).toBe('enter-ongoing');

    markHomeTabPerf('page-committed', { renderMs: 12.5 });
    markHomeTabPerf('overlay-visible', { tab: 'ongoing' });
    markHomeTabPerf('first-frame');
    finishHomeTabPerfRun();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getLatestHomeTabPerfReport()).toEqual(
      expect.objectContaining({
        kind: 'enter-ongoing',
        fromTab: 'overview',
        toTab: 'ongoing',
        thresholdMs: 450,
        firstMount: true,
        scopeCatchUps: 0,
      }),
    );
    expect(getLatestHomeTabPerfReport()?.marks.map(mark => mark.name)).toEqual([
      'page-committed',
      'overlay-visible',
      'first-frame',
    ]);

    markHomeTabPerf('image-load-end', { tabId: 'tab-1', fallback: false });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(
      getLatestHomeTabPerfReport()?.marks.map(mark => mark.name),
    ).toContain('image-load-end');
    unsubscribe();
  });

  it('reports scope catch-up deltas during a transition', () => {
    beginHomeTabPerfRun({
      kind: 'leave-ongoing',
      fromTab: 'ongoing',
      toTab: 'token',
      source: 'tab-select',
    });
    mockScopeCatchUps = 2;
    markHomeTabPerf('ongoing-hidden');
    markHomeTabPerf('first-frame');
    finishHomeTabPerfRun();

    expect(getLatestHomeTabPerfReport()?.scopeCatchUps).toBe(2);
    expect(getLatestHomeTabPerfReport()?.thresholdMs).toBe(250);
  });

  it('uses 250ms for Home and asset pages and 450ms for Ongoing', () => {
    expect(getHomeTabPerfThresholdMs('overview')).toBe(250);
    expect(getHomeTabPerfThresholdMs('token')).toBe(250);
    expect(getHomeTabPerfThresholdMs('defi')).toBe(250);
    expect(getHomeTabPerfThresholdMs('nft')).toBe(250);
    expect(getHomeTabPerfThresholdMs('ongoing')).toBe(450);

    expect(
      shouldShowHomeTabPerfReport({ totalMs: 249.9, thresholdMs: 250 }),
    ).toBe(false);
    expect(
      shouldShowHomeTabPerfReport({ totalMs: 250, thresholdMs: 250 }),
    ).toBe(true);
    expect(
      shouldShowHomeTabPerfReport({ totalMs: 449.9, thresholdMs: 450 }),
    ).toBe(false);
    expect(
      shouldShowHomeTabPerfReport({ totalMs: 450, thresholdMs: 450 }),
    ).toBe(true);
  });

  it('does nothing when the Entry Freeze switch is off', () => {
    mockEntryFreezeEnabled = false;
    beginHomeTabPerfRun({
      kind: 'tab-switch',
      fromTab: 'overview',
      toTab: 'token',
    });
    markHomeTabPerf('first-frame');
    finishHomeTabPerfRun();

    expect(getCurrentHomeTabPerfKind()).toBeNull();
    expect(getLatestHomeTabPerfReport()).toBeNull();
  });
});
