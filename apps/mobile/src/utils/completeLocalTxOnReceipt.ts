import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import type { TxReceiptResult } from '@/core/utils/tx';
import { findChainByServerID } from '@/utils/chain';

/**
 * `onReceipt` for `waitForTxCompleted` in built-in flows that send their next
 * tx right after a receipt: completes the local tx from it, so the next
 * pre-exec no longer replays the mined tx as one of its pending txs.
 */
export const completeLocalTxOnReceipt =
  ({ address, chainServerId }: { address: string; chainServerId: string }) =>
  async (receipt: TxReceiptResult) => {
    const chainId = findChainByServerID(chainServerId)?.id;
    if (!chainId) {
      return;
    }
    await transactionHistoryServiceApi.completeTxByReceipt({
      address,
      chainId,
      receipt,
    });
  };
