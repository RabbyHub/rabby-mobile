import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InteractionManager } from 'react-native';
import useAsync from 'react-use/lib/useAsync';
import { shallow } from 'zustand/shallow';

import {
  makeTokenSettingSets,
  tagTokenItemFavorite,
} from '@/screens/Home/utils/token';
import type { Account } from '@/core/startupServices/preference';
import { useAccountInfo } from '@/screens/Address/components/MultiAssets/hooks';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import type {
  ITokenItem,
  TokenSelectIndexRow,
  TokenEntityId,
} from '@/store/tokens';
import useTokenList, {
  buildTokenEntityId,
  selectTokenSelectIndexResult,
  tokenEntityResourceStore,
  useTokenIndexStore,
} from '@/store/tokens';

import { useSelectTokensThreadSafe } from '@/components/Token/hooks/selectToken';
import { openapi } from '@/core/request';
import { tokenItemToITokenItem } from '@/utils/token';
import { createTokenLoadCoordinator } from './tokenLoadCoordinator';

const EMPTY_TOKEN_LIST: ITokenItem[] = [];
const EMPTY_TOKEN_ROWS: TokenSelectIndexRow[] = [];

const buildTokenRows = (tokens: ITokenItem[]): TokenSelectIndexRow[] => {
  if (!tokens.length) {
    return EMPTY_TOKEN_ROWS;
  }
  tokenEntityResourceStore.upsertTokens(tokens);
  return tokens.map(token => ({
    type: 'token',
    tokenId: buildTokenEntityId(token),
  }));
};

const useSkipRemoteLoad = (
  chain_server_id?: string,
  skipEmptyChainInit?: boolean,
) => {
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (chain_server_id) {
      setInitialized(true);
    }
  }, [chain_server_id]);
  return skipEmptyChainInit && !initialized;
};

export const useSelectTokens = ({
  currentAccount: _currentAccount,
  chain_server_id,
  isLpTokenEnabled,
  keyword,
  returnTokenObjects = false,
  skipEmptyChainInit = false,
  deferInitialRemoteLoad = false,
  autoLoadInitialTokens = true,
  waitInitialLoadBeforeRecommended = !autoLoadInitialTokens,
  enableRecommendedTokens = true,
}: {
  currentAccount?: Account | null;
  chain_server_id?: string;
  isLpTokenEnabled?: boolean;
  keyword?: string;
  returnTokenObjects?: boolean;
  skipEmptyChainInit?: boolean;
  deferInitialRemoteLoad?: boolean;
  /** 是否在挂载/就绪时自动拉取当前地址的远程资产列表 */
  autoLoadInitialTokens?: boolean;
  /** 首次打开选币器时，等待当前 key 的用户资产请求完成后再决定是否拉推荐币 */
  waitInitialLoadBeforeRecommended?: boolean;
  enableRecommendedTokens?: boolean;
}) => {
  const currentAccount = useDebouncedValue(_currentAccount, 100);
  const currentAddress = currentAccount?.address || _currentAccount?.address;
  const prevCurrentAddress = useRef(
    currentAccount?.address || _currentAccount?.address,
  );
  const lastCurrentAddressRef = useRef(
    currentAccount?.address || _currentAccount?.address,
  );
  const { myTop10Addresses } = useAccountInfo();

  const trimmedKeyword = keyword?.trim() || '';
  const skipRemoteLoad = useSkipRemoteLoad(chain_server_id, skipEmptyChainInit);

  // 产品需求：当 x 掉地址选择时搜索视图下仍然展示当前地址的余额，用 ref 缓存最后一个 currentAddress 实现
  useEffect(() => {
    if (currentAddress !== lastCurrentAddressRef.current) {
      prevCurrentAddress.current = lastCurrentAddressRef.current;
      lastCurrentAddressRef.current = currentAddress;
    }
  }, [currentAddress]);

  const tokenSelectAddresses = useMemo(() => {
    if (currentAddress) {
      return [currentAddress];
    }
    if (trimmedKeyword && prevCurrentAddress.current) {
      // 产品需求：x 掉当前地址后默认视图下展示多地址的余额，搜索视图下只展示当前地址的余额
      return [prevCurrentAddress.current];
    }
    return myTop10Addresses;
  }, [currentAddress, myTop10Addresses, trimmedKeyword]);

  const loadingAddress = currentAccount?.address.toLowerCase();
  const isLoadingToken = useActivityStore(
    useTokenList,
    state => {
      if (!loadingAddress) {
        return state.isLoading;
      }
      const loadingState = state.isLoadingByAddress[loadingAddress];
      return isLpTokenEnabled
        ? loadingState?.allLoading
        : loadingState?.loading;
    },
    Object.is,
    { storeLabel: 'token-select-loading' },
  );
  const { batchGetTokenList, getTokenList } = useTokenList.getState();

  const { fetchAccountsAndTokenSettings, userTokenSettings } =
    useSelectTokensThreadSafe();

  const [tokenLoadCoordinator] = useState(createTokenLoadCoordinator);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const latestRequestKeyRef = useRef<string | null>(null);

  const getTokenRequestKey = useCallback(
    (address: string) => `${address.toLowerCase()}::${chain_server_id || ''}`,
    [chain_server_id],
  );
  const currentRequestKey = currentAddress
    ? getTokenRequestKey(currentAddress)
    : null;

  const markLoaded = useCallback(
    (requestKey: string, request?: Promise<void>) => {
      if (!waitInitialLoadBeforeRecommended) {
        return;
      }
      latestRequestKeyRef.current = requestKey;
      const onSettled = () => {
        if (latestRequestKeyRef.current === requestKey) {
          setLoadedRequestKey(requestKey);
        }
      };
      if (!request) {
        onSettled();
        return;
      }
      request.then(onSettled, onSettled);
    },
    [waitInitialLoadBeforeRecommended],
  );

  const loadToken = useCallback(
    (address?: string) => {
      if (!address || skipRemoteLoad) {
        return;
      }

      const requestKey = getTokenRequestKey(address);
      const request = tokenLoadCoordinator.load(requestKey, () =>
        getTokenList(address, true, chain_server_id),
      );
      markLoaded(requestKey, request);
      return request;
    },
    [
      chain_server_id,
      getTokenList,
      getTokenRequestKey,
      markLoaded,
      skipRemoteLoad,
      tokenLoadCoordinator,
    ],
  );

  const ensureInitialTokenLoad = useCallback(
    (address?: string) => {
      if (!address || skipRemoteLoad) {
        return;
      }

      const requestKey = getTokenRequestKey(address);
      const request = tokenLoadCoordinator.ensureInitial(requestKey, () =>
        getTokenList(address, true, chain_server_id),
      );
      markLoaded(requestKey, request);
      return request;
    },
    [
      chain_server_id,
      getTokenList,
      getTokenRequestKey,
      markLoaded,
      skipRemoteLoad,
      tokenLoadCoordinator,
    ],
  );

  useEffect(() => {
    if (!currentAddress || skipRemoteLoad || !autoLoadInitialTokens) {
      return;
    }

    const runInitialLoad = () => {
      ensureInitialTokenLoad(currentAddress);
    };

    if (!deferInitialRemoteLoad) {
      runInitialLoad();
      return;
    }

    const task = InteractionManager.runAfterInteractions(runInitialLoad);
    return () => {
      task.cancel();
    };
  }, [
    autoLoadInitialTokens,
    currentAddress,
    deferInitialRemoteLoad,
    ensureInitialTokenLoad,
    skipRemoteLoad,
  ]);

  const { value: searchTokenResult, loading: searchingToken } =
    useAsync(async () => {
      const address = currentAddress || prevCurrentAddress.current || '';
      if (trimmedKeyword && address) {
        const list = await openapi.searchToken(
          address,
          trimmedKeyword,
          chain_server_id || '',
        );
        return list.map(item => tokenItemToITokenItem(item, address));
      }
      return [];
    }, [chain_server_id, currentAddress, trimmedKeyword]);

  useEffect(() => {
    useTokenIndexStore
      .getState()
      .syncFromTokenListMap(
        useTokenList.getState().tokenListMap,
        tokenSelectAddresses,
      );
  }, [tokenSelectAddresses]);

  const tokenSelectIndexResult = useActivityStore(
    useTokenIndexStore,
    state =>
      selectTokenSelectIndexResult(
        state,
        tokenSelectAddresses,
        chain_server_id,
        trimmedKeyword,
        isLpTokenEnabled,
      ),
    shallow,
    { storeLabel: 'token-select-index' },
  );
  const tokenIds = tokenSelectIndexResult.tokenIds;
  const tokenRows = tokenSelectIndexResult.rows;

  const isWaitingInitialLoad =
    waitInitialLoadBeforeRecommended &&
    enableRecommendedTokens &&
    Boolean(currentRequestKey) &&
    !trimmedKeyword &&
    tokenRows.length === 0 &&
    loadedRequestKey !== currentRequestKey;

  const shouldSubscribeTokenObjects = !!trimmedKeyword || returnTokenObjects;
  const tokenObjects = useActivityStore(
    tokenEntityResourceStore.useStore,
    state => {
      if (!shouldSubscribeTokenObjects) {
        return EMPTY_TOKEN_LIST;
      }
      return tokenIds
        .map(tokenId => state.valueMap[tokenId])
        .filter((token): token is ITokenItem => !!token);
    },
    shallow,
    { storeLabel: 'token-select-entities' },
  );

  const existingTokenIdSet = useMemo(() => {
    if (!trimmedKeyword) {
      return null;
    }
    return new Set<TokenEntityId>(tokenIds);
  }, [trimmedKeyword, tokenIds]);

  const mergedTokens = useMemo(() => {
    if (!trimmedKeyword || !searchTokenResult?.length) {
      return tokenObjects;
    }
    const seen = new Set(tokenObjects.map(buildTokenEntityId));
    const mergedList = tokenObjects.slice();
    searchTokenResult.forEach(token => {
      const key = buildTokenEntityId(token);
      if (!seen.has(key)) {
        seen.add(key);
        mergedList.push(token);
      }
    });
    return mergedList;
  }, [trimmedKeyword, searchTokenResult, tokenObjects]);

  const formatToken = useCallback(
    (token: ITokenItem) =>
      tagTokenItemFavorite(token, makeTokenSettingSets(userTokenSettings)),
    [userTokenSettings],
  );

  const tokenWithOwner = useMemo(() => {
    return mergedTokens.map(formatToken);
  }, [mergedTokens, formatToken]);

  const shouldLoadRecommended = useMemo(() => {
    if (
      !enableRecommendedTokens ||
      !currentAddress ||
      isLpTokenEnabled ||
      trimmedKeyword ||
      isWaitingInitialLoad ||
      (waitInitialLoadBeforeRecommended && isLoadingToken) ||
      (searchTokenResult && searchTokenResult.length > 0)
    ) {
      return false;
    }
    return tokenRows.length === 0;
  }, [
    currentAddress,
    enableRecommendedTokens,
    isLoadingToken,
    isLpTokenEnabled,
    isWaitingInitialLoad,
    searchTokenResult,
    tokenRows.length,
    trimmedKeyword,
    waitInitialLoadBeforeRecommended,
  ]);

  const { value: recommendedTokens, loading: loadingRecommendedTokens } =
    useAsync(async () => {
      if (!shouldLoadRecommended || !currentAddress) {
        return [];
      }
      // 重开时活跃边界在 useLayoutEffect 追齐，发请求前先校验实时快照避免多打推荐接口
      const latestIndexResult = selectTokenSelectIndexResult(
        useTokenIndexStore.getState(),
        [currentAddress],
        chain_server_id,
        '',
        false,
      );
      if (latestIndexResult.rows.length > 0) {
        return [];
      }
      if (waitInitialLoadBeforeRecommended) {
        const latestLoadingState =
          useTokenList.getState().isLoadingByAddress[
            currentAddress.toLowerCase()
          ];
        if (latestLoadingState?.loading) {
          return [];
        }
      }
      const list = await openapi.getSwapTokenList(
        currentAddress,
        chain_server_id || '',
      );
      return list.map(item => tokenItemToITokenItem(item, ''));
    }, [
      shouldLoadRecommended,
      currentAddress,
      chain_server_id,
      waitInitialLoadBeforeRecommended,
    ]);

  const finalTokens = useMemo(() => {
    if (!returnTokenObjects) {
      return EMPTY_TOKEN_LIST;
    }
    if (shouldLoadRecommended && recommendedTokens?.length) {
      const formattedRecommended = recommendedTokens.map(formatToken);
      return [...tokenWithOwner, ...formattedRecommended];
    }
    return tokenWithOwner;
  }, [
    returnTokenObjects,
    shouldLoadRecommended,
    recommendedTokens,
    tokenWithOwner,
    formatToken,
  ]);

  const finalTokenRows = useMemo(() => {
    if (shouldLoadRecommended && recommendedTokens?.length) {
      return [
        ...buildTokenRows(tokenWithOwner),
        ...buildTokenRows(recommendedTokens),
      ];
    }
    if (trimmedKeyword && searchTokenResult?.length) {
      const externalTokens = tokenWithOwner.filter(token => {
        if (!existingTokenIdSet) {
          return true;
        }
        return !existingTokenIdSet.has(buildTokenEntityId(token));
      });
      return [...tokenRows, ...buildTokenRows(externalTokens)];
    }
    return tokenRows;
  }, [
    existingTokenIdSet,
    trimmedKeyword,
    shouldLoadRecommended,
    recommendedTokens,
    searchTokenResult?.length,
    tokenRows,
    tokenWithOwner,
  ]);

  const checkIsExpireAndUpdate = useCallback(async () => {
    if (currentAccount) {
      return;
    }
    return batchGetTokenList(myTop10Addresses);
  }, [batchGetTokenList, currentAccount, myTop10Addresses]);

  const loadOnVisibleChanged = useCallback(
    (nextVisible = false) => {
      if (!nextVisible) {
        fetchAccountsAndTokenSettings();
      }
    },
    [fetchAccountsAndTokenSettings],
  );

  return {
    tokens: finalTokens,
    tokenRows: finalTokenRows,
    existedTokens:
      !!finalTokenRows.length || !!finalTokens.length || !!tokenObjects.length,
    isSearching: searchingToken || loadingRecommendedTokens,
    isLoading: isLoadingToken || isWaitingInitialLoad,
    checkIsExpireAndUpdate,
    ensureInitialTokenLoad,
    loadToken,
    loadOnVisibleChanged,
  };
};
