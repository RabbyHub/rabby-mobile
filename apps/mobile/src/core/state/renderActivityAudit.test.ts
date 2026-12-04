jest.mock('@/core/utils/diagnosticEnv', () => ({
  isNonProductionDiagnosticsEnabled: true,
}));

import {
  beginRenderActivityAuditWindow,
  createRenderActivityAuditScope,
  endRenderActivityAuditWindow,
  getRenderActivityAuditDiagnosticsSnapshot,
  registerRenderActivityAuditScope,
  resetRenderActivityAuditDiagnostics,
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
});
