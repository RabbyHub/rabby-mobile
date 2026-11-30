import React from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { Provider } from 'jotai';
import { AmountFormProvider, createAmountForm } from './state/amountForm';
import { CHAINS, CHAINS_ENUM } from '@debank/common';
import { getQuoteList as getBridgeQuotes } from '@rabby-wallet/rabby-bridge';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import type { Account } from '@/core/startupServices/preference';
import { openapi } from '@/core/request';
import { getERC20Allowance } from '@/core/apis/provider';
import { useSwapHistory } from '../Swap/hooks/history';
import { useTokenPair } from '../Swap/hooks/token';
import { useQuoteMethods, type TDexQuoteData } from '../Swap/hooks/quote';
import { useSwapQuoteList } from '../Swap/hooks/swapQuoteSession';
import { useBridge } from '../Bridge/hooks/token';
import { BridgeAmountCard } from '../Bridge/components/BridgeAmountCard';
import BridgeToken from '../Bridge/components/BridgeToken';
import { getBridgeQuoteApproval } from '../Bridge/utils/bridgeApproval';
import type { SelectedBridgeQuote } from '../Bridge/types';
import { isSwapBridgeSceneActive } from './sceneActivation';

const mockAccount = { address: '0x123' } as Account;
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
let mockNextSwapQuote: TDexQuoteData | undefined;
let mockLaterSwapQuotes: Array<Promise<TDexQuoteData>> = [];
let mockPayMarketStatus: TokenItem['market_status'];
let mockWaitForGas: Promise<void> | undefined;
const mockBridgeAggregators: { id: string }[] = [];
const dexQuote = (
  data: string,
  { name = 'dex-a', toTokenAmount = '2000000000' } = {},
) =>
  ({
    name,
    data: { toTokenAmount, toTokenDecimals: 6, tx: { data } },
    preExecResult: { isSdkPass: true },
  } as TDexQuoteData);
function bridgeRoute(id: string, amount: number): SelectedBridgeQuote {
  const fee = { raw_amount_hex_str: '0x0', usd_value: 0 };
  return {
    aggregator: { id: 'aggregator', name: '', logo_url: '', bridge_list: [] },
    bridge: { id, name: id, logo_url: 'bridge.png' },
    bridge_id: id,
    to_token_amount: amount,
    to_token_raw_amount: amount,
    to_token_raw_amount_hex_str: '0x' + amount.toString(16),
    duration: 60,
    gas_fee: fee,
    rabby_fee: fee,
    protocol_fee: fee,
    routePath: '',
    approve_contract_id: '',
    quote_key: {},
  };
}

const mockSwapService = {
  getSelectedChain: () => CHAINS_ENUM.ETH,
  getSelectedFromToken: () => mockFromToken,
  getSelectedToToken: () => mockToToken,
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
    getToken: jest.fn(async (_address, chain, id) =>
      chain === 'arb'
        ? mockBridgeToToken
        : id === 'eth'
        ? { ...mockFromToken, market_status: mockPayMarketStatus }
        : mockToToken,
    ),
    getSwapTradeList: jest.fn(async () => ({
      history_list: [{ tx_id: '0xhistory', chain: 'eth', status: 'Pending' }],
      total_cnt: 1,
    })),
    isSameBridgeToken: jest.fn(async () => []),
  },
}));
jest.mock('@/core/apis', () => ({
  apiProvider: {
    gasMarketV2: jest.fn(async () => {
      await mockWaitForGas;
      return [{ level: 'normal', price: 1e9 }];
    }),
  },
}));
jest.mock('@/core/apis/transactions', () => ({
  getGasTokenBalance: jest.fn(),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSceneAccountInfo: () => ({ finalSceneCurrentAccount: mockAccount }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: jest.fn(),
  useRoute: () => ({
    params: { chainEnum: 'ETH', toChainEnum: 'ARBITRUM', toTokenId: 'usdc' },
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
      autoSlippage: false,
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
    getAllQuotes: jest.fn(
      async ({ setQuote }: { setQuote: (quote: TDexQuoteData) => void }) => {
        if (mockNextSwapQuote) {
          setQuote(mockNextSwapQuote);
        }
        for (const laterQuote of mockLaterSwapQuotes) {
          setQuote(await laterQuote);
        }
      },
    ),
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
jest.mock('@/core/apis/provider', () => ({ getERC20Allowance: jest.fn() }));
jest.mock('../Bridge/components/BridgeToken', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@rabby-wallet/rabby-bridge', () => ({
  getQuoteList: jest.fn(async () => []),
}));
jest.mock('@rabby-wallet/rabby-swap', () => ({
  WrapTokenAddressMap: {},
  isSwapWrapToken: () => false,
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
  const { CHAINS: chains } = require('@debank/common');
  return {
    findChainByEnum: chain => chains[chain],
    findChainByServerID: id =>
      Object.values(chains).find((chain: any) => chain.serverId === id),
    findChain: ({ enum: chain }) => chains[chain],
  };
});
jest.mock('@/utils/token', () => ({
  getTokenSymbol: token => token.symbol,
  isTokenMarketClosed: (token?: TokenItem) => token?.market_status === 'closed',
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

function createPage() {
  const form = createAmountForm();
  function Wrapper({ children }: React.PropsWithChildren) {
    return (
      <Provider>
        <AmountFormProvider value={form}>{children}</AmountFormProvider>
      </Provider>
    );
  }
  return { form, wrapper: Wrapper };
}

type SceneProps = { activeTab: 'swap' | 'bridge'; focused: boolean };

beforeEach(() => {
  jest.useFakeTimers();
  mockNextSwapQuote = undefined;
  mockLaterSwapQuotes = [];
  mockPayMarketStatus = undefined;
  mockWaitForGas = undefined;
  mockBridgeAggregators.length = 0;
  jest.mocked(getBridgeQuotes).mockClear();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function settle() {
  await act(async () => {});
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
}

function delayedResult<T>(value: T) {
  let finish!: () => void;
  const promise = new Promise<T>(resolve => {
    finish = () => resolve(value);
  });
  return { promise, finish };
}

it.each(['swap', 'bridge'] as const)(
  'keeps new input on the returning %s screen when the popped screen unmounts',
  async scene => {
    function useSwapPage(active: boolean) {
      const { payAmount: amount, handleAmountChange } = useTokenPair({
        account: mockAccount,
        active,
      });
      return { amount, handleAmountChange };
    }
    function useBridgePage(active: boolean) {
      const { amount, handleAmountChange } = useBridge(false, { active });
      return { amount, handleAmountChange };
    }
    const usePage = scene === 'swap' ? useSwapPage : useBridgePage;
    const first = renderHook(usePage, {
      initialProps: true,
      wrapper: createPage().wrapper,
    });
    await settle();
    first.rerender(false);
    const second = renderHook(usePage, {
      initialProps: true,
      wrapper: createPage().wrapper,
    });
    await settle();
    first.rerender(true);
    act(() => first.result.current.handleAmountChange('7'));
    second.unmount();
    await settle();
    expect(first.result.current.amount).toBe('7');
  },
);

describe('Swap tab form reset', () => {
  function setup() {
    const { form, wrapper } = createPage();
    const hook = renderHook(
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
      { initialProps: { activeTab: 'swap', focused: true }, wrapper },
    );
    return { ...hook, form };
  }

  it('distinguishes a zero placeholder from an unchanged, confirmed zero balance', async () => {
    const zero = { ...mockFromToken, amount: 0, raw_amount_hex_str: '0x0' };
    const saved = jest
      .spyOn(mockSwapService, 'getSelectedFromToken')
      .mockReturnValue(zero);
    let confirmZero!: (value: TokenItem) => void;
    const pending = new Promise<TokenItem>(resolve => {
      confirmZero = resolve;
    });
    const fetch = jest.mocked(openapi.getToken);
    const original = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (_account, _chain, id) =>
      id === zero.id ? pending : mockToToken,
    );
    try {
      const { result } = setup();
      await settle();
      expect(result.current.resolveSliderAmount(50)).toBeNull();
      await act(async () => confirmZero(zero));
      expect(result.current.resolveSliderAmount(50)?.amount).toBe('0');
    } finally {
      fetch.mockImplementation(original);
      saved.mockRestore();
    }
  });

  it('publishes updated token labels and logos at the same price and balance', async () => {
    const { result } = setup();
    await settle();
    const updated = {
      ...mockFromToken,
      optimized_symbol: 'New label',
      logo_url: 'updated.png',
    };
    jest.mocked(openapi.getToken).mockResolvedValueOnce(updated);
    act(() => result.current.refreshTokens());
    await settle();
    expect(result.current.payToken).toMatchObject(updated);
  });

  it('quotes the last typed amount after a single 300 ms debounce', async () => {
    const { result } = setup();
    const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
    await settle();
    jest.mocked(getAllQuotes).mockClear();
    act(() => result.current.handleAmountChange('1'));
    act(() => jest.advanceTimersByTime(150));
    act(() => result.current.handleAmountChange('12'));
    act(() => jest.advanceTimersByTime(299));
    expect(getAllQuotes).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(getAllQuotes).toHaveBeenCalledTimes(1);
    expect(getAllQuotes).toHaveBeenCalledWith(
      expect.objectContaining({ payAmount: '12' }),
    );
  });

  it('refreshes the slippage recommendation with an automatic quote', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    await settle();
    const { validSlippage } = renderHook(useQuoteMethods).result.current;
    const next = { is_valid: false, suggest_slippage: 0.007 };
    jest.mocked(validSlippage).mockResolvedValueOnce(next);
    const deadline = result.current.quoteRefreshCountdown!.deadline;
    await act(async () => jest.advanceTimersByTime(deadline - Date.now()));
    await settle();
    expect(result.current.slippageValidInfo).toEqual(next);
  });

  it('observes market close and reopen when other token fields stay the same', async () => {
    const { result } = setup();
    await settle();
    for (const status of ['closed', 'open']) {
      mockPayMarketStatus = status;
      act(() => result.current.refreshTokens());
      await settle();
      expect(result.current.quoteBlockedByClosedMarket).toBe(
        status === 'closed',
      );
    }
  });

  it('withholds the old quote from the first edit until the new amount has a quote', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    await settle();
    const first = result.current.currentProvider;
    expect(first?.quote?.tx.data).toBe('0x01');

    act(() => result.current.handleAmountChange('2'));
    expect(result.current.payAmount).toBe('1');
    expect(result.current.currentProvider).toBeUndefined();
    expect(result.current.quoteLoading).toBe(true);
    act(() => result.current.handleAmountChange('1.0'));
    expect(result.current.currentProvider).toBe(first);

    mockNextSwapQuote = dexQuote('0x02');
    act(() => result.current.handleAmountChange('2'));
    await settle();
    expect(result.current.payAmount).toBe('2');
    expect(result.current.currentProvider).toBeUndefined();
    await settle();
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x02');
  });

  it('promotes a better Swap quote while the last provider is still loading', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    const better = delayedResult(
      dexQuote('0x02', { name: 'dex-b', toTokenAmount: '2100000000' }),
    );
    const last = delayedResult(
      dexQuote('0x03', { name: 'dex-c', toTokenAmount: '2200000000' }),
    );
    mockLaterSwapQuotes = [better.promise, last.promise];
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    await settle();
    const first = result.current.currentProvider!;
    expect(first.name).toBe('dex-a');
    const firstCountdown = result.current.quoteRefreshCountdown!;

    await act(async () => better.finish());
    await settle();
    expect(
      result.current.quoteSession.store.getState().quoteRequestFinished,
    ).toBe(false);
    expect(result.current.currentProvider?.name).toBe('dex-b');
    expect(result.current.quoteRefreshCountdown!.deadline).toBeGreaterThan(
      firstCountdown.deadline,
    );

    act(() =>
      result.current.setActiveProvider({ ...first, manualClick: true }),
    );
    const manualCountdown = result.current.quoteRefreshCountdown;
    await act(async () => last.finish());
    await settle();
    expect(result.current.currentProvider?.name).toBe('dex-a');
    expect(result.current.currentProvider?.manualClick).toBe(true);
    expect(result.current.quoteRefreshCountdown).toBe(manualCountdown);
  });

  it('refreshes a displayed Swap quote even while another provider is still loading', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    const slow = delayedResult(
      dexQuote('0x02', { name: 'dex-b', toTokenAmount: '2100000000' }),
    );
    mockLaterSwapQuotes = [slow.promise];
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x01');
    expect(
      result.current.quoteSession.store.getState().quoteRequestFinished,
    ).toBe(false);
    const countdown = result.current.quoteRefreshCountdown;
    expect(countdown).not.toBeNull();

    mockNextSwapQuote = dexQuote('0x03');
    mockLaterSwapQuotes = [];
    act(() => jest.advanceTimersByTime(countdown!.deadline - Date.now()));
    await settle();
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x03');

    await act(async () => slow.finish());
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x03');
  });

  it('does not carry the previous Swap page rate limit into a new visit', async () => {
    const first = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    const startedAt = Date.now();
    for (let amount = 1; amount <= 11; amount += 1) {
      act(() => first.result.current.handleAmountChange(String(amount)));
      await settle();
      await settle();
      await settle();
      expect(first.result.current.currentProvider?.quote?.tx.data).toBe('0x01');
    }
    expect(Date.now() - startedAt).toBeLessThan(30_000);

    mockNextSwapQuote = dexQuote('0x02');
    act(() => first.result.current.handleAmountChange('12'));
    await settle();
    await settle();
    await settle();
    expect(first.result.current.currentProvider).toBeUndefined();
    first.unmount();

    act(() => jest.advanceTimersByTime(31_000));
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('2'));
    await settle();
    await settle();
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x02');
  });

  it('updates a quote sheet rendered outside its form provider as soon as the user edits', async () => {
    const { result, form } = setup();
    const sheet = renderHook(() =>
      useSwapQuoteList(true, form.store, result.current.quoteSession.store),
    );
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    expect(sheet.result.current).toHaveLength(1);
    act(() => result.current.handleAmountChange('2'));
    expect(sheet.result.current).toHaveLength(0);
    mockNextSwapQuote = dexQuote('0x02');
    await settle();
    await settle();
    expect(sheet.result.current[0]?.data?.tx.data).toBe('0x02');
  });

  it('keeps the active Swap quote and timer when another Swap screen mounts inactive', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    await settle();
    const deadline = result.current.quoteRefreshCountdown?.deadline;
    expect(deadline).toBeDefined();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x01');
    const hidden = renderHook(
      () =>
        useTokenPair({
          account: mockAccount,
          active: false,
          tabSelected: false,
        }),
      { wrapper: createPage().wrapper },
    );
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x01');
    expect(result.current.quoteRefreshCountdown?.deadline).toBe(deadline);
    hidden.unmount();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x01');
  });

  it('starts a newly mounted inactive Swap page with its own empty quote', async () => {
    const first = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => first.result.current.handleAmountChange('1'));
    await settle();
    await settle();
    expect(first.result.current.currentProvider?.quote?.tx.data).toBe('0x01');
    const hidden = renderHook(
      () => useTokenPair({ account: mockAccount, active: false }),
      { wrapper: createPage().wrapper },
    );
    expect(hidden.result.current.currentProvider).toBeUndefined();
    expect(hidden.result.current.quoteRefreshCountdown).toBeNull();
  });

  it('polls unfinished Swap history without replacing a live quote', async () => {
    const { result } = renderHook(
      () => {
        const pair = useTokenPair({ account: mockAccount });
        useSwapHistory();
        return pair;
      },
      { wrapper: createPage().wrapper },
    );
    mockNextSwapQuote = dexQuote('0x01');
    await settle();
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    const current = result.current.currentProvider;
    expect(current?.quote?.tx.data).toBe('0x01');
    const history = jest.mocked(openapi.getSwapTradeList);
    const calls = history.mock.calls.length;
    mockNextSwapQuote = dexQuote('0x02');
    await act(async () => jest.advanceTimersByTime(2100));
    await settle();
    await settle();
    expect(history.mock.calls.length).toBeGreaterThan(calls);
    expect(result.current.currentProvider).toBe(current);
  });

  it('rejects a tap from an earlier quote sheet after the same DEX refreshes', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    const old = result.current.currentProvider!;
    const previousQuoteIsCurrent = result.current.isDisplayedQuoteCurrent;
    expect(previousQuoteIsCurrent()).toBe(true);
    const deadline = result.current.quoteRefreshCountdown!.deadline;
    mockNextSwapQuote = dexQuote('0x02');
    await act(async () => jest.advanceTimersByTime(deadline - Date.now()));
    await settle();
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x02');
    expect(previousQuoteIsCurrent()).toBe(false);
    expect(result.current.isDisplayedQuoteCurrent()).toBe(true);
    act(() => result.current.setActiveProvider({ ...old, manualClick: true }));
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x02');
  });

  it('does not publish lower-ranked quotes to the main Swap page while a round is in flight', async () => {
    const commits = jest.fn();
    const page = renderHook(
      () => {
        const pair = useTokenPair({ account: mockAccount });
        React.useLayoutEffect(() => {
          commits();
        });
        return pair;
      },
      { wrapper: createPage().wrapper },
    );
    await settle();
    const quotes = Array.from({ length: 24 }, (_, i) =>
      delayedResult(
        dexQuote('0x02', { name: 'dex-' + i, toTokenAmount: '1000000000' }),
      ),
    );
    mockNextSwapQuote = dexQuote('0x01');
    mockLaterSwapQuotes = quotes.map(item => item.promise);
    const { getAllQuotes } = renderHook(useQuoteMethods).result.current;
    jest.mocked(getAllQuotes).mockClear();
    act(() => page.result.current.handleAmountChange('1'));
    await settle();
    await settle();
    expect(page.result.current.currentProvider?.name).toBe('dex-a');
    commits.mockClear();
    for (const quote of quotes.slice(0, -1)) {
      await act(async () => quote.finish());
      await act(async () => jest.advanceTimersByTime(20));
    }
    expect(commits).toHaveBeenCalledTimes(0);
    expect(getAllQuotes).toHaveBeenCalledTimes(1);
    await act(async () => quotes[quotes.length - 1].finish());
    await settle();
    expect(page.result.current.currentProvider?.name).toBe('dex-a');
  });

  it('drops the previous executable quote on every automatic refresh', async () => {
    const { result } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => result.current.handleAmountChange('1'));
    await settle(); // Commit the input.
    await settle(); // Fetch quotes.
    await settle(); // Finish the round.
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x01');

    for (const next of [dexQuote('0x02'), undefined]) {
      mockNextSwapQuote = next;
      const countdown = result.current.quoteRefreshCountdown;
      expect(countdown).not.toBeNull();
      act(() => {
        jest.advanceTimersByTime(countdown!.deadline - Date.now());
      });
      expect(result.current.currentProvider).toBeUndefined();
      expect(
        result.current.quoteSession.store.getState().quoteList.length,
      ).toBe(0);
      expect(result.current.quoteLoading).toBe(true);

      await settle();
      await settle();
      expect(result.current.currentProvider?.quote?.tx.data).toBe(
        next?.data?.tx.data,
      );
      expect(result.current.quoteLoading).toBe(false);
    }
    expect(result.current.quoteSession.store.getState().quoteList.length).toBe(
      0,
    );
    expect(result.current.currentProvider).toBeUndefined();
    expect(result.current.quoteRefreshCountdown).toBeNull();
  });

  it('clears the form and quote UI on tab switch, preserving the pair', async () => {
    const { result, rerender, form } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => {
      form.store.getState().actions.endSlider({
        draft: '1',
        isMax: true,
        passGasPrice: true,
      });
      result.current.openQuotesList();
    });
    await settle();
    await settle();
    expect(result.current.quoteSession.store.getState().quoteList.length).toBe(
      1,
    );
    expect(result.current.currentProvider?.name).toBe('dex-a');
    expect(result.current.payAmount).not.toBe('');
    expect(result.current.passGasPrice).toBe(true);
    expect(result.current.quotesListVisible).toBe(true);

    rerender({ activeTab: 'bridge', focused: true });
    expect(result.current).toMatchObject({
      payAmount: '',
      passGasPrice: false,
      quotesListVisible: false,
    });
    // Hidden subscribers keep their last snapshot; inspect the live quote store.
    expect(
      result.current.quoteSession.store.getState().activeProvider,
    ).toBeUndefined();
    expect(result.current.quoteSession.store.getState().quoteList.length).toBe(
      0,
    );
    expect(form.store.getState()).toMatchObject({
      draft: '',
      committed: '',
      isDragging: false,
      isMax: false,
      pendingSlider: null,
    });
    rerender({ activeTab: 'swap', focused: true });
    await settle();
    expect(result.current.payAmount).toBe('');
    expect(result.current.currentProvider).toBeUndefined();
    expect(result.current.payToken?.id).toBe(mockFromToken.id);
    expect(result.current.receiveToken?.id).toBe(mockToToken.id);
    expect(result.current.chain).toBe(CHAINS_ENUM.ETH);
  });

  it('clears input on exit and restarts polling after editing the original Swap page', async () => {
    const first = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => first.result.current.handleAmountChange('2'));
    await settle();
    expect(first.result.current.payAmount).toBe('2');
    act(() => first.result.current.handleAmountChange('20'));
    first.rerender({ activeTab: 'swap', focused: false });
    expect(first.form.store.getState()).toMatchObject({
      draft: '',
      committed: '',
    });
    await settle();
    expect(first.form.store.getState().committed).toBe('');

    const second = setup();
    await settle();
    act(() => second.result.current.handleAmountChange('7'));
    await settle();
    expect(second.result.current.payAmount).toBe('7');
    await settle();
    await settle();
    expect(second.result.current.quoteRefreshCountdown).not.toBeNull();
    second.unmount();
    expect(second.form.store.getState()).toMatchObject({
      draft: '',
      committed: '',
    });
    first.rerender({ activeTab: 'swap', focused: true });
    await settle();
    expect(first.result.current.payAmount).toBe('');
    expect(first.result.current.quoteRefreshCountdown).toBeNull();

    act(() => {
      first.result.current.handleAmountChange('1');
      first.result.current.handleAmountChange('1.2');
    });
    await settle(); // Commit the final input.
    expect(first.result.current.quoteRefreshCountdown).toBeNull();
    await settle(); // Fetch the quote.
    await settle(); // Finish the round.
    expect(first.result.current.payAmount).toBe('1.2');
    expect(first.result.current.currentProvider?.quote?.tx.data).toBe('0x01');

    for (const data of ['0x02', '0x03']) {
      const countdown = first.result.current.quoteRefreshCountdown;
      expect(countdown).not.toBeNull();
      expect(countdown!.deadline - countdown!.startedAt).toBe(20_000);
      const previousId =
        first.result.current.quoteSession.store.getState().quoteRequestId;
      mockNextSwapQuote = dexQuote(data);
      act(() => {
        jest.advanceTimersByTime(countdown!.deadline - Date.now());
      });
      await settle();
      await settle();
      expect(
        first.result.current.quoteSession.store.getState().quoteRequestId,
      ).toBe(previousId + 1);
      expect(first.result.current.currentProvider?.quote?.tx.data).toBe(data);
    }
  });

  it('keeps auto-refresh working when the original Swap page focuses before the second unmounts', async () => {
    const first = setup();
    await settle();
    first.rerender({ activeTab: 'swap', focused: false });
    const second = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() => second.result.current.handleAmountChange('5'));
    await settle();
    await settle();
    await settle();
    expect(second.result.current.quoteRefreshCountdown).not.toBeNull();

    // Native stack pop transitions focus the returning screen before unmounting the popped one.
    first.rerender({ activeTab: 'swap', focused: true });
    await settle();
    second.unmount();
    await settle();

    mockNextSwapQuote = dexQuote('0x02');
    act(() => first.result.current.handleAmountChange('2'));
    await settle();
    await settle();
    await settle();
    expect(first.result.current.currentProvider?.quote?.tx.data).toBe('0x02');
    const countdown = first.result.current.quoteRefreshCountdown;
    expect(countdown).not.toBeNull();

    const previousId =
      first.result.current.quoteSession.store.getState().quoteRequestId;
    mockNextSwapQuote = dexQuote('0x03');
    act(() => {
      jest.advanceTimersByTime(countdown!.deadline - Date.now());
    });
    await settle();
    await settle();
    expect(
      first.result.current.quoteSession.store.getState().quoteRequestId,
    ).toBe(previousId + 1);
    expect(first.result.current.currentProvider?.quote?.tx.data).toBe('0x03');
  });

  it('replays a Swap quote refresh missed while dragging when released at the same amount', async () => {
    const { result, form } = setup();
    await settle();
    mockNextSwapQuote = dexQuote('0x01');
    act(() =>
      form.store.getState().actions.endSlider({
        draft: '5',
        isMax: false,
      }),
    );
    await settle();
    await settle();
    const countdown = result.current.quoteRefreshCountdown;
    expect(countdown).not.toBeNull();

    act(() => form.store.getState().actions.beginSlider());
    mockNextSwapQuote = dexQuote('0x02');
    act(() => {
      jest.advanceTimersByTime(countdown!.deadline - Date.now());
    });
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x01');

    act(() =>
      form.store.getState().actions.endSlider({
        draft: '5',
        isMax: false,
      }),
    );
    await settle();
    await settle();
    expect(result.current.currentProvider?.quote?.tx.data).toBe('0x02');
    expect(result.current.quoteRefreshCountdown).not.toBeNull();
  });
});

describe('Bridge tab form reset', () => {
  function setup() {
    const { form, wrapper } = createPage();
    const hook = renderHook(
      ({ activeTab, focused }: SceneProps) =>
        useBridge(false, {
          active: isSwapBridgeSceneActive({
            activeTab,
            scene: 'bridge',
            screenFocused: focused,
          }),
          tabSelected: activeTab === 'bridge',
        }),
      {
        initialProps: { activeTab: 'bridge', focused: true },
        wrapper,
      },
    );
    return { ...hook, form };
  }

  it.each([
    { loadedAtRelease: true, firstBalance: 0 },
    { loadedAtRelease: false, firstBalance: 0 },
    { loadedAtRelease: false, firstBalance: 10 },
  ])(
    'resolves a 50% Bridge gesture with loadedAtRelease=$loadedAtRelease and firstBalance=$firstBalance',
    async ({ loadedAtRelease, firstBalance }) => {
      const zero = {
        ...mockFromToken,
        id: 'usdc',
        amount: 0,
        raw_amount_hex_str: '0x0',
      };
      const funded = {
        ...zero,
        amount: 10,
        raw_amount_hex_str: '0x8ac7230489e80000',
      };
      const response = delayedResult(firstBalance ? funded : zero);
      const fetch = jest.mocked(openapi.getToken);
      const original = fetch.getMockImplementation()!;
      fetch.mockImplementation((...args) =>
        args[1] === zero.chain && args[2] === zero.id
          ? response.promise
          : original(...args),
      );
      function Form() {
        const bridge = useBridge(false);
        return (
          <BridgeAmountCard
            account={mockAccount}
            token={bridge.fromToken}
            onChangeToken={bridge.setFromToken}
            resolveSliderAmount={bridge.resolveSliderAmount}
            onInputChange={bridge.handleAmountChange}
            handleMax={bridge.handleMax}
            onChangeChain={bridge.switchFromChain}
          />
        );
      }
      try {
        const { form, wrapper } = createPage();
        const ui = render(<Form />, { wrapper });
        const card = () => ui.UNSAFE_getByType(BridgeToken).props;
        await settle();
        act(() => card().onChangeToken(zero));
        await settle();
        if (loadedAtRelease) {
          await act(async () => response.finish());
          await settle();
        }
        act(() => {
          card().onGestureStart();
          form.control.value = 50;
          card().onGestureComplete(50);
        });
        if (!loadedAtRelease) {
          expect(form.store.getState().pendingSlider?.value).toBe(50);
          await act(async () => response.finish());
          await settle();
        }
        expect(form.store.getState().pendingSlider).toBeNull();
        expect(form.control.value).toBe(firstBalance ? 50 : 0);
        expect(card().value).toBe(firstBalance ? '5' : '');
        act(() => card().onChangeToken(funded));
        expect(card().value).toBe(firstBalance ? '5' : '');
      } finally {
        fetch.mockImplementation(original);
      }
    },
  );

  it.each([1, 2])(
    'enables the current automatic quote once when allowance settles (%i providers)',
    async providerCount => {
      const route = {
        ...bridgeRoute('primary', 1),
        approve_contract_id: '0x00000000000000000000000000000000000000bb',
      };
      const quotes = jest.mocked(getBridgeQuotes);
      mockBridgeAggregators.push({ id: 'primary' });
      quotes.mockResolvedValueOnce([route]);
      const otherProvider = delayedResult<SelectedBridgeQuote[]>([]);
      if (providerCount === 2) {
        mockBridgeAggregators.push({ id: 'other' });
        quotes.mockReturnValueOnce(otherProvider.promise);
      }
      const allowance = delayedResult({
        shouldApproveToken: true,
        shouldTwoStepApprove: false,
      });
      jest
        .mocked(getBridgeQuoteApproval)
        .mockReturnValueOnce(allowance.promise);

      const readiness: boolean[] = [];
      const { result } = renderHook(
        () => {
          const bridge = useBridge(false);
          React.useLayoutEffect(() => {
            readiness.push(bridge.selectedBridgeQuoteCanSubmit);
          }, [bridge.selectedBridgeQuoteCanSubmit]);
          return bridge;
        },
        { wrapper: createPage().wrapper },
      );
      await settle();
      act(() => result.current.setFromToken(mockToToken));
      await settle();
      act(() => result.current.handleAmountChange('1'));
      await settle();
      await settle();
      await settle(); // Publish the price before resolving allowance.
      expect(result.current.selectedBridgeQuote?.approvalLoading).toBe(true);
      const countdown = result.current.quoteRefreshCountdown!;
      await act(async () => allowance.finish());
      await settle();
      expect(readiness).toEqual([false, true]);
      expect(result.current.quoteRefreshCountdown).toBe(countdown);
      await act(async () => otherProvider.finish());
      expect(readiness).toEqual([false, true]);

      const refresh = delayedResult([route]);
      quotes.mockReturnValueOnce(refresh.promise);
      await act(async () => {
        jest.advanceTimersByTime(countdown.deadline - Date.now());
      });
      expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
      await settle();
      expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(1);
      expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
      await act(async () => refresh.finish());
      expect(readiness).toEqual([false, true, false, true]);
      expect(result.current.quoteRefreshCountdown!.deadline).toBeGreaterThan(
        countdown.deadline,
      );
    },
  );

  it.each([false, true])(
    'prefers a ready Bridge route over a better price awaiting allowance (better price first: %s)',
    async betterPriceFirst => {
      const readyRoute = {
        ...bridgeRoute('ready', 49),
        approve_contract_id: '0x00000000000000000000000000000000000000aa',
      };
      const betterRoute = {
        ...bridgeRoute('better', 50),
        approve_contract_id: '0x00000000000000000000000000000000000000bb',
      };
      const readyResponse = delayedResult([readyRoute]);
      const betterResponse = delayedResult([betterRoute]);
      mockBridgeAggregators.push({ id: 'first' }, { id: 'second' });
      jest
        .mocked(getBridgeQuotes)
        .mockReturnValueOnce(readyResponse.promise)
        .mockReturnValueOnce(betterResponse.promise);
      const approval = {
        shouldApproveToken: true,
        shouldTwoStepApprove: false,
      };
      const slowApproval = delayedResult(approval);
      const checkApproval = jest.mocked(getBridgeQuoteApproval);
      checkApproval.mockImplementation(async ({ approveContractId }) =>
        approveContractId === readyRoute.approve_contract_id
          ? approval
          : slowApproval.promise,
      );

      try {
        const { result } = setup();
        await settle();
        act(() => result.current.setFromToken(mockToToken));
        await settle();
        act(() => result.current.handleAmountChange('50'));
        await settle();
        await settle();

        if (betterPriceFirst) {
          await act(async () => betterResponse.finish());
          await settle();
          expect(result.current.selectedBridgeQuote?.bridge_id).toBe('better');
          expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
        }
        await act(async () => readyResponse.finish());
        await settle();
        if (!betterPriceFirst) {
          expect(result.current.selectedBridgeQuote?.bridge_id).toBe('ready');
          expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
          await act(async () => betterResponse.finish());
          await settle();
        }

        expect(result.current.quoteListStore.getState().list).toContainEqual(
          expect.objectContaining({
            bridge_id: 'better',
            approvalLoading: true,
          }),
        );
        expect(result.current.selectedBridgeQuote?.bridge_id).toBe('ready');
        expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);

        await act(async () => slowApproval.finish());
        await settle();
        expect(result.current.selectedBridgeQuote?.bridge_id).toBe('better');
        expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
      } finally {
        checkApproval.mockReset();
      }
    },
  );

  it.each([
    { arrival: 'before', unmounted: true },
    { arrival: 'after', unmounted: true },
    { arrival: 'before', unmounted: false },
    { arrival: 'after', unmounted: false },
  ])(
    'ignores a previous Bridge response arriving $arrival the new quote (previous page unmounted: $unmounted)',
    async ({ arrival, unmounted }) => {
      mockBridgeAggregators.push({ id: 'aggregator' });
      const oldQuote = delayedResult([bridgeRoute('same-route', 1900)]);
      const newQuote = delayedResult([bridgeRoute('same-route', 3900)]);
      const quotes = jest.mocked(getBridgeQuotes);
      quotes.mockReturnValueOnce(oldQuote.promise);
      quotes.mockReturnValueOnce(newQuote.promise);

      const first = setup();
      await settle();
      act(() => first.result.current.handleAmountChange('1'));
      await settle();
      await settle();
      expect(quotes.mock.lastCall?.[1].fromTokenRawAmount).toBe(
        '1000000000000000000',
      );
      if (unmounted) first.unmount();

      const { result } = setup();
      await settle();
      act(() => result.current.handleAmountChange('2'));
      await settle();
      await settle();
      expect(quotes.mock.lastCall?.[1].fromTokenRawAmount).toBe(
        '2000000000000000000',
      );
      if (arrival === 'before') {
        await act(async () => oldQuote.finish());
        expect(result.current.selectedBridgeQuote).toBeUndefined();
        expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
      }
      await act(async () => newQuote.finish());
      if (arrival === 'after') {
        await act(async () => oldQuote.finish());
      }
      if (!unmounted) first.unmount();
      expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(3900);
      expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
    },
  );

  it('keeps the active Bridge quote when another Bridge screen mounts inactive', async () => {
    mockBridgeAggregators.push({ id: 'aggregator' });
    jest
      .mocked(getBridgeQuotes)
      .mockResolvedValueOnce([bridgeRoute('ready', 98)]);
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
    const hidden = renderHook(
      () => useBridge(false, { active: false, tabSelected: false }),
      {
        wrapper: createPage().wrapper,
      },
    );
    await settle();
    expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(98);
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
    hidden.unmount();
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
    const previousQuoteIsCurrent = result.current.isDisplayedQuoteCurrent;
    expect(previousQuoteIsCurrent()).toBe(true);
    act(() => {
      result.current.handleAmountChange('2');
      expect(previousQuoteIsCurrent()).toBe(false);
    });
  });

  it('quotes the typed Bridge amount after one debounce', async () => {
    mockBridgeAggregators.push({ id: 'aggregator' });
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('12'));
    act(() => jest.advanceTimersByTime(299));
    expect(getBridgeQuotes).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(getBridgeQuotes).toHaveBeenCalledTimes(1);
    expect(
      jest.mocked(getBridgeQuotes).mock.lastCall?.[1].fromTokenRawAmount,
    ).toBe('12000000000000000000');
  });

  it.each(['before', 'after'] as const)(
    'uses a slow allowance that resolves %s the refreshed price arrives',
    async order => {
      mockBridgeAggregators.push({ id: 'aggregator' });
      const route = {
        ...bridgeRoute('route', 100),
        approve_contract_id: '0x00000000000000000000000000000000000000bb',
      };
      const updated = delayedResult([{ ...route, to_token_amount: 98 }]);
      const prices = jest.mocked(getBridgeQuotes);
      prices
        .mockResolvedValueOnce([route])
        .mockReturnValueOnce(updated.promise);
      const allowance = delayedResult('0');
      const read = jest.mocked(getERC20Allowance);
      read.mockImplementation(() => allowance.promise);
      const approval = jest.mocked(getBridgeQuoteApproval);
      approval.mockImplementation(
        jest.requireActual('../Bridge/utils/bridgeApproval')
          .getBridgeQuoteApproval,
      );
      try {
        const { result } = setup();
        await settle();
        act(() => result.current.setFromToken(mockToToken));
        await settle();
        act(() => result.current.handleAmountChange('1'));
        await settle();
        await settle();
        const deadline = result.current.quoteRefreshCountdown!.deadline;
        await act(async () => jest.advanceTimersByTime(deadline - Date.now()));
        await settle();
        expect(prices).toHaveBeenCalledTimes(2);
        expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
        if (order === 'before') {
          await act(async () => allowance.finish());
          expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
          await act(async () => updated.finish());
        } else {
          await act(async () => updated.finish());
          expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
          await act(async () => allowance.finish());
        }
        await settle();
        expect(read).toHaveBeenCalledTimes(1);
        expect(result.current.selectedBridgeQuote).toMatchObject({
          to_token_amount: 98,
          shouldApproveToken: true,
        });
        expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
      } finally {
        approval.mockReset();
        read.mockReset();
      }
    },
  );

  it('keeps polling after picking a fresh route while the old one is loading', async () => {
    mockBridgeAggregators.push({ id: 'a' }, { id: 'b' });
    const a = bridgeRoute('a', 2000);
    const b = bridgeRoute('b', 1900);
    const quotes = jest.mocked(getBridgeQuotes);
    quotes.mockResolvedValueOnce([a]).mockResolvedValueOnce([b]);
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    act(() =>
      result.current.setSelectedBridgeQuote({ ...a, manualClick: true }),
    );

    const slowA = delayedResult([a]);
    const nextB = bridgeRoute('b', 1901);
    quotes.mockReturnValueOnce(slowA.promise).mockResolvedValueOnce([nextB]);
    const deadline = result.current.quoteRefreshCountdown!.deadline;
    await act(async () => jest.advanceTimersByTime(deadline - Date.now()));
    await settle();
    await settle();
    act(() =>
      result.current.setSelectedBridgeQuote({ ...nextB, manualClick: true }),
    );
    await act(async () => slowA.finish());
    expect(result.current.selectedBridgeQuote?.bridge_id).toBe('b');
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
    await act(async () => jest.advanceTimersByTime(30_000));
    await settle();
    expect(quotes).toHaveBeenCalledTimes(6);
  });

  it('keeps a manual route current until that route is removed', async () => {
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();

    const best = bridgeRoute('best', 100);
    const alternative = {
      ...bridgeRoute('alternative', 95),
      approvalLoading: true,
    };
    act(() => result.current.setQuotesList([best, alternative]));
    expect(result.current.selectedBridgeQuote?.bridge_id).toBe('best');
    act(() =>
      result.current.setSelectedBridgeQuote({
        ...alternative,
        manualClick: true,
      }),
    );
    expect(result.current.selectedBridgeQuote?.bridge_id).toBe('alternative');

    const updated = {
      ...bridgeRoute('alternative', 96),
      shouldApproveToken: true,
    };
    act(() => result.current.setQuotesList([best, updated]));
    expect(result.current.selectedBridgeQuote).toMatchObject({
      ...updated,
      manualClick: true,
    });
    act(() => result.current.setQuotesList([best]));
    expect(result.current.selectedBridgeQuote).toBe(best);
  });

  it('keeps the manual price display-only until a usable refreshed route arrives', async () => {
    mockBridgeAggregators.push({ id: 'aggregator' });
    const best = bridgeRoute('best', 100);
    const manual = bridgeRoute('alternative', 95);
    const quotes = jest.mocked(getBridgeQuotes);
    quotes.mockResolvedValueOnce([best, manual]);
    const { result } = setup();
    await settle();
    act(() => result.current.handleAmountChange('1'));
    await settle();
    await settle();
    expect(quotes).toHaveBeenCalledTimes(1);
    expect(result.current.quoteRefreshCountdown).not.toBeNull();
    act(() =>
      result.current.setSelectedBridgeQuote({ ...manual, manualClick: true }),
    );
    expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(95);
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);

    let finishRefresh!: (rows: SelectedBridgeQuote[]) => void;
    quotes.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishRefresh = resolve;
        }),
    );
    await act(async () => {
      jest.advanceTimersByTime(
        result.current.quoteRefreshCountdown!.deadline - Date.now(),
      );
    });
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
    await settle();
    expect(quotes).toHaveBeenCalledTimes(2);
    expect(result.current.allQuotesLoaded).toBe(false);
    expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(95);
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);

    const freshBest = bridgeRoute('best', 99);
    const lowManual = bridgeRoute('alternative', 1);
    act(() => result.current.setQuotesList([lowManual]));
    expect(result.current.selectedBridgeQuote).toBeUndefined();
    act(() => result.current.setQuotesList([freshBest, lowManual]));
    expect(result.current.selectedBridgeQuote).toBe(freshBest);
    act(() =>
      result.current.setSelectedBridgeQuote({
        ...lowManual,
        manualClick: true,
      }),
    );
    expect(result.current.selectedBridgeQuote).toBe(freshBest);
    await act(async () => finishRefresh([freshBest, lowManual]));
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
  });

  it('keeps the quote cycle settled when an edit returns to the committed amount', async () => {
    const { result, form } = setup();
    await settle();
    act(() => result.current.handleAmountChange('50'));
    await settle();
    await settle();
    expect(result.current.allQuotesLoaded).toBe(true);
    const requestId = result.current.quoteRequestId;
    const quote = bridgeRoute('quoted-for-50', 100000);
    act(() => result.current.setQuotesList([quote]));
    expect(result.current.selectedBridgeQuote).toBe(quote);

    act(() => result.current.handleAmountChange('50.0'));
    expect(form.store.getState().draft).toBe('50.0');
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(true);
    await settle();
    expect(result.current.quoteRequestId).toBe(requestId);
    expect(result.current.selectedBridgeQuote).toBe(quote);

    act(() => result.current.handleAmountChange('50.000000000000000001'));
    expect(result.current.selectedBridgeQuoteCanSubmit).toBe(false);
    act(() => result.current.handleAmountChange('51'));
    expect(result.current.quoteLoading).toBe(true);
    expect(result.current.selectedBridgeQuote).toBeUndefined();
    act(() => result.current.handleAmountChange('50'));
    expect(result.current.quoteLoading).toBe(false);
    expect(result.current.selectedBridgeQuote).toBe(quote);
    await settle();
    expect(result.current.amount).toBe('50');
    expect(result.current.quoteRequestId).toBe(requestId);
    expect(result.current.allQuotesLoaded).toBe(true);
  });

  it.each([true, false])(
    'uses the gas-adjusted amount only while Max is selected (still Max: %s)',
    async stillMax => {
      let releaseGas!: () => void;
      mockWaitForGas = new Promise(resolve => {
        releaseGas = resolve;
      });
      mockBridgeAggregators.push({ id: 'aggregator' });
      const { result, form } = setup();
      await settle();
      act(() => result.current.handleMax());
      expect(result.current.amount).toBe('100');
      await settle();
      if (!stillMax) {
        act(() => result.current.handleAmountChange('2'));
      }
      await act(async () => releaseGas());
      await settle();
      await settle();
      const expected = stillMax ? '99.999' : '2';
      expect(form.store.getState().draft).toBe(expected);
      expect(result.current.amount).toBe(expected);
      expect(result.current.passGasPrice).toBe(stillMax);
      expect(
        jest.mocked(getBridgeQuotes).mock.lastCall?.[1].fromTokenRawAmount,
      ).toBe(stillMax ? '99999000000000000000' : '2000000000000000000');
    },
  );

  it('clears the form and quotes on tab switch, preserving the pair', async () => {
    const { result, rerender, form } = setup();
    await settle();
    act(() => {
      form.store.getState().actions.endSlider({
        draft: '1',
        isMax: true,
        passGasPrice: true,
      });
      result.current.setSelectedBridgeQuote({ bridge_id: 'test' } as never);
    });
    expect(result.current.amount).not.toBe('');
    expect(result.current.passGasPrice).toBe(true);
    result.current.isMaxRef.current = true;

    rerender({ activeTab: 'swap', focused: true });
    expect(result.current).toMatchObject({
      amount: '',
      passGasPrice: false,
    });
    expect(result.current.isMaxRef.current).toBe(false);
    expect(form.store.getState()).toMatchObject({
      draft: '',
      committed: '',
      isDragging: false,
      isMax: false,
      pendingSlider: null,
    });
    rerender({ activeTab: 'bridge', focused: true });
    await settle();
    expect(result.current.amount).toBe('');
    expect(result.current.fromToken?.id).toBe(mockFromToken.id);
    expect(result.current.toToken?.id).toBe(mockBridgeToToken.id);
    expect(result.current.fromChain).toBe(CHAINS_ENUM.ETH);
    expect(result.current.toChain).toBe(CHAINS[CHAINS_ENUM.ARBITRUM].enum);
  });

  it('clears input on blur and when the next bridge page is popped', async () => {
    const first = setup();
    await settle();
    act(() => first.result.current.handleAmountChange('2'));
    await settle();
    expect(first.result.current.amount).toBe('2');
    act(() => first.result.current.handleAmountChange('20'));
    first.rerender({ activeTab: 'bridge', focused: false });
    expect(first.form.store.getState()).toMatchObject({
      draft: '',
      committed: '',
    });
    await settle();
    expect(first.form.store.getState().committed).toBe('');

    const second = setup();
    await settle();
    act(() => second.result.current.handleAmountChange('7'));
    await settle();
    expect(second.result.current.amount).toBe('7');
    second.unmount();
    expect(second.form.store.getState()).toMatchObject({
      draft: '',
      committed: '',
    });
    first.rerender({ activeTab: 'bridge', focused: true });
    await settle();
    expect(first.result.current.amount).toBe('');
  });

  it('replays a Bridge quote refresh missed while dragging when released at the same amount', async () => {
    mockBridgeAggregators.push({ id: 'aggregator' });
    jest.mocked(getBridgeQuoteApproval).mockResolvedValue({
      shouldApproveToken: false,
      shouldTwoStepApprove: false,
    });
    const quotes = jest.mocked(getBridgeQuotes);
    quotes.mockResolvedValueOnce([bridgeRoute('route-a', 100)]);
    const { result, form } = setup();
    await settle();

    act(() =>
      form.store.getState().actions.endSlider({
        draft: '5',
        isMax: false,
      }),
    );
    await settle();
    await settle();
    expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(100);
    const countdown = result.current.quoteRefreshCountdown;
    expect(countdown).not.toBeNull();

    act(() => form.store.getState().actions.beginSlider());
    quotes.mockResolvedValueOnce([bridgeRoute('route-a', 200)]);
    act(() => {
      jest.advanceTimersByTime(countdown!.deadline - Date.now());
    });
    await settle();
    expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(100);

    act(() =>
      form.store.getState().actions.endSlider({
        draft: '5',
        isMax: false,
      }),
    );
    await settle();
    await settle();
    expect(result.current.selectedBridgeQuote?.to_token_amount).toBe(200);
    expect(result.current.quoteRefreshCountdown).not.toBeNull();
  });
});
