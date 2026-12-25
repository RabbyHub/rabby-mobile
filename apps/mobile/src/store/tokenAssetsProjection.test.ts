import type { ITokenItem } from '@/types/assets';
import React, { type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';

jest.mock('@/core/apis/account', () => ({
  getTop10MyAccounts: jest.fn(() => []),
}));
jest.mock('@/core/apis/tokenCache', () => ({
  queryTokensCache: jest.fn(async () => []),
}));
jest.mock('@/core/request', () => ({
  openapi: {
    usedChainList: jest.fn(async () => [{ id: 'eth' }]),
  },
}));
jest.mock('@/store/balance', () => ({
  getSelectedBalanceAddressesSnapshot: jest.fn(() => []),
}));
jest.mock('@/databases/entities/tokenitem', () => {
  const isExpired = jest.fn(async () => true);
  return {
    TokenItemEntity: {
      batchMultiAddressTokens: jest.fn(async () => []),
      batchMultiAddressTokensByResourceIds: jest.fn(async () => []),
      batchQueryNoCoreTokens: jest.fn(async () => []),
      isExpired,
      getExpirationByAddresses: jest.fn(async (addresses: string[]) =>
        Object.fromEntries(
          await Promise.all(
            addresses.map(
              async address => [address, await isExpired(address)] as const,
            ),
          ),
        ),
      ),
    },
  };
});
jest.mock('@/databases/sync/assets', () => ({
  syncRemoteTokens: jest.fn(async () => true),
  syncRemoteTokensForAddresses: jest.fn(async () => true),
}));
jest.mock('./assetProjectionPersistence', () => ({
  isAssetProjectionPersistenceActive: jest.fn(() => false),
  restoreAssetProjection: jest.fn(async () => null),
  scheduleAssetProjectionPersistence: jest.fn(),
  subscribeAssetProjectionDatabaseCommits: jest.fn(),
}));
jest.mock('@/utils/openapi', () => ({
  requestOpenApiWithChainId: jest.fn(),
}));
jest.mock('@/utils/token', () => ({
  getTokenSymbol: (token: ITokenItem) => token.symbol,
  tokenItemEntityToTokenItem: (token: ITokenItem) => token,
  tokenItemToITokenItem: (token: ITokenItem) => token,
}));
jest.mock('@/utils/events', () => ({
  EVENT_PATCH_SINGLE_TOKEN: 'EVENT_PATCH_SINGLE_TOKEN',
  eventBus: {
    on: jest.fn(),
  },
}));
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
}));

import {
  buildMultiAssetsIndexFromTokenIds,
  buildSingleAssetsEligibleTokenIdsFromTokenIds,
  buildTokenEntityId,
  getMultiAssetsCacheKey,
  patchSingleTokenInStore,
  prepareMultiAddressTokenAssetsProjection,
  tokenEntityResourceStore,
  tokenGroupResourceStore,
  useTokenAssetsIndexStore,
  useTokenIndexStore,
} from './tokens';
import tokenListStore from './tokens';
import { queryTokensCache } from '@/core/apis/tokenCache';
import { openapi } from '@/core/request';
import { requestOpenApiWithChainId } from '@/utils/openapi';
import {
  syncRemoteTokens,
  syncRemoteTokensForAddresses,
} from '@/databases/sync/assets';
import { TokenItemEntity } from '@/databases/entities/tokenitem';
import {
  restoreAssetProjection,
  scheduleAssetProjectionPersistence,
} from './assetProjectionPersistence';
import { notifySyncAbortHandlers } from '@/databases/sync/abort';
import { removedTokensStore } from './removedTokens';
import { createStoreActivityScope } from '@/core/state/storeActivity';
import { StoreActivityProvider } from '@/hooks/storeActivity/StoreActivityProvider';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

const ADDRESS = '0xAbCd';
const NORMALIZED_ADDRESS = ADDRESS.toLowerCase();
const SECOND_ADDRESS = '0xDeF0';
const NORMALIZED_SECOND_ADDRESS = SECOND_ADDRESS.toLowerCase();
const mockedRequestOpenApiWithChainId = jest.mocked(requestOpenApiWithChainId);
const mockedQueryTokensCache = jest.mocked(queryTokensCache);
const mockedUsedChainList = jest.mocked(openapi.usedChainList);
const mockedSyncRemoteTokens = jest.mocked(syncRemoteTokens);
const mockedSyncRemoteTokensForAddresses = jest.mocked(
  syncRemoteTokensForAddresses,
);
const mockedTokenItemEntity = jest.mocked(TokenItemEntity);
const mockedScheduleAssetProjectionPersistence = jest.mocked(
  scheduleAssetProjectionPersistence,
);
const mockedRestoreAssetProjection = jest.mocked(restoreAssetProjection);

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

const waitFor = async (predicate: () => boolean) => {
  for (let index = 0; index < 20; index += 1) {
    if (predicate()) {
      return;
    }
    await Promise.resolve();
  }
  throw new Error('condition was not reached');
};

const waitForNextTask = () =>
  new Promise<void>(resolve => {
    setTimeout(resolve, 0);
  });

const createToken = (
  id: string,
  overrides: Partial<ITokenItem> = {},
): ITokenItem => ({
  amount: 1,
  cex_ids: [],
  chain: 'eth',
  decimals: 18,
  display_symbol: null,
  id,
  is_core: true,
  is_verified: true,
  is_wallet: true,
  logo_url: '',
  name: id,
  optimized_symbol: id,
  owner_addr: NORMALIZED_ADDRESS,
  price: 1,
  symbol: id,
  time_at: 0,
  usd_value: 1,
  ...overrides,
});

const createHttpError = (status: number) =>
  Object.assign(new Error(`HTTP ${status}`), {
    response: {
      status,
    },
  });

const replaceAddressTokens = (tokens: ITokenItem[]) => {
  tokenEntityResourceStore.upsertTokens(tokens, 'remote', {
    pruneMissingAddresses: new Set([NORMALIZED_ADDRESS]),
  });
  useTokenIndexStore.getState().syncAddressTokens(NORMALIZED_ADDRESS, tokens);
};

const createPersistedHomeProjection = (tokenId: string) => ({
  rows: [{ type: 'token', id: tokenId }],
  groups: [],
  metadata: {
    additionalCoreUsdValue: 0,
    additionalTokenCount: 0,
    defaultVisibleTokenCount: 1,
    hasAdditionalTokens: false,
    hasLpTokens: false,
    lowValueTokenCount: 0,
    segmentRowCounts: {
      additionalDefault: 0,
      additionalLp: 0,
      lowValueDefault: 0,
      lowValueLp: 0,
      primary: 1,
    },
    selectedSegmentMode: 'default',
  },
});

const restoreHomeProjection = async (
  expired = false,
  projectionOptions: {
    chainServerId?: string;
    isLpTokenEnabled?: boolean;
    tokenDisplayMode?: 'byAddress' | 'byAsset' | 'bySymbol';
  } = {},
) => {
  const visibleToken = createToken('visible-token', { usd_value: 20 });
  const visibleTokenId = buildTokenEntityId(visibleToken);
  mockedTokenItemEntity.isExpired.mockResolvedValue(expired);
  mockedRestoreAssetProjection.mockResolvedValueOnce(
    createPersistedHomeProjection(visibleTokenId) as never,
  );
  mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
    [visibleToken] as never,
  );
  const key = prepareMultiAddressTokenAssetsProjection({
    addresses: [ADDRESS],
    tokenDisplayMode: 'byAddress',
    ...projectionOptions,
  });
  await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
    preferredMultiAssetsProjectionKey: key,
  });
  const expectedRows = [{ type: 'token', tokenId: visibleTokenId }];
  expect(
    useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
  ).toEqual(expectedRows);
  expect(
    tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS],
  ).toBeUndefined();
  expect(
    tokenListStore.getState().sourceSnapshotReadyByAddress[NORMALIZED_ADDRESS],
  ).toBe(expired ? undefined : true);
  return { key, visibleToken, visibleTokenId, expectedRows };
};

const restoreUnindexedHomeProjection = async () => {
  const visibleToken = createToken('visible-token', { usd_value: 20 });
  const visibleTokenId = buildTokenEntityId(visibleToken);
  mockedRestoreAssetProjection.mockResolvedValueOnce(
    createPersistedHomeProjection(visibleTokenId) as never,
  );
  mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
    [visibleToken] as never,
  );
  const key = prepareMultiAddressTokenAssetsProjection({
    addresses: [ADDRESS, SECOND_ADDRESS],
    tokenDisplayMode: 'byAddress',
  });
  await waitFor(
    () =>
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
        .length === 1,
  );
  await waitForNextTask();
  expect(useTokenIndexStore.getState().addressTokenIds).toEqual({});
  expect(tokenListStore.getState().sourceSnapshotReadyByAddress).toEqual({});
  return {
    key,
    result: useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key],
  };
};

describe('token assets projection', () => {
  beforeEach(() => {
    notifySyncAbortHandlers('token-assets-projection-test-reset');
    jest.clearAllMocks();
    mockedSyncRemoteTokens.mockResolvedValue(true);
    mockedSyncRemoteTokensForAddresses.mockResolvedValue(true);
    mockedUsedChainList.mockResolvedValue([{ id: 'eth' }] as never);
    mockedTokenItemEntity.isExpired.mockResolvedValue(true);
    useTokenAssetsIndexStore.setState({
      multiAssetsConfigByKey: {},
      multiAssetsResultByKey: {},
      multiDisplayAssetsResultByKey: {},
      multiAssetsAvailabilityByKey: {},
    });
    tokenEntityResourceStore.upsertTokens([], 'remote', {
      pruneMissing: true,
    });
    tokenListStore.setState({
      tokenListMap: {},
      sourceSnapshotReadyByAddress: {},
      isLoading: false,
      isLoadingByAddress: {},
    });
    // Clearing the source map synchronously updates its registered indexes.
    // Reset those derived stores last so the next case starts unhydrated.
    useTokenIndexStore.setState({
      addressTokenIds: {},
      addressVersions: {},
      tokenStaticMap: {},
    });
  });

  it('publishes one index update for a multi-address token batch', () => {
    const first = createToken('first', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 2,
    });
    const second = createToken('second', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 3,
    });
    const listener = jest.fn();
    const unsubscribe = useTokenIndexStore.subscribe(listener);

    try {
      useTokenIndexStore.getState().syncFromTokenListMap(
        {
          [NORMALIZED_ADDRESS]: [first],
          [NORMALIZED_SECOND_ADDRESS]: [second],
        },
        [NORMALIZED_ADDRESS, NORMALIZED_SECOND_ADDRESS],
      );

      expect(listener).toHaveBeenCalledTimes(1);
      expect(useTokenIndexStore.getState().addressTokenIds).toEqual({
        [NORMALIZED_ADDRESS]: [buildTokenEntityId(first)],
        [NORMALIZED_SECOND_ADDRESS]: [buildTokenEntityId(second)],
      });
      expect(useTokenIndexStore.getState().addressVersions).toEqual({
        [NORMALIZED_ADDRESS]: 1,
        [NORMALIZED_SECOND_ADDRESS]: 1,
      });
    } finally {
      unsubscribe();
    }
  });

  it('does not bump addressVersions or notify subscribers when order and static fields are unchanged', () => {
    const high = createToken('high', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
      price: 20,
    });
    const low = createToken('low', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
      price: 10,
    });

    useTokenIndexStore.getState().syncFromTokenListMap(
      {
        [NORMALIZED_ADDRESS]: [high, low],
      },
      [NORMALIZED_ADDRESS],
    );

    const initialTokenIdsRef =
      useTokenIndexStore.getState().addressTokenIds[NORMALIZED_ADDRESS];
    expect(useTokenIndexStore.getState().addressVersions).toEqual({
      [NORMALIZED_ADDRESS]: 1,
    });

    const listener = jest.fn();
    const unsubscribe = useTokenIndexStore.subscribe(listener);

    try {
      // Identical payload
      useTokenIndexStore.getState().syncFromTokenListMap(
        {
          [NORMALIZED_ADDRESS]: [high, low],
        },
        [NORMALIZED_ADDRESS],
      );
      expect(listener).not.toHaveBeenCalled();
      expect(useTokenIndexStore.getState().addressVersions).toEqual({
        [NORMALIZED_ADDRESS]: 1,
      });
      expect(
        useTokenIndexStore.getState().addressTokenIds[NORMALIZED_ADDRESS],
      ).toBe(initialTokenIdsRef);

      // Price/balance change that preserves USD sort order and static fields
      useTokenIndexStore.getState().syncFromTokenListMap(
        {
          [NORMALIZED_ADDRESS]: [
            createToken('high', {
              owner_addr: NORMALIZED_ADDRESS,
              usd_value: 25,
              price: 25,
            }),
            createToken('low', {
              owner_addr: NORMALIZED_ADDRESS,
              usd_value: 12,
              price: 12,
            }),
          ],
        },
        [NORMALIZED_ADDRESS],
      );
      expect(listener).not.toHaveBeenCalled();
      expect(useTokenIndexStore.getState().addressVersions).toEqual({
        [NORMALIZED_ADDRESS]: 1,
      });

      // Static field change should bump version
      useTokenIndexStore.getState().syncFromTokenListMap(
        {
          [NORMALIZED_ADDRESS]: [
            createToken('high', {
              owner_addr: NORMALIZED_ADDRESS,
              symbol: 'HIGH-NEW',
              usd_value: 25,
              price: 25,
            }),
            createToken('low', {
              owner_addr: NORMALIZED_ADDRESS,
              usd_value: 12,
              price: 12,
            }),
          ],
        },
        [NORMALIZED_ADDRESS],
      );
      expect(listener).toHaveBeenCalledTimes(1);
      expect(useTokenIndexStore.getState().addressVersions).toEqual({
        [NORMALIZED_ADDRESS]: 2,
      });

      // Order-changing USD update should bump version
      useTokenIndexStore.getState().syncFromTokenListMap(
        {
          [NORMALIZED_ADDRESS]: [
            createToken('high', {
              owner_addr: NORMALIZED_ADDRESS,
              symbol: 'HIGH-NEW',
              usd_value: 5,
              price: 5,
            }),
            createToken('low', {
              owner_addr: NORMALIZED_ADDRESS,
              usd_value: 50,
              price: 50,
            }),
          ],
        },
        [NORMALIZED_ADDRESS],
      );
      expect(listener).toHaveBeenCalledTimes(2);
      expect(useTokenIndexStore.getState().addressVersions).toEqual({
        [NORMALIZED_ADDRESS]: 3,
      });
    } finally {
      unsubscribe();
    }
  });

  it('cleans stale tokenStaticMap entries only for the updated address without disturbing other addresses', () => {
    const firstKeep = createToken('keep-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const firstDrop = createToken('drop-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
    });
    const secondKeep = createToken('keep-b', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });

    useTokenIndexStore.getState().syncFromTokenListMap(
      {
        [NORMALIZED_ADDRESS]: [firstKeep, firstDrop],
        [NORMALIZED_SECOND_ADDRESS]: [secondKeep],
      },
      [NORMALIZED_ADDRESS, NORMALIZED_SECOND_ADDRESS],
    );

    useTokenIndexStore.getState().syncFromTokenListMap(
      {
        [NORMALIZED_ADDRESS]: [firstKeep],
      },
      [NORMALIZED_ADDRESS],
    );

    expect(
      useTokenIndexStore.getState().tokenStaticMap[
        buildTokenEntityId(firstDrop)
      ],
    ).toBeUndefined();
    expect(
      useTokenIndexStore.getState().tokenStaticMap[
        buildTokenEntityId(firstKeep)
      ],
    ).toBeDefined();
    expect(
      useTokenIndexStore.getState().tokenStaticMap[
        buildTokenEntityId(secondKeep)
      ],
    ).toBeDefined();
    expect(useTokenIndexStore.getState().addressVersions).toEqual({
      [NORMALIZED_ADDRESS]: 2,
      [NORMALIZED_SECOND_ADDRESS]: 1,
    });

    // Clearing all tokens for the first address removes remaining static entry;
    // repeating empty sync keeps version stable.
    useTokenIndexStore.getState().syncFromTokenListMap(
      {
        [NORMALIZED_ADDRESS]: [],
      },
      [NORMALIZED_ADDRESS],
    );
    expect(
      useTokenIndexStore.getState().tokenStaticMap[
        buildTokenEntityId(firstKeep)
      ],
    ).toBeUndefined();
    expect(
      useTokenIndexStore.getState().tokenStaticMap[
        buildTokenEntityId(secondKeep)
      ],
    ).toBeDefined();
    expect(
      useTokenIndexStore.getState().addressVersions[NORMALIZED_ADDRESS],
    ).toBe(3);

    useTokenIndexStore.getState().syncFromTokenListMap(
      {
        [NORMALIZED_ADDRESS]: [],
      },
      [NORMALIZED_ADDRESS],
    );
    expect(
      useTokenIndexStore.getState().addressVersions[NORMALIZED_ADDRESS],
    ).toBe(3);
  });

  it('rebuilds a multi-address projection once when one address changes index and another changes price only', () => {
    const tokenA1 = createToken('a-one', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
      price: 20,
    });
    const tokenB1 = createToken('b-one', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 15,
      price: 15,
    });

    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [tokenA1],
        [NORMALIZED_SECOND_ADDRESS]: [tokenB1],
      },
    });

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
    });

    let rawResultUpdates = 0;
    const unsubscribe = useTokenAssetsIndexStore.subscribe((state, prev) => {
      if (
        state.multiAssetsResultByKey[key] !== prev.multiAssetsResultByKey[key]
      ) {
        rawResultUpdates += 1;
      }
    });

    try {
      const tokenA2 = createToken('a-two', {
        owner_addr: NORMALIZED_ADDRESS,
        usd_value: 5,
        price: 5,
      });
      const tokenB1Repriced = createToken('b-one', {
        owner_addr: NORMALIZED_SECOND_ADDRESS,
        usd_value: 25,
        price: 25,
      });

      tokenListStore.setState({
        tokenListMap: {
          [NORMALIZED_ADDRESS]: [tokenA1, tokenA2],
          [NORMALIZED_SECOND_ADDRESS]: [tokenB1Repriced],
        },
      });

      expect(rawResultUpdates).toBe(1);
      expect(useTokenIndexStore.getState().addressVersions).toEqual({
        [NORMALIZED_ADDRESS]: 2,
        [NORMALIZED_SECOND_ADDRESS]: 1,
      });
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
          ?.tokenIds,
      ).toEqual([
        buildTokenEntityId(tokenB1Repriced),
        buildTokenEntityId(tokenA1),
        buildTokenEntityId(tokenA2),
      ]);
      expect(
        tokenEntityResourceStore.getValue(buildTokenEntityId(tokenB1Repriced))
          ?.usd_value,
      ).toBe(25);
    } finally {
      unsubscribe();
    }
  });

  it('refreshes raw and display-excluded projections on pure price updates when index versions stay unchanged', () => {
    const previousRemovedState = removedTokensStore.getState();
    const visibleHigh = createToken('visible-high', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 100,
      price: 100,
      is_core: true,
    });
    const lowThenVisible = createToken('promoted-mid', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 0,
      price: 0,
      is_core: null,
    });
    const hiddenLow = createToken('hidden-low', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 0,
      price: 0,
      is_core: null,
    });

    try {
      removedTokensStore.setState({
        removedTokens: [{ chainId: 'eth', tokenId: 'hidden-low' }],
        isReady: true,
      });
      tokenListStore.setState({
        tokenListMap: {
          [NORMALIZED_ADDRESS]: [visibleHigh, lowThenVisible, hiddenLow],
        },
      });

      const key = prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS],
      });
      expect(
        useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[key]
          ?.segments.lowValueDefault.tokenIds,
      ).toEqual([buildTokenEntityId(lowThenVisible)]);
      expect(
        useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[key]
          ?.segments.additionalDefault.tokenIds,
      ).toEqual([]);

      let rawUpdates = 0;
      let displayUpdates = 0;
      const unsubscribe = useTokenAssetsIndexStore.subscribe((state, prev) => {
        if (
          state.multiAssetsResultByKey[key] !== prev.multiAssetsResultByKey[key]
        ) {
          rawUpdates += 1;
        }
        if (
          state.multiDisplayAssetsResultByKey[key] !==
          prev.multiDisplayAssetsResultByKey[key]
        ) {
          displayUpdates += 1;
        }
      });

      try {
        // Pure price change: keeps USD sort order (100 > 20 > 0) and static fields
        // identical, so index version stays unchanged, while promoted-mid moves
        // from lowValueDefault (is_core === null && usd_value === 0) into primary.
        const promotedToken = createToken('promoted-mid', {
          owner_addr: NORMALIZED_ADDRESS,
          usd_value: 20,
          price: 20,
          is_core: null,
        });
        tokenListStore.setState({
          tokenListMap: {
            [NORMALIZED_ADDRESS]: [visibleHigh, promotedToken, hiddenLow],
          },
        });

        expect(
          useTokenIndexStore.getState().addressVersions[NORMALIZED_ADDRESS],
        ).toBe(1);
        expect(rawUpdates).toBe(1);
        expect(displayUpdates).toBe(1);
        expect(
          useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[key]
            ?.segments.lowValueDefault.tokenIds,
        ).toEqual([]);
        expect(
          useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[key]
            ?.segments.additionalDefault.tokenIds,
        ).toEqual([buildTokenEntityId(promotedToken)]);
        expect(
          useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[key]
            ?.tokenIds,
        ).not.toContain(buildTokenEntityId(hiddenLow));
      } finally {
        unsubscribe();
      }
    } finally {
      removedTokensStore.setState(previousRemovedState);
    }
  });

  it('commits multiple affected multi-address projections in a single store set and clears display exclusions on empty list', () => {
    const previousRemovedState = removedTokensStore.getState();
    const tokenA = createToken('alpha', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 50,
    });
    const tokenB = createToken('beta', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });

    try {
      removedTokensStore.setState({
        removedTokens: [{ chainId: 'eth', tokenId: 'beta' }],
        isReady: true,
      });
      tokenListStore.setState({
        tokenListMap: {
          [NORMALIZED_ADDRESS]: [tokenA],
          [NORMALIZED_SECOND_ADDRESS]: [tokenB],
        },
      });

      const keySingle = prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS],
      });
      const keyCombined = prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS, SECOND_ADDRESS],
      });

      let rawCommitCount = 0;
      let displayCommitCount = 0;
      const unsubscribe = useTokenAssetsIndexStore.subscribe((state, prev) => {
        if (state.multiAssetsResultByKey !== prev.multiAssetsResultByKey) {
          rawCommitCount += 1;
        }
        if (
          state.multiDisplayAssetsResultByKey !==
          prev.multiDisplayAssetsResultByKey
        ) {
          displayCommitCount += 1;
        }
      });

      try {
        const tokenA2 = createToken('alpha-2', {
          owner_addr: NORMALIZED_ADDRESS,
          usd_value: 10,
        });
        tokenListStore.setState({
          tokenListMap: {
            [NORMALIZED_ADDRESS]: [tokenA, tokenA2],
            [NORMALIZED_SECOND_ADDRESS]: [tokenB],
          },
        });

        expect(rawCommitCount).toBe(1);
        expect(displayCommitCount).toBe(1);
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[keySingle]
            ?.tokenIds,
        ).toEqual([buildTokenEntityId(tokenA), buildTokenEntityId(tokenA2)]);
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[
            keyCombined
          ]?.tokenIds,
        ).toEqual([
          buildTokenEntityId(tokenA),
          buildTokenEntityId(tokenB),
          buildTokenEntityId(tokenA2),
        ]);
        expect(
          useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[
            keyCombined
          ]?.tokenIds,
        ).toEqual([buildTokenEntityId(tokenA), buildTokenEntityId(tokenA2)]);

        // Clearing all tokens for ADDRESS refreshes both raw and display results
        tokenListStore.setState({
          tokenListMap: {
            [NORMALIZED_ADDRESS]: [],
            [NORMALIZED_SECOND_ADDRESS]: [tokenB],
          },
        });

        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[keySingle]
            ?.rows,
        ).toEqual([]);
        expect(
          useTokenAssetsIndexStore.getState().multiDisplayAssetsResultByKey[
            keySingle
          ]?.rows,
        ).toEqual([]);
      } finally {
        unsubscribe();
      }
    } finally {
      removedTokensStore.setState(previousRemovedState);
    }
  });

  it('keeps the token index current without mounting a token consumer', () => {
    const token = createToken('runtime-token', { usd_value: 7 });

    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [token] },
    });

    expect(useTokenIndexStore.getState().addressTokenIds).toEqual({
      [NORMALIZED_ADDRESS]: [buildTokenEntityId(token)],
    });
    expect(
      useTokenIndexStore.getState().tokenStaticMap[buildTokenEntityId(token)],
    ).toEqual(
      expect.objectContaining({
        ownerAddr: NORMALIZED_ADDRESS,
        symbol: 'runtime-token',
      }),
    );
  });

  it('prepares the first projection from an existing token snapshot', () => {
    const eth = createToken('eth-token', { usd_value: 20 });
    replaceAddressTokens([eth]);

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    const state = useTokenAssetsIndexStore.getState();

    expect(key).toBe(getMultiAssetsCacheKey([NORMALIZED_ADDRESS]));
    expect(state.multiAssetsConfigByKey[key]?.addresses).toEqual([
      NORMALIZED_ADDRESS,
    ]);
    expect(state.multiAssetsResultByKey[key]?.tokenIds).toEqual([
      buildTokenEntityId(eth),
    ]);
    expect(state.multiAssetsAvailabilityByKey[key]).toBe('ready');
  });

  it('marks an explicit empty token snapshot as a ready empty projection', () => {
    replaceAddressTokens([]);
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[key],
    ).not.toBe('ready');
    expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();

    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [] },
      sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[key],
    ).toBe('ready');
    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeKey: key,
        rows: [],
        scene: 'multi-address',
      }),
    );
  });

  it('restores a persisted projection through exact resource lookup only', async () => {
    const restored = createToken('restored', { usd_value: 20 });
    const tokenId = buildTokenEntityId(restored);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [{ type: 'token', id: tokenId }],
      groups: [],
      metadata: {
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [restored] as never,
    );

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });

    await waitFor(
      () =>
        mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls
          .length > 0,
    );
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
          .length === 1,
    );

    expect(
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds,
    ).toHaveBeenCalledWith([tokenId]);
    expect(
      mockedTokenItemEntity.batchMultiAddressTokens,
    ).not.toHaveBeenCalled();
  });

  it('publishes a staged projection before deferred token entities finish restoring', async () => {
    const visibleToken = createToken('visible-token', { usd_value: 20 });
    const deferredToken = createToken('deferred-token', { usd_value: 10 });
    const visibleTokenId = buildTokenEntityId(visibleToken);
    const deferredTokenId = buildTokenEntityId(deferredToken);
    const deferredEntityRestore = deferred<ITokenItem[]>();

    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: visibleTokenId },
        { type: 'token', id: deferredTokenId },
      ],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        additionalCoreUsdValue: 0,
        additionalTokenCount: 1,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: true,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 1,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds
      .mockResolvedValueOnce([visibleToken] as never)
      .mockImplementationOnce(() => deferredEntityRestore.promise as never);

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });

    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[
          key
        ] === 'ready',
    );

    expect(
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls[0],
    ).toEqual([[visibleTokenId]]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([
      { type: 'token', tokenId: visibleTokenId },
      { type: 'token', tokenId: deferredTokenId },
    ]);
    expect(tokenEntityResourceStore.getValue(visibleTokenId)).toEqual(
      visibleToken,
    );
    expect(tokenEntityResourceStore.getValue(deferredTokenId)).toBeUndefined();

    await waitForNextTask();
    await waitFor(
      () =>
        mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls
          .length === 2,
    );
    expect(
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls[1],
    ).toEqual([[deferredTokenId]]);

    deferredEntityRestore.resolve([deferredToken]);
    await waitFor(
      () =>
        tokenEntityResourceStore.getValue(deferredTokenId) === deferredToken,
    );
    await waitForNextTask();
  });

  it('keeps a staged projection usable when legacy preview slots are null', async () => {
    const visibleToken = createToken('visible-token', {
      logo_url: 'https://example.test/visible.png',
      usd_value: 20,
    });
    const visibleTokenId = buildTokenEntityId(visibleToken);

    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [{ type: 'token', id: visibleTokenId }],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        lowValueTokenPreviewLogoUrls: [
          null,
          'https://example.test/preview.png',
        ],
        lpLowValueTokenPreviewLogoUrls: [null],
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [visibleToken] as never,
    );

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[
          key
        ] === 'ready',
    );

    const restored =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key];
    expect(restored?.lowValueTokenPreviewLogoUrls).toEqual([
      'https://example.test/preview.png',
    ]);
    expect(restored?.lpLowValueTokenPreviewLogoUrls).toEqual([]);
  });

  it('uses a fresh Home projection without hydrating the full token map', async () => {
    const visibleToken = createToken('visible-token', { usd_value: 20 });
    const visibleTokenId = buildTokenEntityId(visibleToken);
    mockedTokenItemEntity.isExpired.mockResolvedValue(false);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [{ type: 'token', id: visibleTokenId }],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [visibleToken] as never,
    );
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
      preferredMultiAssetsProjectionKey: key,
    });

    expect(
      mockedTokenItemEntity.batchMultiAddressTokens,
    ).not.toHaveBeenCalled();
    expect(mockedUsedChainList).not.toHaveBeenCalled();
    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS],
    ).toBeUndefined();
    expect(
      tokenListStore.getState().sourceSnapshotReadyByAddress[
        NORMALIZED_ADDRESS
      ],
    ).toBe(true);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([{ type: 'token', tokenId: visibleTokenId }]);
  });

  it.each([
    ['unchanged', [ADDRESS, SECOND_ADDRESS]],
    ['reordered', [SECOND_ADDRESS, ADDRESS]],
  ] as const)(
    'retains a projection-only Home snapshot when the same address scope is %s',
    async (_label, nextAddresses) => {
      const { key, result: restoredResult } =
        await restoreUnindexedHomeProjection();
      const publishedRowCounts: number[] = [];
      const unsubscribe = useTokenAssetsIndexStore.subscribe(state => {
        publishedRowCounts.push(state.multiAssetsResultByKey[key].rows.length);
      });

      try {
        const reusedKey = prepareMultiAddressTokenAssetsProjection({
          addresses: [...nextAddresses],
          tokenDisplayMode: 'byAddress',
        });

        expect(reusedKey).toBe(key);
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key],
        ).toBe(restoredResult);
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[key],
        ).toBe('ready');
        expect(publishedRowCounts).not.toContain(0);
        expect(mockedRestoreAssetProjection).toHaveBeenCalledTimes(1);
        expect(
          mockedTokenItemEntity.batchMultiAddressTokens,
        ).not.toHaveBeenCalled();
      } finally {
        unsubscribe();
      }
    },
  );

  it.each([
    { addresses: [SECOND_ADDRESS], tokenDisplayMode: 'byAddress' as const },
    {
      addresses: [ADDRESS, SECOND_ADDRESS],
      chainServerId: 'matic',
      tokenDisplayMode: 'byAddress' as const,
    },
    {
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAsset' as const,
    },
  ])(
    'does not reuse a restored Home projection for a different scope: %j',
    async input => {
      const { key, result } = await restoreUnindexedHomeProjection();

      const nextKey = prepareMultiAddressTokenAssetsProjection(input);

      expect(nextKey).not.toBe(key);
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[nextKey]
          .rows,
      ).toEqual([]);
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key],
      ).toBe(result);
    },
  );

  it('does not reuse a projection-only Home snapshot after cache invalidation', async () => {
    const { key } = await restoreUnindexedHomeProjection();
    notifySyncAbortHandlers('invalidate-restored-home-projection');

    prepareMultiAddressTokenAssetsProjection({
      addresses: [SECOND_ADDRESS, ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key].rows,
    ).toEqual([]);
  });

  it('replaces a retained Home projection when all address sources become empty', async () => {
    const { key } = await restoreUnindexedHomeProjection();
    prepareMultiAddressTokenAssetsProjection({
      addresses: [SECOND_ADDRESS, ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [],
        [NORMALIZED_SECOND_ADDRESS]: [],
      },
      sourceSnapshotReadyByAddress: {
        [NORMALIZED_ADDRESS]: true,
        [NORMALIZED_SECOND_ADDRESS]: true,
      },
    });
    prepareMultiAddressTokenAssetsProjection({
      addresses: [SECOND_ADDRESS, ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key].rows,
    ).toEqual([]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[key],
    ).toBe('ready');
    expect(useTokenIndexStore.getState().addressTokenIds).toEqual({
      [NORMALIZED_ADDRESS]: [],
      [NORMALIZED_SECOND_ADDRESS]: [],
    });
  });

  it('does not freeze a refreshed address while another Home address is unindexed', async () => {
    const { key } = await restoreUnindexedHomeProjection();
    prepareMultiAddressTokenAssetsProjection({
      addresses: [SECOND_ADDRESS, ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    const updated = createToken('updated-token', { usd_value: 30 });

    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [updated] },
      sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
    });
    prepareMultiAddressTokenAssetsProjection({
      addresses: [SECOND_ADDRESS, ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key].rows,
    ).toEqual([{ type: 'token', tokenId: buildTokenEntityId(updated) }]);
    expect(
      useTokenIndexStore.getState().addressTokenIds[NORMALIZED_SECOND_ADDRESS],
    ).toBeUndefined();
  });

  it.each(['replace', 'empty'] as const)(
    'retains the other restored address when one source publishes an authoritative %s snapshot',
    async change => {
      const first = createToken('cached-first', { usd_value: 20 });
      const second = createToken('cached-second', {
        owner_addr: NORMALIZED_SECOND_ADDRESS,
        usd_value: 10,
      });
      const firstId = buildTokenEntityId(first);
      const secondId = buildTokenEntityId(second);
      const persisted = createPersistedHomeProjection(firstId);
      mockedRestoreAssetProjection.mockResolvedValueOnce({
        ...persisted,
        rows: [
          { type: 'token', id: firstId },
          { type: 'token', id: secondId },
        ],
        metadata: {
          ...persisted.metadata,
          defaultVisibleTokenCount: 2,
          segmentRowCounts: {
            ...persisted.metadata.segmentRowCounts,
            primary: 2,
          },
        },
      } as never);
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
        [first, second] as never,
      );
      const key = prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS, SECOND_ADDRESS],
        tokenDisplayMode: 'byAddress',
      });
      await waitFor(
        () =>
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
            .length === 2,
      );
      await waitForNextTask();
      const updated = createToken('new-first', { usd_value: 30 });
      const observed: string[][] = [];
      const unsubscribe = useTokenAssetsIndexStore.subscribe(state => {
        observed.push(state.multiAssetsResultByKey[key].tokenIds);
      });
      try {
        tokenListStore.setState({
          tokenListMap: {
            [NORMALIZED_ADDRESS]: change === 'empty' ? [] : [updated],
          },
          sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
        });
        const expected =
          change === 'empty'
            ? [secondId]
            : [buildTokenEntityId(updated), secondId];
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
            .tokenIds,
        ).toEqual(expected);
        expect(observed.every(ids => ids.includes(secondId))).toBe(true);
        expect(tokenEntityResourceStore.getValue(firstId)).toBeUndefined();
        expect(
          useTokenIndexStore.getState().addressTokenIds[
            NORMALIZED_SECOND_ADDRESS
          ],
        ).toBeUndefined();
        expect(
          tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
        ).toBeUndefined();
        const otherScope = prepareMultiAddressTokenAssetsProjection({
          addresses: [SECOND_ADDRESS],
          tokenDisplayMode: 'byAddress',
        });
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[otherScope]
            .rows,
        ).toEqual([]);
        // Removing A must not restore its former scene-only membership.
        tokenListStore.setState({ tokenListMap: {} });
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
            .tokenIds,
        ).toEqual([secondId]);
        notifySyncAbortHandlers('invalidate-partially-refreshed-scene');
        tokenListStore.setState({
          tokenListMap: { [NORMALIZED_ADDRESS]: [updated] },
        });
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
            .tokenIds,
        ).toEqual([buildTokenEntityId(updated)]);
        // The fallback is a scene-only display value, not another address's
        // source snapshot. Once B explicitly clears, neither cached row returns.
        tokenListStore.setState({
          tokenListMap: {
            [NORMALIZED_ADDRESS]: [],
            [NORMALIZED_SECOND_ADDRESS]: [],
          },
          sourceSnapshotReadyByAddress: {
            [NORMALIZED_ADDRESS]: true,
            [NORMALIZED_SECOND_ADDRESS]: true,
          },
        });
        expect(
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key].rows,
        ).toEqual([]);
      } finally {
        unsubscribe();
      }
    },
  );

  it('updates the partial source while Home is inactive and catches up its display once', async () => {
    const { key, result: restored } = await restoreUnindexedHomeProjection();
    const scope = createStoreActivityScope({ active: true, label: 'home' });
    let renderCount = 0;
    const { result, unmount } = renderHook(
      () => {
        renderCount += 1;
        return useActivityStore(
          useTokenAssetsIndexStore,
          state => state.multiAssetsResultByKey[key].segments.primary.rows,
        );
      },
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          React.createElement(StoreActivityProvider, { scope, children }),
      },
    );
    try {
      act(() => scope.setActive(false));
      const inactiveRenderCount = renderCount;
      const newToken = createToken('new-second', {
        owner_addr: NORMALIZED_SECOND_ADDRESS,
        usd_value: 10,
      });
      act(() => {
        tokenListStore.setState({
          tokenListMap: { [NORMALIZED_SECOND_ADDRESS]: [newToken] },
          sourceSnapshotReadyByAddress: { [NORMALIZED_SECOND_ADDRESS]: true },
        });
      });
      const latest =
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key];
      expect(latest.tokenIds).toEqual([
        ...restored.tokenIds,
        buildTokenEntityId(newToken),
      ]);
      expect(result.current).toBe(restored.segments.primary.rows);
      expect(renderCount).toBe(inactiveRenderCount);
      act(() => scope.setActive(true));
      expect(result.current).toBe(latest.segments.primary.rows);
      expect(renderCount).toBe(inactiveRenderCount + 1);
      expect(
        tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS],
      ).toBeUndefined();
    } finally {
      unmount();
    }
  });

  it.each(['byAsset', 'bySymbol'] as const)(
    'keeps all cached group members during a partial %s source update',
    async tokenDisplayMode => {
      const first = createToken('eth', { usd_value: 20, amount: 2 });
      const second = createToken('eth', {
        owner_addr: NORMALIZED_SECOND_ADDRESS,
        usd_value: 10,
        amount: 1,
      });
      const firstId = buildTokenEntityId(first);
      const secondId = buildTokenEntityId(second);
      const key = getMultiAssetsCacheKey(
        [ADDRESS, SECOND_ADDRESS],
        undefined,
        undefined,
        tokenDisplayMode,
      );
      const groupKey = tokenDisplayMode === 'byAsset' ? 'eth::eth' : 'eth';
      const groupId = `${key}::primary::${groupKey}`;
      mockedRestoreAssetProjection.mockResolvedValueOnce({
        ...createPersistedHomeProjection(firstId),
        rows: [{ type: 'token-group', id: groupId }],
        groups: [{ id: groupId, memberIds: [firstId, secondId] }],
      } as never);
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
        [first, second] as never,
      );
      prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS, SECOND_ADDRESS],
        tokenDisplayMode,
      });
      await waitFor(
        () =>
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
            .length === 1,
      );
      await waitForNextTask();
      const updated = { ...first, amount: 4, usd_value: 40 };
      tokenListStore.setState({
        tokenListMap: { [NORMALIZED_ADDRESS]: [updated] },
        sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
      });
      const row =
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key].rows[0];
      expect(row.type).toBe('group');
      expect(
        tokenGroupResourceStore.getValue((row as { groupId: never }).groupId),
      ).toMatchObject({
        memberTokenIds: [firstId, secondId],
        summary: { amount: 5, usd_value: 50 },
      });
      tokenListStore.setState({ tokenListMap: { [NORMALIZED_ADDRESS]: [] } });
      const clearedRow =
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key].rows[0];
      expect(
        tokenGroupResourceStore.getValue(
          (clearedRow as { groupId: never }).groupId,
        ),
      ).toMatchObject({
        memberTokenIds: [secondId],
        summary: { amount: 1, usd_value: 10 },
      });
    },
  );

  it.each(['success', 'missing', 'reject', 'cancel'] as const)(
    'releases a staged %s reader without blocking live sources or resurrecting a refreshed owner',
    async outcome => {
      const first = createToken('first', { usd_value: 20 });
      const second = createToken('second', {
        owner_addr: NORMALIZED_SECOND_ADDRESS,
        usd_value: 10,
      });
      const later = createToken('second-later', {
        owner_addr: NORMALIZED_SECOND_ADDRESS,
        is_core: null,
        usd_value: 1,
      });
      const stale = createToken('first-later', { is_core: null, usd_value: 1 });
      const ids = [first, second, later, stale].map(buildTokenEntityId);
      const deferredEntities = deferred<ITokenItem[]>();
      const persisted = createPersistedHomeProjection(ids[0]);
      mockedRestoreAssetProjection.mockResolvedValueOnce({
        ...persisted,
        rows: ids.map(id => ({ type: 'token', id })),
        metadata: {
          ...persisted.metadata,
          entityRestoreMode: 'staged-v1',
          groupPrimaryTokenIds: {},
          lowValueTokenPreviewLogoUrls: [],
          lpLowValueTokenPreviewLogoUrls: [],
          defaultVisibleTokenCount: 2,
          additionalTokenCount: 2,
          hasAdditionalTokens: true,
          segmentRowCounts: {
            ...persisted.metadata.segmentRowCounts,
            primary: 2,
            additionalDefault: 2,
          },
        },
      } as never);
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds
        .mockResolvedValueOnce([first, second] as never)
        .mockImplementationOnce(() => deferredEntities.promise as never);
      const key = prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS, SECOND_ADDRESS],
        tokenDisplayMode: 'byAddress',
      });
      await waitFor(
        () =>
          useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
            .length === 4,
      );
      await waitForNextTask();
      await waitFor(
        () =>
          mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls
            .length === 2,
      );
      tokenListStore.setState({
        tokenListMap: { [NORMALIZED_ADDRESS]: [] },
        sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
      });
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
          .tokenIds,
      ).toContain(ids[1]);
      const updated = createToken('new-first', { usd_value: 30 });
      if (outcome === 'cancel') {
        notifySyncAbortHandlers('cancel-partial-address-restore');
        tokenListStore.setState({
          tokenListMap: { [NORMALIZED_ADDRESS]: [updated] },
        });
      }
      if (outcome === 'reject') {
        deferredEntities.reject(new Error('cached entity query failed'));
      } else {
        deferredEntities.resolve(outcome === 'missing' ? [] : [later, stale]);
      }
      if (outcome === 'success') {
        await waitFor(
          () => tokenEntityResourceStore.getValue(ids[2]) === later,
        );
      }
      await waitForNextTask();
      await waitForNextTask();
      expect(tokenEntityResourceStore.getValue(ids[0])).toBeUndefined();
      expect(tokenEntityResourceStore.getValue(ids[3])).toBeUndefined();
      const remainingIds = outcome === 'success' ? [ids[1], ids[2]] : [ids[1]];
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
          .tokenIds,
      ).toEqual(
        outcome === 'cancel' ? [buildTokenEntityId(updated)] : remainingIds,
      );
      if (outcome !== 'success') {
        expect(tokenEntityResourceStore.getValue(ids[2])).toBeUndefined();
      }
      // A reader reaching a terminal state cannot freeze later structural
      // updates, even if a cached B entity was missing or its query failed.
      tokenListStore.setState({
        tokenListMap: { [NORMALIZED_ADDRESS]: [updated] },
      });
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
          .tokenIds,
      ).toEqual([
        buildTokenEntityId(updated),
        ...(outcome === 'cancel' ? [] : remainingIds),
      ]);
      expect(
        tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
      ).toBeUndefined();
      expect(
        useTokenIndexStore.getState().addressTokenIds[
          NORMALIZED_SECOND_ADDRESS
        ],
      ).toBeUndefined();
    },
  );

  it.each(['empty', 'outdated'] as const)(
    'retains a projection-only Home snapshot when a manual refresh receives an %s cache and then fails',
    async _cacheResult => {
      const { key, visibleToken, visibleTokenId, expectedRows } =
        await restoreHomeProjection();
      mockedUsedChainList.mockRejectedValueOnce(createHttpError(429) as never);

      await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
      ).toEqual(expectedRows);
      expect(tokenEntityResourceStore.getValue(visibleTokenId)).toEqual(
        visibleToken,
      );
      expect(tokenListStore.getState().isLoading).toBe(false);
      expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();
    },
  );

  it.each(['chain-discovery', 'all-chains'] as const)(
    'retains an expired Home projection after an empty cache and %s failure',
    async failure => {
      if (failure === 'chain-discovery') {
        mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));
      } else {
        mockedRequestOpenApiWithChainId.mockRejectedValueOnce(
          createHttpError(429),
        );
      }

      await restoreHomeProjection(true);

      expect(
        mockedTokenItemEntity.batchMultiAddressTokens,
      ).not.toHaveBeenCalled();
      expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();
      expect(tokenListStore.getState().isLoading).toBe(false);
    },
  );

  it.each([
    { tokenDisplayMode: 'byAddress' as const },
    { chainServerId: 'eth', tokenDisplayMode: 'byAsset' as const },
    { isLpTokenEnabled: true, tokenDisplayMode: 'bySymbol' as const },
  ])(
    'retains an expired $tokenDisplayMode projection through a later failed manual refresh without a projection key',
    async projectionOptions => {
      mockedUsedChainList
        .mockRejectedValueOnce(createHttpError(429))
        .mockRejectedValueOnce(createHttpError(429));
      const { key, expectedRows } = await restoreHomeProjection(
        true,
        projectionOptions,
      );

      await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
      ).toEqual(expectedRows);
      expect(
        tokenListStore.getState().sourceSnapshotReadyByAddress[
          NORMALIZED_ADDRESS
        ],
      ).toBeUndefined();
      expect(
        mockedTokenItemEntity.batchMultiAddressTokens,
      ).not.toHaveBeenCalled();
    },
  );

  it('retains failed-chain data when an expired projection is manually refreshed without its key', async () => {
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));
    const { visibleToken } = await restoreHomeProjection(true);
    const freshArbitrumToken = createToken('fresh-arbitrum', {
      chain: 'arb',
      usd_value: 30,
    });
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      visibleToken,
    ] as never);
    mockedUsedChainList.mockResolvedValueOnce([
      { id: 'eth' },
      { id: 'arb' },
    ] as never);
    mockedRequestOpenApiWithChainId
      .mockRejectedValueOnce(createHttpError(429))
      .mockResolvedValueOnce([freshArbitrumToken]);

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      visibleToken,
      freshArbitrumToken,
    ]);
    expect(mockedTokenItemEntity.batchMultiAddressTokens).toHaveBeenCalledTimes(
      1,
    );
    expect(mockedTokenItemEntity.batchMultiAddressTokens).toHaveBeenCalledWith([
      NORMALIZED_ADDRESS,
    ]);
    expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();
  });

  it('allows an authoritative empty result to replace an expired projection after a failed refresh', async () => {
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));
    const { key } = await restoreHomeProjection(true);
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([]);

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([]);
    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual(
      [],
    );
    expect(mockedSyncRemoteTokensForAddresses).toHaveBeenCalledWith({
      [NORMALIZED_ADDRESS]: [],
    });
  });

  it('does not let another address inherit an expired projection cache guard', async () => {
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));
    const { key, expectedRows } = await restoreHomeProjection(true);
    const secondToken = createToken('second-cached', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    mockedQueryTokensCache.mockResolvedValueOnce([secondToken]);
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));

    await tokenListStore.getState().batchGetTokenList([SECOND_ADDRESS], true);

    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
    ).toEqual([secondToken]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual(expectedRows);
  });

  it('does not retain a pre-reset projection when a new cache snapshot arrives', async () => {
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));
    const { key, visibleTokenId } = await restoreHomeProjection(true);
    notifySyncAbortHandlers('clear-token-projection-cache');
    const replacement = createToken('after-reset', { usd_value: 30 });
    mockedQueryTokensCache.mockResolvedValueOnce([replacement]);
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      replacement,
    ]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([{ type: 'token', tokenId: buildTokenEntityId(replacement) }]);
    expect(tokenEntityResourceStore.getValue(visibleTokenId)).toBeUndefined();
  });

  it('does not publish a persisted projection that resolves after a cache reset', async () => {
    const staleToken = createToken('before-reset', { usd_value: 20 });
    const staleTokenId = buildTokenEntityId(staleToken);
    const pendingProjection =
      deferred<ReturnType<typeof createPersistedHomeProjection>>();
    mockedRestoreAssetProjection.mockReturnValueOnce(
      pendingProjection.promise as never,
    );
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValue(
      [staleToken] as never,
    );
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    notifySyncAbortHandlers('clear-token-projection-during-restore');
    pendingProjection.resolve(createPersistedHomeProjection(staleTokenId));
    await waitForNextTask();
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValue(
      [],
    );

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([]);
    expect(tokenEntityResourceStore.getValue(staleTokenId)).toBeUndefined();
    expect(
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds,
    ).not.toHaveBeenCalled();
  });

  it('does not retain a projection after its store entries are cleared', async () => {
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));
    await restoreHomeProjection(true);
    useTokenAssetsIndexStore.setState({
      multiAssetsConfigByKey: {},
      multiAssetsResultByKey: {},
      multiAssetsAvailabilityByKey: {},
    });
    const replacement = createToken('after-store-clear', { usd_value: 30 });
    mockedQueryTokensCache.mockResolvedValueOnce([replacement]);
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      replacement,
    ]);
  });

  it('does not publish restored entities that resolve after a cache reset', async () => {
    const staleToken = createToken('before-entity-reset', { usd_value: 20 });
    const staleTokenId = buildTokenEntityId(staleToken);
    const pendingEntities = deferred<ITokenItem[]>();
    mockedRestoreAssetProjection.mockResolvedValueOnce(
      createPersistedHomeProjection(staleTokenId) as never,
    );
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockReturnValueOnce(
      pendingEntities.promise as never,
    );
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    await waitFor(
      () =>
        mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls
          .length === 1,
    );
    notifySyncAbortHandlers('clear-token-projection-during-entity-restore');
    pendingEntities.resolve([staleToken]);
    await waitForNextTask();

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([]);
    expect(tokenEntityResourceStore.getValue(staleTokenId)).toBeUndefined();
  });

  it('does not reuse a pre-reset restore request for a new projection read', async () => {
    const staleToken = createToken('before-reset', { usd_value: 20 });
    const replacement = createToken('after-reset', { usd_value: 30 });
    const pendingOld =
      deferred<ReturnType<typeof createPersistedHomeProjection>>();
    const pendingNew =
      deferred<ReturnType<typeof createPersistedHomeProjection>>();
    mockedTokenItemEntity.isExpired.mockResolvedValue(false);
    mockedRestoreAssetProjection
      .mockReturnValueOnce(pendingOld.promise as never)
      .mockReturnValueOnce(pendingNew.promise as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [replacement] as never,
    );
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    notifySyncAbortHandlers('replace-token-projection-restore');
    const refresh = tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS], false, {
        preferredMultiAssetsProjectionKey: key,
      });
    await waitForNextTask();
    const restoreCallsBeforeOldCompletes =
      mockedRestoreAssetProjection.mock.calls.length;
    pendingOld.resolve(
      createPersistedHomeProjection(buildTokenEntityId(staleToken)),
    );
    // Let the old request's finally run while its replacement is still pending.
    await waitForNextTask();
    pendingNew.resolve(
      createPersistedHomeProjection(buildTokenEntityId(replacement)),
    );
    await refresh;

    expect(restoreCallsBeforeOldCompletes).toBe(2);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([{ type: 'token', tokenId: buildTokenEntityId(replacement) }]);
    expect(
      tokenEntityResourceStore.getValue(buildTokenEntityId(staleToken)),
    ).toBeUndefined();
  });

  it('retains a restored single-address scope projection during a failed batch refresh', async () => {
    const visibleToken = createToken('single-restored', { usd_value: 20 });
    const visibleTokenId = buildTokenEntityId(visibleToken);
    mockedRestoreAssetProjection.mockResolvedValueOnce(
      createPersistedHomeProjection(visibleTokenId) as never,
    );
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [visibleToken] as never,
    );
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
          .length === 1,
    );
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429));

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual([{ type: 'token', tokenId: visibleTokenId }]);
  });

  it.each(['empty', 'updated'] as const)(
    'replaces a projection-only Home snapshot with an authoritative %s response',
    async remoteResult => {
      const { key, expectedRows } = await restoreHomeProjection();
      const remoteTokens =
        remoteResult === 'empty'
          ? []
          : [createToken('updated-token', { usd_value: 30 })];
      const chainDiscovery = deferred<Array<{ id: string }>>();
      mockedUsedChainList.mockReturnValueOnce(chainDiscovery.promise as never);
      mockedRequestOpenApiWithChainId.mockResolvedValueOnce(remoteTokens);
      const refresh = tokenListStore
        .getState()
        .batchGetTokenList([ADDRESS], true);
      await waitFor(() => mockedUsedChainList.mock.calls.length === 1);
      const rowsBeforeAuthoritativeResponse =
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows;
      chainDiscovery.resolve([{ id: 'eth' }]);
      await refresh;

      expect(rowsBeforeAuthoritativeResponse).toEqual(expectedRows);
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
      ).toEqual(
        remoteTokens.map(token => ({
          type: 'token',
          tokenId: buildTokenEntityId(token),
        })),
      );
      expect(
        tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS],
      ).toEqual(remoteTokens);
      expect(mockedSyncRemoteTokensForAddresses).toHaveBeenCalledWith({
        [NORMALIZED_ADDRESS]: remoteTokens,
      });
    },
  );

  it('accepts a cached snapshot for a new address without replacing another address projection', async () => {
    const { key, expectedRows } = await restoreHomeProjection();
    const secondToken = createToken('second-cached', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    mockedQueryTokensCache.mockResolvedValueOnce([secondToken]);
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429) as never);

    await tokenListStore.getState().batchGetTokenList([SECOND_ADDRESS], true);

    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
    ).toEqual([secondToken]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual(expectedRows);
  });

  it('ignores an old-scope cached response after Home switches addresses', async () => {
    const { key, expectedRows } = await restoreHomeProjection();
    const THIRD_ADDRESS = '0x3333333333333333333333333333333333333333';
    const oldCache = deferred<ITokenItem[]>();
    const secondToken = createToken('second-cached', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    mockedQueryTokensCache
      .mockReturnValueOnce(oldCache.promise)
      .mockResolvedValueOnce([secondToken]);
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429) as never);
    const oldRefresh = tokenListStore
      .getState()
      .batchGetTokenList([THIRD_ADDRESS], true);
    await waitFor(() => mockedQueryTokensCache.mock.calls.length === 1);
    await tokenListStore.getState().batchGetTokenList([SECOND_ADDRESS], true);
    oldCache.resolve([
      createToken('third-late', { owner_addr: THIRD_ADDRESS, usd_value: 99 }),
    ]);
    await oldRefresh;

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual(expectedRows);
    expect(
      tokenListStore.getState().tokenListMap[THIRD_ADDRESS],
    ).toBeUndefined();
    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
    ).toEqual([secondToken]);
    expect(tokenListStore.getState().isLoading).toBe(false);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);
    expect(mockedUsedChainList).toHaveBeenCalledWith(NORMALIZED_SECOND_ADDRESS);
  });

  it('falls back to full local hydration when the Home projection is missing', async () => {
    const cached = createToken('cached', { usd_value: 20 });
    mockedTokenItemEntity.isExpired.mockResolvedValue(false);
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      cached,
    ] as never);
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
      preferredMultiAssetsProjectionKey: key,
    });

    expect(mockedTokenItemEntity.batchMultiAddressTokens).toHaveBeenCalledWith([
      NORMALIZED_ADDRESS,
    ]);
    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      cached,
    ]);
    expect(mockedUsedChainList).not.toHaveBeenCalled();
  });

  it('checks multi-address expiration in one TokenItemEntity.getExpirationByAddresses call', async () => {
    mockedTokenItemEntity.isExpired.mockResolvedValue(false);

    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], false);

    expect(
      mockedTokenItemEntity.getExpirationByAddresses,
    ).toHaveBeenCalledTimes(1);
    expect(mockedTokenItemEntity.getExpirationByAddresses).toHaveBeenCalledWith(
      [NORMALIZED_ADDRESS, NORMALIZED_SECOND_ADDRESS],
    );
  });

  it('fetches all addresses remotely on forced batchGetTokenList even if some are fresh', async () => {
    const tokenA = createToken('token-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
    });
    const tokenB = createToken('token-b', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 20,
    });
    mockedQueryTokensCache.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId
      .mockResolvedValueOnce([tokenA])
      .mockResolvedValueOnce([tokenB]);

    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], true);

    expect(
      mockedTokenItemEntity.getExpirationByAddresses,
    ).not.toHaveBeenCalled();
    expect(mockedUsedChainList.mock.calls).toEqual([
      [NORMALIZED_ADDRESS],
      [NORMALIZED_SECOND_ADDRESS],
    ]);
  });

  it('restores every member of an eager staged token group', async () => {
    const first = createToken('shared', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 2,
      usd_value: 20,
    });
    const second = createToken('shared', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      amount: 3,
      usd_value: 30,
    });
    const firstId = buildTokenEntityId(first);
    const secondId = buildTokenEntityId(second);
    const key = getMultiAssetsCacheKey(
      [ADDRESS, SECOND_ADDRESS],
      undefined,
      false,
      'byAsset',
    );
    const groupId = `${key}::eth::shared`;

    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [{ type: 'token-group', id: groupId }],
      groups: [{ id: groupId, memberIds: [firstId, secondId] }],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: { [groupId]: secondId },
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [first, second] as never,
    );

    prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAsset',
    });

    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[
          key
        ] === 'ready',
    );

    expect(
      mockedTokenItemEntity.batchMultiAddressTokensByResourceIds,
    ).toHaveBeenCalledWith([firstId, secondId]);
    expect(tokenGroupResourceStore.getValue(groupId as never)).toMatchObject({
      primaryTokenId: secondId,
      memberTokenIds: [firstId, secondId],
      summary: {
        amount: 5,
        usd_value: 50,
      },
    });
  });

  it('does not publish deferred staged entities after the source snapshot changes', async () => {
    const visibleToken = createToken('visible-before-refresh', {
      usd_value: 20,
    });
    const staleDeferredToken = createToken('stale-deferred-token', {
      usd_value: 10,
    });
    const visibleTokenId = buildTokenEntityId(visibleToken);
    const staleDeferredTokenId = buildTokenEntityId(staleDeferredToken);
    const deferredEntityRestore = deferred<ITokenItem[]>();

    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: visibleTokenId },
        { type: 'token', id: staleDeferredTokenId },
      ],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        additionalCoreUsdValue: 0,
        additionalTokenCount: 1,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: true,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 1,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds
      .mockResolvedValueOnce([visibleToken] as never)
      .mockImplementationOnce(() => deferredEntityRestore.promise as never);

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsAvailabilityByKey[
          key
        ] === 'ready',
    );
    await waitForNextTask();
    await waitFor(
      () =>
        mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mock.calls
          .length === 2,
    );

    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [] },
      sourceSnapshotReadyByAddress: { [NORMALIZED_ADDRESS]: true },
    });
    deferredEntityRestore.resolve([staleDeferredToken]);
    await waitForNextTask();

    expect(
      tokenEntityResourceStore.getValue(staleDeferredTokenId),
    ).toBeUndefined();
  });

  it('keeps a registered projection current when address token ids change', () => {
    const first = createToken('first', { usd_value: 20 });
    replaceAddressTokens([first]);
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });

    const second = createToken('second', { usd_value: 10 });
    replaceAddressTokens([first, second]);

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.tokenIds,
    ).toEqual([buildTokenEntityId(first), buildTokenEntityId(second)]);

    replaceAddressTokens([second]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.tokenIds,
    ).toEqual([buildTokenEntityId(second)]);
  });

  it('keeps chain-specific projections isolated', () => {
    const eth = createToken('eth-token', { chain: 'eth', usd_value: 20 });
    const arb = createToken('arb-token', { chain: 'arb', usd_value: 10 });
    replaceAddressTokens([eth, arb]);

    const ethKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      chainServerId: 'eth',
    });
    const arbKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      chainServerId: 'arb',
    });
    const state = useTokenAssetsIndexStore.getState();

    expect(state.multiAssetsResultByKey[ethKey]?.tokenIds).toEqual([
      buildTokenEntityId(eth),
    ]);
    expect(state.multiAssetsResultByKey[arbKey]?.tokenIds).toEqual([
      buildTokenEntityId(arb),
    ]);
  });

  it('maintains an independent LP-token projection', () => {
    const core = createToken('core', { usd_value: 20 });
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'protocol',
      usd_value: 10,
    });
    replaceAddressTokens([core, lp]);

    const defaultKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    const lpKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      isLpTokenEnabled: true,
    });
    const state = useTokenAssetsIndexStore.getState();

    expect(state.multiAssetsResultByKey[defaultKey]?.tokenIds).toEqual([
      buildTokenEntityId(core),
    ]);
    expect(state.multiAssetsResultByKey[defaultKey]?.hasLpTokens).toBe(true);
    expect(state.multiAssetsResultByKey[lpKey]?.tokenIds).toEqual([
      buildTokenEntityId(core),
      buildTokenEntityId(lp),
    ]);
    expect(state.multiAssetsResultByKey[lpKey]?.defaultVisibleTokenCount).toBe(
      1,
    );
  });

  it('prepares a multi-address LP projection before consumers switch keys', () => {
    const core = createToken('core', { usd_value: 20 });
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'protocol',
      usd_value: 10,
    });
    replaceAddressTokens([core, lp]);

    const lpKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      isLpTokenEnabled: true,
      tokenDisplayMode: 'byAddress',
    });
    const result =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[lpKey];

    expect(lpKey).toBe(
      getMultiAssetsCacheKey([ADDRESS], undefined, true, 'byAddress'),
    );
    expect(result?.tokenIds).toEqual([
      buildTokenEntityId(core),
      buildTokenEntityId(lp),
    ]);
    expect(result?.defaultVisibleTokenCount).toBe(1);
    expect(result?.additionalTokenCount).toBe(1);
  });

  it('reuses a current display-mode projection without rebuilding its rows', () => {
    const first = createToken('shared', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const second = createToken('shared', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    tokenEntityResourceStore.upsertTokens([first, second], 'remote', {
      pruneMissing: true,
    });
    useTokenIndexStore
      .getState()
      .syncAddressTokens(NORMALIZED_ADDRESS, [first]);
    useTokenIndexStore
      .getState()
      .syncAddressTokens(NORMALIZED_SECOND_ADDRESS, [second]);

    const addresses = [ADDRESS, SECOND_ADDRESS];
    const byAssetKey = prepareMultiAddressTokenAssetsProjection({
      addresses,
      tokenDisplayMode: 'byAsset',
    });
    const initialResult =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[byAssetKey];
    prepareMultiAddressTokenAssetsProjection({
      addresses,
      tokenDisplayMode: 'byAddress',
    });

    const getValueSpy = jest.spyOn(tokenEntityResourceStore, 'getValue');
    mockedScheduleAssetProjectionPersistence.mockClear();
    try {
      const reusedKey = prepareMultiAddressTokenAssetsProjection({
        addresses: [ADDRESS.toUpperCase(), SECOND_ADDRESS.toUpperCase()],
        tokenDisplayMode: 'byAsset',
      });

      expect(reusedKey).toBe(byAssetKey);
      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[reusedKey],
      ).toBe(initialResult);
      expect(getValueSpy).not.toHaveBeenCalled();
      expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();
    } finally {
      getValueSpy.mockRestore();
    }
  });

  it('refreshes cached display modes before they can be reused', () => {
    const first = createToken('shared', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const second = createToken('shared', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    tokenEntityResourceStore.upsertTokens([first, second], 'remote', {
      pruneMissing: true,
    });
    useTokenIndexStore
      .getState()
      .syncAddressTokens(NORMALIZED_ADDRESS, [first]);
    useTokenIndexStore
      .getState()
      .syncAddressTokens(NORMALIZED_SECOND_ADDRESS, [second]);

    const addresses = [ADDRESS, SECOND_ADDRESS];
    const byAssetKey = prepareMultiAddressTokenAssetsProjection({
      addresses,
      tokenDisplayMode: 'byAsset',
    });
    const initialResult =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[byAssetKey];
    prepareMultiAddressTokenAssetsProjection({
      addresses,
      tokenDisplayMode: 'byAddress',
    });

    tokenEntityResourceStore.upsertTokens(
      [
        createToken('shared', {
          owner_addr: NORMALIZED_ADDRESS,
          usd_value: 40,
        }),
      ],
      'remote',
    );

    const refreshedResult =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[byAssetKey];
    expect(refreshedResult).not.toBe(initialResult);
    const refreshedRow = refreshedResult?.rows[0];
    expect(refreshedRow?.type).toBe('group');
    if (refreshedRow?.type !== 'group') {
      throw new Error('expected an aggregated token row');
    }
    expect(
      tokenGroupResourceStore.getValue(refreshedRow.groupId)?.summary.usd_value,
    ).toBe(70);

    const getValueSpy = jest.spyOn(tokenEntityResourceStore, 'getValue');
    try {
      prepareMultiAddressTokenAssetsProjection({
        addresses: [...addresses],
        tokenDisplayMode: 'byAsset',
      });

      expect(
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[byAssetKey],
      ).toBe(refreshedResult);
      expect(getValueSpy).not.toHaveBeenCalled();
    } finally {
      getValueSpy.mockRestore();
    }
  });

  it('builds default and LP segments in one projection', () => {
    const core = createToken('core', { usd_value: 20 });
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'protocol',
      usd_value: 10,
    });
    tokenEntityResourceStore.upsertTokens([core, lp], 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      [core, lp].map(buildTokenEntityId),
      undefined,
      false,
      'byAddress',
    );

    expect(result.segments.primary.tokenIds).toEqual([
      buildTokenEntityId(core),
    ]);
    expect(result.segments.additionalDefault.tokenIds).toEqual([]);
    expect(result.segments.additionalLp.tokenIds).toEqual([
      buildTokenEntityId(lp),
    ]);
  });

  it('persists every segment with explicit restore boundaries', () => {
    const core = createToken('core', { usd_value: 20 });
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'protocol',
      usd_value: 10,
    });
    replaceAddressTokens([core, lp]);

    prepareMultiAddressTokenAssetsProjection({ addresses: [ADDRESS] });

    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenLastCalledWith(
      expect.objectContaining({
        ruleVersion: 4,
        rows: [
          { type: 'token', id: buildTokenEntityId(core) },
          { type: 'token', id: buildTokenEntityId(lp) },
        ],
        metadata: expect.objectContaining({
          entityRestoreMode: 'staged-v1',
          groupPrimaryTokenIds: {},
          lowValueTokenPreviewLogoUrls: [],
          lpLowValueTokenPreviewLogoUrls: [],
          selectedSegmentMode: 'default',
          segmentRowCounts: {
            primary: 1,
            additionalDefault: 0,
            additionalLp: 1,
            lowValueDefault: 0,
            lowValueLp: 0,
          },
        }),
      }),
    );
  });

  it('keeps unaffected segment references stable when an LP row is added', () => {
    const core = createToken('core', { usd_value: 20 });
    tokenEntityResourceStore.upsertTokens([core], 'remote', {
      pruneMissing: true,
    });
    const previous = buildMultiAssetsIndexFromTokenIds(
      [buildTokenEntityId(core)],
      undefined,
      false,
      'byAddress',
    );
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'protocol',
      usd_value: 10,
    });
    tokenEntityResourceStore.upsertTokens([lp], 'remote');

    const next = buildMultiAssetsIndexFromTokenIds(
      [core, lp].map(buildTokenEntityId),
      undefined,
      false,
      'byAddress',
      undefined,
      previous,
    );

    expect(next.segments.primary).toBe(previous.segments.primary);
    expect(next.segments.additionalDefault).toBe(
      previous.segments.additionalDefault,
    );
    expect(next.segments.lowValueDefault).toBe(
      previous.segments.lowValueDefault,
    );
    expect(next.segments.lowValueLp).toBe(previous.segments.lowValueLp);
    expect(next.segments.additionalLp).not.toBe(previous.segments.additionalLp);
    expect(next.segments.additionalLp.tokenIds).toEqual([
      buildTokenEntityId(lp),
    ]);
  });

  it('keeps segment references stable when entity values change in place', () => {
    const token = createToken('token', { usd_value: 20 });
    tokenEntityResourceStore.upsertTokens([token], 'remote', {
      pruneMissing: true,
    });
    const tokenId = buildTokenEntityId(token);
    const previous = buildMultiAssetsIndexFromTokenIds(
      [tokenId],
      undefined,
      false,
      'byAddress',
    );

    tokenEntityResourceStore.upsertTokens(
      [createToken('token', { price: 2, usd_value: 20 })],
      'remote',
    );
    const next = buildMultiAssetsIndexFromTokenIds(
      [tokenId],
      undefined,
      false,
      'byAddress',
      undefined,
      previous,
    );

    expect(next.segments).toBe(previous.segments);
    expect(next.segments.primary).toBe(previous.segments.primary);
    expect(next.segments.primary.rows).toBe(previous.segments.primary.rows);
    expect(next.segments.primary.tokenIds).toBe(
      previous.segments.primary.tokenIds,
    );
    expect(tokenEntityResourceStore.getValue(tokenId)?.price).toBe(2);
  });

  it('refreshes a registered projection when token entity data changes', () => {
    const token = createToken('token', { usd_value: 20 });
    replaceAddressTokens([token]);
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    const tokenId = buildTokenEntityId(token);
    const previousVersion = tokenEntityResourceStore.getMeta(tokenId)?.version;

    tokenEntityResourceStore.upsertTokens(
      [createToken('token', { is_core: null, usd_value: 0 })],
      'remote',
    );

    expect(tokenEntityResourceStore.getValue(tokenId)?.usd_value).toBe(0);
    expect(tokenEntityResourceStore.getMeta(tokenId)?.version).toBe(
      (previousVersion || 0) + 1,
    );
    const config =
      useTokenAssetsIndexStore.getState().multiAssetsConfigByKey[key];
    expect(config?.tokenIds).toContain(tokenId);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.tokenIds,
    ).toEqual([tokenId]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key],
    ).toMatchObject({
      defaultVisibleTokenCount: 0,
      additionalTokenCount: 0,
      lowValueTokenCount: 1,
      hasAdditionalTokens: true,
    });
  });

  it('separates eligible low-value tokens and excludes explicit risk tokens', () => {
    const lowValueNonCore = createToken('low-value-non-core', {
      is_core: null,
      usd_value: 0,
    });
    const unverified = createToken('unverified', {
      is_verified: false,
      usd_value: 100,
    });
    const suspicious = createToken('suspicious', {
      is_suspicious: true,
      usd_value: 100,
    });
    replaceAddressTokens([lowValueNonCore, unverified, suspicious]);

    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.tokenIds,
    ).toEqual([buildTokenEntityId(lowValueNonCore)]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key],
    ).toMatchObject({
      defaultVisibleTokenCount: 0,
      additionalTokenCount: 0,
      lowValueTokenCount: 1,
      hasAdditionalTokens: true,
    });
  });

  it('shares entities while keeping distinct address-scope ordering independent', () => {
    const firstAddressToken = createToken('shared-token', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const secondAddressToken = createToken('second-token', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    tokenEntityResourceStore.upsertTokens(
      [firstAddressToken, secondAddressToken],
      'remote',
      { pruneMissing: true },
    );
    useTokenIndexStore
      .getState()
      .syncAddressTokens(NORMALIZED_ADDRESS, [firstAddressToken]);
    useTokenIndexStore
      .getState()
      .syncAddressTokens(NORMALIZED_SECOND_ADDRESS, [secondAddressToken]);

    const firstTokenId = buildTokenEntityId(firstAddressToken);
    const secondTokenId = buildTokenEntityId(secondAddressToken);
    const singleScopeKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    const multiKey = getMultiAssetsCacheKey(
      [ADDRESS, SECOND_ADDRESS],
      undefined,
      false,
      'byAddress',
    );
    useTokenAssetsIndexStore.getState().syncMultiAssetsResult({
      key: multiKey,
      addresses: [NORMALIZED_ADDRESS, NORMALIZED_SECOND_ADDRESS],
      tokenIds: [firstTokenId, secondTokenId],
      tokenDisplayMode: 'byAddress',
    });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[singleScopeKey]
        ?.tokenIds,
    ).toEqual([firstTokenId]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[multiKey]
        ?.tokenIds,
    ).toEqual([secondTokenId, firstTokenId]);

    tokenEntityResourceStore.upsertTokens(
      [
        createToken('shared-token', {
          owner_addr: NORMALIZED_ADDRESS,
          usd_value: 40,
        }),
      ],
      'remote',
    );

    const state = useTokenAssetsIndexStore.getState();
    expect(state.multiAssetsResultByKey[singleScopeKey]?.tokenIds).toEqual([
      firstTokenId,
    ]);
    expect(state.multiAssetsResultByKey[multiKey]?.tokenIds).toEqual([
      firstTokenId,
      secondTokenId,
    ]);
    expect(tokenEntityResourceStore.getValue(firstTokenId)?.usd_value).toBe(40);
    expect(state.multiAssetsResultByKey[singleScopeKey]?.tokenIds[0]).toBe(
      state.multiAssetsResultByKey[multiKey]?.tokenIds[0],
    );
  });

  it('keeps by-address rows isolated and sorts equal values stably', () => {
    const first = createToken('shared', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
    });
    const second = createToken('shared', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 20,
    });
    const third = createToken('third', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
    });
    tokenEntityResourceStore.upsertTokens([first, second, third], 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      [
        buildTokenEntityId(first),
        buildTokenEntityId(third),
        buildTokenEntityId(second),
      ],
      undefined,
      false,
      'byAddress',
      'multi-by-address',
    );

    expect(result.rows).toEqual([
      { type: 'token', tokenId: buildTokenEntityId(second) },
      { type: 'token', tokenId: buildTokenEntityId(first) },
      { type: 'token', tokenId: buildTokenEntityId(third) },
    ]);
  });

  it('groups the same asset across owners in by-asset mode', () => {
    const first = createToken('shared', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 2,
      usd_value: 20,
    });
    const second = createToken('shared', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      amount: 3,
      usd_value: 30,
    });
    tokenEntityResourceStore.upsertTokens([first, second], 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      [buildTokenEntityId(first), buildTokenEntityId(second)],
      undefined,
      false,
      'byAsset',
      'multi-by-asset',
    );
    const row = result.rows[0];
    expect(row?.type).toBe('group');
    if (row?.type !== 'group') {
      throw new Error('expected an aggregated token row');
    }
    const group = tokenGroupResourceStore.getValue(row.groupId);

    expect(result.rows).toHaveLength(1);
    expect(group?.memberTokenIds).toEqual([
      buildTokenEntityId(first),
      buildTokenEntityId(second),
    ]);
    expect(group?.primaryTokenId).toBe(buildTokenEntityId(second));
    expect(group?.summary.amount).toBe(5);
    expect(group?.summary.usd_value).toBe(50);
  });

  it('groups normalized symbols across chains in by-symbol mode', () => {
    const eth = createToken('eth-usdc', {
      chain: 'eth',
      owner_addr: NORMALIZED_ADDRESS,
      symbol: 'USDC',
      usd_value: 10,
    });
    const arb = createToken('arb-usdc', {
      chain: 'arb',
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      symbol: ' usdc ',
      usd_value: 20,
    });
    tokenEntityResourceStore.upsertTokens([eth, arb], 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      [buildTokenEntityId(eth), buildTokenEntityId(arb)],
      undefined,
      false,
      'bySymbol',
      'multi-by-symbol',
    );
    const row = result.rows[0];
    expect(row?.type).toBe('group');
    if (row?.type !== 'group') {
      throw new Error('expected a symbol group row');
    }

    expect(
      tokenGroupResourceStore.getValue(row.groupId)?.memberTokenIds,
    ).toEqual([buildTokenEntityId(eth), buildTokenEntityId(arb)]);
  });

  it('applies chain filtering and only adds LP rows when the LP switch is enabled', () => {
    const eth = createToken('eth', { chain: 'eth', usd_value: 0 });
    const arb = createToken('arb', { chain: 'arb', usd_value: 50 });
    const lp = createToken('lp', {
      chain: 'eth',
      is_core: null,
      protocol_id: 'curve',
      usd_value: 5,
    });
    tokenEntityResourceStore.upsertTokens([eth, arb, lp], 'remote', {
      pruneMissing: true,
    });
    const ids = [eth, arb, lp].map(buildTokenEntityId);

    expect(
      buildMultiAssetsIndexFromTokenIds(ids, 'eth', false, 'byAddress')
        .tokenIds,
    ).toEqual([buildTokenEntityId(eth)]);
    const lpResult = buildMultiAssetsIndexFromTokenIds(
      ids,
      'eth',
      true,
      'byAddress',
    );
    expect(lpResult.tokenIds).toEqual([
      buildTokenEntityId(eth),
      buildTokenEntityId(lp),
    ]);
    expect(lpResult.defaultVisibleTokenCount).toBe(1);
  });

  it('keeps high-value non-core rows out of the default visible segment', () => {
    const core = createToken('core-usdc', { usd_value: 363 });
    const nonCore = createToken('moon-dex', {
      is_core: null,
      usd_value: 11_856,
    });
    tokenEntityResourceStore.upsertTokens([nonCore, core], 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      [buildTokenEntityId(nonCore), buildTokenEntityId(core)],
      undefined,
      false,
      'byAddress',
    );

    expect(result.tokenIds).toEqual([
      buildTokenEntityId(core),
      buildTokenEntityId(nonCore),
    ]);
    expect(result).toMatchObject({
      defaultVisibleTokenCount: 1,
      additionalTokenCount: 1,
      lowValueTokenCount: 0,
      hasAdditionalTokens: true,
    });
  });

  it('keeps the baseline threshold-based default visible segment', () => {
    const values = [1000, 100, 0.5, 0.4, 0.3, 0.2];
    const tokens = values.map((usdValue, index) =>
      createToken(`token-${index}`, { usd_value: usdValue }),
    );
    tokenEntityResourceStore.upsertTokens(tokens, 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      tokens.map(buildTokenEntityId),
      undefined,
      false,
      'byAddress',
    );

    expect(result.tokenIds).toEqual(tokens.map(buildTokenEntityId));
    expect(result).toMatchObject({
      defaultVisibleTokenCount: 2,
      additionalTokenCount: 4,
      lowValueTokenCount: 0,
      hasAdditionalTokens: true,
    });
  });

  it('limits the default visible segment to 20 rows', () => {
    const tokens = Array.from({ length: 25 }, (_, index) =>
      createToken(`token-${index}`, { usd_value: 25 - index }),
    );
    tokenEntityResourceStore.upsertTokens(tokens, 'remote', {
      pruneMissing: true,
    });

    const result = buildMultiAssetsIndexFromTokenIds(
      tokens.map(buildTokenEntityId),
      undefined,
      false,
      'byAddress',
    );

    expect(result.rows).toHaveLength(25);
    expect(result.defaultVisibleTokenCount).toBe(20);
    expect(result.additionalTokenCount).toBe(5);
    expect(result.hasAdditionalTokens).toBe(true);
  });

  it('keeps hidden core rows out when LP rows are enabled', () => {
    const coreTokens = Array.from({ length: 21 }, (_, index) =>
      createToken(`core-${index}`, { usd_value: 21 - index }),
    );
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'curve',
      usd_value: 100,
    });
    const ordinaryHiddenToken = createToken('ordinary-hidden', {
      is_core: null,
      usd_value: 99,
    });
    tokenEntityResourceStore.upsertTokens(
      [...coreTokens, ordinaryHiddenToken, lp],
      'remote',
      {
        pruneMissing: true,
      },
    );

    const result = buildMultiAssetsIndexFromTokenIds(
      [...coreTokens, ordinaryHiddenToken, lp].map(buildTokenEntityId),
      undefined,
      true,
      'byAddress',
    );

    expect(result.defaultVisibleTokenCount).toBe(20);
    expect(result.tokenIds).toEqual([
      ...coreTokens.slice(0, 20).map(buildTokenEntityId),
      buildTokenEntityId(lp),
    ]);
  });

  it('keeps hidden default-mode rows available to non-UI consumers', () => {
    const coreTokens = Array.from({ length: 21 }, (_, index) =>
      createToken(`core-${index}`, { usd_value: 21 - index }),
    );
    const hiddenNonCore = createToken('hidden-non-core', {
      is_core: null,
      usd_value: 0.5,
    });
    const lp = createToken('lp', {
      is_core: null,
      protocol_id: 'curve',
      usd_value: 0.4,
    });
    const risk = createToken('risk', {
      is_verified: false,
      usd_value: 0.3,
    });
    const tokens = [...coreTokens, hiddenNonCore, lp, risk];
    tokenEntityResourceStore.upsertTokens(tokens, 'remote', {
      pruneMissing: true,
    });

    expect(
      buildSingleAssetsEligibleTokenIdsFromTokenIds(
        tokens.map(buildTokenEntityId),
      ),
    ).toEqual([
      ...coreTokens.map(buildTokenEntityId),
      buildTokenEntityId(hiddenNonCore),
    ]);
  });

  it('does not publish a new group version when aggregate data is unchanged', () => {
    const first = createToken('shared', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const second = createToken('shared', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    const tokenIds = [first, second].map(buildTokenEntityId);
    tokenEntityResourceStore.upsertTokens([first, second], 'remote', {
      pruneMissing: true,
    });

    const firstResult = buildMultiAssetsIndexFromTokenIds(
      tokenIds,
      undefined,
      false,
      'byAsset',
      'stable-group',
    );
    const firstRow = firstResult.rows[0];
    if (firstRow?.type !== 'group') {
      throw new Error('expected an aggregated token row');
    }
    const previousVersion = tokenGroupResourceStore.getMeta(
      firstRow.groupId,
    )?.version;

    const secondResult = buildMultiAssetsIndexFromTokenIds(
      tokenIds,
      undefined,
      false,
      'byAsset',
      'stable-group',
      firstResult,
    );

    expect(secondResult).toBe(firstResult);
    expect(tokenGroupResourceStore.getMeta(firstRow.groupId)?.version).toBe(
      previousVersion,
    );
  });

  it('does not let a late multi-address response overwrite a newer single-address response', async () => {
    const cached = createToken('cached', { usd_value: 1 });
    const stale = createToken('stale', { usd_value: 2 });
    const latest = createToken('latest', { usd_value: 3 });
    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    const pendingStale = deferred<ITokenItem[]>();
    mockedRequestOpenApiWithChainId
      .mockImplementationOnce(() => pendingStale.promise)
      .mockResolvedValueOnce([latest]);

    const staleRequest = tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS], true);
    await waitFor(
      () => mockedRequestOpenApiWithChainId.mock.calls.length === 1,
    );
    await tokenListStore.getState().getTokenList(ADDRESS, true);
    pendingStale.resolve([stale]);
    await staleRequest;

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      latest,
    ]);
    expect(mockedSyncRemoteTokens).toHaveBeenCalledWith(NORMALIZED_ADDRESS, [
      latest,
    ]);
    expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();
  });

  it('shares an in-flight multi-address refresh with a later manual force refresh', async () => {
    const pendingUsedChainList = deferred<Array<{ id: string }>>();
    mockedUsedChainList.mockReturnValueOnce(
      pendingUsedChainList.promise as never,
    );
    mockedRequestOpenApiWithChainId.mockResolvedValue([]);

    const initialRequest = tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS], false);
    await waitFor(() => mockedUsedChainList.mock.calls.length === 1);

    const manualRefresh = tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS], true);

    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);
    pendingUsedChainList.resolve([{ id: 'eth' }]);
    await Promise.all([initialRequest, manualRefresh]);

    expect(mockedQueryTokensCache).not.toHaveBeenCalled();
    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);
  });

  it('keeps failed-chain data while publishing successful LP chain data', async () => {
    const cachedArbitrumToken = createToken('cached-arbitrum', {
      chain: 'arb',
      usd_value: 4,
    });
    const freshLpToken = createToken('fresh-lp', {
      chain: 'eth',
      is_core: false,
      protocol_id: 'curve',
      usd_value: 3,
    });
    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [cachedArbitrumToken],
      },
    });
    mockedUsedChainList.mockResolvedValueOnce([
      { id: 'eth' },
      { id: 'arb' },
    ] as never);
    mockedRequestOpenApiWithChainId
      .mockResolvedValueOnce([freshLpToken])
      .mockRejectedValueOnce(new Error('arb request failed'));

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      cachedArbitrumToken,
      freshLpToken,
    ]);
    expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();

    const projectionKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    const projection =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[projectionKey];
    expect(projection?.segments.additionalLp.tokenIds).toEqual([
      buildTokenEntityId(freshLpToken),
    ]);
    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);
  });

  it('hydrates only the failed-chain fallback during a projection-first refresh', async () => {
    const cachedArbitrumToken = createToken('cached-arbitrum', {
      chain: 'arb',
      usd_value: 4,
    });
    const freshLpToken = createToken('fresh-lp', {
      chain: 'eth',
      is_core: false,
      protocol_id: 'curve',
      usd_value: 3,
    });
    const cachedTokenId = buildTokenEntityId(cachedArbitrumToken);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [{ type: 'token', id: cachedTokenId }],
      groups: [],
      metadata: {
        entityRestoreMode: 'staged-v1',
        groupPrimaryTokenIds: {},
        lowValueTokenPreviewLogoUrls: [],
        lpLowValueTokenPreviewLogoUrls: [],
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 1,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 1,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [cachedArbitrumToken] as never,
    );
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      cachedArbitrumToken,
    ] as never);
    mockedUsedChainList.mockResolvedValueOnce([
      { id: 'eth' },
      { id: 'arb' },
    ] as never);
    mockedRequestOpenApiWithChainId
      .mockResolvedValueOnce([freshLpToken])
      .mockRejectedValueOnce(new Error('arb request failed'));
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    await tokenListStore.getState().batchGetTokenList([ADDRESS], false, {
      preferredMultiAssetsProjectionKey: key,
    });

    expect(mockedTokenItemEntity.batchMultiAddressTokens).toHaveBeenCalledTimes(
      1,
    );
    expect(mockedTokenItemEntity.batchMultiAddressTokens).toHaveBeenCalledWith([
      NORMALIZED_ADDRESS,
    ]);
    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      cachedArbitrumToken,
      freshLpToken,
    ]);
    expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();
  });

  it('keeps the previous snapshot when chain discovery is rate limited', async () => {
    const cached = createToken('cached', {
      chain: 'eth',
      usd_value: 2,
    });
    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [cached],
      },
    });
    mockedUsedChainList.mockRejectedValueOnce(createHttpError(429) as never);

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(mockedUsedChainList).toHaveBeenCalledTimes(1);
    expect(mockedRequestOpenApiWithChainId).not.toHaveBeenCalled();
    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      cached,
    ]);
    expect(mockedSyncRemoteTokensForAddresses).not.toHaveBeenCalled();
  });

  it('persists a refreshed projection only after canonical token entities succeed', async () => {
    const cached = createToken('cached', { usd_value: 2 });
    const refreshed = createToken('refreshed', { usd_value: 3 });
    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [cached],
      },
      sourceSnapshotReadyByAddress: {
        [NORMALIZED_ADDRESS]: true,
      },
    });
    prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    mockedScheduleAssetProjectionPersistence.mockClear();

    const canonicalPersistence = deferred<boolean>();
    mockedSyncRemoteTokensForAddresses.mockReturnValueOnce(
      canonicalPersistence.promise,
    );
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([refreshed]);

    await tokenListStore.getState().batchGetTokenList([ADDRESS], true);

    expect(mockedSyncRemoteTokensForAddresses).toHaveBeenCalledWith({
      [NORMALIZED_ADDRESS]: [refreshed],
    });
    expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();

    canonicalPersistence.resolve(true);
    await waitFor(
      () => mockedScheduleAssetProjectionPersistence.mock.calls.length === 1,
    );
    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenCalledTimes(1);
  });

  it('keeps other address indexes when a single address refresh completes', async () => {
    const firstAddressToken = createToken('first-before', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 2,
    });
    const secondAddressToken = createToken('second', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 3,
    });
    const refreshedFirstAddressToken = createToken('first-after', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 4,
    });
    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [firstAddressToken],
        [NORMALIZED_SECOND_ADDRESS]: [secondAddressToken],
      },
    });
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([
      refreshedFirstAddressToken,
    ]);

    await tokenListStore.getState().getTokenList(ADDRESS, true);

    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
    ).toEqual([secondAddressToken]);
    expect(
      useTokenIndexStore.getState().addressTokenIds[NORMALIZED_SECOND_ADDRESS],
    ).toEqual([buildTokenEntityId(secondAddressToken)]);

    const projectionKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    const projection =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[projectionKey];
    expect(projection?.tokenIds).toEqual(
      expect.arrayContaining([
        buildTokenEntityId(refreshedFirstAddressToken),
        buildTokenEntityId(secondAddressToken),
      ]),
    );
  });

  it('does not cancel an active remote refresh when a newer call only reads fresh memory', async () => {
    const cached = createToken('cached', { usd_value: 1 });
    const refreshed = createToken('refreshed', { usd_value: 2 });
    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    mockedTokenItemEntity.isExpired
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const pendingRefresh = deferred<ITokenItem[]>();
    mockedRequestOpenApiWithChainId.mockReturnValueOnce(pendingRefresh.promise);

    const remoteRefresh = tokenListStore.getState().getTokenList(ADDRESS, true);
    await waitFor(
      () => mockedRequestOpenApiWithChainId.mock.calls.length === 1,
    );

    await tokenListStore.getState().getTokenList(ADDRESS, false);
    pendingRefresh.resolve([refreshed]);
    await remoteRefresh;

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      refreshed,
    ]);
    expect(mockedSyncRemoteTokens).toHaveBeenCalledWith(NORMALIZED_ADDRESS, [
      refreshed,
    ]);
  });

  it('does not let an older local hydration overwrite a remote refresh', async () => {
    const stale = createToken('stale', { usd_value: 1 });
    const refreshed = createToken('refreshed', { usd_value: 2 });
    mockedTokenItemEntity.isExpired
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const pendingHydration = deferred<ITokenItem[]>();
    mockedTokenItemEntity.batchMultiAddressTokens.mockReturnValueOnce(
      pendingHydration.promise as never,
    );
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([refreshed]);

    const hydration = tokenListStore.getState().getTokenList(ADDRESS, false);
    await waitFor(
      () => mockedTokenItemEntity.batchMultiAddressTokens.mock.calls.length > 0,
    );
    await tokenListStore.getState().getTokenList(ADDRESS, true);
    pendingHydration.resolve([stale]);
    await hydration;

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      refreshed,
    ]);
  });

  it('retains a usable token snapshot when a remote chain request fails', async () => {
    const cached = createToken('cached', { usd_value: 1 });
    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    mockedRequestOpenApiWithChainId.mockRejectedValue(
      new Error('network failed'),
    );
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    await tokenListStore.getState().getTokenList(ADDRESS, true);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      cached,
    ]);
    expect(mockedSyncRemoteTokens).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith(
      'ServiceErrorType.Token',
      expect.any(Error),
    );
    consoleError.mockRestore();
  });

  it('publishes and persists a successful empty token snapshot', async () => {
    const cached = createToken('cached', { usd_value: 1 });
    tokenListStore.setState({
      tokenListMap: { [NORMALIZED_ADDRESS]: [cached] },
    });
    mockedRequestOpenApiWithChainId.mockResolvedValue([]);

    await tokenListStore.getState().getTokenList(ADDRESS, true);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual(
      [],
    );
    expect(mockedSyncRemoteTokens).toHaveBeenCalledWith(NORMALIZED_ADDRESS, []);
  });

  it('skips queryTokensCache during forced batchGetTokenList when all addresses already have memory snapshots', async () => {
    const tokenA = createToken('token-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
    });
    const tokenB = createToken('token-b', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 20,
    });
    tokenListStore.setState({
      tokenListMap: {
        [NORMALIZED_ADDRESS]: [tokenA],
        [NORMALIZED_SECOND_ADDRESS]: [tokenB],
      },
    });
    mockedRequestOpenApiWithChainId
      .mockResolvedValueOnce([tokenA])
      .mockResolvedValueOnce([tokenB]);

    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], true);

    expect(mockedQueryTokensCache).not.toHaveBeenCalled();
    expect(mockedUsedChainList.mock.calls).toEqual([
      [NORMALIZED_ADDRESS],
      [NORMALIZED_SECOND_ADDRESS],
    ]);
  });

  it('skips queryTokensCache for projected address and calls it only for unprojected missing address', async () => {
    await restoreHomeProjection();
    const secondRemote = createToken('second-remote', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 30,
    });
    mockedQueryTokensCache.mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([secondRemote]);

    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], true);

    expect(mockedQueryTokensCache).toHaveBeenCalledTimes(1);
    expect(mockedQueryTokensCache).toHaveBeenCalledWith(
      NORMALIZED_SECOND_ADDRESS,
    );
    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
    ).toEqual([secondRemote]);
  });

  it('does not overwrite unhydrated address indexes or clear cold projection during syncFromTokenListMap', async () => {
    const { key, expectedRows } = await restoreHomeProjection();

    useTokenIndexStore.getState().syncFromTokenListMap({}, [ADDRESS]);

    expect(
      useTokenIndexStore.getState().addressTokenIds[NORMALIZED_ADDRESS],
    ).toBeUndefined();
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows,
    ).toEqual(expectedRows);
  });

  it('preserves other address tokens and multi-address projection during cold-start single-token update', async () => {
    const token1 = createToken('token-1', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 1,
      usd_value: 20,
    });
    const token2 = createToken('token-2', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 2,
      usd_value: 15,
    });
    const secondToken = createToken('second-token', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      amount: 1,
      usd_value: 30,
    });
    const tokenId1 = buildTokenEntityId(token1);
    const tokenId2 = buildTokenEntityId(token2);
    const secondTokenId = buildTokenEntityId(secondToken);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: secondTokenId },
        { type: 'token', id: tokenId1 },
        { type: 'token', id: tokenId2 },
      ],
      groups: [],
      metadata: {
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 3,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 3,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [token1, token2, secondToken] as never,
    );
    const byAddressKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[byAddressKey]
          ?.rows.length === 3,
    );

    const pendingHydrate = deferred<ITokenItem[]>();
    mockedTokenItemEntity.batchMultiAddressTokens.mockReturnValueOnce(
      pendingHydrate.promise as never,
    );
    const updatedToken1 = createToken('token-1', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 5,
      usd_value: 100,
    });

    const patchPromise = patchSingleTokenInStore(ADDRESS, updatedToken1);
    expect(tokenEntityResourceStore.getValue(tokenId1)?.amount).toBe(5);

    pendingHydrate.resolve([token1, token2]);
    await patchPromise;

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      updatedToken1,
      token2,
    ]);
    expect(
      tokenListStore.getState().tokenListMap[NORMALIZED_SECOND_ADDRESS],
    ).toBeUndefined();
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[byAddressKey]
        ?.tokenIds,
    ).toEqual(expect.arrayContaining([tokenId1, tokenId2, secondTokenId]));

    mockedScheduleAssetProjectionPersistence.mockClear();
    prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAsset',
    });
    expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();
  });

  it('retains existing tokens when receiving a brand-new token on cold start', async () => {
    const { visibleToken } = await restoreHomeProjection();
    const brandNewToken = createToken('brand-new', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 10,
      usd_value: 50,
    });
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      visibleToken,
    ] as never);

    await patchSingleTokenInStore(ADDRESS, brandNewToken);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      visibleToken,
      brandNewToken,
    ]);
  });

  it('does not resurrect a sold-out unprojected token when a subsequent token triggers hydration', async () => {
    const { visibleToken } = await restoreHomeProjection();
    const soldOutToken = createToken('folded-token', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 0,
      usd_value: 0,
    });
    const staleFoldedToken = createToken('folded-token', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 50,
      usd_value: 50,
    });
    const usdcToken = createToken('usdc', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 100,
      usd_value: 100,
    });

    await patchSingleTokenInStore(ADDRESS, soldOutToken);
    expect(
      mockedTokenItemEntity.batchMultiAddressTokens,
    ).not.toHaveBeenCalled();

    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      visibleToken,
      staleFoldedToken,
    ] as never);
    await patchSingleTokenInStore(ADDRESS, usdcToken);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      visibleToken,
      usdcToken,
    ]);
  });

  it('merges pending single-token patch into concurrent remote snapshot if hydration was invalidated', async () => {
    const staleToken = createToken('stale-db', { usd_value: 1 });
    const ethToken = createToken('eth', {
      chain: 'eth',
      amount: 2,
      usd_value: 4000,
    });
    const baseToken = createToken('base-usdc', {
      chain: 'base',
      amount: 25,
      usd_value: 25,
    });
    const pendingHydrate = deferred<ITokenItem[]>();
    mockedTokenItemEntity.batchMultiAddressTokens.mockReturnValueOnce(
      pendingHydrate.promise as never,
    );
    mockedQueryTokensCache.mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([ethToken]);

    const patchPromise = patchSingleTokenInStore(ADDRESS, baseToken);
    await waitFor(
      () => mockedTokenItemEntity.batchMultiAddressTokens.mock.calls.length > 0,
    );

    await tokenListStore.getState().getTokenList(ADDRESS, true);
    pendingHydrate.resolve([staleToken]);
    await patchPromise;

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      ethToken,
      baseToken,
    ]);
  });

  it('clears stale idle zero-balance pending patch after remote refresh so later hydration preserves new balance', async () => {
    await restoreHomeProjection();
    const zeroPatch = createToken('new-buy', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 0,
      usd_value: 0,
    });
    const boughtToken = createToken('new-buy', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 100,
      usd_value: 100,
    });

    await patchSingleTokenInStore(ADDRESS, zeroPatch);
    expect(
      mockedTokenItemEntity.batchMultiAddressTokens,
    ).not.toHaveBeenCalled();

    mockedQueryTokensCache.mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([boughtToken]);
    await tokenListStore.getState().getTokenList(ADDRESS, true);

    tokenListStore.setState({ tokenListMap: {} });
    mockedTokenItemEntity.isExpired.mockResolvedValueOnce(false);
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      boughtToken,
    ] as never);
    await tokenListStore.getState().getTokenList(ADDRESS, false);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      boughtToken,
    ]);
  });

  it('reuses and persists restored multi-address projection when another address has zero tokens', async () => {
    const token1 = createToken('token-1', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const token2 = createToken('token-2', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 10,
    });
    const tokenId1 = buildTokenEntityId(token1);
    const tokenId2 = buildTokenEntityId(token2);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: tokenId1 },
        { type: 'token', id: tokenId2 },
      ],
      groups: [],
      metadata: {
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 2,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 2,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [token1, token2] as never,
    );
    const key = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]?.rows
          .length === 2,
    );

    mockedTokenItemEntity.getExpirationByAddresses.mockResolvedValueOnce({
      [NORMALIZED_ADDRESS]: false,
      [NORMALIZED_SECOND_ADDRESS]: false,
    });
    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], false, {
        preferredMultiAssetsProjectionKey: key,
      });
    expect(mockedRestoreAssetProjection).toHaveBeenCalledTimes(1);

    mockedScheduleAssetProjectionPersistence.mockClear();
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      token1,
      token2,
    ] as never);
    const boostedToken2 = createToken('token-2', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 100,
      usd_value: 100,
    });
    await patchSingleTokenInStore(ADDRESS, boostedToken2);

    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeKey: key,
        rows: [
          { type: 'token', id: tokenId2 },
          { type: 'token', id: tokenId1 },
        ],
      }),
    );
  });

  it('reuses a restored single-address scope projection without redundant SQLite reads', async () => {
    const token1 = createToken('single-1', { usd_value: 20 });
    const tokenId1 = buildTokenEntityId(token1);
    mockedRestoreAssetProjection.mockResolvedValueOnce(
      createPersistedHomeProjection(tokenId1) as never,
    );
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [token1] as never,
    );

    const scopeKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS],
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[scopeKey]
          ?.rows.length === 1,
    );

    prepareMultiAddressTokenAssetsProjection({ addresses: [ADDRESS] });
    await waitForNextTask();

    expect(mockedRestoreAssetProjection).toHaveBeenCalledTimes(1);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[scopeKey]
        ?.rows,
    ).toEqual([{ type: 'token', tokenId: tokenId1 }]);
  });

  it('hydrates missing projected addresses without partial persistence when adding a new address', async () => {
    const thirdAddress = '0x3333333333333333333333333333333333333333';
    const tokenA = createToken('token-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const tokenB = createToken('token-b', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 15,
    });
    const tokenC = createToken('token-c', {
      owner_addr: thirdAddress,
      usd_value: 30,
    });
    const tokenIdA = buildTokenEntityId(tokenA);
    const tokenIdB = buildTokenEntityId(tokenB);
    const tokenIdC = buildTokenEntityId(tokenC);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: tokenIdA },
        { type: 'token', id: tokenIdB },
      ],
      groups: [],
      metadata: {
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 2,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 2,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [tokenA, tokenB] as never,
    );
    prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    mockedQueryTokensCache.mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([tokenC]);
    await tokenListStore.getState().getTokenList(thirdAddress, true);

    mockedScheduleAssetProjectionPersistence.mockClear();
    const threeKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS, thirdAddress],
      tokenDisplayMode: 'byAddress',
    });
    expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();

    mockedTokenItemEntity.getExpirationByAddresses.mockResolvedValueOnce({
      [NORMALIZED_ADDRESS]: false,
      [NORMALIZED_SECOND_ADDRESS]: false,
      [thirdAddress]: false,
    });
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      tokenA,
      tokenB,
    ] as never);
    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS, thirdAddress], false, {
        preferredMultiAssetsProjectionKey: threeKey,
      });

    expect(mockedTokenItemEntity.batchMultiAddressTokens).toHaveBeenCalledWith([
      NORMALIZED_ADDRESS,
      NORMALIZED_SECOND_ADDRESS,
    ]);
    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[threeKey]
        ?.tokenIds,
    ).toEqual(expect.arrayContaining([tokenIdA, tokenIdB, tokenIdC]));
    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeKey: threeKey,
        rows: expect.arrayContaining([
          { type: 'token', id: tokenIdA },
          { type: 'token', id: tokenIdB },
          { type: 'token', id: tokenIdC },
        ]),
      }),
    );
  });

  it('keeps remaining addresses complete after deleting one address and clears idle patches when deleting all', async () => {
    const thirdAddress = '0x3333333333333333333333333333333333333333';
    const tokenA = createToken('token-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const tokenB = createToken('token-b', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 15,
    });
    const tokenC = createToken('token-c', {
      owner_addr: thirdAddress,
      usd_value: 30,
    });
    const tokenIdA = buildTokenEntityId(tokenA);
    const tokenIdB = buildTokenEntityId(tokenB);
    const tokenIdC = buildTokenEntityId(tokenC);
    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: tokenIdC },
        { type: 'token', id: tokenIdA },
        { type: 'token', id: tokenIdB },
      ],
      groups: [],
      metadata: {
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 3,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 3,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [tokenA, tokenB, tokenC] as never,
    );
    const threeKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS, thirdAddress],
      tokenDisplayMode: 'byAddress',
    });
    await waitFor(
      () =>
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[threeKey]
          ?.rows.length === 3,
    );

    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      tokenA,
    ] as never);
    await patchSingleTokenInStore(ADDRESS, tokenA);

    mockedScheduleAssetProjectionPersistence.mockClear();
    const twoKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAddress',
    });
    expect(mockedScheduleAssetProjectionPersistence).not.toHaveBeenCalled();

    mockedTokenItemEntity.getExpirationByAddresses.mockResolvedValueOnce({
      [NORMALIZED_ADDRESS]: false,
      [NORMALIZED_SECOND_ADDRESS]: false,
    });
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      tokenB,
    ] as never);
    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], false, {
        preferredMultiAssetsProjectionKey: twoKey,
      });

    expect(
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[twoKey]
        ?.tokenIds,
    ).toEqual(expect.arrayContaining([tokenIdA, tokenIdB]));
    expect(mockedScheduleAssetProjectionPersistence).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeKey: twoKey,
        rows: expect.arrayContaining([
          { type: 'token', id: tokenIdA },
          { type: 'token', id: tokenIdB },
        ]),
      }),
    );

    const reimportedToken = createToken('reimported-token', {
      owner_addr: NORMALIZED_ADDRESS,
      amount: 50,
      usd_value: 50,
    });
    tokenListStore.setState({ tokenListMap: {} });
    await patchSingleTokenInStore(
      ADDRESS,
      createToken('reimported-token', {
        owner_addr: NORMALIZED_ADDRESS,
        amount: 0,
        usd_value: 0,
      }),
    );
    await tokenListStore.getState().batchGetTokenList([], false);

    mockedTokenItemEntity.isExpired.mockResolvedValueOnce(false);
    mockedTokenItemEntity.batchMultiAddressTokens.mockResolvedValueOnce([
      reimportedToken,
    ] as never);
    await tokenListStore.getState().getTokenList(ADDRESS, false);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      reimportedToken,
    ]);
  });

  it('evicts superseded queued patch when a newer zero-balance patch applies after full refresh', async () => {
    const staleToken = createToken('stale-db', { usd_value: 1 });
    const ethToken = createToken('eth', {
      chain: 'eth',
      amount: 2,
      usd_value: 4000,
    });
    const tokenAPositive = createToken('token-a', {
      chain: 'eth',
      amount: 10,
      usd_value: 100,
    });
    const tokenAZero = createToken('token-a', {
      chain: 'eth',
      amount: 0,
      usd_value: 0,
    });
    const baseToken = createToken('base-usdc', {
      chain: 'base',
      amount: 25,
      usd_value: 25,
    });
    const pendingHydrate = deferred<ITokenItem[]>();
    mockedTokenItemEntity.batchMultiAddressTokens.mockReturnValueOnce(
      pendingHydrate.promise as never,
    );
    mockedQueryTokensCache.mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([
      ethToken,
      tokenAPositive,
    ]);

    const patchAPromise = patchSingleTokenInStore(ADDRESS, tokenAPositive);
    const basePromise = patchSingleTokenInStore(ADDRESS, baseToken);
    await waitFor(
      () => mockedTokenItemEntity.batchMultiAddressTokens.mock.calls.length > 0,
    );

    await tokenListStore.getState().getTokenList(ADDRESS, true);
    await patchSingleTokenInStore(ADDRESS, tokenAZero);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      ethToken,
    ]);

    pendingHydrate.resolve([staleToken]);
    await Promise.all([patchAPromise, basePromise]);

    expect(tokenListStore.getState().tokenListMap[NORMALIZED_ADDRESS]).toEqual([
      ethToken,
      baseToken,
    ]);
  });

  it('preserves live tokens of an already-indexed address when restoring a partial multi-address projection', async () => {
    const tokenA = createToken('token-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 20,
    });
    const newTokenA = createToken('new-token-a', {
      owner_addr: NORMALIZED_ADDRESS,
      usd_value: 50,
    });
    const tokenB = createToken('token-b', {
      owner_addr: NORMALIZED_SECOND_ADDRESS,
      usd_value: 15,
    });
    const tokenIdA = buildTokenEntityId(tokenA);
    const newTokenIdA = buildTokenEntityId(newTokenA);
    const tokenIdB = buildTokenEntityId(tokenB);

    mockedQueryTokensCache.mockResolvedValueOnce([]);
    mockedRequestOpenApiWithChainId.mockResolvedValueOnce([tokenA, newTokenA]);
    await tokenListStore.getState().getTokenList(ADDRESS, true);

    mockedRestoreAssetProjection.mockResolvedValueOnce({
      rows: [
        { type: 'token', id: tokenIdA },
        { type: 'token', id: tokenIdB },
      ],
      groups: [],
      metadata: {
        additionalCoreUsdValue: 0,
        additionalTokenCount: 0,
        defaultVisibleTokenCount: 2,
        hasAdditionalTokens: false,
        hasLpTokens: false,
        lowValueTokenCount: 0,
        segmentRowCounts: {
          additionalDefault: 0,
          additionalLp: 0,
          lowValueDefault: 0,
          lowValueLp: 0,
          primary: 2,
        },
        selectedSegmentMode: 'default',
      },
    } as never);
    mockedTokenItemEntity.batchMultiAddressTokensByResourceIds.mockResolvedValueOnce(
      [tokenB] as never,
    );
    const multiKey = prepareMultiAddressTokenAssetsProjection({
      addresses: [ADDRESS, SECOND_ADDRESS],
      tokenDisplayMode: 'byAddress',
    });

    mockedTokenItemEntity.getExpirationByAddresses.mockResolvedValueOnce({
      [NORMALIZED_ADDRESS]: false,
      [NORMALIZED_SECOND_ADDRESS]: false,
    });
    await tokenListStore
      .getState()
      .batchGetTokenList([ADDRESS, SECOND_ADDRESS], false, {
        preferredMultiAssetsProjectionKey: multiKey,
      });

    const tokenIds =
      useTokenAssetsIndexStore.getState().multiAssetsResultByKey[multiKey]
        ?.tokenIds;
    expect(tokenIds).toHaveLength(3);
    expect(tokenIds).toEqual(
      expect.arrayContaining([tokenIdA, newTokenIdA, tokenIdB]),
    );
  });
});
