import type { ReceiveTokenItem } from '@rabby-wallet/rabby-action';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

export type SyncedReceive = {
  token_id: string;
  amount: number;
  price?: number;
};

/**
 * The received token a local swap record shows.
 *
 * A local record only knows what was true at signing: `amount` is the
 * pre-sign simulation and `min_amount` the slippage floor, which sits a whole
 * slippage below what arrives. The synced history row holds the amount that
 * arrived, so it wins once the history sync has written it.
 */
export const pickLocalSwapReceiveToken = (
  receiveToken: ReceiveTokenItem | TokenItem | undefined,
  syncedReceives?: readonly SyncedReceive[],
): TokenItem | undefined => {
  if (!receiveToken) {
    return undefined;
  }

  const synced = syncedReceives?.find(item =>
    isSameAddress(item.token_id, receiveToken.id),
  );
  if (synced) {
    return {
      ...receiveToken,
      amount: synced.amount,
      price: synced.price ?? receiveToken.price,
    };
  }

  if (receiveToken.amount > 0) {
    return receiveToken;
  }

  // the simulation found no balance change for this token
  const minAmount = 'min_amount' in receiveToken ? receiveToken.min_amount : 0;
  return minAmount ? { ...receiveToken, amount: minAmount } : receiveToken;
};
