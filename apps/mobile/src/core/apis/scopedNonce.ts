import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { resolvePreExecScope, type PreExecScope } from '@/utils/preExecScope';

/**
 * Whether Rabby sent this tx for itself from the given feature. `$ctx` of a
 * dapp request comes from the dapp itself, so only an internal tx may claim a
 * feature.
 */
export const isInternalTxGroupOfScope = (
  group: TransactionGroup,
  scope: PreExecScope,
) =>
  group.originTx?.site?.origin === INTERNAL_REQUEST_ORIGIN &&
  resolvePreExecScope(group.$ctx?.ga) === scope;

/**
 * How long a pending tx holds up the txs of other features and dapps. The
 * nonce is shared by the whole account, so a tx has to queue behind one that
 * was just sent, whatever sent it. One still pending after this long may have
 * been dropped, and then only holds up its own feature.
 */
export const RECENT_PENDING_TX_MS = 10 * 60 * 1000;

const isRecentTxGroup = (group: TransactionGroup, now: number) =>
  group.txs.some(
    tx =>
      !tx.isSubmitFailed &&
      !tx.isWithdrawed &&
      now - tx.createdAt < RECENT_PENDING_TX_MS,
  );

/**
 * The nonce for a new tx, at least `chainNonce`. It goes after:
 * - every completed local tx: right after a receipt the RPC may still report
 *   the old count;
 * - every pending tx of the same feature;
 * - the recent pending txs of other features and dapps, up to the first nonce
 *   that has none (missing, or its tx is not recent): that nonce is used, as
 *   queueing behind a gap or a dropped tx would leave the new one stuck too.
 *
 * Txs that never went out (submit failed, withdrawn) are ignored, and so are
 * Tempo txs with a nonce key, which keep a nonce sequence of their own.
 */
export const getNextLocalNonce = async ({
  address,
  chainId,
  chainNonce,
  scope,
}: {
  address: string;
  chainId: number;
  chainNonce: number;
  /** The feature sending the tx; leave it out for dapp txs. */
  scope?: PreExecScope | null;
}): Promise<number> => {
  const groups = await transactionHistoryServiceApi.getNonceGroups({
    address,
    chainId,
  });
  const now = Date.now();
  const pendings: TransactionGroup[] = [];
  let next = chainNonce;
  groups.forEach(group => {
    // Any attempt that landed uses the nonce up, not only the max-gas one.
    const isCompleted = group.txs.some(tx => tx.isCompleted);
    if (!isCompleted && (group.isSubmitFailed || group.isWithdrawed)) {
      return;
    }
    if (isCompleted || (scope && isInternalTxGroupOfScope(group, scope))) {
      next = Math.max(next, group.nonce + 1);
    } else {
      pendings.push(group);
    }
  });

  pendings.sort((a, b) => a.nonce - b.nonce);
  for (const group of pendings) {
    if (group.nonce < next) {
      continue;
    }
    if (group.nonce !== next || !isRecentTxGroup(group, now)) {
      break;
    }
    next = group.nonce + 1;
  }
  return next;
};
