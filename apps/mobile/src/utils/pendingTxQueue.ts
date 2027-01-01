import type { TransactionGroup } from '@/core/services/transactionHistory';
import { findChain } from '@/utils/chain';
import { hasTempoNonceKey, isTempoChain } from '@/utils/tempoChain';

/** One transaction of the pending queue an address has on a network. */
export type PendingTxTarget = {
  address: string;
  chainId: number;
  nonce: number;
};

type QueueOwner = Pick<PendingTxTarget, 'address' | 'chainId'>;
type PendingTx = Pick<
  TransactionGroup,
  'address' | 'chainId' | 'nonce' | 'isPending' | 'isNonceUsed' | 'maxGasTx'
>;

const getQueueKey = ({ address, chainId }: QueueOwner) =>
  `${address.toLowerCase()}:${chainId}`;

/**
 * A tx whose nonce is used waits for nothing any more, even while its outcome
 * is unknown. A Tempo nonce key has its own sequence, it never waits in the
 * account's.
 */
const isInAccountQueue = (tx: PendingTx) =>
  tx.isPending &&
  !tx.isNonceUsed &&
  !(
    hasTempoNonceKey(tx.maxGasTx?.rawTx) &&
    isTempoChain(findChain({ id: tx.chainId })?.serverId)
  );

/**
 * The first nonce still pending per address + network: the only transaction of
 * a queue that can be sped up or canceled. Needs every pending record of the
 * addresses it is asked about, not just the rows a list shows.
 */
export function getFirstPendingNonces(txs: PendingTx[] = []) {
  const nonces = new Map<string, number>();
  for (const tx of txs) {
    if (!isInAccountQueue(tx)) {
      continue;
    }
    const key = getQueueKey(tx);
    const first = nonces.get(key);
    if (first === undefined || tx.nonce < first) {
      nonces.set(key, tx.nonce);
    }
  }
  return nonces;
}

export function getFirstPendingNonce(
  nonces: ReadonlyMap<string, number>,
  owner: QueueOwner,
) {
  return nonces.get(getQueueKey(owner));
}

/** `first` can be sped up or canceled, `queued` waits for an earlier nonce. */
export function getPendingTxPosition(
  nonces: ReadonlyMap<string, number>,
  tx: PendingTx,
): 'first' | 'queued' | undefined {
  const first = getFirstPendingNonce(nonces, tx);
  if (first === undefined || !isInAccountQueue(tx)) {
    return undefined;
  }
  return tx.nonce <= first ? 'first' : 'queued';
}
