import type { Tx } from '@rabby-wallet/rabby-api/dist/types';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';

type DepositSignerProgress = {
  subscribe(listener: () => void): () => void;
  getState(): {
    ctx?: { fingerprint: string; txsCalc: { hash?: string }[] };
  };
};

/** Keep broadcast receipts even if closing the signing UI resets its state. */
export function trackDepositBroadcasts(
  txs: Tx[],
  signer?: DepositSignerProgress,
) {
  const hashes: string[] = [];
  const fingerprint = signer && buildFingerprint(txs);
  const record = (index: number, hash: string) => {
    if (hash && index === hashes.length && index < txs.length) {
      hashes.push(hash);
    }
  };
  const unsubscribe = signer?.subscribe(() => {
    const ctx = signer.getState().ctx;
    if (!ctx || ctx.fingerprint !== fingerprint) {
      return;
    }
    ctx.txsCalc.forEach((tx, index) => {
      if (tx.hash) {
        record(index, tx.hash);
      }
    });
  });
  return {
    record,
    get sentCount() {
      return hashes.length;
    },
    get depositHash() {
      return hashes[txs.length - 1];
    },
    stop: () => unsubscribe?.(),
  };
}
