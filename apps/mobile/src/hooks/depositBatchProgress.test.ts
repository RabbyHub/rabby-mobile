import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';
import { trackDepositBroadcasts } from './depositBatchProgress';

describe('deposit broadcast receipts', () => {
  const txs = [{ data: 'approve' }, { data: 'deposit' }] as Tx[];

  it('retains the approval hash when a Mini signing session closes mid-batch', () => {
    let ctx: { fingerprint: string; txsCalc: { hash?: string }[] } | undefined;
    let publish: () => void = () => {};
    const unsubscribe = jest.fn();
    const progress = trackDepositBroadcasts(txs, {
      getState: () => ({ ctx }),
      subscribe(listener) {
        publish = listener;
        return unsubscribe;
      },
    });
    ctx = { fingerprint: 'other batch', txsCalc: [{ hash: 'other' }] };
    publish();
    expect(progress.sentCount).toBe(0);
    ctx = {
      fingerprint: buildFingerprint(txs),
      txsCalc: [{ hash: 'approval' }, {}],
    };
    publish();
    ctx = undefined;
    publish();
    expect(progress.sentCount).toBe(1);
    expect(progress.depositHash).toBeUndefined();
    progress.stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('recognizes the deposit only after its own broadcast in full approval', () => {
    const progress = trackDepositBroadcasts(txs);
    progress.record(0, 'approval');
    expect(progress.depositHash).toBeUndefined();
    progress.record(1, 'deposit');
    expect(progress.depositHash).toBe('deposit');
  });
});
