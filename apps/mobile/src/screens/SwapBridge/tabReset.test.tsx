import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { Provider, useSetAtom } from 'jotai';
import { CHAINS_ENUM } from '@/types/chain';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import type { Account } from '@/core/startupServices/preference';
import { openapi } from '@/core/request';
import { eventBus, EVENTS } from '@/utils/events';
import { apiProvider } from '@/core/apis';
import { refreshIdAtom } from '../Swap/hooks/atom';
import { useSwapHistory } from '../Swap/hooks/history';
import { useQuoteMethods } from '../Swap/hooks/quote';
import { useTokenPair } from '../Swap/hooks/token';
import type { AmountSliderControl } from './hooks/useAmountSlider';
import { useBridge } from '../Bridge/hooks/token';
import {
  getQuoteList as getBridgeQuotes,
  type BridgeQuoteListItem,
} from '@rabby-wallet/rabby-bridge';
import { getBridgeQuoteApproval } from '../Bridge/utils/bridgeApproval';
import { isSwapBridgeSceneActive } from './sceneActivation';

const mockAccount = { address: '0x123' } as Account;
let mockBridgeAccount = mockAccount;
let mockAutoSlippage = false;
let mockIsWrapToken = false;
const defaultBridgeRoute = {
  chainEnum: CHAINS_ENUM.ETH,
  toChainEnum: CHAINS_ENUM.ARBITRUM,
  toTokenId: 'usdc',
};
let mockBridgeRoute: Partial<typeof defaultBridgeRoute> = defaultBridgeRoute;
const mockBridgeAggregators: { id: string }[] = [];
const mockFromToken = {
  id: 'eth',
  chain: 'eth',
  symbol: 'ETH',
  decimals: 18,
  amount: 100,
  raw_amount_hex_str: '0x56bc75e2d63100000',
  price: 2000,
} as TokenItem;
const mockToToken = { ...mockFromToken, id: 'usdc', symbol: 'USDC', price: 1 };
const mockBridgeToToken = { ...mockToToken, chain: 'arb' };
const mockGetSwapTradeList = jest.fn(async () => ({
  history_list: [{ chain: 'eth', tx_id: '0x123', status: 'Pending' }],
  total_cnt: 1,
}));
const mockGasLevels = [
  {
    level: 'normal',
    price: 1e9,
    front_tx_count: 0,
    estimated_seconds: 1,
    priority_price: 0,
    base_fee: 0,
  },
];
const mockBscFromToken = {
  id: 'bsc',
  chain: 'bsc',
  symbol: 'BNB',
  decimals: 18,
  amount: 2,
  raw_amount_hex_str: '0x1bc16d674ec80000',
  price: 600,
} as TokenItem;
const mockBscGasLevels = [
  {
    level: 'normal',
    price: 5e7,
    front_tx_count: 0,
    estimated_seconds: 3,
    priority_price: 0,
    base_fee: 0,
  },
];
const mockSwapService = {
  getSelectedChain: () => CHAINS_ENUM.ETH,
  getSelectedFromToken: () => mockFromToken,
  getSelectedToToken: () => mockToToken,
  setSelectedChain: jest.fn(),
  setSelectedFromToken: jest.fn(),
  setSelectedToToken: jest.fn(),
};

// Hook unit tests: keep form state, async cancellation and debounce real;
// isolate service/settings dependencies and network work, not native gestures.
jest.mock('../Swap/swapServiceDependencies', () => ({
  useSwapService: () => mockSwapService,
}));
jest.mock('@/core/request', () => ({
  openapi: {
    getSwapTradeList: () => mockGetSwapTradeList(),
    getToken: jest.fn(async (_address, chain, id) =>
      chain === 'bsc' && id === 'bsc'
        ? mockBscFromToken
        : chain === 'arb'
        ? mockBridgeToToken
        : id === 'eth'
        ? mockFromToken
        : mockToToken,
    ),
    isSameBridgeToken: jest.fn(async () => []),
    getBridgeHistoryList: jest.fn(),
    getRecommendBridgeToChain: jest.fn(),
    suggestSlippage: jest.fn(async () => ({ suggest_slippage: '0.005' })),
  },
}));
jest.mock('@/core/apis', () => ({
  apiProvider: {
    gasMarketV2: jest.fn(async () => mockGasLevels),
  },
}));
jest.mock('@/core/apis/transactions', () => ({
  getGasTokenBalance: jest.fn(),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({ finalSceneCurrentAccount: mockBridgeAccount }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: effect => require('react').useEffect(effect, [effect]),
  useRoute: () => ({
    params: mockBridgeRoute,
  }),
}));
jest.mock('@/hooks/accountChainBalance', () => {
  const fetchOrderedChainList = jest.fn();
  return { useLoadMatteredChainBalances: () => ({ fetchOrderedChainList }) };
});
jest.mock('@/hooks/useChain', () => ({
  useAsyncInitializeChainList: jest.fn(),
}));
jest.mock('@/hooks/miniSignGasStore', () => ({
  useClearMiniGasStateEffect: jest.fn(),
}));
jest.mock('../Swap/hooks/autoSlippageEffect', () => ({
  useAutoSlippageEffect: jest.fn(),
}));
jest.mock('../Swap/hooks/slippage', () => {
  const setSlippage = jest.fn();
  return {
    useSlippageStore: () => ({
      slippage: '1',
      autoSlippage: mockAutoSlippage,
      setSlippage,
    }),
    getSwapAutoSlippageValue: () => '1',
  };
});
jest.mock('../Swap/hooks/settings', () => {
  const setSwapSortIncludeGasFee = jest.fn();
  return { useSwapSettings: () => ({ setSwapSortIncludeGasFee }) };
});
jest.mock('../Swap/components/LowCreditModal', () => ({
  useLowCreditState: () => ({}),
}));
jest.mock('../Swap/hooks/quote', () => {
  const methods = {
    getAllQuotes: jest.fn(async () => []),
    validSlippage: jest.fn(async () => ({ is_valid: true })),
  };
  return { useQuoteMethods: () => methods };
});
jest.mock('../Bridge/hooks/atom', () => {
  const chains = ['ETH', 'ARBITRUM'];
  return {
    useBridgeSupportedChains: () => chains,
    useAggregatorsList: () => mockBridgeAggregators,
  };
});
jest.mock('../Bridge/utils/bridgeApproval', () => ({
  getBridgeQuoteApproval: jest.fn(),
}));
jest.mock('@rabby-wallet/rabby-bridge', () => ({
  getQuoteList: jest.fn(async () => []),
}));
jest.mock('@rabby-wallet/rabby-swap', () => ({
  WrapTokenAddressMap: {},
  isSwapWrapToken: jest.fn(() => mockIsWrapToken),
  isStableTokenPair: () => false,
  isNativeAndDerivativeTokenPair: () => false,
}));
jest.mock('@/constant/swap', () => ({
  SWAP_SUPPORT_CHAINS: ['ETH'],
  getChainDefaultToken: chain =>
    chain === 'ARBITRUM' ? mockBridgeToToken : mockFromToken,
  getDefaultSwapToTokenItem: () => mockToToken,
}));
jest.mock('@/utils/chain', () => {
  const {
    DEFAULT_CHAIN_LIST: chains,
  } = require('@/constant/default-chain-data');
  const byEnum = chain => chains.find((item: any) => item.enum === chain);
  return {
    findChainByEnum: (chain, options) =>
      byEnum(chain) ||
      (options?.fallback
        ? byEnum(options.fallback === true ? 'ETH' : options.fallback)
        : null),
    findChainByServerID: id =>
      chains.find((chain: any) => chain.serverId === id),
    findChain: ({ enum: chain }) => byEnum(chain),
  };
});
jest.mock('@/utils/token', () => ({
  getTokenSymbol: token => token.symbol,
  isTokenMarketClosed: () => false,
}));
jest.mock('@/utils/tempo', () => ({
  isTempoChain: () => false,
  convert18RawToTokenRaw: value => value,
}));
jest.mock('@/utils/number', () => ({
  formatTokenAmountInput: value => value,
  formatUsdValue: String,
}));
jest.mock('@/screens/GasAccount/utils/depositFlowRuntime', () => ({
  isGasAccountDepositFlowActive: () => false,
}));

function Wrapper({ children }: React.PropsWithChildren) {
  return <Provider>{children}</Provider>;
}

type SceneProps = { activeTab: 'swap' | 'bridge'; focused: boolean };

beforeEach(() => {
  jest.useFakeTimers();
  mockBridgeAccount = mockAccount;
  mockAutoSlippage = false;
  mockIsWrapToken = false;
  mockBridgeRoute = defaultBridgeRoute;
  mockBridgeAggregators.length = 0;
  jest.mocked(getBridgeQuotes).mockClear();
  jest.mocked(openapi.suggestSlippage).mockClear();
  const { getAllQuotes, validSlippage } =
    renderHook(useQuoteMethods).result.current;
  jest.mocked(getAllQuotes).mockClear();
  jest.mocked(validSlippage).mockClear();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function settle() {
  await act(async () => {});
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
}

it('polls pending Swap history without restarting the current quote', async () => {
  const { result } = renderHook(
    () => ({
      pair: useTokenPair({ account: mockAccount }),
      history: useSwapHistory(),
      refreshQuotes: useSetAtom(refreshIdAtom),
    }),
    { wrapper: Wrapper },
  );
  const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
  jest.mocked(getAllQuotes).mockClear();
  await settle();
  act(() => result.current.pair.handleAmountChange('1'));
  await settle();
  await settle();
  expect(getAllQuotes).toHaveBeenCalledWith(
    expect.objectContaining({ payAmount: '1' }),
  );
  const quoteId = result.current.pair.quoteRequestId;
  jest.mocked(getAllQuotes).mockClear();
  mockGetSwapTradeList.mockClear();
  mockGetSwapTradeList.mockResolvedValueOnce({
    history_list: [{ chain: 'eth', tx_id: '0x123', status: 'Finished' }],
    total_cnt: 1,
  });

  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  await settle(); // Allow a wrongly scheduled quote to pass its debounce.
  expect(mockGetSwapTradeList).toHaveBeenCalledTimes(1);
  expect(result.current.history.txList?.list?.[0].status).toBe('Finished');
  expect(getAllQuotes).not.toHaveBeenCalled();
  expect(result.current.pair.quoteRequestId).toBe(quoteId);
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(mockGetSwapTradeList).toHaveBeenCalledTimes(1);

  act(() => result.current.refreshQuotes(n => n + 1));
  await settle();
  expect(getAllQuotes).toHaveBeenCalledTimes(1);
});

function tapSliderAt(slider: AmountSliderControl, percent: number) {
  act(() => {
    slider.start();
    slider.finish(percent);
  });
}

describe('Swap tab form reset', () => {
  function setup() {
    return renderHook(
      ({ activeTab, focused }: SceneProps) =>
        useTokenPair({
          account: mockAccount,
          active: isSwapBridgeSceneActive({
            activeTab,
            scene: 'swap',
            screenFocused: focused,
          }),
          tabSelected: activeTab === 'swap',
        }),
      { initialProps: { activeTab: 'swap', focused: true }, wrapper: Wrapper },
    );
  }

  it('clears the form and quote UI on tab switch, preserving the pair', async () => {
    const { result, rerender } = setup();
    await settle();
    act(() => {
      result.current.amountSlider.start();
      result.current.amountSlider.finish(100);
      result.current.openQuotesList();
      result.current.setActiveProvider({ name: 'test' } as never);
    });
    expect(result.current.payAmount).toBe('99.999');
    act(() => result.current.amountSlider.start());
    expect(result.current.passGasPrice).toBe(true);
    expect(result.current.amountSlider.pending).toBe(true);
    expect(result.current.quotesListVisible).toBe(true);

    rerender({ activeTab: 'bridge', focused: true });
    expect(result.current).toMatchObject({
      payAmount: '',
      amountSlider: { percent: 0, pending: false },
      swapUseSlider: false,
      passGasPrice: false,
      quotesListVisible: false,
      quoteList: [],
      currentProvider: undefined,
    });
    rerender({ activeTab: 'swap', focused: true });
    act(() => result.current.amountSlider.finish(75)); // 旧标签页迟到的松手事件。
    await settle();
    expect(result.current.payAmount).toBe('');
    expect(result.current.amountSlider.percent).toBe(0);
    expect(result.current.payToken?.id).toBe(mockFromToken.id);
    expect(result.current.receiveToken?.id).toBe(mockToToken.id);
    expect(result.current.chain).toBe(CHAINS_ENUM.ETH);
  });

  it('invalidates the old quote on touch and requests only the released amount', async () => {
    const { result } = setup();
    const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
    await settle();
    act(() => result.current.handleAmountChange('12'));
    await settle();
    act(() => result.current.setActiveProvider({ name: 'old' } as never));
    const oldRequest = jest.mocked(getAllQuotes).mock.lastCall![0];
    const oldQuoteBlocked = result.current.isQuoteBlockedBySlider;
    expect(oldQuoteBlocked()).toBe(false);
    jest.mocked(getAllQuotes).mockClear();

    act(() => {
      result.current.amountSlider.start();
      expect(oldQuoteBlocked()).toBe(true); // 按钮禁用前，旧报价就已失效。
    });
    expect(result.current.currentProvider).toBeUndefined();
    act(() => oldRequest.setQuote({ name: 'old' } as never));
    expect(result.current.quoteLoading).toBe(true);
    expect(result.current.payAmount).toBe('12');
    expect(result.current.amountSlider.previewAmount(50)).toBe('50');
    await act(async () => {
      jest.advanceTimersByTime(21_000);
    });
    expect(getAllQuotes).not.toHaveBeenCalled();
    expect(result.current.currentProvider).toBeUndefined();
    expect(result.current.quoteList).toEqual([]);

    act(() => result.current.amountSlider.finish(50));
    await settle();
    expect(result.current.payAmount).toBe('50');
    expect(oldQuoteBlocked()).toBe(true); // 松手后才构建完成的旧交易。
    expect(result.current.isQuoteBlockedBySlider()).toBe(false);
    expect(getAllQuotes).toHaveBeenCalledTimes(1);
    expect(getAllQuotes).toHaveBeenLastCalledWith(
      expect.objectContaining({ payAmount: '50' }),
    );

    // 拖动中报价过期，松手回到原金额也要重新询价。
    act(() => result.current.amountSlider.start());
    await act(async () => {
      jest.advanceTimersByTime(21_000);
    });
    expect(getAllQuotes).toHaveBeenCalledTimes(1);
    act(() => result.current.amountSlider.finish(50));
    await settle();
    expect(getAllQuotes).toHaveBeenCalledTimes(2);
    act(() => result.current.amountSlider.start());
    act(() => result.current.amountSlider.finish(0));
    await settle();
    expect(result.current.payAmount).toBe('0');
    expect(getAllQuotes).toHaveBeenCalledTimes(2);
  });

  it('drops a late release after typing, changing pay token, or leaving the screen', async () => {
    const { result, rerender } = setup();
    await settle();
    act(() => result.current.amountSlider.start());
    act(() => result.current.handleAmountChange('2'));
    act(() => result.current.amountSlider.finish(90));
    expect(result.current.payAmount).toBe('2');
    act(() => result.current.amountSlider.start());
    act(() => result.current.setPayToken(mockToToken));
    act(() => result.current.amountSlider.finish(90));
    expect(result.current.payAmount).toBe('2');
    act(() => result.current.amountSlider.start());
    rerender({ activeTab: 'swap', focused: false });
    act(() => result.current.amountSlider.finish(90));
    expect(result.current.amountSlider.pending).toBe(false);
    expect(result.current.payAmount).toBe('2');
  });

  it('ignores a release after the receive token changes in the same event', async () => {
    const { result } = setup();
    await settle();
    act(() => {
      result.current.handleAmountChange('2');
      result.current.amountSlider.start();
      result.current.setReceiveToken({ ...mockToToken, id: 'dai' });
      result.current.amountSlider.finish(80);
    });
    expect(result.current.payAmount).toBe('2');
    expect(result.current.amountSlider.pending).toBe(false);
  });

  it('can release after navigation reselects the same token by ID only', async () => {
    const { result } = setup();
    await settle();
    const requests = jest.mocked(openapi.getToken).mock.calls.length;
    act(() =>
      result.current.setPayToken({
        ...mockFromToken,
        amount: 0,
        raw_amount_hex_str: undefined,
      }),
    );
    expect(result.current.payToken?.amount).toBe(100);
    tapSliderAt(result.current.amountSlider, 50);
    expect(result.current.payAmount).toBe('50');
    expect(result.current.payToken?.amount).toBe(100);
    expect(openapi.getToken).toHaveBeenCalledTimes(requests);
  });

  it('keeps typed amount and exits pending when balance request fails after slider release', async () => {
    const empty = { ...mockFromToken, amount: 0, raw_amount_hex_str: '0x0' };
    const initial = jest
      .spyOn(mockSwapService, 'getSelectedFromToken')
      .mockReturnValue(empty);
    const balance = deferred<TokenItem>();
    jest.mocked(openapi.getToken).mockReturnValueOnce(balance.promise);
    const { result } = setup();
    const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
    initial.mockRestore();
    jest.mocked(getAllQuotes).mockClear();

    act(() => result.current.handleAmountChange('3'));
    tapSliderAt(result.current.amountSlider, 25);
    expect(result.current.payAmount).toBe('3');
    expect(result.current.amountSlider.pending).toBe(true);

    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => balance.reject(new Error('network error')));
    await settle();
    errorSpy.mockRestore();

    expect(result.current.amountSlider.pending).toBe(false);
    expect(result.current.payAmount).toBe('3');
    expect(getAllQuotes).toHaveBeenLastCalledWith(
      expect.objectContaining({ payAmount: '3' }),
    );
  });

  it.each(['pay', 'receive then reverse'] as const)(
    'keeps the first slider release for a picker row with a placeholder zero (%s)',
    async selection => {
      const { result } = setup();
      await settle();
      const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
      jest.mocked(getAllQuotes).mockClear();
      const funded = { ...mockFromToken, id: 'dai' };
      const row = {
        ...funded,
        owner_addr: mockAccount.address,
        amount: 0,
        raw_amount_hex_str: '0x0',
      };
      const balance = deferred<TokenItem>();
      const getToken = jest.mocked(openapi.getToken);
      if (selection === 'receive then reverse') {
        getToken.mockReturnValueOnce(balance.promise);
        act(() => result.current.setReceiveToken(row));
      }
      getToken.mockReturnValueOnce(balance.promise);
      act(() => {
        if (selection === 'pay') {
          result.current.setPayToken(row);
        } else {
          result.current.exchangeToken();
        }
      });
      tapSliderAt(result.current.amountSlider, 25);
      await settle();
      expect(result.current.amountSlider.percent).toBe(25);
      expect(result.current.payAmount).toBe('');
      expect(getAllQuotes).not.toHaveBeenCalled();

      await act(async () => balance.resolve(funded));
      await settle();
      expect(result.current.payAmount).toBe('25');
      expect(result.current.amountSlider.percent).toBe(25);
      await settle();
      expect(getAllQuotes).toHaveBeenCalledTimes(1);
      expect(getAllQuotes).toHaveBeenCalledWith(
        expect.objectContaining({
          payAmount: '25',
          payToken: expect.objectContaining({ id: funded.id }),
        }),
      );
    },
  );

  it('never uses a picker balance owned by another wallet', async () => {
    const { result } = setup();
    await settle();
    const otherWalletToken = { ...mockToToken, owner_addr: '0x456' };
    act(() =>
      result.current.setPayToken(otherWalletToken, mockAccount.address),
    );
    tapSliderAt(result.current.amountSlider, 50);
    expect(result.current.payAmount).toBe('');
    await settle();
    expect(result.current.payAmount).toBe('50');
  });

  it.each([true, false])(
    'applies late Gas only to a committed Max (still Max: %s)',
    async stillMax => {
      const gas = deferred<typeof mockGasLevels>();
      jest.mocked(apiProvider.gasMarketV2).mockReturnValueOnce(gas.promise);
      const { result } = setup();
      const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
      await settle();
      tapSliderAt(result.current.amountSlider, 100);
      expect(result.current.payAmount).toBe('100');
      if (!stillMax) {
        act(() => result.current.handleAmountChange('3'));
      }
      await act(async () => gas.resolve(mockGasLevels));
      await settle();
      const expected = stillMax ? '99.999' : '3';
      expect(result.current.payAmount).toBe(expected);
      expect(result.current.passGasPrice).toBe(stillMax);
      expect(getAllQuotes).toHaveBeenLastCalledWith(
        expect.objectContaining({ payAmount: expected }),
      );
    },
  );

  it('uses the current wallet balance when a saved token carries a different amount', async () => {
    jest.mocked(openapi.getToken).mockResolvedValueOnce({
      ...mockFromToken,
      amount: 2,
      raw_amount_hex_str: '0x1bc16d674ec80000',
    });
    const { result } = setup();
    tapSliderAt(result.current.amountSlider, 50);
    expect(result.current.payAmount).toBe('');
    await settle();
    expect(result.current.payAmount).toBe('1');
  });

  it('discards the old drag and waits for the new account balance', async () => {
    const nextAccount = { ...mockAccount, address: '0x456' };
    const { result, rerender } = renderHook(
      (account: Account) => useTokenPair({ account }),
      { initialProps: mockAccount, wrapper: Wrapper },
    );
    await settle();
    act(() => result.current.amountSlider.start());
    rerender(nextAccount);
    act(() => result.current.amountSlider.finish(80));
    expect(result.current.payAmount).toBe('');
    tapSliderAt(result.current.amountSlider, 25);
    expect(result.current.payAmount).toBe('');
    await settle();
    expect(result.current.payAmount).toBe('25');
  });

  it.each([
    ['release', '75'],
    ['hold', '75'],
    ['replace', '20'],
    ['type', '3'],
    ['clear', ''],
    ['zero', ''],
  ] as const)(
    'handles a late Swap balance after %s',
    async (action, expected) => {
      const empty = { ...mockFromToken, amount: 0, raw_amount_hex_str: '0x0' };
      const initial = jest
        .spyOn(mockSwapService, 'getSelectedFromToken')
        .mockReturnValue(empty);
      const balance = deferred<TokenItem>();
      jest.mocked(openapi.getToken).mockReturnValueOnce(balance.promise);
      const { result } = setup();
      initial.mockRestore();
      act(() => result.current.amountSlider.start());
      if (action !== 'hold') {
        act(() => result.current.amountSlider.finish(75));
        expect(result.current.amountSlider.percent).toBe(75);
        expect(result.current.payAmount).toBe('');
      }
      if (action === 'replace') {
        tapSliderAt(result.current.amountSlider, 20);
      }
      if (action === 'clear' || action === 'type') {
        act(() =>
          result.current.handleAmountChange(action === 'clear' ? '' : '3'),
        );
      }
      await act(async () =>
        balance.resolve(action === 'zero' ? empty : mockFromToken),
      );
      await settle();
      if (action === 'hold') {
        expect(result.current.payAmount).toBe('');
        expect(result.current.amountSlider.previewAmount(75)).toBe('75');
        act(() => result.current.amountSlider.finish(75));
      }
      expect(result.current.payAmount).toBe(expected);
      if (action === 'zero') {
        tapSliderAt(result.current.amountSlider, 100);
        act(() =>
          eventBus.emit(EVENTS.RELOAD_TX, {
            addressList: [mockAccount.address],
          }),
        );
        await settle();
        expect(result.current.payToken?.amount).toBe(100);
        expect(result.current.payAmount).toBe('');
        expect(result.current.amountSlider.percent).toBe(0);
      }
    },
  );

  it('preserves amount and slider when returning from another screen', async () => {
    const { result, rerender } = setup();
    await settle();
    tapSliderAt(result.current.amountSlider, 37);
    const amount = result.current.payAmount;
    expect(Number(amount)).toBeGreaterThan(0);
    rerender({ activeTab: 'swap', focused: false });
    expect(result.current.payAmount).toBe(amount);
    expect(result.current.amountSlider.percent).toBe(37);
    rerender({ activeTab: 'swap', focused: true });
    await settle();
    expect(result.current.payAmount).toBe(amount);
    expect(result.current.amountSlider.percent).toBe(37);
  });
  it('drops the previous chain gasList until the new chain gasMarket resolves', async () => {
    const { result } = setup();
    await settle();
    expect(result.current.gasList).toEqual(mockGasLevels);

    const bscGas = deferred<typeof mockBscGasLevels>();
    jest.mocked(apiProvider.gasMarketV2).mockImplementation(async params => {
      if ('chainId' in params && params.chainId === 'bsc') {
        return bscGas.promise;
      }
      return mockGasLevels;
    });

    try {
      act(() => {
        result.current.switchChain(CHAINS_ENUM.BSC);
        result.current.setPayToken(mockBscFromToken, mockAccount.address);
      });
      await act(async () => {});

      expect(result.current.gasList).toBeUndefined();
      tapSliderAt(result.current.amountSlider, 100);
      expect(result.current.payAmount).toBe('2');
      expect(result.current.passGasPrice).toBe(false);

      await act(async () => bscGas.resolve(mockBscGasLevels));
      await settle();

      expect(result.current.gasList).toEqual(mockBscGasLevels);
      expect(result.current.passGasPrice).toBe(true);
      expect(result.current.payAmount).not.toBe('2');
      expect(Number(result.current.payAmount)).toBeGreaterThan(1.999);
    } finally {
      jest
        .mocked(apiProvider.gasMarketV2)
        .mockImplementation(async () => mockGasLevels);
    }
  });
});

describe('Bridge tab form reset', () => {
  function setup() {
    return renderHook(
      ({ activeTab, focused }: SceneProps) =>
        useBridge({
          active: isSwapBridgeSceneActive({
            activeTab,
            scene: 'bridge',
            screenFocused: focused,
          }),
          tabSelected: activeTab === 'bridge',
        }),
      {
        initialProps: { activeTab: 'bridge', focused: true },
        wrapper: Wrapper,
      },
    );
  }

  function bridgeQuote(toAmount: number): BridgeQuoteListItem {
    const bridge = { id: 'test', name: 'Test', logo_url: 'test.png' };
    const fee = { raw_amount_hex_str: '0x0', usd_value: 0 };
    return {
      bridge,
      bridge_id: bridge.id,
      aggregator: { ...bridge, bridge_list: [bridge] },
      to_token_amount: toAmount,
      to_token_raw_amount: toAmount,
      to_token_raw_amount_hex_str: '0x' + toAmount.toString(16),
      gas_fee: fee,
      protocol_fee: fee,
      rabby_fee: fee,
      duration: 1,
      routePath: '',
      approve_contract_id: '',
      quote_key: {},
    };
  }

  it('waits for the source balance when a picker row has an owner but no loaded balance', async () => {
    const { result } = setup();
    await settle();
    const balance = deferred<TokenItem>();
    jest.mocked(openapi.getToken).mockReturnValueOnce(balance.promise);
    const row = {
      ...mockFromToken,
      id: 'new-token',
      owner_addr: mockAccount.address,
      amount: 0,
      raw_amount_hex_str: undefined,
    };
    act(() => result.current.setFromToken(row));
    tapSliderAt(result.current.amountSlider, 25);
    expect(result.current.amountSlider.pending).toBe(true);
    expect(result.current.amount).toBe('');
    await act(async () => balance.resolve({ ...mockFromToken, id: row.id }));
    await settle();
    expect(result.current.amount).toBe('25');

    act(() => result.current.amountSlider.start());
    act(() => result.current.switchToken());
    act(() => result.current.amountSlider.finish(80));
    expect(result.current.fromChain).toBe(CHAINS_ENUM.ARBITRUM);
    expect(result.current.amount).toBe('');
    expect(result.current.dragging).toBe(false);
  });

  it('keeps an active source drag when Bridge discovers its initial destination', async () => {
    mockBridgeRoute = { chainEnum: CHAINS_ENUM.ETH };
    const history =
      deferred<Awaited<ReturnType<typeof openapi.getBridgeHistoryList>>>();
    jest
      .mocked(openapi.getBridgeHistoryList)
      .mockReturnValueOnce(history.promise);
    jest
      .mocked(openapi.getRecommendBridgeToChain)
      .mockResolvedValueOnce({ to_chain_id: 'arb' });
    const { result } = setup();
    await settle();
    expect(result.current.toChain).toBeUndefined();
    act(() => result.current.amountSlider.start());
    const gestureKey = result.current.amountSlider.key;
    await act(async () => history.resolve({ history_list: [], total_cnt: 0 }));
    await settle();
    expect(result.current.toChain).toBe(CHAINS_ENUM.ARBITRUM);
    expect(result.current.amountSlider.key).toBe(gestureKey);
    expect(result.current.dragging).toBe(true);
    expect(result.current.amount).toBe('');
    act(() => result.current.amountSlider.finish(50));
    expect(result.current.amount).toBe('50');
  });

  it('cancels an already scheduled quote on touch, before the button rerenders', async () => {
    mockBridgeAggregators.push({ id: 'test' });
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('12'));
    act(() => {
      result.current.amountSlider.start();
      jest.advanceTimersByTime(300);
    });
    expect(getBridgeQuotes).not.toHaveBeenCalled();
    act(() => result.current.amountSlider.finish(60));
    await settle();
    expect(getBridgeQuotes).toHaveBeenCalledTimes(1);
    expect(
      jest.mocked(getBridgeQuotes).mock.lastCall?.[1].fromTokenRawAmount,
    ).toBe('60000000000000000000');
  });

  it.each([true, false])(
    'keeps Bridge loading across the slippage debounce until the new quote settles (has quote: %s)',
    async hasQuote => {
      mockBridgeAggregators.push({ id: 'test' });
      jest.mocked(getBridgeQuotes).mockResolvedValueOnce([bridgeQuote(2000)]);
      const { result } = setup();
      await settle();
      act(() => result.current.handleAmountChange('1'));
      await settle();
      expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(2000);
      expect(result.current.slippage).toBe('0.5');

      act(() => {
        result.current.setAutoSlippage(false);
        result.current.setSlippage('1');
      });
      expect(result.current).toMatchObject({
        quoteList: [],
        selectedBridgeQuote: undefined,
        quoteLoading: true,
        allQuotesLoaded: false,
      });
      expect(getBridgeQuotes).toHaveBeenCalledTimes(1);

      const next = deferred<BridgeQuoteListItem[]>();
      jest.mocked(getBridgeQuotes).mockReturnValueOnce(next.promise);
      await settle();
      expect(getBridgeQuotes).toHaveBeenCalledTimes(2);
      expect(jest.mocked(getBridgeQuotes).mock.lastCall?.[1].slippage).toBe(
        '0.01',
      );
      expect(result.current.quoteLoading).toBe(true);

      await act(async () => next.resolve(hasQuote ? [bridgeQuote(1999)] : []));
      expect(result.current.quoteLoading).toBe(false);
      expect(result.current.allQuotesLoaded).toBe(true);
      expect(result.current.quoteList).toHaveLength(hasQuote ? 1 : 0);
      expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(
        hasQuote ? 1999 : undefined,
      );
    },
  );

  it.each(['route', 'approval'] as const)(
    'ignores an old %s response and quotes only the released cross-chain amount',
    async late => {
      mockBridgeAggregators.push({ id: 'test' });
      const routes = deferred<BridgeQuoteListItem[]>();
      const approval =
        deferred<Awaited<ReturnType<typeof getBridgeQuoteApproval>>>();
      jest
        .mocked(getBridgeQuotes)
        .mockReturnValueOnce(
          late === 'route'
            ? routes.promise
            : Promise.resolve([bridgeQuote(12)]),
        )
        .mockResolvedValueOnce([bridgeQuote(50)])
        .mockResolvedValueOnce([bridgeQuote(51)]);
      if (late === 'approval') {
        jest
          .mocked(getBridgeQuoteApproval)
          .mockReturnValueOnce(approval.promise);
      }
      const { result } = setup();
      await settle();
      act(() => result.current.handleAmountChange('12'));
      await settle();
      expect(getBridgeQuotes).toHaveBeenCalledTimes(1);
      const oldQuoteBlocked = result.current.isQuoteBlockedBySlider;
      const selectOldRoute = result.current.setSelectedBridgeQuote;
      act(() => {
        result.current.amountSlider.start();
        expect(oldQuoteBlocked()).toBe(true);
      });
      expect(result.current.dragging).toBe(true);
      await act(async () => {
        routes.resolve([bridgeQuote(12)]);
        approval.resolve({
          shouldApproveToken: false,
          shouldTwoStepApprove: false,
        });
      });
      await settle();
      expect(result.current.amount).toBe('12');
      expect(result.current.amountSlider.previewAmount(50)).toBe('50');
      expect(result.current.quoteList).toEqual([]);
      expect(result.current.selectedBridgeQuote).toBeUndefined();
      expect(getBridgeQuotes).toHaveBeenCalledTimes(1);

      act(() => result.current.amountSlider.finish(50));
      await settle();
      expect(result.current.dragging).toBe(false);
      expect(result.current.amount).toBe('50');
      expect(oldQuoteBlocked()).toBe(true);
      expect(result.current.isQuoteBlockedBySlider()).toBe(false);
      expect(getBridgeQuotes).toHaveBeenLastCalledWith(
        'test',
        expect.objectContaining({
          fromChainId: 'eth',
          toChainId: 'arb',
          fromTokenRawAmount: '50000000000000000000',
        }),
        openapi,
      );
      act(() => selectOldRoute({ ...bridgeQuote(12), manualClick: true }));
      expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(50);

      // 按住滑块错过刷新时，即使比例未变也要恢复询价。
      act(() => result.current.amountSlider.start());
      await act(async () => {
        jest.advanceTimersByTime(31000);
      });
      expect(getBridgeQuotes).toHaveBeenCalledTimes(2);
      act(() => result.current.amountSlider.finish(50));
      await settle();
      expect(getBridgeQuotes).toHaveBeenCalledTimes(3);
      expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(51);
      tapSliderAt(result.current.amountSlider, 0);
      await settle();
      expect(result.current.amount).toBe('0');
      expect(getBridgeQuotes).toHaveBeenCalledTimes(3);
    },
  );

  it.each(['release', 'zero', 'type', 'chain', 'account', 'blur'] as const)(
    'scopes a released percentage with a late source balance (%s)',
    async action => {
      const balance = deferred<TokenItem>();
      jest.mocked(openapi.getToken).mockReturnValueOnce(balance.promise);
      const { result, rerender } = setup();
      await settle();
      tapSliderAt(result.current.amountSlider, 75);
      expect(result.current.amount).toBe('');
      expect(result.current.dragging).toBe(false); // 松手后页面恢复滚动。
      expect(result.current.amountSlider.pending).toBe(true);
      if (action === 'type') {
        act(() => result.current.handleAmountChange('3'));
      }
      if (action === 'chain') {
        act(() => result.current.switchToChain(CHAINS_ENUM.BSC));
      }
      if (action === 'account') {
        mockBridgeAccount = { ...mockAccount, address: '0x456' };
        rerender({ activeTab: 'bridge', focused: true });
      }
      if (action === 'blur') {
        rerender({ activeTab: 'bridge', focused: false });
      }
      const empty = { ...mockFromToken, amount: 0, raw_amount_hex_str: '0x0' };
      await act(async () =>
        balance.resolve(action === 'zero' ? empty : mockFromToken),
      );
      await settle();
      expect(result.current.amount).toBe(
        action === 'release' ? '75' : action === 'type' ? '3' : '',
      );
      expect(result.current.amountSlider.pending).toBe(false);
      if (action === 'zero') {
        act(() =>
          eventBus.emit(EVENTS.RELOAD_TX, {
            addressList: [mockAccount.address],
          }),
        );
        await settle();
        expect(result.current.fromToken?.amount).toBe(100);
        expect(result.current.amount).toBe('');
        expect(result.current.amountSlider.percent).toBe(0);
      }
    },
  );

  it.each([true, false])(
    'quotes the gas-adjusted Max only while Max is still selected (%s)',
    async stillMax => {
      const gas = deferred<typeof mockGasLevels>();
      jest.mocked(apiProvider.gasMarketV2).mockReturnValueOnce(gas.promise);
      mockBridgeAggregators.push({ id: 'test' });
      const { result } = setup();
      await settle();
      tapSliderAt(result.current.amountSlider, 100);
      expect(result.current.amount).toBe('100');
      if (!stillMax) {
        tapSliderAt(result.current.amountSlider, 25);
      }
      await act(async () => gas.resolve(mockGasLevels));
      await settle();
      expect(result.current.amount).toBe(stillMax ? '99.999' : '25');
      expect(result.current.passGasPrice).toBe(stillMax);
      expect(
        jest.mocked(getBridgeQuotes).mock.lastCall?.[1].fromTokenRawAmount,
      ).toBe(stillMax ? '99999000000000000000' : '25000000000000000000');
    },
  );

  it('clears the form and quotes on tab switch, preserving the pair', async () => {
    const { result, rerender } = setup();
    await settle();
    act(() => {
      result.current.amountSlider.start();
      result.current.amountSlider.finish(100);
      result.current.setSelectedBridgeQuote({ bridge_id: 'test' } as never);
    });
    expect(result.current.amount).not.toBe('');
    expect(result.current.passGasPrice).toBe(true);

    rerender({ activeTab: 'swap', focused: true });
    expect(result.current).toMatchObject({
      amount: '',
      amountSlider: { percent: 0, pending: false },
      passGasPrice: false,
      quoteList: [],
      selectedBridgeQuote: undefined,
      quoteRefreshCountdown: null,
    });
    rerender({ activeTab: 'bridge', focused: true });
    await settle();
    expect(result.current.amount).toBe('');
    expect(result.current.amountSlider.percent).toBe(0);
    expect(result.current.fromToken?.id).toBe(mockFromToken.id);
    expect(result.current.toToken?.id).toBe(mockBridgeToToken.id);
    expect(result.current.fromChain).toBe(CHAINS_ENUM.ETH);
    expect(result.current.toChain).toBe(CHAINS_ENUM.ARBITRUM);
  });

  it('preserves amount and slider when returning from another screen', async () => {
    const { result, rerender } = setup();
    await settle();
    tapSliderAt(result.current.amountSlider, 37);
    const amount = result.current.amount;
    expect(Number(amount)).toBeGreaterThan(0);
    rerender({ activeTab: 'bridge', focused: false });
    expect(result.current.amount).toBe(amount);
    expect(result.current.amountSlider.percent).toBe(37);
    rerender({ activeTab: 'bridge', focused: true });
    await settle();
    expect(result.current.amount).toBe(amount);
    expect(result.current.amountSlider.percent).toBe(37);
  });

  it('keeps typed amount and exits pending when Bridge balance request fails after slider release', async () => {
    mockBridgeAggregators.push({ id: 'test' });
    const balance = deferred<TokenItem>();
    jest.mocked(openapi.getToken).mockReturnValueOnce(balance.promise);
    const { result } = setup();
    await act(async () => {});

    act(() => result.current.handleAmountChange('3'));
    tapSliderAt(result.current.amountSlider, 25);
    expect(result.current.amount).toBe('3');
    expect(result.current.amountSlider.pending).toBe(true);

    await act(async () => balance.reject(new Error('network error')));
    await settle();

    expect(result.current.amountSlider.pending).toBe(false);
    expect(result.current.amount).toBe('3');
    expect(
      jest.mocked(getBridgeQuotes).mock.lastCall?.[1].fromTokenRawAmount,
    ).toBe('3000000000000000000');
  });

  it('drops the previous chain gasList on Bridge fromChain switch until the new chain gasMarket resolves', async () => {
    const { result } = setup();
    await settle();
    expect(result.current.gasList).toEqual(mockGasLevels);

    const bscGas = deferred<typeof mockBscGasLevels>();
    jest.mocked(apiProvider.gasMarketV2).mockImplementation(async params => {
      if ('chainId' in params && params.chainId === 'bsc') {
        return bscGas.promise;
      }
      return mockGasLevels;
    });

    try {
      act(() => {
        result.current.switchFromChain(CHAINS_ENUM.BSC);
        result.current.setFromToken(mockBscFromToken, mockAccount.address);
      });
      await act(async () => {});

      expect(result.current.gasList).toBeUndefined();
      tapSliderAt(result.current.amountSlider, 100);
      expect(result.current.amount).toBe('2');
      expect(result.current.passGasPrice).toBe(false);

      await act(async () => bscGas.resolve(mockBscGasLevels));
      await settle();

      expect(result.current.gasList).toEqual(mockBscGasLevels);
      expect(result.current.passGasPrice).toBe(true);
      expect(result.current.amount).not.toBe('2');
      expect(Number(result.current.amount)).toBeGreaterThan(1.999);
    } finally {
      jest
        .mocked(apiProvider.gasMarketV2)
        .mockImplementation(async () => mockGasLevels);
    }
  });
});

describe('Swap wrap token quote refresh', () => {
  function setup() {
    return renderHook(
      () => ({
        pair: useTokenPair({
          account: mockAccount,
          active: true,
          tabSelected: true,
        }),
        refreshQuotes: useSetAtom(refreshIdAtom),
      }),
      { wrapper: Wrapper },
    );
  }

  it('skips auto-refresh and slippage requests for wrap token pairs while preserving manual refresh', async () => {
    mockIsWrapToken = true;
    mockAutoSlippage = true;

    const { result } = setup();
    const { getAllQuotes, validSlippage } =
      renderHook(useQuoteMethods).result.current;
    await settle();

    jest.mocked(getAllQuotes).mockClear();
    jest.mocked(validSlippage).mockClear();
    jest.mocked(openapi.suggestSlippage).mockClear();

    act(() => result.current.pair.handleAmountChange('2'));
    await settle();
    await settle();

    expect(getAllQuotes).toHaveBeenCalledTimes(1);
    expect(openapi.suggestSlippage).not.toHaveBeenCalled();
    expect(validSlippage).not.toHaveBeenCalled();

    act(() => {
      result.current.pair.setActiveProvider({ name: 'WrapToken' } as never);
    });
    expect(result.current.pair.quoteRefreshCountdown).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    await settle();
    expect(getAllQuotes).toHaveBeenCalledTimes(1);

    act(() => result.current.refreshQuotes(n => n + 1));
    await settle();
    expect(getAllQuotes).toHaveBeenCalledTimes(2);
  });

  it('keeps 20s auto-refresh and countdown active for non-wrap token pairs', async () => {
    mockIsWrapToken = false;

    const { result } = setup();
    const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
    await settle();

    jest.mocked(getAllQuotes).mockClear();

    act(() => result.current.pair.handleAmountChange('2'));
    await settle();
    await settle();
    expect(getAllQuotes).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.pair.setActiveProvider({ name: '1inch' } as never);
    });
    expect(result.current.pair.quoteRefreshCountdown).not.toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    await settle();
    expect(getAllQuotes).toHaveBeenCalledTimes(2);
  });
});
