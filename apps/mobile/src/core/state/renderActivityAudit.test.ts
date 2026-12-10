jest.mock('@/core/utils/diagnosticEnv', () => ({
  isNonProductionDiagnosticsEnabled: true,
}));

import {
  beginRenderActivityAuditWindow,
  createRenderActivityAuditScope,
  endRenderActivityAuditWindow,
  getRenderActivityAuditDiagnosticsSnapshot,
  recordRenderProbe,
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

  it('cancels an earlier overlapping idle audit instead of letting it close a newer window', async () => {
    jest.useFakeTimers();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'bridge.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const first = runRenderActivityAuditIdle({
        label: 'first',
        settleMs: 1_000,
        durationMs: 10_000,
      });
      const second = runRenderActivityAuditIdle({
        label: 'second',
        settleMs: 2_000,
        durationMs: 20_000,
      });

      await expect(first).resolves.toBeNull();

      jest.advanceTimersByTime(2_000);
      commit(scope, 'update');
      jest.advanceTimersByTime(20_000);

      const secondResult = await second;
      expect(secondResult).toMatchObject({
        label: 'second',
        settleMs: 2_000,
        durationMs: 20_000,
      });
      expect(
        secondResult?.scopes.find(item => item.label === 'bridge.page')
          ?.updateCommits,
      ).toBe(1);
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });

  it('does not let an idle audit close a manual window opened during the idle run', async () => {
    jest.useFakeTimers();
    const scope = createRenderActivityAuditScope({
      active: true,
      label: 'swap.page',
    });
    const unregister = registerRenderActivityAuditScope(scope);
    try {
      const idlePending = runRenderActivityAuditIdle({
        label: 'auto-idle',
        settleMs: 1_000,
        durationMs: 10_000,
      });

      jest.advanceTimersByTime(1_000);
      expect(getRenderActivityAuditDiagnosticsSnapshot().window).toMatchObject({
        label: 'auto-idle',
      });

      expect(beginRenderActivityAuditWindow('manual')).toBe(true);

      commit(scope, 'update');
      jest.advanceTimersByTime(10_000);
      await expect(idlePending).resolves.toBeNull();

      expect(getRenderActivityAuditDiagnosticsSnapshot().window).toMatchObject({
        label: 'manual',
      });
      const manualResult = endRenderActivityAuditWindow();
      expect(manualResult).toMatchObject({ label: 'manual' });
      expect(
        manualResult?.scopes.find(item => item.label === 'swap.page')
          ?.updateCommits,
      ).toBe(1);
    } finally {
      unregister();
      jest.useRealTimers();
    }
  });
});
