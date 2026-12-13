import React from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

import { CHAINS_ENUM } from '@/types/chain';
import type { Account } from '@/types/account';

const mockUsedChainList = jest.fn();
const mockUserNFTAuthorizedList = jest.fn();
const mockTokenAuthorizedList = jest.fn();
const mockRequestETHRpc = jest.fn();
const mockSwitchSceneCurrentAccount = jest.fn((..._args: unknown[]) =>
  Promise.resolve(),
);
const mockMainnetList = [{ enum: 'ETH', serverId: 'eth', id: 1 }];
const mockSupportedChains = ['ETH'];
const mockJumpToTab = jest.fn();
const mockUseDebouncedValue = jest.fn((v: unknown) => v);
const mockFocusCleanups: Array<() => void> = [];
let mockRouteParams: { account?: Account } = {};

jest.mock('react-native-inappbrowser-reborn', () => ({
  InAppBrowser: {},
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    const ReactMod = require('react');
    ReactMod.useEffect(() => {
      const cleanup = cb();
      if (typeof cleanup === 'function') {
        mockFocusCleanups.push(cleanup);
      }
      return cleanup;
    }, [cb]);
  },
}));
jest.mock('@/core/request', () => ({
  openapi: {
    usedChainList: (...args: unknown[]) => mockUsedChainList(...args),
    userNFTAuthorizedList: (...args: unknown[]) =>
      mockUserNFTAuthorizedList(...args),
    tokenAuthorizedList: (...args: unknown[]) =>
      mockTokenAuthorizedList(...args),
  },
  testOpenapi: {
    usedChainList: (...args: unknown[]) => mockUsedChainList(...args),
    userNFTAuthorizedList: (...args: unknown[]) =>
      mockUserNFTAuthorizedList(...args),
    tokenAuthorizedList: (...args: unknown[]) =>
      mockTokenAuthorizedList(...args),
  },
}));
jest.mock('@/core/apis', () => ({
  apiProvider: {
    requestETHRpc: (...args: unknown[]) => mockRequestETHRpc(...args),
    sendRequest: jest.fn(),
  },
}));
jest.mock('@/core/apis/provider', () => ({
  getRecommendNonce: jest.fn(),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  switchSceneCurrentAccount: (...args: unknown[]) =>
    mockSwitchSceneCurrentAccount(...args),
}));
jest.mock('@/hooks/common/delayLikeValue', () => ({
  useDebouncedValue: (v: unknown) => mockUseDebouncedValue(v),
}));
jest.mock('@/hooks/useAppLayout', () => ({
  useSafeAndroidBottomSizes: (sizes: Record<string, number>) => ({
    androidBottomOffset: 0,
    safeSizes: sizes,
    cutOffSizes: sizes,
  }),
}));
jest.mock('@/hooks/useChainList', () => ({
  useMainnetChainList: () => mockMainnetList,
}));
jest.mock('@/constant/eip7702', () => ({
  getEIP7702RevokeSupportedChains: () => mockSupportedChains,
}));
jest.mock('@/utils/chain', () => ({
  findChainByEnum: (chain: string) => ({
    enum: chain,
    serverId: 'eth',
    id: 1,
    name: 'Ethereum',
  }),
  findChain: () => ({ id: 1, enum: 'ETH' }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle?: Function } = {}) => {
    const colors2024 = {
      'neutral-bg-0': '#f6f7f9',
      'neutral-bg-1': '#ffffff',
      'neutral-line': '#e5e9ef',
      'neutral-secondary': '#6a7587',
      'brand-default': '#4c65ff',
    };
    return {
      colors2024,
      isLight: true,
      styles: getStyle ? getStyle({ colors2024, isLight: true }) : {},
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/components2024/ScreenContainer/NormalScreenContainer', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components2024/CustomTabs/CustomMaterialTabBar', () => ({
  CustomMaterialTabBar: () => null,
}));
jest.mock('react-native-collapsible-tab-view', () => {
  const ReactMod = require('react');
  const { View } = require('react-native');
  return {
    MaterialTabItem: () => null,
    Tabs: {
      Container: ReactMod.forwardRef(
        ({ children }: { children: React.ReactNode }, ref: any) => {
          ReactMod.useImperativeHandle(ref, () => ({
            jumpToTab: mockJumpToTab,
          }));
          return ReactMod.createElement(
            View,
            { testID: 'approvals-tabs-container' },
            children,
          );
        },
      ),
      Tab: ({ children }: { children: React.ReactNode }) => children,
    },
  };
});
jest.mock('./ListByContracts', () => () => null);
jest.mock('./ListByAssets', () => () => null);
jest.mock('./EIP7702Revoke', () => () => null);
jest.mock('./components/BottomSheetApprovalContract', () => () => null);
jest.mock('./components/BottomSheetApprovalAsset', () => () => null);
jest.mock('./components/Layout', () => ({
  ApprovalsBottomArea: () => null,
  NotMatchedHolder: ({ text }: { text?: string }) =>
    require('react').createElement(require('react-native').Text, null, text),
}));

import ApprovalsScreen from './index';
import { createAccountScopedRequestGuard } from './accountRequestGuard';
import {
  APPROVALS_SEARCH_DEBOUNCE_MS,
  FILTER_TYPES,
  setApprovalsHeaderState,
  useApprovalsHeaderState,
  useApprovalsPageOnTop,
  useFocusedApprovalOnApprovals,
  useRevokeApprovals,
} from './useApprovalsPage';
import { useEIP7702ApprovalsQuery } from './useEIP7702Approvals';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (v: T) => void;
};

function createDeferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeTokenApprovalResponse(spenderId: string, tokenSymbol: string) {
  return [
    {
      id: `token-${tokenSymbol}`,
      chain: 'eth',
      symbol: tokenSymbol,
      logo_url: '',
      balance: 10,
      spenders: [
        {
          id: spenderId,
          value: 100,
          risk_level: 'safe',
          risk_alert: '',
          protocol: { name: `Proto-${tokenSymbol}`, logo_url: '' },
        },
      ],
    },
  ];
}

const accountA: Account = {
  address: '0x1111111111111111111111111111111111111111',
  type: KEYRING_TYPE.SimpleKeyring,
  brandName: 'Private Key',
  aliasName: 'Account A',
};
const accountB: Account = {
  address: '0x2222222222222222222222222222222222222222',
  type: KEYRING_CLASS.MNEMONIC,
  brandName: 'Seed Phrase',
  aliasName: 'Account B',
};

describe('Approvals 3-tab race guard & state reset', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocusCleanups.length = 0;
    mockRouteParams = { account: accountA };
    setApprovalsHeaderState({
      filterType: FILTER_TYPES.contract,
      searchKw: '',
      isSearching: false,
    });
  });

  it('prevents slow Account A approvals and EIP-7702 responses from overwriting Account B', async () => {
    const guard = createAccountScopedRequestGuard(accountA.address);

    const chainsA = createDeferred<Array<{ id: string }>>();
    const chainsB = createDeferred<Array<{ id: string }>>();
    const rpcA = createDeferred<string>();
    const rpcB = createDeferred<string>();

    mockUsedChainList.mockImplementation((addr: string) =>
      addr === accountA.address ? chainsA.promise : chainsB.promise,
    );
    mockUserNFTAuthorizedList.mockResolvedValue({
      total: 0,
      contracts: [],
      tokens: [],
    });
    mockTokenAuthorizedList.mockImplementation((addr: string) =>
      Promise.resolve(
        addr === accountA.address
          ? makeTokenApprovalResponse('0xspenderA', 'AAA')
          : makeTokenApprovalResponse('0xspenderB', 'BBB'),
      ),
    );
    mockRequestETHRpc.mockImplementation(
      ({ params }: { params: [string, string] }) =>
        params[0] === accountA.address ? rpcA.promise : rpcB.promise,
    );

    const supportedChains = [CHAINS_ENUM.ETH];
    const { result, rerender } = renderHook(
      ({ acc }: { acc: Account }) => {
        const approvals = useApprovalsPageOnTop({
          account: acc,
          requestGuard: guard,
        });
        const eip7702 = useEIP7702ApprovalsQuery({
          isActive: true,
          account: acc,
          supportedChains,
          requestGuard: guard,
        });
        return { approvals, eip7702 };
      },
      { initialProps: { acc: accountA } },
    );

    // 启动账户 A 的 Approvals（Contracts/Assets）拉取；EIP-7702 已随 mount 自动启动
    let loadAPromise: Promise<void>;
    act(() => {
      loadAPromise = result.current.approvals.loadApprovals();
    });

    // 在 A 尚未返回时立刻切换到账户 B
    act(() => {
      guard.resetAccount(accountB.address);
    });
    rerender({ acc: accountB });

    // 切换首帧即展示 loading 且无旧地址数据残留
    expect(result.current.approvals.isLoading).toBe(true);
    expect(result.current.approvals.displaySortedContractList).toEqual([]);
    expect(result.current.approvals.displaySortedAssetApprovalList).toEqual([]);
    expect(result.current.eip7702.isLoading).toBe(true);
    expect(result.current.eip7702.data).toEqual([]);

    let loadBPromise: Promise<void>;
    act(() => {
      loadBPromise = result.current.approvals.loadApprovals();
    });

    // B 先返回
    await act(async () => {
      chainsB.resolve([{ id: 'eth' }]);
      rpcB.resolve('0xef0100bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
      await loadBPromise!;
      await Promise.resolve();
    });

    expect(result.current.approvals.isLoading).toBe(false);
    expect(
      result.current.approvals.displaySortedContractList.map(i => i.id),
    ).toEqual(['0xspenderB']);
    expect(
      result.current.approvals.displaySortedAssetApprovalList.map(i => i.name),
    ).toEqual(['BBB']);
    expect(
      result.current.eip7702.data.map(i => i.delegatedAddress.toLowerCase()),
    ).toEqual(['0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb']);

    // 随后慢请求 A 返回，绝对不能覆盖 B 的任何 Tab 数据或 loading 状态
    await act(async () => {
      chainsA.resolve([{ id: 'eth' }]);
      rpcA.resolve('0xef0100aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
      await loadAPromise!;
      await Promise.resolve();
    });

    expect(
      result.current.approvals.displaySortedContractList.map(i => i.id),
    ).toEqual(['0xspenderB']);
    expect(
      result.current.approvals.displaySortedAssetApprovalList.map(i => i.name),
    ).toEqual(['BBB']);
    expect(
      result.current.eip7702.data.map(i => i.delegatedAddress.toLowerCase()),
    ).toEqual(['0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb']);
  });

  it('clears header filter/search, tabs selection, focused detail sheet, and avoids duplicate mount fetch in ApprovalsScreen', async () => {
    mockUsedChainList.mockResolvedValue([]);
    mockRequestETHRpc.mockResolvedValue('0x');

    // 预置搜索态、Assets Tab 与勾选/聚焦状态
    const stateHarness = renderHook(() => ({
      headerFilter: useApprovalsHeaderState(s => s.filterType),
      headerSearchKw: useApprovalsHeaderState(s => s.searchKw),
      headerIsSearching: useApprovalsHeaderState(s => s.isSearching),
      revoke: useRevokeApprovals(),
      focused: useFocusedApprovalOnApprovals(),
    }));
    act(() => {
      setApprovalsHeaderState({
        filterType: FILTER_TYPES.assets,
        searchKw: 'usdc',
        isSearching: true,
      });
    });

    const view = render(<ApprovalsScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    // 首次挂载仅触发 1 次 usedChainList，无多 Tab 双发
    expect(mockUsedChainList).toHaveBeenCalledTimes(1);
    expect(mockUsedChainList).toHaveBeenCalledWith(accountA.address);

    // 切换路由账户 A -> B：同步重置 filter/search/isSearching 并驱动 Tabs.Container.jumpToTab('contract')
    mockRouteParams = { account: accountB };
    view.rerender(<ApprovalsScreen />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(stateHarness.result.current.headerFilter).toBe(
      FILTER_TYPES.contract,
    );
    expect(stateHarness.result.current.headerSearchKw).toBe('');
    expect(stateHarness.result.current.headerIsSearching).toBe(false);
    expect(
      stateHarness.result.current.focused.focusedContractApproval,
    ).toBeNull();
    expect(stateHarness.result.current.focused.focusedAssetApproval).toBeNull();
    expect(mockJumpToTab).toHaveBeenCalledWith(FILTER_TYPES.contract);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'Approvals',
      accountB,
    );
    expect(mockUsedChainList).toHaveBeenCalledTimes(2);
    expect(mockUsedChainList).toHaveBeenLastCalledWith(accountB.address);

    // 空账户（无可用授权地址）时渲染兜底空态不崩溃
    mockRouteParams = { account: undefined };
    view.rerender(<ApprovalsScreen />);
    expect(view.getByTestId('approvals-empty-account')).toBeTruthy();

    view.unmount();
    stateHarness.unmount();
  });

  it('settles promptly and skips remaining queued tasks when aborted mid-queue (> concurrency chains)', async () => {
    const guard = createAccountScopedRequestGuard(accountA.address);

    // 25 条链 => 50 个 NFT+Token 任务（大于 PQueue concurrency=40，必然存在 10 个排队任务）
    const manyChains = Array.from({ length: 25 }, (_, i) => ({
      id: `chain-${i}`,
    }));
    const manyEip7702Chains = Array.from(
      { length: 12 },
      (_, i) => `CHAIN_${i}` as CHAINS_ENUM,
    );

    mockUsedChainList.mockResolvedValue(manyChains);
    // 让前 40 个并发任务与前 10 个 EIP-7702 RPC 全部保持 pending（永不 resolve）
    mockUserNFTAuthorizedList.mockImplementation(() => new Promise(() => {}));
    mockTokenAuthorizedList.mockImplementation(() => new Promise(() => {}));
    mockRequestETHRpc.mockImplementation(() => new Promise(() => {}));

    const { result, unmount } = renderHook(() => {
      const approvals = useApprovalsPageOnTop({
        account: accountA,
        requestGuard: guard,
      });
      const eip7702 = useEIP7702ApprovalsQuery({
        isActive: true,
        account: accountA,
        supportedChains: manyEip7702Chains,
        requestGuard: guard,
      });
      return { approvals, eip7702 };
    });

    let settled = false;
    let loadPromise!: Promise<void>;
    act(() => {
      loadPromise = result.current.approvals.loadApprovals().then(() => {
        settled = true;
      });
    });

    // 等 usedChainList 解析并让首批任务进入并发执行、剩余任务滞留队列
    for (let i = 0; i < 6; i += 1) {
      await Promise.resolve();
    }

    const nftCallsBeforeAbort = mockUserNFTAuthorizedList.mock.calls.length;
    const tokenCallsBeforeAbort = mockTokenAuthorizedList.mock.calls.length;
    const rpcCallsBeforeAbort = mockRequestETHRpc.mock.calls.length;
    expect(nftCallsBeforeAbort + tokenCallsBeforeAbort).toBe(40);
    expect(rpcCallsBeforeAbort).toBe(10);

    const removeListenerSpy = jest.spyOn(
      AbortSignal.prototype,
      'removeEventListener',
    );
    try {
      // 切址触发 abort：即使首批在途 Promise 永不 resolve，loadApprovals 与 checkEIP7702Delegation 都必须立刻 settle 并进入 finally 清理监听，且排队任务绝不执行
      await act(async () => {
        guard.resetAccount(accountB.address);
        await loadPromise;
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(settled).toBe(true);
      expect(removeListenerSpy).toHaveBeenCalledTimes(2);
      expect(
        mockUserNFTAuthorizedList.mock.calls.length +
          mockTokenAuthorizedList.mock.calls.length,
      ).toBe(40);
      expect(mockRequestETHRpc.mock.calls.length).toBe(10);
    } finally {
      removeListenerSpy.mockRestore();
    }

    unmount();
  });

  it('preserves existing approvals when same-account refresh fails instead of showing empty state', async () => {
    const guard = createAccountScopedRequestGuard(accountA.address);
    mockUsedChainList.mockResolvedValueOnce([{ id: 'eth' }]);
    mockUserNFTAuthorizedList.mockResolvedValue([]);
    mockTokenAuthorizedList.mockResolvedValue([
      {
        id: 'token-a',
        symbol: 'AAA',
        chain: 'eth',
        logo_url: '',
        balance: 1,
        spenders: [
          {
            id: '0xspenderA',
            protocol: { name: 'RouterA', logo_url: '' },
            risk_level: 'safe',
            value: 1,
          },
        ],
      },
    ]);

    const { result, rerender, unmount } = renderHook(
      ({ account }: { account: Account }) =>
        useApprovalsPageOnTop({
          isTestnet: false,
          account,
          requestGuard: guard,
        }),
      { initialProps: { account: accountA } },
    );

    await act(async () => {
      await result.current.loadApprovals();
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.displaySortedContractList.map(i => i.id)).toEqual([
      '0xspenderA',
    ]);
    expect(
      result.current.displaySortedAssetApprovalList.map(i => i.name),
    ).toEqual(['AAA']);

    // 同账户下拉刷新或返回页重刷时 usedChainList 失败，必须保留已有授权列表
    mockUsedChainList.mockRejectedValueOnce(new Error('network timeout'));
    await act(async () => {
      await result.current.loadApprovals();
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.displaySortedContractList.map(i => i.id)).toEqual([
      '0xspenderA',
    ]);
    expect(
      result.current.displaySortedAssetApprovalList.map(i => i.name),
    ).toEqual(['AAA']);

    // 切到新账户 B 首次加载失败，应退出骨架屏而非无限 loading
    mockUsedChainList.mockRejectedValueOnce(new Error('network timeout'));
    act(() => {
      guard.resetAccount(accountB.address);
      rerender({ account: accountB });
    });
    await act(async () => {
      await result.current.loadApprovals();
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.displaySortedContractList).toEqual([]);

    unmount();
  });

  it('does not re-render useApprovalsPageOnTop when focused approval or revoke selection changes', () => {
    const guard = createAccountScopedRequestGuard(accountA.address);
    let topRenderCount = 0;

    const { unmount: unmountTop } = renderHook(() => {
      topRenderCount += 1;
      return useApprovalsPageOnTop({
        isTestnet: false,
        account: accountA,
        requestGuard: guard,
      });
    });

    const controls = renderHook(() => ({
      focused: useFocusedApprovalOnApprovals(),
      revoke: useRevokeApprovals(),
    }));

    const baselineRenders = topRenderCount;

    act(() => {
      controls.result.current.focused.toggleFocusedContractItem({
        contractItem: {
          id: '0xspenderA',
          name: 'RouterA',
          chain: 'eth',
          list: [],
        } as any,
      });
    });
    act(() => {
      controls.result.current.focused.toggleFocusedContractItem({
        contractItemToBlur: {
          id: '0xspenderA',
          name: 'RouterA',
          chain: 'eth',
          list: [],
        } as any,
      });
    });
    act(() => {
      controls.result.current.revoke.resetRevokeMaps('contract');
    });

    expect(topRenderCount).toBe(baselineRenders);

    controls.unmount();
    unmountTop();
  });

  it('debounces search input before re-rendering useApprovalsPageOnTop and clears immediately on reset', () => {
    jest.useFakeTimers();
    try {
      const guard = createAccountScopedRequestGuard(accountA.address);
      let topRenderCount = 0;

      const { result, rerender, unmount } = renderHook(() => {
        topRenderCount += 1;
        return useApprovalsPageOnTop({
          isTestnet: false,
          account: accountA,
          requestGuard: guard,
        });
      });

      const initialCtx = result.current;
      rerender({});
      expect(result.current).toBe(initialCtx);

      const baselineRenders = topRenderCount;
      // 连续按键期间只更新顶栏 raw searchKw，根 Hook 零重绘
      act(() => {
        setApprovalsHeaderState({ searchKw: 'u' });
        setApprovalsHeaderState({ searchKw: 'us' });
        setApprovalsHeaderState({ searchKw: 'usd' });
        setApprovalsHeaderState({ searchKw: 'usdc' });
      });
      expect(topRenderCount).toBe(baselineRenders);
      expect(result.current.searchKw).toBe('');

      // 防抖到期后一次性落盘并触发 1 次重绘
      act(() => {
        jest.advanceTimersByTime(APPROVALS_SEARCH_DEBOUNCE_MS);
      });
      expect(topRenderCount).toBe(baselineRenders + 1);
      expect(result.current.searchKw).toBe('usdc');

      // 清空搜索时立刻同步清零，不等 250ms
      act(() => {
        setApprovalsHeaderState({ searchKw: '' });
      });
      expect(result.current.searchKw).toBe('');

      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('uses externally debounced searchKeyword directly in EIP-7702 without double-debouncing', async () => {
    mockRequestETHRpc.mockResolvedValue(
      '0xef0100bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    );
    // 模拟内部 useDebouncedValue 仍在防抖延迟期（尚未产出新值）
    mockUseDebouncedValue.mockReturnValue('');
    try {
      const guard = createAccountScopedRequestGuard(accountA.address);
      const supportedChains = [CHAINS_ENUM.ETH];
      const { result, rerender, unmount } = renderHook(
        ({ searchKeyword }: { searchKeyword?: string }) =>
          useEIP7702ApprovalsQuery({
            isActive: true,
            account: accountA,
            supportedChains,
            searchKeyword,
            requestGuard: guard,
          }),
        { initialProps: { searchKeyword: '' } },
      );

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(result.current.data).toHaveLength(1);

      // 外部传入不匹配关键词应立刻过滤生效，无需再等内部 debounce
      rerender({ searchKeyword: 'zzzz' });
      expect(result.current.data).toHaveLength(0);

      // 外部清空关键词应立刻恢复完整列表
      rerender({ searchKeyword: '' });
      expect(result.current.data).toHaveLength(1);

      unmount();
    } finally {
      mockUseDebouncedValue.mockImplementation((v: unknown) => v);
    }
  });
});
