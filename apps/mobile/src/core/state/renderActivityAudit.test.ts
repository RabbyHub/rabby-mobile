jest.mock('@/core/utils/diagnosticEnv', () => ({
  isNonProductionDiagnosticsEnabled: true,
}));

import {
  beginRenderActivityAuditWindow,
  createRenderActivityAuditScope,
  endRenderActivityAuditWindow,
  getRenderActivityAuditDiagnosticsSnapshot,
  recordRenderProbe,
  recordRenderActivityAuditCycle,
  registerRenderActivityAuditScope,
  resetRenderActivityAuditDiagnostics,
  runRenderActivityAuditIdle,
} from './renderActivityAudit';

type Phase = 'mount' | 'update' | 'nested-update';

function commit(
  scope: ReturnType<typeof createRenderActivityAuditScope>,
  phase: Phase,
) {
  scope.recordSubtreeCommit({
    phase,
    actualDuration: 1,
    baseDuration: 1,
    startTime: 0,
    commitTime: 1,
    activityTransition: false,
  });
}

describe('renderActivityAudit', () => {
  it('separates mount commits from active update commits', () => {
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    commit(scope, 'mount');
    commit(scope, 'update');
    commit(scope, 'update');

    expect(scope.getDiagnostics()).toMatchObject({
      label: 'swap.page',
      active: true,
      commitCount: 3,
      updateCommitCount: 2,
      activeUpdateCommitCount: 2,
      inactiveSubtreeCommitCount: 0,
    });
  });

  it('counts inactive commits without bumping the active counter', () => {
    const scope = createRenderActivityAuditScope({
      active: false,
      label: 'swap.page',
    });
    commit(scope, 'update');

    expect(scope.getDiagnostics()).toMatchObject({
      updateCommitCount: 1,
      activeUpdateCommitCount: 0,
      inactiveSubtreeCommitCount: 1,
    });
  });

  it('measures a window as a delta of the per-scope counters', () => {
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      commit(scope, 'mount');
      commit(scope, 'update');

      expect(beginRenderActivityAuditWindow('quote-cycle')).toBe(true);
      expect(getRenderActivityAuditDiagnosticsSnapshot().window).toMatchObject({
        label: 'quote-cycle',
      });

      commit(scope, 'update');
      commit(scope, 'update');

      const result = endRenderActivityAuditWindow();
      expect(result).toMatchObject({ label: 'quote-cycle' });
      expect(result?.scopes).toEqual(
        expect.arrayContaining([
          {
            label: 'swap.page',
            updateCommits: 2,
            activeUpdateCommits: 2,
            actualDuration: 2,
          },
        ]),
      );
      expect(getRenderActivityAuditDiagnosticsSnapshot().window).toBeNull();
    } finally {
      unregister();
    }
  });

  it('resets counters', () => {
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      commit(scope, 'update');
      expect(resetRenderActivityAuditDiagnostics()).toBe(true);
      expect(scope.getDiagnostics()).toMatchObject({
        commitCount: 0,
        updateCommitCount: 0,
        activeUpdateCommitCount: 0,
      });
    } finally {
      unregister();
    }
  });

  it('counts function-level page render probes per window', () => {
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      recordRenderProbe('page.render');
      expect(beginRenderActivityAuditWindow('probe')).toBe(true);
      recordRenderProbe('page.render');
      recordRenderProbe('page.render');
      const result = endRenderActivityAuditWindow();
      expect(result?.probes).toEqual([{ label: 'page.render', renders: 2 }]);
    } finally {
      unregister();
    }
  });

  it('counts data cycles as window deltas', () => {
    resetRenderActivityAuditDiagnostics();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      recordRenderActivityAuditCycle('swap.quote');
      recordRenderActivityAuditCycle('swap.quote');
      expect(beginRenderActivityAuditWindow('cycles')).toBe(true);
      recordRenderActivityAuditCycle('swap.quote');
      const result = endRenderActivityAuditWindow();
      expect(result?.cycles).toEqual([{ label: 'swap.quote', cycles: 1 }]);
    } finally {
      unregister();
    }
  });

  it('keeps the page probe at zero when only a child commits', () => {
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      recordRenderProbe('page.render');
      expect(beginRenderActivityAuditWindow('child-only')).toBe(true);
      commit(scope, 'update');
      commit(scope, 'update');
      const result = endRenderActivityAuditWindow();
      expect(result?.probes).toEqual([{ label: 'page.render', renders: 0 }]);
      expect(
        result?.scopes.find(scope => scope.label === 'page'),
      ).toMatchObject({ updateCommits: 2 });
    } finally {
      unregister();
    }
  });

  it('runs an idle window after settle and reports per-minute rates', async () => {
    jest.useFakeTimers();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'bridge.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const pending = runRenderActivityAuditIdle({
        label: 'idle',
        settleMs: 1_000,
        durationMs: 60_000,
      });

      // Before the settle period the window is not open yet.
      commit(scope, 'update');
      jest.advanceTimersByTime(1_000);
      commit(scope, 'update');
      commit(scope, 'update');
      jest.advanceTimersByTime(60_000);

      const result = await pending;
      expect(result).toMatchObject({
        label: 'idle',
        settleMs: 1_000,
        durationMs: 60_000,
      });
      expect(
        result?.scopes.find(item => item.label === 'bridge.page'),
      ).toMatchObject({
        updateCommits: 2,
        activeUpdateCommits: 2,
        updateCommitsPerMinute: 2,
        activeUpdateCommitsPerMinute: 2,
      });
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });

  it('reports per-cycle metrics and rejects a window without a data cycle', async () => {
    jest.useFakeTimers();
    resetRenderActivityAuditDiagnostics();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const pending = runRenderActivityAuditIdle({
        label: 'swap.page',
        settleMs: 0,
        durationMs: 1_000,
        requireCycles: true,
      });
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(1);

      recordRenderActivityAuditCycle('swap.quote');
      recordRenderProbe('swap.page.render');
      recordRenderProbe('swap.page.render');
      jest.advanceTimersByTime(1_000);

      const result = await pending;
      expect(result?.cycles).toEqual([{ label: 'swap.quote', cycles: 1 }]);
      expect(result?.summary).toMatchObject({
        pageRenders: 2,
        cycles: 1,
        rendersPerCycle: 2,
        valid: true,
      });
      expect(
        result?.probes.find(probe => probe.label === 'swap.page.render'),
      ).toMatchObject({ renders: 2, rendersPerCycle: 2 });
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });

  it('rejects an idle window when requireCycles sees no cycle', async () => {
    jest.useFakeTimers();
    resetRenderActivityAuditDiagnostics();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const pending = runRenderActivityAuditIdle({
        label: 'swap.page',
        settleMs: 0,
        durationMs: 1_000,
        requireCycles: true,
      });
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(1_001);

      const result = await pending;
      expect(result?.summary).toMatchObject({
        cycles: 0,
        valid: false,
        reason: 'no-cycles',
      });
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });

  it('ignores unrelated cycles when requireCycles targets a label', async () => {
    jest.useFakeTimers();
    resetRenderActivityAuditDiagnostics();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'bridge.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const pending = runRenderActivityAuditIdle({
        label: 'bridge.page',
        settleMs: 0,
        durationMs: 1_000,
        requireCycles: true,
        cycleLabel: 'bridge.quote',
      });
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(1);

      recordRenderActivityAuditCycle('swap.quote');
      jest.advanceTimersByTime(1_000);

      const result = await pending;
      expect(result?.summary).toMatchObject({
        cycles: 0,
        valid: false,
        reason: 'no-cycles',
      });
      expect(result?.cycles).toEqual([{ label: 'swap.quote', cycles: 1 }]);
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });

  it('uses only the target cycle label for per-cycle metrics', async () => {
    jest.useFakeTimers();
    resetRenderActivityAuditDiagnostics();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'bridge.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const pending = runRenderActivityAuditIdle({
        label: 'bridge.page',
        settleMs: 0,
        durationMs: 1_000,
        requireCycles: true,
        cycleLabel: 'bridge.quote',
      });
      await Promise.resolve();
      await Promise.resolve();
      jest.advanceTimersByTime(1);

      recordRenderProbe('bridge.page.render');
      recordRenderProbe('bridge.page.render');
      recordRenderActivityAuditCycle('bridge.quote');
      recordRenderActivityAuditCycle('swap.quote');
      jest.advanceTimersByTime(1_000);

      const result = await pending;
      expect(result?.summary).toMatchObject({
        pageRenders: 2,
        cycles: 1,
        rendersPerCycle: 2,
        valid: true,
      });
      expect(result?.cycles).toContainEqual({
        label: 'bridge.quote',
        cycles: 1,
      });
      expect(result?.cycles).toContainEqual({
        label: 'swap.quote',
        cycles: 1,
      });
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });

  it('waits for quiet activity before opening the window', async () => {
    jest.useFakeTimers();
    resetRenderActivityAuditDiagnostics();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'bridge.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const pending = runRenderActivityAuditIdle({
        label: 'bridge.page',
        quietMs: 1_000,
        maxSettleMs: 5_000,
        durationMs: 1_000,
        requireCycles: true,
      });
      // Mount activity keeps resetting the quiet window.
      jest.advanceTimersByTime(600);
      recordRenderProbe('bridge.page.render');
      // 800ms resets the quiet timer; 1800ms opens the window; the 1000ms
      // duration then ends at 2800ms.
      jest.advanceTimersByTime(1_600);
      await Promise.resolve();
      await Promise.resolve();

      recordRenderActivityAuditCycle('bridge.quote');
      jest.advanceTimersByTime(1_200);
      const result = await pending;
      expect(result?.settleMode).toBe('quiet');
      expect(result?.settleTimedOut).toBe(false);
      expect(result?.summary).toMatchObject({ cycles: 1, valid: true });
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });
});
