import { addressUtils } from '@rabby-wallet/base-utils';
import type { IManageToken, ITokenItem } from '@/types/assets';
import {
  ensureRemovedTokensBinding,
  removedTokensStore,
} from './removedTokens';
import type {
  TokenAssetsIndexResult,
  TokenEntityId,
  useTokenAssetsIndexStore,
  tokenEntityResourceStore,
  tokenGroupResourceStore,
  buildMultiAssetsIndexFromTokenIds,
} from './tokens';

type Dependencies = {
  assetsStore: typeof useTokenAssetsIndexStore;
  tokenEntities: Pick<
    typeof tokenEntityResourceStore,
    'getValue' | 'getAddressVersion'
  >;
  tokenGroups: Pick<typeof tokenGroupResourceStore, 'getValue'>;
  buildMultiAssetsIndex: typeof buildMultiAssetsIndexFromTokenIds;
};
type TokenDisplayExclusion = {
  ensureBinding(): void;
  syncRestoredMultiResult(key: string): void;
  syncChangedAddresses(
    addresses: Iterable<string>,
    updateSource: () => void,
  ): void;
  syncChangedTokens(tokenIds: TokenEntityId[], updateSource: () => void): void;
};

/** Adds removed-token display results to the existing Store without touching persistence. */
export function createTokenDisplayExclusion({
  assetsStore,
  tokenEntities,
  tokenGroups,
  buildMultiAssetsIndex,
}: Dependencies): TokenDisplayExclusion {
  type TokenDisplayProjectionCacheEntry = {
    source: TokenAssetsIndexResult;
    config: object;
    removedTokens: readonly IManageToken[];
    version: string;
    result: TokenAssetsIndexResult;
  };
  const tokenDisplayProjectionCache = new Map<
    string,
    TokenDisplayProjectionCacheEntry
  >();
  let tokenDisplayBindingsStarted = false;
  let syncingTokenDisplayResults = false;
  let sourceUpdateDepth = 0;
  const pendingAddresses = new Set<string>();
  let matchedRemovedTokens: readonly IManageToken[] | undefined;
  let removedTokensByChain = new Map<string, string[]>();

  function updateRemovedTokenLookup(removedTokens: readonly IManageToken[]) {
    if (matchedRemovedTokens === removedTokens) {
      return;
    }
    matchedRemovedTokens = removedTokens;
    removedTokensByChain = new Map();
    removedTokens.forEach(({ chainId, tokenId }) => {
      const chain = chainId.toLowerCase();
      const ids = removedTokensByChain.get(chain) || [];
      ids.push(tokenId);
      removedTokensByChain.set(chain, ids);
    });
  }
  function isRemoved(chain: string, id: string) {
    return (
      removedTokensByChain
        .get(chain.toLowerCase())
        ?.some(removedId => addressUtils.isSameAddress(removedId, id)) || false
    );
  }
  function isRemovedEntity(tokenId: TokenEntityId) {
    const [, chain, ...id] = tokenId.split(':');
    return !!chain && isRemoved(chain, id.join(':'));
  }

  function syncTokenDisplayResults(
    changedAddresses?: ReadonlySet<string>,
    changedMultiKeys?: ReadonlySet<string>,
  ) {
    if (
      !tokenDisplayBindingsStarted ||
      syncingTokenDisplayResults ||
      !removedTokensStore.getState().isReady
    ) {
      return;
    }
    syncingTokenDisplayResults = true;
    try {
      const source = assetsStore.getState();
      const removedTokens = removedTokensStore.getState().removedTokens;
      updateRemovedTokenLookup(removedTokens);
      let multiResults = source.multiDisplayAssetsResultByKey;
      const projectMulti = (key: string) => {
        const config = source.multiAssetsConfigByKey[key];
        const raw = source.multiAssetsResultByKey[key];
        if (!config || !raw) {
          if (multiResults[key]) {
            if (multiResults === source.multiDisplayAssetsResultByKey) {
              multiResults = { ...multiResults };
            }
            delete multiResults[key];
          }
          tokenDisplayProjectionCache.delete(`multi:${key}`);
          return;
        }
        const addresses = config.addresses;
        if (
          changedAddresses &&
          !addresses.some(address =>
            changedAddresses.has(address.toLowerCase()),
          )
        ) {
          return;
        }
        const version = addresses
          .map(address => tokenEntities.getAddressVersion(address))
          .join(':');
        const cacheKey = `multi:${key}`;
        const cached = tokenDisplayProjectionCache.get(cacheKey);
        if (
          cached?.source === raw &&
          cached.config === config &&
          cached.version === version &&
          cached.removedTokens === removedTokens
        ) {
          return;
        }
        let result = raw;
        if (
          removedTokens.length &&
          (!config.chainServerId ||
            removedTokensByChain.has(config.chainServerId.toLowerCase()))
        ) {
          const cachedTokenIds = Object.values(raw.segments).flatMap(segment =>
            segment.rows.flatMap((row, index) =>
              row.type === 'group'
                ? tokenGroups.getValue(row.groupId)?.memberTokenIds || []
                : [segment.tokenIds[index]!],
            ),
          );
          const tokenIds = Array.from(
            new Set(config.tokenIds.concat(cachedTokenIds)),
          );
          if (tokenIds.some(isRemovedEntity)) {
            const includeToken = (token: ITokenItem) =>
              !isRemoved(token.chain, token.id);
            // Isolate filtered groups from the full groups used by persistence.
            result = buildMultiAssetsIndex(
              tokenIds,
              config.chainServerId,
              config.isLpTokenEnabled,
              config.tokenDisplayMode,
              `${key}::portfolio`,
              cached?.result,
              includeToken,
            );
          }
        }
        tokenDisplayProjectionCache.set(cacheKey, {
          source: raw,
          config,
          removedTokens,
          version,
          result,
        });
        if (multiResults[key] !== result) {
          if (multiResults === source.multiDisplayAssetsResultByKey) {
            multiResults = { ...multiResults };
          }
          multiResults[key] = result;
        }
      };
      const multiKeys =
        changedMultiKeys ||
        new Set([
          ...Object.keys(source.multiAssetsConfigByKey),
          ...Object.keys(source.multiDisplayAssetsResultByKey),
        ]);
      multiKeys.forEach(projectMulti);
      if (multiResults !== source.multiDisplayAssetsResultByKey) {
        assetsStore.setState(draft => {
          draft.multiDisplayAssetsResultByKey = multiResults;
        });
      }
    } finally {
      syncingTokenDisplayResults = false;
    }
  }

  function collectChangedKeys(
    next: Record<string, unknown>,
    previous: Record<string, unknown>,
    keys: Set<string>,
  ) {
    if (next === previous) {
      return;
    }
    Object.keys(next).forEach(key => {
      if (next[key] !== previous[key]) {
        keys.add(key);
      }
    });
    Object.keys(previous).forEach(key => {
      if (!(key in next)) {
        keys.add(key);
      }
    });
  }

  // Initialize through the existing multi projection preparation entry.
  function ensureTokenDisplayExclusionBinding() {
    const isFirstDemand = !tokenDisplayBindingsStarted;
    if (isFirstDemand) {
      tokenDisplayBindingsStarted = true;
      assetsStore.subscribe((state, previous) => {
        // The token-update wrapper flushes once after all raw results are ready.
        if (
          sourceUpdateDepth ||
          (state.multiAssetsResultByKey === previous.multiAssetsResultByKey &&
            state.multiAssetsConfigByKey === previous.multiAssetsConfigByKey)
        ) {
          return;
        }
        const multi = new Set<string>();
        collectChangedKeys(
          state.multiAssetsResultByKey,
          previous.multiAssetsResultByKey,
          multi,
        );
        collectChangedKeys(
          state.multiAssetsConfigByKey,
          previous.multiAssetsConfigByKey,
          multi,
        );
        if (multi.size) {
          syncTokenDisplayResults(undefined, multi);
        }
      });
      removedTokensStore.subscribe((state, previous) => {
        if (
          state.removedTokens !== previous.removedTokens ||
          state.isReady !== previous.isReady
        ) {
          syncTokenDisplayResults();
        }
      });
    }
    ensureRemovedTokensBinding().catch(console.error);
    if (isFirstDemand) {
      syncTokenDisplayResults();
    }
  }

  function runWithSourceUpdate(
    addresses: Iterable<string>,
    updateSource: () => void,
  ) {
    if (!tokenDisplayBindingsStarted) {
      updateSource();
      return;
    }
    for (const address of addresses) {
      if (address) {
        pendingAddresses.add(address.toLowerCase());
      }
    }
    sourceUpdateDepth += 1;
    try {
      updateSource();
    } finally {
      sourceUpdateDepth -= 1;
      if (!sourceUpdateDepth) {
        const flushedAddresses = new Set(pendingAddresses);
        pendingAddresses.clear();
        syncTokenDisplayResults(flushedAddresses);
      }
    }
  }

  return {
    ensureBinding: ensureTokenDisplayExclusionBinding,
    syncRestoredMultiResult(key) {
      if (!removedTokensStore.getState().removedTokens.length) {
        return;
      }
      // Group restoration can change members without changing raw row identities.
      tokenDisplayProjectionCache.delete(`multi:${key}`);
      syncTokenDisplayResults(undefined, new Set([key]));
    },
    syncChangedAddresses(addresses, updateSource) {
      runWithSourceUpdate(addresses, updateSource);
    },
    syncChangedTokens(tokenIds, updateSource) {
      runWithSourceUpdate(
        tokenIds.map(id => id.split(':', 1)[0]!),
        updateSource,
      );
    },
  };
}
