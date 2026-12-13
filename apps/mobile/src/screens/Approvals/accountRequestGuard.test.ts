import { createAccountScopedRequestGuard } from './accountRequestGuard';

const ADDR_A = '0x1111111111111111111111111111111111111111';
const ADDR_A_UPPER = '0x1111111111111111111111111111111111111111'.toUpperCase();
const ADDR_B = '0x2222222222222222222222222222222222222222';

describe('createAccountScopedRequestGuard', () => {
  it('isolates concurrent scopes while cancelling same-scope refreshes', () => {
    const guard = createAccountScopedRequestGuard(ADDR_A);
    const approvalsToken1 = guard.begin(ADDR_A, 'approvals');
    const eip7702Token1 = guard.begin(ADDR_A_UPPER, 'eip7702');

    expect(approvalsToken1.isCurrent()).toBe(true);
    expect(eip7702Token1.isCurrent()).toBe(true);
    expect(approvalsToken1.signal.aborted).toBe(false);
    expect(eip7702Token1.signal.aborted).toBe(false);

    // 仅刷新 approvals scope，不应打断兄弟 Tab 的 eip7702 请求
    const approvalsToken2 = guard.begin(ADDR_A, 'approvals');
    expect(approvalsToken1.isCurrent()).toBe(false);
    expect(approvalsToken1.signal.aborted).toBe(true);
    expect(approvalsToken2.isCurrent()).toBe(true);
    expect(eip7702Token1.isCurrent()).toBe(true);
    expect(eip7702Token1.signal.aborted).toBe(false);

    guard.cancelScope('eip7702');
    expect(eip7702Token1.isCurrent()).toBe(false);
    expect(eip7702Token1.signal.aborted).toBe(true);
    expect(approvalsToken2.isCurrent()).toBe(true);
  });

  it('aborts all scopes on account switch and blocks stale A->B->A writes and late old-account begins', () => {
    const guard = createAccountScopedRequestGuard(ADDR_A);
    const aApprovals = guard.begin(ADDR_A, 'approvals');
    const aEip7702 = guard.begin(ADDR_A, 'eip7702');

    // A -> B
    guard.resetAccount(ADDR_B);
    expect(aApprovals.isCurrent()).toBe(false);
    expect(aApprovals.signal.aborted).toBe(true);
    expect(aEip7702.isCurrent()).toBe(false);
    expect(aEip7702.signal.aborted).toBe(true);

    // 迟到的旧地址 begin 不能反向劫持当前地址 B
    const staleBegin = guard.begin(ADDR_A, 'approvals');
    expect(staleBegin.isCurrent()).toBe(false);
    expect(staleBegin.signal.aborted).toBe(true);
    expect(guard.getCurrentAddress()).toBe(ADDR_B);

    const bApprovals = guard.begin(ADDR_B, 'approvals');
    expect(bApprovals.isCurrent()).toBe(true);

    // B -> A：即使回到同地址 A，最早那一轮的 aApprovals 仍因代次失效
    guard.resetAccount(ADDR_A);
    const aApprovalsRound2 = guard.begin(ADDR_A, 'approvals');
    expect(bApprovals.isCurrent()).toBe(false);
    expect(aApprovals.isCurrent()).toBe(false);
    expect(aApprovalsRound2.isCurrent()).toBe(true);
  });
});
