import { act, renderHook, waitFor } from '@testing-library/react-native';

import { openapi } from '@/core/request';
import {
  prefetchTokenDetailInfo,
  resetTokenDetailInfoStoreForTests,
} from '@/store/tokenDetail';
import type { ITokenItem } from '@/store/tokens';

import {
  TOKEN_DETAIL_INFO_REUSE_MS,
  useTokenDetailTokenInfo,
} from './useTokenDetailTokenInfo';

jest.mock('@/core/request', () => ({
  openapi: { getToken: jest.fn() },
}));
jest.mock('@/databases/sync/token', () => ({
  patchSingleToken: jest.fn(),
}));

const token = {
  id: 'eth',
  chain: 'eth',
  symbol: 'ETH',
  amount: 0,
  price: 1,
  usd_value: 0,
} as ITokenItem;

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

it('loads token info on mount without blocking the first render', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);

  const { result } = renderHook(() =>
    useTokenDetailTokenInfo({
      address: 'owner-a',
      token,
      needUseCacheToken: true,
    }),
  );

  expect(result.current.tokenInfo).toBeUndefined();
  expect(result.current.initialLoading).toBe(true);
  expect(result.current.balanceStatus).toBe('loading');

  await waitFor(() => {
    expect(result.current.tokenInfo?.amount).toBe(12.5);
  });
  expect(openapi.getToken).toHaveBeenCalledTimes(1);
  expect(result.current.balanceStatus).toBe('ready');
});

it('reuses a prefetched token info record on mount', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);
  await prefetchTokenDetailInfo({
    address: 'owner-a',
    chain: 'eth',
    tokenId: 'eth',
    isCustomTestnetToken: false,
    baseToken: token,
  });

  const { result } = renderHook(() =>
    useTokenDetailTokenInfo({
      address: 'owner-a',
      token,
      needUseCacheToken: true,
    }),
  );

  expect(result.current.tokenInfo?.amount).toBe(12.5);
  expect(result.current.balanceStatus).toBe('ready');
  expect(openapi.getToken).toHaveBeenCalledTimes(1);
  expect(TOKEN_DETAIL_INFO_REUSE_MS).toBeGreaterThan(0);
});

it('refreshes when asked and keeps the previous value on failure', async () => {
  jest
    .mocked(openapi.getToken)
    .mockResolvedValueOnce(remoteToken as any)
    .mockRejectedValueOnce(new Error('offline'));

  const { result } = renderHook(() =>
    useTokenDetailTokenInfo({
      address: 'owner-a',
      token,
      needUseCacheToken: true,
    }),
  );
  await waitFor(() => expect(result.current.tokenInfo).toBeDefined());

  await act(async () => {
    await result.current.refreshAsync();
  });

  expect(openapi.getToken).toHaveBeenCalledTimes(2);
  expect(result.current.tokenInfo?.amount).toBe(12.5);
  expect(result.current.initialLoading).toBe(false);
});

it('does not show a previously fetched balance after the scope changes', async () => {
  jest.mocked(openapi.getToken).mockResolvedValue(remoteToken as any);

  const { result, rerender } = renderHook(
    ({ address }: { address: string }) =>
      useTokenDetailTokenInfo({
        address,
        token,
        needUseCacheToken: true,
      }),
    { initialProps: { address: 'owner-a' } },
  );
  await waitFor(() => expect(result.current.tokenInfo).toBeDefined());

  rerender({ address: 'owner-b' });
  expect(result.current.tokenInfo).toBeUndefined();
  expect(result.current.initialLoading).toBe(true);

  await waitFor(() => expect(result.current.tokenInfo).toBeDefined());
  expect(openapi.getToken).toHaveBeenCalledTimes(2);
});
