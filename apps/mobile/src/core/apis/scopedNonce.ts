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
 * The nonce right after this feature's own local txs on the chain, or null
 * when the feature has none (or no feature is known).
 *
 * The recommended nonce only counts local txs of the same feature: a quick
 * second Swap waits behind the pending first one, while a pending tx of
 * another feature, or of a dapp, no longer holds the nonce up. Switching to
 * another feature takes long enough for the earlier tx to land in most cases.
 */
export const getScopedLocalNextNonce = async ({
  address,
  chainId,
  scope,
}: {
  address: string;
  chainId: number;
  scope?: PreExecScope | null;
}): Promise<number | null> => {
  if (!scope) {
    return null;
  }
  const groups = await transactionHistoryServiceApi.getTransactionGroups({
    address,
    chainId,
  });
  let maxNonce: number | null = null;
  groups.forEach(group => {
    if (
      group.isSubmitFailed ||
      group.isWithdrawed ||
      !isInternalTxGroupOfScope(group, scope)
    ) {
      return;
    }
    if (maxNonce === null || group.nonce > maxNonce) {
      maxNonce = group.nonce;
    }
  });
  return maxNonce === null ? null : maxNonce + 1;
};
