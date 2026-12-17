import { openapi } from '@/core/request';
import { patchSingleToken } from '@/databases/sync/token';
import type { ITokenItem } from '@/types/assets';
import {
  ensureTokenDetailInfo,
  getTokenDetailBalanceStatus,
  getTokenDetailInfoRecord,
  getTokenDetailRequestKey,
  prefetchTokenDetailInfo,
  resetTokenDetailInfoStoreForTests,
  retainTokenDetailInfo,
  TOKEN_DETAIL_INFO_MAX_ENTRIES,
} from './tokenDetail';

jest.mock('@/core/request', () => ({
  openapi: { getToken: jest.fn() },
}));
jest.mock('@/databases/sync/token', () => ({
  patchSingleToken: jest.fn(),
}));

const baseToken = {
  id: 'eth',
  chain: 'eth',
  symbol: 'ETH',
  amount: 0,
  price: 1,
  usd_value: 0,
} as ITokenItem;

const scope = {
  address: '0xAbC',
  chain: 'eth',
  tokenId: 'eth',
  isCustomTestnetToken: false,
};

const remoteToken = {
  amount: 12.5,
  price: 2,
  usd_value: 25,
  price_24h_change: 0.1,
};

beforeEach(() => {
  jest.clearAllMocks();
  resetTokenDetailInfoStoreForTests();
});

it('normalizes the address but keeps token, chain and network identity in the key', () => {
  expect(getTokenDetailRequestKey({ ...scope, address: '0xABC' })).toBe(
    getTokenDetailRequestKey(scope),
  );
  expect(getTokenDetailRequestKey({ ...scope, tokenId: 'other' })).not.toBe(
    getTokenDetailRequestKey(scope),
  );
  expect(getTokenDetailRequestKey({ ...scope, chain: 'arb' })).not.toBe(
    getTokenDetailRequestKey(scope),
  );
  expect(
    getTokenDetailRequestKey({ ...scope, isCustomTestnetToken: true }),
  ).not.toBe(getTokenDetailRequestKey(scope));
});

it.each([
  {
    label: 'asset-list cached balance is ready immediately',
    input: {
      needUseCacheToken: true,
      hasTokenInfo: false,
      initialLoading: true,
      routeTokenAmount: 12.5,
    },
    expected: 'ready',
  },
  {
    label: 'history placeholder amount still shows loading',
    input: {
      needUseCacheToken: true,
      hasTokenInfo: false,
      initialLoading: true,
      routeTokenAmount: 0,
    },
    expected: 'loading',
  },
  {
    label: 'failed placeholder becomes unavailable',
    input: {
      needUseCacheToken: true,
      hasTokenInfo: false,
      initialLoading: false,
      routeTokenAmount: 0,
    },
    expected: 'unavailable',
  },
  {
    label: 'authoritative token info is ready',
    input: {
      needUseCacheToken: true,
      hasTokenInfo: true,
      initialLoading: true,
      routeTokenAmount: 0,
    },
    expected: 'ready',
  },
  {
    label: 'non-cache entry is ready',
    input: {
      needUseCacheToken: false,
      hasTokenInfo: false,
      initialLoading: true,
      routeTokenAmount: 0,
    },
    expected: 'ready',
  },
] as const)('balance status: $label', ({ input, expected }) => {
  expect(getTokenDetailBalanceStatus(input)).toBe(expected);
});

it('prefetches token info once and exposes it by scope', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);

  const info = await prefetchTokenDetailInfo({ ...scope, baseToken });

  expect(openapi.getToken).toHaveBeenCalledTimes(1);
  expect(openapi.getToken).toHaveBeenCalledWith('0xAbC', 'eth', 'eth');
  expect(patchSingleToken).toHaveBeenCalledWith('0xAbC', remoteToken);
  expect(info).toMatchObject({ ...baseToken, ...remoteToken });
  expect(
    getTokenDetailInfoRecord(getTokenDetailRequestKey(scope))?.tokenInfo,
  ).toMatchObject(remoteToken);
});

it('dedupes concurrent requests for the same scope', async () => {
  let resolve!: (value: typeof remoteToken) => void;
  jest.mocked(openapi.getToken).mockReturnValue(
    new Promise(resolvePromise => {
      resolve = resolvePromise;
    }) as any,
  );

  const first = ensureTokenDetailInfo({ ...scope, baseToken });
  const second = ensureTokenDetailInfo({ ...scope, baseToken });

  expect(openapi.getToken).toHaveBeenCalledTimes(1);
  resolve(remoteToken);

  await expect(first).resolves.toMatchObject(remoteToken);
  await expect(second).resolves.toMatchObject(remoteToken);
});

it('reuses a freshly prefetched record within the reuse window', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);

  await prefetchTokenDetailInfo({ ...scope, baseToken });
  const info = await ensureTokenDetailInfo(
    { ...scope, baseToken },
    { maxAgeMs: 3000 },
  );

  expect(info).toMatchObject(remoteToken);
  expect(openapi.getToken).toHaveBeenCalledTimes(1);
});

it('forces a fresh request on refresh', async () => {
  jest
    .mocked(openapi.getToken)
    .mockResolvedValueOnce({ ...remoteToken, amount: 1 } as any)
    .mockResolvedValueOnce({ ...remoteToken, amount: 2 } as any);

  await prefetchTokenDetailInfo({ ...scope, baseToken });
  await ensureTokenDetailInfo({ ...scope, baseToken }, { maxAgeMs: 0 });

  expect(openapi.getToken).toHaveBeenCalledTimes(2);
  expect(
    getTokenDetailInfoRecord(getTokenDetailRequestKey(scope))?.tokenInfo
      ?.amount,
  ).toBe(2);
});

it('keeps the previous value when a later refresh fails, and retries after an initial failure', async () => {
  jest
    .mocked(openapi.getToken)
    .mockResolvedValueOnce({ ...remoteToken, amount: 2 } as any)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ ...remoteToken, amount: 3 } as any);

  await prefetchTokenDetailInfo({ ...scope, baseToken });
  await expect(
    ensureTokenDetailInfo({ ...scope, baseToken }),
  ).resolves.toBeUndefined();

  const key = getTokenDetailRequestKey(scope);
  expect(getTokenDetailInfoRecord(key)).toMatchObject({
    failed: true,
    status: 'error',
    tokenInfo: { amount: 2 },
  });

  await expect(
    ensureTokenDetailInfo({ ...scope, baseToken }),
  ).resolves.toMatchObject({ amount: 3 });
  expect(getTokenDetailInfoRecord(key)).toMatchObject({
    failed: false,
    status: 'ready',
    tokenInfo: { amount: 3 },
  });
});

it('keeps scopes isolated when an older request resolves later', async () => {
  let resolveOld!: (value: typeof remoteToken) => void;
  jest
    .mocked(openapi.getToken)
    .mockReturnValueOnce(
      new Promise(resolvePromise => {
        resolveOld = resolvePromise;
      }) as any,
    )
    .mockResolvedValueOnce({ ...remoteToken, amount: 7 } as any);

  const oldScope = { ...scope, address: '0xAAA' };
  const newScope = { ...scope, address: '0xBBB' };
  const oldRequest = ensureTokenDetailInfo({ ...oldScope, baseToken });
  const newRequest = ensureTokenDetailInfo({ ...newScope, baseToken });

  await expect(newRequest).resolves.toMatchObject({ amount: 7 });
  resolveOld({ ...remoteToken, amount: 99 });
  await expect(oldRequest).resolves.toMatchObject({ amount: 99 });

  expect(
    getTokenDetailInfoRecord(getTokenDetailRequestKey(newScope))?.tokenInfo
      ?.amount,
  ).toBe(7);
  expect(
    getTokenDetailInfoRecord(getTokenDetailRequestKey(oldScope))?.tokenInfo
      ?.amount,
  ).toBe(99);
});

it('does not fetch without an address', async () => {
  await expect(
    ensureTokenDetailInfo({ ...scope, address: undefined, baseToken }),
  ).resolves.toBeUndefined();
  expect(openapi.getToken).not.toHaveBeenCalled();
});

it('evicts the least-recently-used scope past the bound and refetches it', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);
  const scopes = Array.from(
    { length: TOKEN_DETAIL_INFO_MAX_ENTRIES + 1 },
    (_, index) => ({ ...scope, address: `0x${index}` }),
  );

  for (const item of scopes) {
    await prefetchTokenDetailInfo({ ...item, baseToken });
  }

  const firstKey = getTokenDetailRequestKey(scopes[0]);
  const secondKey = getTokenDetailRequestKey(scopes[1]);
  const lastKey = getTokenDetailRequestKey(scopes[scopes.length - 1]);
  expect(getTokenDetailInfoRecord(firstKey)).toBeUndefined();
  expect(getTokenDetailInfoRecord(secondKey)).toBeDefined();
  expect(getTokenDetailInfoRecord(lastKey)).toBeDefined();

  const callsBefore = jest.mocked(openapi.getToken).mock.calls.length;
  await ensureTokenDetailInfo({ ...scopes[0], baseToken });
  expect(openapi.getToken).toHaveBeenCalledTimes(callsBefore + 1);
  expect(getTokenDetailInfoRecord(firstKey)?.tokenInfo).toMatchObject(
    remoteToken,
  );
});

it('keeps an active scope pinned while older inactive records are evicted', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);
  await prefetchTokenDetailInfo({ ...scope, baseToken });
  const firstKey = getTokenDetailRequestKey(scope);
  const release = retainTokenDetailInfo(firstKey);

  try {
    for (let index = 0; index <= TOKEN_DETAIL_INFO_MAX_ENTRIES; index++) {
      await prefetchTokenDetailInfo({
        ...scope,
        address: `0xactive-${index}`,
        baseToken,
      });
    }
    expect(getTokenDetailInfoRecord(firstKey)?.tokenInfo).toMatchObject(
      remoteToken,
    );
  } finally {
    release();
  }
});

it('keeps an in-flight scope resident while newer records fill the cache', async () => {
  let resolveFirst!: (value: typeof remoteToken) => void;
  jest
    .mocked(openapi.getToken)
    .mockReturnValueOnce(
      new Promise(resolvePromise => {
        resolveFirst = resolvePromise;
      }) as any,
    )
    .mockResolvedValue(remoteToken as any);

  const inFlight = ensureTokenDetailInfo({ ...scope, baseToken });
  const firstKey = getTokenDetailRequestKey(scope);

  for (let index = 0; index <= TOKEN_DETAIL_INFO_MAX_ENTRIES; index++) {
    await prefetchTokenDetailInfo({
      ...scope,
      address: `0xin-flight-${index}`,
      baseToken,
    });
  }
  expect(getTokenDetailInfoRecord(firstKey)?.status).toBe('loading');

  resolveFirst(remoteToken);
  await expect(inFlight).resolves.toMatchObject(remoteToken);
  expect(getTokenDetailInfoRecord(firstKey)?.status).toBe('ready');
});
