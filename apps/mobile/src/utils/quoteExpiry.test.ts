import { recoverExpiredQuote } from './quoteExpiry';
import { utils } from 'ethers';
import { buildFingerprint } from '@/components2024/MiniSignV2/domain/ctx';
import {
  isQuoteExpired,
  quoteDeadlineMs,
  withQuoteExpiry,
  QUOTE_MAX_AGE_MS,
} from './quoteExpiry';
const router = '0x66a9893cc07d91d95644aedd05d03f95e1dba8af';
const word = (n: number) => n.toString(16).padStart(64, '0');
const tx = {
  chainId: 1,
  to: router,
  data: '0x3593564c' + word(96) + word(160) + word(1000),
};
it('expires at the exact TTL boundary and retains valid quotes', () => {
  expect(isQuoteExpired({ quoteExpiresAt: 1000 }, 999)).toBe(false);
  expect(isQuoteExpired({ quoteExpiresAt: 1000 }, 1000)).toBe(true);
});
it('decodes known router deadline and uses the earlier bound', () => {
  expect(quoteDeadlineMs(tx)).toBe(1000000);
  expect(isQuoteExpired({ ...tx, quoteExpiresAt: 2000000 }, 1000000)).toBe(
    true,
  );
  expect(isQuoteExpired({ ...tx, quoteExpiresAt: 900000 }, 900000)).toBe(true);
});
it('never guesses the meaning of a selector on another contract or chain', () => {
  expect(
    quoteDeadlineMs({
      ...tx,
      to: '0x1111111111111111111111111111111111111111',
    }),
  ).toBeUndefined();
  expect(quoteDeadlineMs({ ...tx, chainId: 56 })).toBeUndefined();
  expect(quoteDeadlineMs({ ...tx, data: '0x3593564c' })).toBeUndefined();
});
it('does not reset quote age when the request takes time', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
  try {
    const result = await withQuoteExpiry(async () => {
      clock.mockReturnValue(40000);
      return { data: '0x' };
    });
    expect(result.quoteExpiresAt).toBe(1000 + QUOTE_MAX_AGE_MS);
  } finally {
    clock.mockRestore();
  }
});
it('allows legacy unmarked tx and ignores invalid TTL', () => {
  expect(isQuoteExpired({}, 999999)).toBe(false);
  expect(isQuoteExpired({ quoteExpiresAt: NaN }, 999999)).toBe(false);
});

it('quote refresh changes MiniSign prefetch identity even with identical calldata', () => {
  expect(buildFingerprint([{ ...tx, quoteExpiresAt: 10 } as any])).not.toBe(
    buildFingerprint([{ ...tx, quoteExpiresAt: 20 } as any]),
  );
});
it.each([
  [
    '0x7a250d5630b4cf539739df2c5dacb4c659f2488d',
    'swapExactTokensForTokens(uint256,uint256,address[],address,uint256)',
    [1, 1, [router, router], router, 1000],
  ],
  [
    '0xe592427a0aece92de3edee1f18e0157c05861564',
    'exactInput((bytes,address,uint256,uint256,uint256))',
    [['0x1234', router, 1000, 1, 1]],
  ],
  [
    '0xe592427a0aece92de3edee1f18e0157c05861564',
    'exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))',
    [[router, router, 3000, router, 1000, 1, 1, 0]],
  ],
])('decodes ABI-encoded deadline for %s %s', (to, signature, args) => {
  const iface = new utils.Interface(['function ' + signature]);
  const name = (signature as string).split('(')[0];
  const data = iface.encodeFunctionData(name, args as any[]);
  expect(quoteDeadlineMs({ chainId: 1, to: to as string, data })).toBe(1000000);
});

it('building a bridge transaction never renews an older quote TTL', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(40000);
  try {
    const result = await withQuoteExpiry(async () => ({ data: '0x' }), 50000);
    expect(result.quoteExpiresAt).toBe(50000);
    expect(isQuoteExpired(result, 50000)).toBe(true);
  } finally {
    clock.mockRestore();
  }
});


describe('expired quote recovery', () => {
  it('invalidates cached quotes before requesting a fresh quote', () => {
    const order: string[] = [];
    expect(recoverExpiredQuote({ code: 'QUOTE_EXPIRED' },
      () => order.push('invalidate'), () => order.push('refresh'))).toBe(true);
    expect(order).toEqual(['invalidate', 'refresh']);
  });
  it('does not refresh or discard quotes for unrelated errors', () => {
    const invalidate = jest.fn();
    const refresh = jest.fn();
    expect(recoverExpiredQuote(new Error('offline'), invalidate, refresh)).toBe(false);
    expect(invalidate).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
