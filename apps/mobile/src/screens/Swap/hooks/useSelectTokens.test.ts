import React from 'react';
import { Text } from 'react-native';
import { act, render, renderHook } from '@testing-library/react-native';

const mockGetTokenList = jest.fn();
const mockBatchGetTokenList = jest.fn();
const mockGetSwapTokenList = jest.fn();
const mockSearchToken = jest.fn();
const mockSyncFromTokenListMap = jest.fn();
const mockUseDebouncedValue = jest.fn((value: unknown) => value);
const mockFetchAccounts = jest.fn();
const mockTopAddresses = ['0xEa', '0xAC', '0xD4', '0xBC', '0x1a'];
const mockEmptyAddresses: string[] = [];
const mockUseAccountInfo = jest.fn((options?: { enabled?: boolean }) => ({
  myTop10Addresses:
    options?.enabled === false ? mockEmptyAddresses : mockTopAddresses,
  fetchAccounts: mockFetchAccounts,
}));

let mockIndexRows: Array<{ type: 'token'; tokenId: string }> = [];
let mockIsLoadingByAddress: Record<
  string,
  { loading: boolean; allLoading: boolean }
> = {};

jest.mock('@/screens/Home/utils/token', () => ({
  makeTokenSettingSets: () => ({}),
  tagTokenItemFavorite: (token: unknown) => token,
}));
jest.mock('@/screens/Address/components/MultiAssets/hooks', () => ({
  useAccountInfo: (options?: { enabled?: boolean }) =>
    mockUseAccountInfo(options),
}));
jest.mock('@/hooks/common/delayLikeValue', () => ({
  useDebouncedValue: <T>(value: T) => mockUseDebouncedValue(value) as T,
}));
jest.mock('@/hooks/useTokenSettings', () => ({
  getDisplayUserTokenSettingsSync: () => ({ pinedQueue: [] }),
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
        isLoadingByAddress: mockIsLoadingByAddress,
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
      tokenIds: mockIndexRows.map(row => row.tokenId),
      rows: mockIndexRows,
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
    mockUseDebouncedValue.mockImplementation(value => value);
    mockIndexRows = [];
    mockIsLoadingByAddress = {};
    mockGetTokenList.mockResolvedValue([]);
    mockGetSwapTokenList.mockResolvedValue([]);
    mockSearchToken.mockResolvedValue([]);
  });

  it('uses a single account subscription and preserves address scope across clear, search and close', async () => {
    const account = { address: '0xAbC', type: 'HD' } as any;
    let renders = 0;
    const { result, rerender } = renderHook(
      (props: Parameters<typeof useSelectTokens>[0]) => {
        renders++;
        return useSelectTokens({
          ...props,
          chain_server_id: 'eth',
          autoLoadInitialTokens: false,
          enableRecommendedTokens: false,
        });
      },
      { initialProps: { currentAccount: account } },
    );
    await act(async () => {
      await result.current.checkIsExpireAndUpdate();
    });
    expect(mockSyncFromTokenListMap).toHaveBeenLastCalledWith({}, ['0xAbC']);
    expect(mockBatchGetTokenList).not.toHaveBeenCalled();

    rerender({ currentAccount: null });
    await act(async () => {
      await result.current.checkIsExpireAndUpdate();
    });
    expect(mockSyncFromTokenListMap).toHaveBeenLastCalledWith(
      {},
      mockTopAddresses,
    );
    expect(mockBatchGetTokenList).toHaveBeenCalledWith(mockTopAddresses);

    rerender({ currentAccount: null, keyword: ' usdc ' });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncFromTokenListMap).toHaveBeenLastCalledWith({}, ['0xAbC']);
    expect(mockSearchToken).toHaveBeenCalledWith('0xAbC', 'usdc', 'eth');
    result.current.loadOnVisibleChanged(true);
    expect(mockFetchAccounts).not.toHaveBeenCalled();
    result.current.loadOnVisibleChanged(false);
    expect(mockFetchAccounts).toHaveBeenCalledTimes(1);
    expect(mockUseAccountInfo).toHaveBeenCalledTimes(renders);
    expect(mockUseAccountInfo).toHaveBeenNthCalledWith(1, { enabled: false });
  });

  it('keeps the ordered wallet list on first entry without an account', async () => {
    const { result } = renderHook(() => useSelectTokens({}));
    await act(async () => {
      await result.current.checkIsExpireAndUpdate();
    });
    expect(mockSyncFromTokenListMap).toHaveBeenLastCalledWith(
      {},
      mockTopAddresses,
    );
    expect(mockBatchGetTokenList).toHaveBeenCalledWith(mockTopAddresses);
    expect(mockGetTokenList).not.toHaveBeenCalled();
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();
  });

  it('retains the batch refresh while the first account choice is still debouncing', async () => {
    mockUseDebouncedValue.mockReturnValue(undefined);
    const { result } = renderHook(() =>
      useSelectTokens({
        currentAccount: { address: '0xAbC', type: 'HD' } as any,
        autoLoadInitialTokens: false,
        enableRecommendedTokens: false,
      }),
    );
    await act(async () => {
      await result.current.checkIsExpireAndUpdate();
    });
    expect(mockSyncFromTokenListMap).toHaveBeenLastCalledWith({}, ['0xAbC']);
    expect(mockBatchGetTokenList).toHaveBeenCalledWith(mockTopAddresses);
  });

  it('skips mount token fetch and recommended token fetch when disabled, but allows explicit ensureInitialTokenLoad', async () => {
    let latestResult: ReturnType<typeof useSelectTokens> | null = null;

    function TestHarness({
      autoLoadInitialTokens,
      enableRecommendedTokens,
    }: {
      autoLoadInitialTokens: boolean;
      enableRecommendedTokens: boolean;
    }) {
      latestResult = useSelectTokens({
        currentAccount: { address: '0xabc', type: 'HD' } as any,
        chain_server_id: 'eth',
        autoLoadInitialTokens,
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
        autoLoadInitialTokens: false,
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
        autoLoadInitialTokens: false,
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

  it('waits for cold-cache load to settle before fetching recommended tokens and skips them when wallet tokens arrive', async () => {
    let resolveLoad: (() => void) | null = null;
    mockGetTokenList.mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveLoad = resolve;
        }),
    );

    let latestResult: ReturnType<typeof useSelectTokens> | null = null;
    function TestHarness({
      enableRecommendedTokens,
    }: {
      enableRecommendedTokens: boolean;
    }) {
      latestResult = useSelectTokens({
        currentAccount: { address: '0xAbC', type: 'HD' } as any,
        chain_server_id: 'eth',
        autoLoadInitialTokens: false,
        enableRecommendedTokens,
      });
      return React.createElement(Text, null, latestResult.tokenRows.length);
    }

    const view = render(
      React.createElement(TestHarness, { enableRecommendedTokens: true }),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Before onOpened starts ensureInitialTokenLoad: keep loading, no recommended fetch.
    expect(latestResult?.isLoading).toBe(true);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();

    // During single-chain load even when store clears loading=false (allLoading=true).
    mockIsLoadingByAddress = { '0xabc': { loading: false, allLoading: true } };
    act(() => {
      void latestResult?.ensureInitialTokenLoad('0xAbC');
    });
    view.rerender(
      React.createElement(TestHarness, { enableRecommendedTokens: true }),
    );
    expect(latestResult?.isLoading).toBe(true);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();

    // Funded wallet tokens arrive: loading clears and recommended is never fetched.
    mockIndexRows = [{ type: 'token', tokenId: '0xabc:eth:eth' }];
    mockIsLoadingByAddress = { '0xabc': { loading: false, allLoading: false } };
    await act(async () => {
      resolveLoad?.();
      await Promise.resolve();
      await Promise.resolve();
    });
    view.rerender(
      React.createElement(TestHarness, { enableRecommendedTokens: true }),
    );

    expect(latestResult?.isLoading).toBe(false);
    expect(latestResult?.tokenRows).toEqual([
      { type: 'token', tokenId: '0xabc:eth:eth' },
    ]);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();
  });

  it('fetches recommended tokens after empty cold-cache load settles and waits again on uncached chain switch', async () => {
    let resolveEth: (() => void) | null = null;
    let resolveArb: (() => void) | null = null;
    mockGetTokenList
      .mockImplementationOnce(
        () => new Promise<void>(resolve => (resolveEth = resolve)),
      )
      .mockImplementationOnce(
        () => new Promise<void>(resolve => (resolveArb = resolve)),
      );
    mockGetSwapTokenList
      .mockResolvedValueOnce([{ chain: 'eth', id: 'usdc', symbol: 'USDC' }])
      .mockResolvedValueOnce([{ chain: 'arb', id: 'arb', symbol: 'ARB' }]);

    let latestResult: ReturnType<typeof useSelectTokens> | null = null;
    function TestHarness({ chainServerId }: { chainServerId: string }) {
      latestResult = useSelectTokens({
        currentAccount: { address: '0xabc', type: 'HD' } as any,
        chain_server_id: chainServerId,
        autoLoadInitialTokens: false,
        enableRecommendedTokens: true,
      });
      return React.createElement(Text, null, latestResult.tokenRows.length);
    }

    const view = render(
      React.createElement(TestHarness, { chainServerId: 'eth' }),
    );
    act(() => {
      void latestResult?.ensureInitialTokenLoad('0xabc');
    });
    expect(latestResult?.isLoading).toBe(true);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();

    await act(async () => {
      resolveEth?.();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(1);
    expect(latestResult?.isLoading).toBe(false);
    expect(latestResult?.tokenRows).toEqual([
      { type: 'token', tokenId: 'eth:usdc' },
    ]);

    // Switch to uncached chain: clears stale eth recommended rows and waits for loadToken.
    view.rerender(React.createElement(TestHarness, { chainServerId: 'arb' }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(latestResult?.isLoading).toBe(true);
    expect(latestResult?.tokenRows).toEqual([]);
    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(1);

    act(() => {
      void latestResult?.loadToken('0xabc');
    });
    await act(async () => {
      resolveArb?.();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(2);
    expect(mockGetSwapTokenList).toHaveBeenLastCalledWith('0xabc', 'arb');
    expect(latestResult?.isLoading).toBe(false);
    expect(latestResult?.tokenRows).toEqual([
      { type: 'token', tokenId: 'arb:arb' },
    ]);
  });

  it('ignores a slower previous-chain load settling after the new chain finishes', async () => {
    let resolveEth: (() => void) | null = null;
    let resolveArb: (() => void) | null = null;
    mockGetTokenList
      .mockImplementationOnce(
        () => new Promise<void>(resolve => (resolveEth = resolve)),
      )
      .mockImplementationOnce(
        () => new Promise<void>(resolve => (resolveArb = resolve)),
      );
    mockGetSwapTokenList.mockResolvedValueOnce([
      { chain: 'arb', id: 'arb', symbol: 'ARB' },
    ]);

    let latestResult: ReturnType<typeof useSelectTokens> | null = null;
    function TestHarness({ chainServerId }: { chainServerId: string }) {
      latestResult = useSelectTokens({
        currentAccount: { address: '0xabc', type: 'HD' } as any,
        chain_server_id: chainServerId,
        autoLoadInitialTokens: false,
        enableRecommendedTokens: true,
      });
      return React.createElement(Text, null, latestResult.tokenRows.length);
    }

    const view = render(
      React.createElement(TestHarness, { chainServerId: 'eth' }),
    );
    act(() => {
      void latestResult?.ensureInitialTokenLoad('0xabc');
    });

    // Switch to arb while eth load is still in flight, and finish arb first.
    view.rerender(React.createElement(TestHarness, { chainServerId: 'arb' }));
    act(() => {
      void latestResult?.ensureInitialTokenLoad('0xabc');
    });
    await act(async () => {
      resolveArb?.();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(latestResult?.isLoading).toBe(false);
    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetSwapTokenList).toHaveBeenLastCalledWith('0xabc', 'arb');
    expect(latestResult?.tokenRows).toEqual([
      { type: 'token', tokenId: 'arb:arb' },
    ]);

    // Stale eth response arrives later: must not regress arb back to loading.
    await act(async () => {
      resolveEth?.();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(latestResult?.isLoading).toBe(false);
    expect(latestResult?.tokenRows).toEqual([
      { type: 'token', tokenId: 'arb:arb' },
    ]);
  });

  it('keeps settlement when a switched account finishes loading before account debounce settles', async () => {
    const accountA = { address: '0xaaa', type: 'HD' } as any;
    const accountB = { address: '0xbbb', type: 'HD' } as any;
    let debouncedAccount = accountA;
    mockUseDebouncedValue.mockImplementation(() => debouncedAccount);

    let resolveB: (() => void) | null = null;
    mockGetTokenList.mockImplementationOnce(
      () => new Promise<void>(resolve => (resolveB = resolve)),
    );
    mockGetSwapTokenList.mockResolvedValueOnce([
      { chain: 'eth', id: 'usdc', symbol: 'USDC' },
    ]);

    let latestResult: ReturnType<typeof useSelectTokens> | null = null;
    function TestHarness({ account }: { account: any }) {
      latestResult = useSelectTokens({
        currentAccount: account,
        chain_server_id: 'eth',
        autoLoadInitialTokens: false,
        enableRecommendedTokens: true,
      });
      return React.createElement(Text, null, latestResult.tokenRows.length);
    }

    const view = render(
      React.createElement(TestHarness, { account: accountA }),
    );
    // Switch prop to accountB while useDebouncedValue still returns accountA.
    view.rerender(React.createElement(TestHarness, { account: accountB }));
    act(() => {
      void latestResult?.ensureInitialTokenLoad('0xbbb');
    });
    // Account B load finishes before the 100ms debounce catches up.
    await act(async () => {
      resolveB?.();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Debounce settles to accountB: loading must clear and recommended must load for 0xbbb.
    debouncedAccount = accountB;
    view.rerender(React.createElement(TestHarness, { account: accountB }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(latestResult?.isLoading).toBe(false);
    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetSwapTokenList).toHaveBeenLastCalledWith('0xbbb', 'eth');
    expect(latestResult?.tokenRows).toEqual([
      { type: 'token', tokenId: 'eth:usdc' },
    ]);
  });

  it('waits for an in-flight deferred preload before fetching recommended tokens when selector opens', async () => {
    let resolveLoad: (() => void) | null = null;
    mockGetTokenList.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveLoad = resolve;
        }),
    );
    mockGetSwapTokenList.mockResolvedValueOnce([
      { chain: 'eth', id: 'usdc', symbol: 'USDC' },
    ]);

    const latestResultRef: {
      current: ReturnType<typeof useSelectTokens> | null;
    } = { current: null };
    function TestHarness({
      autoLoadInitialTokens,
      enableRecommendedTokens,
    }: {
      autoLoadInitialTokens: boolean;
      enableRecommendedTokens: boolean;
    }) {
      const result = useSelectTokens({
        currentAccount: { address: '0xabc', type: 'HD' } as any,
        chain_server_id: 'eth',
        autoLoadInitialTokens,
        waitInitialLoadBeforeRecommended: true,
        enableRecommendedTokens,
      });
      latestResultRef.current = result;
      return React.createElement(Text, null, result.tokenRows.length);
    }

    // 400ms 后自动开始预拉用户资产，但弹窗未开时不发推荐币
    const view = render(
      React.createElement(TestHarness, {
        autoLoadInitialTokens: true,
        enableRecommendedTokens: false,
      }),
    );
    expect(mockGetTokenList).toHaveBeenCalledTimes(1);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();

    // 资产请求仍在飞行中，用户点开选币器：必须继续等待，不抢跑推荐币
    view.rerender(
      React.createElement(TestHarness, {
        autoLoadInitialTokens: true,
        enableRecommendedTokens: true,
      }),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(latestResultRef.current?.isLoading).toBe(true);
    expect(mockGetSwapTokenList).not.toHaveBeenCalled();

    // 资产请求返回空后，立刻加载推荐币
    await act(async () => {
      resolveLoad?.();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(latestResultRef.current?.isLoading).toBe(false);
    expect(mockGetSwapTokenList).toHaveBeenCalledTimes(1);
    expect(latestResultRef.current?.tokenRows).toEqual([
      { type: 'token', tokenId: 'eth:usdc' },
    ]);
  });
});
