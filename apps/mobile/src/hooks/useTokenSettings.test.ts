import { act, renderHook } from '@testing-library/react-native';
import { useIsUserTokenPinned, useUserTokenSettings } from './useTokenSettings';

const mockGetUserTokenSettings = jest.fn();

jest.mock('@/core/serviceApi/preference', () => ({
  getUserTokenSettingsSnapshot: () => ({ pinedQueue: [], foldTokens: [] }),
  getUserTokenSettings: () => mockGetUserTokenSettings(),
}));

it('reuses identical display settings on sheet open and publishes pin changes', async () => {
  const pin = { chainId: 'eth', tokenId: 'eth' };
  const customPin = { chainId: 'custom_42', tokenId: 'eth' };
  const view = renderHook(() => ({
    ...useUserTokenSettings(),
    pinned: useIsUserTokenPinned({ chain: 'eth', id: 'eth' }),
  }));
  const refresh = async (pinedQueue: (typeof pin)[]) => {
    mockGetUserTokenSettings.mockResolvedValueOnce({
      pinedQueue,
      foldTokens: [],
    });
    await act(async () => view.result.current.fetchUserTokenSettings());
  };

  const initial = view.result.current.userTokenSettings;
  await refresh([customPin]);
  expect(view.result.current.userTokenSettings).toBe(initial);

  await refresh([pin]);
  const pinned = view.result.current.userTokenSettings;
  expect(view.result.current.pinned).toBe(true);
  await refresh([{ ...pin }, customPin]);
  expect(view.result.current.userTokenSettings).toBe(pinned);

  await refresh([]);
  expect(view.result.current.pinned).toBe(false);
  expect(view.result.current.userTokenSettings.pinedQueue).toEqual([]);
});
