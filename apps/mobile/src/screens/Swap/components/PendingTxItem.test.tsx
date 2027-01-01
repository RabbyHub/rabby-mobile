import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

const mockGetListSnapshot = jest.fn();
const mockNaviPush = jest.fn();
const mockFindOwnerTx = jest.fn();

jest.mock('@/databases/entities/historyItem', () => ({
  HistoryItemEntity: {
    findOwnerTx: (...args: unknown[]) => mockFindOwnerTx(...args),
  },
}));

jest.mock('@/utils/historyDisplay', () => ({
  ensureHistoryListItemFromDb: (item: object) => ({ ...item, fromDb: true }),
}));

jest.mock('@/components', () => ({
  AssetAvatar: () => null,
}));

jest.mock('@/components/Chain/ChainIconImage', () => () => null);

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components2024/Toast', () => ({
  toast: {},
}));

jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackTransaction: 'StackTransaction',
    HistoryDetail: 'HistoryDetail',
    HistoryLocalDetail: 'HistoryLocalDetail',
  },
}));

jest.mock('@/core/serviceApi/swap', () => ({
  swapServiceApi: {
    setOpenSwapHistoryTs: jest.fn(),
  },
}));

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryListSnapshot: (...args: unknown[]) =>
    mockGetListSnapshot(...args),
  transactionHistoryServiceApi: {},
}));

jest.mock('@/hooks/accountsSwitcher', () => ({
  switchSceneCurrentAccount: jest.fn(),
  useSceneAccountInfo: () => ({
    finalSceneCurrentAccount: {
      address: '0xscene-account',
    },
  }),
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {},
    colors2024: {},
  }),
}));

jest.mock('@/screens/Transaction/components/TxStatusItem', () => ({
  TxStatusItem: () => null,
}));

jest.mock('@/utils/chain', () => ({
  findChain: () => ({
    name: 'HyperEVM',
    serverId: 'hyper',
  }),
}));

jest.mock('@/utils/navigation', () => ({
  naviPush: (...args: unknown[]) => mockNaviPush(...args),
}));

jest.mock('@/utils/number', () => ({
  formatTokenAmount: (value: number) => String(value),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: () => () => ({}),
}));

jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token: { symbol?: string }) => token?.symbol || '',
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const { PendingTxItem } =
  require('./PendingTxItem') as typeof import('./PendingTxItem');

describe('PendingTxItem', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ['pending', (group: any) => ({ pendings: [group], unknowns: [] })],
    [
      'left out of the lists',
      (group: any) => ({ pendings: [], unknowns: [group] }),
    ],
  ])('opens the local detail of an approval that is %s', (_name, lists) => {
    const approveData = {
      address: '0xapprove-account',
      chainId: 999,
      amount: 1,
      token: {
        symbol: 'USDC',
      },
      status: 'pending',
      hash: '0xapprove-hash',
      createdAt: 1,
    } as any;
    const groupData = {
      chainId: approveData.chainId,
      txs: [{ hash: approveData.hash }],
    } as any;

    mockGetListSnapshot.mockReturnValue({
      ...lists(groupData),
      completeds: [],
    });

    render(
      <PendingTxItem
        type="approveSwap"
        data={approveData}
        clearLocalPendingTxData={jest.fn()}
        isForMultipleAddress={false}
      />,
    );

    fireEvent.press(screen.getByText('Approval 1 USDC'));

    expect(mockGetListSnapshot).toHaveBeenCalledWith(approveData.address);
    expect(mockNaviPush).toHaveBeenCalledWith('StackTransaction', {
      screen: 'HistoryLocalDetail',
      params: {
        isForMultipleAddress: false,
        data: groupData,
        type: 'approve',
        title: 'page.transactions.itemTitle.Approve',
        account: undefined,
      },
    });
  });

  describe('a completed swap', () => {
    const swapData = {
      address: '0xswap-account',
      chainId: 999,
      fromToken: { symbol: 'XUE', chain: 'hyper' },
      toToken: { symbol: 'USDT', chain: 'hyper' },
      status: 'success',
      hash: '0xswap-hash',
      createdAt: 1,
    } as any;
    const groupData = {
      chainId: swapData.chainId,
      txs: [{ hash: swapData.hash }],
      maxGasTx: { hash: swapData.hash },
    } as any;

    const pressCard = () => {
      const clearLocalPendingTxData = jest.fn();
      render(
        <PendingTxItem
          type="swap"
          data={swapData}
          clearLocalPendingTxData={clearLocalPendingTxData}
          isForMultipleAddress={false}
        />,
      );
      fireEvent.press(screen.getByText('XUE'));
      return { clearLocalPendingTxData };
    };

    beforeEach(() => {
      mockGetListSnapshot.mockReturnValue({
        pendings: [],
        completeds: [groupData],
        unknowns: [],
      });
    });

    it('opens the synced history detail once the history sync wrote the tx', async () => {
      const syncedItem = { txHash: swapData.hash, receives: [] };
      mockFindOwnerTx.mockResolvedValue(syncedItem);

      const { clearLocalPendingTxData } = pressCard();

      await waitFor(() => expect(mockNaviPush).toHaveBeenCalledTimes(1));
      expect(clearLocalPendingTxData).toHaveBeenCalled();
      expect(mockFindOwnerTx).toHaveBeenCalledWith(
        swapData.address,
        'hyper',
        swapData.hash,
      );
      expect(mockNaviPush).toHaveBeenCalledWith('StackTransaction', {
        screen: 'HistoryDetail',
        params: {
          isForMultipleAddress: false,
          data: { ...syncedItem, fromDb: true },
          title: 'page.transactions.itemTitle.Swap',
          treatSmallAssetsAsScam: true,
          account: undefined,
        },
      });
    });

    it('opens the local detail before the tx is synced', async () => {
      mockFindOwnerTx.mockResolvedValue(null);

      pressCard();

      await waitFor(() => expect(mockNaviPush).toHaveBeenCalledTimes(1));
      expect(mockNaviPush).toHaveBeenCalledWith('StackTransaction', {
        screen: 'HistoryLocalDetail',
        params: {
          isForMultipleAddress: false,
          data: groupData,
          type: 'swap',
          title: 'page.transactions.itemTitle.Swap',
          account: undefined,
        },
      });
    });
  });

  it('truncates long swap token symbols within the pending row', () => {
    const fromSymbol = 'VERY_LONG_FROM_TOKEN_SYMBOL';
    const toSymbol = 'VERY_LONG_TO_TOKEN_SYMBOL';
    const swapData = {
      address: '0xswap-account',
      chainId: 999,
      fromToken: {
        symbol: fromSymbol,
        chain: 'hyper',
      },
      toToken: {
        symbol: toSymbol,
        chain: 'hyper',
      },
      status: 'pending',
      hash: '0xswap-hash',
      createdAt: 1,
    } as any;

    render(
      <PendingTxItem
        type="swap"
        data={swapData}
        clearLocalPendingTxData={jest.fn()}
        isForMultipleAddress={false}
      />,
    );

    expect(screen.getByText(fromSymbol)).toHaveProp('numberOfLines', 1);
    expect(screen.getByText(fromSymbol)).toHaveProp('ellipsizeMode', 'tail');
    expect(screen.getByText(toSymbol)).toHaveProp('numberOfLines', 1);
    expect(screen.getByText(toSymbol)).toHaveProp('ellipsizeMode', 'tail');
  });
});
