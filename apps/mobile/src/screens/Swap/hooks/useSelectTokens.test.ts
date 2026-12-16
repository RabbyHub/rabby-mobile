import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';

const mockGetTokenList = jest.fn();
const mockBatchGetTokenList = jest.fn();
const mockGetSwapTokenList = jest.fn();
const mockSearchToken = jest.fn();
const mockSyncFromTokenListMap = jest.fn();

jest.mock('@/screens/Home/utils/token', () => ({
  makeTokenSettingSets: () => ({}),
  tagTokenItemFavorite: (token: unknown) => token,
}));
jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  useAccountInfo: () => ({ myTop10Addresses: [] }),
}));
jest.mock('@/hooks/common/delayLikeValue', () => ({
  useDebouncedValue: <T>(value: T) => value,
}));
jest.mock('@/components/Token/hooks/selectToken', () => ({
  useSelectTokensThreadSafe: () => ({
    fetchAccountsAndTokenSettings: jest.fn(),
    userTokenSettings: {},
  }),
}));
jest.mock('@/utils/token', () => ({
  tokenItemToITokenItem: (token: unknown) => token,
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getSwapTokenList: (...args: unknown[]) => mockGetSwapTokenList(...args),
    searchToken: (...args: unknown[]) => mockSearchToken(...args),
  },
}));
jest.mock('@/store/tokens', () => {
  const tokenIndexStore = Object.assign(
    (selector: (state: any) => any) => selector({}),
    {
      getState: () => ({
        syncFromTokenListMap: mockSyncFromTokenListMap,
      }),
    },
  );
  const useTokenList = Object.assign(
    (selector: (state: any) => any) =>
      selector({
        isLoading: false,
        isLoadingByAddress: {},
        batchGetTokenList: mockBatchGetTokenList,
        getTokenList: mockGetTokenList,
        tokenListMap: {},
      }),
    {
      getState: () => ({
        tokenListMap: {},
      }),
    },
  );

  return {
    __esModule: true,
    default: useTokenList,
    buildTokenEntityId: (token: { chain?: string; id?: string }) =>
      `${token.chain || ''}:${token.id || ''}`,
    selectTokenSelectIndexResult: () => ({
      tokenIds: [],
      rows: [],
    }),
    tokenEntityResourceStore: {
      useStore: (selector: (state: any) => any) => selector({ valueMap: {} }),
      upsertTokens: jest.fn(),
    },
    useTokenIndexStore: tokenIndexStore,
  };
});

import { useSelectTokens } from './useSelectTokens';

describe('useSelectTokens lazy remote load', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTokenList.mockResolvedValue([]);
    mockGetSwapTokenList.mockResolvedValue([]);
  });

  it('skips mount token fetch and recommended token fetch when disabled, but allows explicit ensureInitialTokenLoad', async () => {
    let latestResult: ReturnType<typeof useSelectTokens> | null = null;

    function TestHarness({
      skipInitialRemoteLoad,
      enableRecommendedTokens,
    }: {
      skipInitialRemoteLoad: boolean;
      enableRecommendedTokens: boolean;
    }) {
      latestResult = useSelectTokens({
        currentAccount: { address: '0xabc', type: 'HD' } as any,
        chain_server_id: 'eth',
        skipInitialRemoteLoad,
        enableRecommendedTokens,
      });
      return React.createElement(
        Text,
        { testID: 'rows' },
        latestResult.tokenRows.length,
      );
    }

    const view = render(
      React.createElement(TestHarness, {
        skipInitialRemoteLoad: true,
        enableRecommendedTokens: false,
      }),
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockGetTokenList).not.toHaveBeenCalled();
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();

    await act(async () => {
      await latestResult?.ensureInitialTokenLoad('0xabc');
    });

    expect(mockGetTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetTokenList).toHaveBeenCalledWith('0xabc', true, 'eth');

    view.rerender(
      React.createElement(TestHarness, {
        skipInitialRemoteLoad: true,
        enableRecommendedTokens: true,
      }),
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetSwapTokenList).toHaveBeenCalledWith('0xabc', 'eth');
  });
});
