import type { HistoryDisplayItem } from '@/types/history';
import { getTokenSymbol } from '@/utils/token';
import {
  fetchHistoryTokenItem,
  fetchHistoryTokenUUId,
  getHistoryItemType,
  isNFTTokenId,
} from '@/utils/history';
import { ensureHistoryListItemFromDb } from '@/utils/historyDisplay';

export {
  fetchHistoryTokenItem,
  fetchHistoryTokenUUId,
  getHistoryItemType,
  isNFTTokenId,
  ensureHistoryListItemFromDb,
};
export {
  loadTxSaveFromLocalStore,
  txDonePatchTokenAmountInDb,
} from '@/databases/sync/history';

export function getApproveTokeName(data: HistoryDisplayItem): string {
  const tokenId = data.token_approve?.token_id || '';
  const tokenIsNft = tokenId?.length === 32;
  if (tokenIsNft) {
    return 'NFT';
  }

  return getTokenSymbol(data.token_approve?.token);
}
