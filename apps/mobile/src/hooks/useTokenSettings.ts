import { isEqual } from 'lodash';
import {
  getUserTokenSettings,
  getUserTokenSettingsSnapshot,
  pinUserToken,
  removePinnedUserToken,
  type UserTokenSettings,
} from '@/core/serviceApi/preference';
import { zCreate } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import { filterCustomTestnetUserTokenSettings } from '@/utils/favoriteToken';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

type UserTokenSettingsState = UserTokenSettings;

export const getDisplayUserTokenSettingsSync = (): UserTokenSettingsState => {
  return filterCustomTestnetUserTokenSettings(getUserTokenSettingsSnapshot());
};

export const getDisplayUserTokenSettings =
  async (): Promise<UserTokenSettingsState> => {
    return filterCustomTestnetUserTokenSettings(await getUserTokenSettings());
  };

const userTokenSettingsStore = zCreate<UserTokenSettingsState>(() => {
  return getDisplayUserTokenSettingsSync();
});

function setUserTokenSettings(
  valOrFunc: UpdaterOrPartials<UserTokenSettingsState>,
) {
  userTokenSettingsStore.setState(prev => {
    const { newVal } = resolveValFromUpdater(prev, valOrFunc, {
      strict: false,
    });

    // Preference reads return fresh arrays. A sheet opening shouldn't rebuild
    // every mounted selector's list when the displayed pins haven't changed.
    const next = filterCustomTestnetUserTokenSettings(newVal);
    return isEqual(prev, next) ? prev : next;
  });
}

const fetchUserTokenSettings = async () => {
  setUserTokenSettings(await getUserTokenSettings());
};

const pinToken = <T extends { id: string; chain: string }>(token: T) => {
  // TODO: improve, can only update tokens about list on store
  void pinUserToken({
    tokenId: token.id,
    chainId: token.chain,
  }).then(fetchUserTokenSettings);
};

const removePinedToken = <T extends { id: string; chain: string }>(
  token: T,
) => {
  // TODO: improve, can only update tokens about list on store
  void removePinnedUserToken({
    tokenId: token.id,
    chainId: token.chain,
  }).then(fetchUserTokenSettings);
};

export function isUserTokenPinnedInMemory<
  T extends { id: string; chain: string },
>(token: T) {
  return userTokenSettingsStore
    .getState()
    .pinedQueue.some(
      pinned => pinned.chainId === token.chain && pinned.tokenId === token.id,
    );
}

export function toggleUserTokenPinned<T extends { id: string; chain: string }>(
  token: T,
) {
  if (isUserTokenPinnedInMemory(token)) {
    removePinedToken(token);
  } else {
    pinToken(token);
  }
}

export function useIsUserTokenPinned<T extends { id: string; chain: string }>(
  token: T,
) {
  return useActivityStore(
    userTokenSettingsStore,
    state =>
      state.pinedQueue.some(
        pinned => pinned.chainId === token.chain && pinned.tokenId === token.id,
      ),
    Object.is,
    { storeLabel: 'user-token-pinned' },
  );
}

export const useUserTokenSettings = () => {
  const userTokenSettings = useActivityStore(
    userTokenSettingsStore,
    state => state,
    Object.is,
    { storeLabel: 'user-token-settings' },
  );

  return {
    userTokenSettings,
    setUserTokenSettings,
    fetchUserTokenSettings,
    pinToken,
    removePinedToken,
  };
};
