import React from 'react';
import { act, render } from '@testing-library/react-native';
import { jest as clock } from '@jest/globals';
import type { BridgeTxHistoryItem } from '@/core/services/transactionHistory';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import { openapi } from '@/core/request';
import { BridgePendingTxItem } from './PendingTxItem';
import { BridgeProgressCard } from './BridgeProgressCard';

jest.mock('@/core/request', () => ({
  openapi: {
    getBridgeHistoryList: jest.fn(),
    request: { post: jest.fn(async () => ({ data: { history_list: [] } })) },
  },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getRecentPendingTxHistory: jest.fn(async () => null),
    getRecentTxHistory: jest.fn(async () => null),
  },
}));
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ key: 'bridge' }),
  useIsFocused: () => true,
}));
jest.mock('@react-native-community/hooks', () => ({
  useAppState: () => 'active',
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useScreenSceneAccountContext: () => ({ ofScreen: 'SwapBridge' }),
}));
jest.mock('@/hooks/theme', () => ({ useTheme2024: () => ({ styles: {} }) }));
jest.mock('./BridgeProgressCard', () => ({ BridgeProgressCard: () => null }));
jest.mock('../utils/navigation', () => ({ openBridgeDetail: jest.fn() }));
jest.mock('../utils/support', () => ({ openBridgeSupport: jest.fn() }));

it('does no idle history fetch and follows the broadcast by its hash when the form clears', async () => {
  jest.useFakeTimers();
  try {
    const page = (hidden: boolean) => (
      <BridgePendingTxItem userAddress="0xabc" hidden={hidden}>
        {card => card}
      </BridgePendingTxItem>
    );
    const view = render(page(true));
    await act(async () => clock.advanceTimersByTimeAsync(30_000));
    expect(openapi.getBridgeHistoryList).not.toHaveBeenCalled();
    expect(openapi.request.post).not.toHaveBeenCalled();
    const tx = {
      address: '0xabc',
      hash: '0x123',
      status: 'pending',
      fromChainId: 1,
      fromToken: { chain: 'eth' },
      toToken: { chain: 'arb' },
      createdAt: Date.now(),
      estimatedDuration: 60,
    } as BridgeTxHistoryItem;
    jest
      .mocked(transactionHistoryServiceApi.getRecentPendingTxHistory)
      .mockResolvedValue(tx);
    view.rerender(page(false));
    await act(async () => {});
    expect(view.UNSAFE_getByType(BridgeProgressCard).props.status.scene).toBe(
      'sourcePending',
    );
    expect(openapi.request.post).toHaveBeenCalledWith(
      '/v1/bridge/history_list_by_tx_ids',
      { from_tx_ids: ['0x123'] },
      expect.anything(),
    );
    expect(openapi.getBridgeHistoryList).not.toHaveBeenCalled();
    view.unmount();
  } finally {
    jest.useRealTimers();
  }
});
