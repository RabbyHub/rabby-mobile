import { act, renderHook } from '@testing-library/react-native';
import type { TokenItem } from '@rabby-wallet/rabby-api/dist/types';
import { DEX_ENUM } from '@rabby-wallet/rabby-swap';
import { getQuote } from '@rabby-wallet/rabby-swap/dist/quote';
import type { Account } from '@/core/startupServices/preference';
import { CHAINS_ENUM } from '@/types/chain';
import { useQuoteMethods } from './quote';

// Unit test for the quote timestamp only: the DEX request and the gas
// pre-estimate inputs are injected, everything else is stubbed.
jest.mock('@/constant', () => ({ INTERNAL_REQUEST_ORIGIN: 'rabby' }));
jest.mock('@/constant/swap', () => ({
  DEX: {},
  ETH_USDT_CONTRACT: '0xusdt',
  SWAP_FEE_ADDRESS: '0xfee',
}));
jest.mock('@/core/apis/provider', () => ({
  getERC20Allowance: jest.fn(),
  getRecommendNonce: jest.fn(),
}));
jest.mock('@/core/request', () => ({ openapi: {} }));
jest.mock('@/core/apis', () => ({ apiProvider: {} }));
jest.mock('@/utils/number', () => ({ formatUsdValue: String }));
jest.mock('@/utils/chain', () => ({
  findChainByEnum: () => ({
    id: 1,
    serverId: 'eth',
    nativeTokenAddress: 'eth',
  }),
}));
jest.mock('@rabby-wallet/rabby-swap', () => ({
  DEX_ENUM: { ONEINCH: '1inch', WRAPTOKEN: 'WrapToken' },
  getSpender: jest.fn(),
}));
jest.mock('@rabby-wallet/rabby-swap/dist/quote', () => ({
  getQuote: jest.fn(),
}));
jest.mock('p-retry', () => (run: () => unknown) => run());
jest.mock('./settings', () => ({
  useSwapSupportedDexList: () => [[]],
}));
jest.mock('../utils', () => ({
  getSwapChainId: () => 1,
  getSwapNativeTokenAddress: () => 'eth',
  isSwapWrapToken: () => false,
}));
jest.mock('./swapReport', () => ({
  verifyAndReportSwapSdk: () => ({ isSdkDataPass: true }),
}));

const QUOTE_REQUESTED_AT = 1_700_000_000_000;
const account = { address: '0x123' } as Account;
const payToken = { id: '0xpay', decimals: 18 } as TokenItem;
const receiveToken = { id: '0xreceive', decimals: 6 } as TokenItem;
const quoteData = { toTokenAmount: '2000000000', toTokenDecimals: 6 };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function elapse(ms: number) {
  await act(async () => {});
  jest.setSystemTime(Date.now() + ms);
}

function requestDexQuote({
  inSufficient = false,
  gasUsed = Promise.resolve(21000),
}: { inSufficient?: boolean; gasUsed?: Promise<number> } = {}) {
  const dexQuote = deferred<typeof quoteData>();
  jest.mocked(getQuote).mockReturnValue(dexQuote.promise as never);
  const setQuote = jest.fn();
  const { getDexQuote } = renderHook(useQuoteMethods).result.current;

  const result = getDexQuote({
    payToken,
    receiveToken,
    userAddress: account.address,
    slippage: '0.5',
    fee: '0.25',
    payAmount: '1',
    chain: CHAINS_ENUM.ETH,
    dexId: DEX_ENUM.ONEINCH,
    inSufficient,
    account,
    setQuote,
    onFinishedQuote: jest.fn(),
    sharedTasks: {
      recommendNonceTask: Promise.resolve('0x1'),
      preFetched: {
        gasMarket: [{ level: 'normal', price: 1e9 }] as never,
        tokenApprove: [true, false],
        nativeToken: { decimals: 18, price: 2000 } as TokenItem,
        gasUsed,
      },
    },
  });

  return { dexQuote, result, setQuote };
}

describe('getDexQuote quotedAt', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(QUOTE_REQUESTED_AT);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('records when the DEX returned the quote, not when gas estimation ended', async () => {
    const gasUsed = deferred<number>();
    const { dexQuote, result, setQuote } = requestDexQuote({
      gasUsed: gasUsed.promise,
    });

    await elapse(2000);
    dexQuote.resolve(quoteData);
    await elapse(5000);
    expect(setQuote).not.toHaveBeenCalled();
    gasUsed.resolve(21000);

    const quote = await result;
    expect(Date.now()).toBe(QUOTE_REQUESTED_AT + 7000);
    expect(quote.quotedAt).toBe(QUOTE_REQUESTED_AT + 2000);
    expect(quote.preExecResult?.gasUsed).toBe(21000);
    expect(setQuote).toHaveBeenLastCalledWith(quote);
  });

  it('records the time on an insufficient-balance quote', async () => {
    const { dexQuote, result } = requestDexQuote({ inSufficient: true });

    await elapse(2000);
    dexQuote.resolve(quoteData);

    const quote = await result;
    expect(quote.quotedAt).toBe(QUOTE_REQUESTED_AT + 2000);
    expect(quote.preExecResult?.gasUsed).toBe(0);
  });

  it('keeps the time when gas estimation fails', async () => {
    const gasUsed = deferred<number>();
    const { dexQuote, result } = requestDexQuote({ gasUsed: gasUsed.promise });

    await elapse(2000);
    dexQuote.resolve(quoteData);
    await elapse(5000);
    gasUsed.reject(new Error('estimate failed'));

    const quote = await result;
    expect(quote.data).toBe(quoteData);
    expect(quote.preExecResult).toBeNull();
    expect(quote.quotedAt).toBe(QUOTE_REQUESTED_AT + 2000);
  });

  it('leaves the time unset when the DEX request fails', async () => {
    const { dexQuote, result } = requestDexQuote();

    await elapse(2000);
    dexQuote.reject(new Error('no route'));

    const quote = await result;
    expect(quote.data).toBeNull();
    expect(quote.quotedAt).toBeUndefined();
  });
});
