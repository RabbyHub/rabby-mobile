import type { BridgeHistory } from '@rabby-wallet/rabby-api/dist/types';
import { openapi } from '@/core/request';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { useTransactionHistoryList } from '@/screens/SwapBridge/hooks/useTransactionHistoryList';

const bridgeHistoryKey = (item: BridgeHistory) =>
  `${item.from_token.chain}:${item.from_tx.tx_id.toLowerCase()}`;

const isPending = (item: BridgeHistory) => item.status === 'pending';
async function getPage(address: string, start: number, limit: number) {
  const data = await openapi.getBridgeHistoryList({
    user_addr: address,
    start,
    limit,
    is_all: true,
  });
  return { list: data.history_list, totalCount: data.total_cnt };
}

export function useBridgeHistory(enabled = true) {
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  return useTransactionHistoryList(
    account?.address,
    enabled,
    getPage,
    bridgeHistoryKey,
    isPending,
  );
}
