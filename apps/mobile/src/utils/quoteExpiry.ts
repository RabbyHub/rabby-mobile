import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

// A submission policy, not an assertion that every provider guarantees 60s.
export const QUOTE_MAX_AGE_MS = 60_000;
export type QuoteTimedTx = { quoteExpiresAt?: number };

export async function withQuoteExpiry<T extends object>(
  request: () => Promise<T>,
  inheritedExpiresAt?: number,
): Promise<T & QuoteTimedTx> {
  const quoteExpiresAt = Math.min(
    Date.now() + QUOTE_MAX_AGE_MS,
    typeof inheritedExpiresAt === 'number' &&
      Number.isFinite(inheritedExpiresAt)
      ? inheritedExpiresAt
      : Infinity,
  );
  return Object.assign(await request(), { quoteExpiresAt });
}

// Decode only known router + method pairs, never an arbitrary matching selector.
const ROUTERS = [
  '0x7a250d5630b4cf539739df2c5dacb4c659f2488d', // Uniswap V2
  '0xe592427a0aece92de3edee1f18e0157c05861564', // Uniswap V3
  '0x66a9893cc07d91d95644aedd05d03f95e1dba8af', // Universal Router
];
export function quoteDeadlineMs(tx: {
  to?: string;
  data?: string;
  chainId?: number;
}): number | undefined {
  if (Number(tx.chainId) !== 1) return;
  const router = ROUTERS.findIndex(address =>
    isSameAddress(address, tx.to || ''),
  );
  const input = tx.data || '';
  const selector = input.slice(0, 10).toLowerCase();
  const word =
    router === 0
      ? (
          {
            '0x38ed1739': 4,
            '0x8803dbee': 4,
            '0x7ff36ab5': 3,
            '0x18cbafe5': 4,
            '0x4a25d94a': 4,
            '0xfb3bdb41': 3,
          } as Record<string, number>
        )[selector]
      : router === 1
      ? (
          {
            '0x414bf389': 4,
            '0xdb3e2198': 4,
            '0xc04b8d59': 2,
            '0xf28c0498': 2,
          } as Record<string, number>
        )[selector]
      : router === 2 && selector === '0x3593564c'
      ? 2
      : undefined;
  // Dynamic V3 tuple has an outer offset word; static single-hop tuples don't.
  const index =
    router === 1 && ['0xc04b8d59', '0xf28c0498'].includes(selector)
      ? word === undefined
        ? undefined
        : word + 1
      : word;
  if (index === undefined || !/^0x[0-9a-f]+$/i.test(input)) return;
  const encoded = input.slice(10 + index * 64, 10 + (index + 1) * 64);
  if (encoded.length !== 64) return;
  const seconds = Number(BigInt(`0x${encoded}`));
  if (
    !Number.isSafeInteger(seconds) ||
    seconds > Number.MAX_SAFE_INTEGER / 1000
  )
    return;
  return seconds * 1000;
}

export function isQuoteExpired(
  tx: QuoteTimedTx & { to?: string; data?: string; chainId?: number },
  now = Date.now(),
): boolean {
  const ttl = tx.quoteExpiresAt;
  const deadline = quoteDeadlineMs(tx);
  return (
    (typeof ttl === 'number' && Number.isFinite(ttl) && now >= ttl) ||
    (deadline !== undefined && now >= deadline)
  );
}


export function recoverExpiredQuote(
  error: unknown,
  invalidate: () => void,
  refresh: () => void,
): boolean {
  if ((error as { code?: string })?.code !== 'QUOTE_EXPIRED') return false;
  invalidate();
  refresh();
  return true;
}
