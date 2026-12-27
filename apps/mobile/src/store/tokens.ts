import { createTokenDisplayExclusion } from './tokenDisplayExclusion';
import { ASSET_EXPIRED_TIME } from '@/constant/expireTime';
import { queryTokensCache } from '@/core/apis/tokenCache';
import { openapi } from '@/core/request';
import { zCreate, zMutative } from '@/core/utils/reexports';
import { TokenItemEntity } from '@/databases/entities/tokenitem';
import {
  syncRemoteTokens,
  syncRemoteTokensForAddresses,
} from '@/databases/sync/assets';
import {
  getSyncAbortVersion,
  registerSyncAbortHandler,
} from '@/databases/sync/abort';
import { eventBus, EVENT_PATCH_SINGLE_TOKEN } from '@/utils/events';
import {
  commonTokenFilter,
  defaultTokenFilter,
  includeLpTokensFilter,
  lpTokenFilter,
} from '@/utils/lpToken';
import { requestOpenApiWithChainId } from '@/utils/openapi';
import {
  getTokenDisplayModeSnapshot,
  setTokenDisplayMode as setPreferenceTokenDisplayMode,
} from '@/core/serviceApi/preference';
import { getTokenSymbol } from '@/utils/token';
import {
  tokenItemEntityToTokenItem,
  tokenItemToITokenItem,
} from '@/utils/token';
import type {
  ITokenItem,
  TokenAssetsResult,
  TokenDisplayMode,
} from '@/types/assets';
import PQueue from 'p-queue';
import { ResourceBaseStore } from './_resourceBase';
import type { ObservableResourceValueSource } from './_resourceFlow';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { markStartupPerf } from '@/core/utils/startupPerfMarks';
import { getSelectedBalanceAddressesSnapshot } from './balance';
import { uniqBy } from 'lodash';
import { beginAssetDataLoadDiagnostic } from '@/core/utils/assetDataLoadDiagnostics';
import { AddressBatchRefreshCoordinator } from '@/core/utils/addressBatchRefreshCoordinator';
import { LatestAsyncRequest } from '@/core/utils/latestAsyncRequest';
import { LatestAddressRequest } from '@/core/utils/latestAddressRequest';
import {
  createAddressListSnapshotHydrator,
  getAddressesWithoutListSnapshot,
  mergeAddressListSnapshots,
} from './_addressListSnapshot';
import type { RestoredAssetProjection } from '@/databases/assetProjection';
import {
  isAssetProjectionPersistenceActive,
  restoreAssetProjection,
  scheduleAssetProjectionPersistence,
  subscribeAssetProjectionDatabaseCommits,
} from './assetProjectionPersistence';
import {
  getAssetSourceReadinessChangedAddresses,
  hasConfirmedAssetProjectionSources,
  markAssetSourceSnapshotsReady,
  resolveAssetProjectionAvailability,
  type AssetProjectionAvailability,
  type AssetSourceSnapshotReadiness,
} from './assetProjectionAvailability';
import {
  TokenProjectionPersistenceGate,
  type AddressPersistenceTicket,
} from './tokenProjectionPersistenceGate';

export type { ITokenItem, TokenAssetsResult } from '@/types/assets';

type TokenAssetsProjectionSourceSections = {
  primary: ITokenItem[];
  additionalDefault: ITokenItem[];
  additionalLp: ITokenItem[];
  lowValueDefault: ITokenItem[];
  lowValueLp: ITokenItem[];
};

type TokenAssetsProjectionResult = TokenAssetsResult & {
  sourceSections: TokenAssetsProjectionSourceSections;
  lpLowValueTokenPreviewLogoUrls: string[];
};

const multiAddressTokenRequests = new LatestAsyncRequest();
const multiAddressTokenBatchRefreshes = new AddressBatchRefreshCoordinator();
const tokenAddressRequests = new LatestAddressRequest();
// 单链刷新独立版本通道，避免 Swap/Bridge 单链拉取误杀首页在途的全链 batchGetTokenList；
// 同时用单调版本号做跨通道防倒覆盖：全链提交保留已被更新的单链切片，过旧的单链回包也不覆写更新的全链快照。
const tokenChainRequests = new LatestAddressRequest();
let tokenRemoteFetchRevision = 0;
const committedSingleChainRevisionByAddress = new Map<
  string,
  Map<string, number>
>();
const committedFullChainRevisionByAddress = new Map<string, number>();
// 空地址在 SQLite tokenitem 表中恒为 0 行，无法靠行更新时间判断过期；
// 记录最近一次全链远端确认为空的时间戳，避免刚建新钱包同秒内重复打 used_chain_list 触发 429。
const lastFullChainEmptySyncAtByAddress = new Map<string, number>();
const inFlightUsedChainListByAddress = new Map<
  string,
  ReturnType<typeof openapi.usedChainList>
>();

const fetchUsedChainListDeduped = (address: string) => {
  const normalizedAddress = address.toLowerCase();
  const existing = inFlightUsedChainListByAddress.get(normalizedAddress);
  if (existing) {
    return existing;
  }
  const promise = openapi.usedChainList(address).finally(() => {
    if (inFlightUsedChainListByAddress.get(normalizedAddress) === promise) {
      inFlightUsedChainListByAddress.delete(normalizedAddress);
    }
  });
  inFlightUsedChainListByAddress.set(normalizedAddress, promise);
  return promise;
};

const hasFreshEmptyFullChainSnapshot = (
  state: Pick<TokenListState, 'tokenListMap' | 'sourceSnapshotReadyByAddress'>,
  address: string,
  now = Date.now(),
) => {
  const normalizedAddress = address.toLowerCase();
  const syncedAt = lastFullChainEmptySyncAtByAddress.get(normalizedAddress);
  if (syncedAt === undefined || now - syncedAt > ASSET_EXPIRED_TIME) {
    return false;
  }
  const tokens = state.tokenListMap[normalizedAddress];
  return (
    Boolean(state.sourceSnapshotReadyByAddress[normalizedAddress]) &&
    Array.isArray(tokens) &&
    tokens.length === 0
  );
};

const recordFullChainEmptySyncTimestamps = (
  tokenMap: Record<string, ITokenItem[]>,
) => {
  const syncedAt = Date.now();
  Object.entries(tokenMap).forEach(([address, tokens]) => {
    const normalizedAddress = address.toLowerCase();
    if (!tokens.length) {
      lastFullChainEmptySyncAtByAddress.set(normalizedAddress, syncedAt);
    } else {
      lastFullChainEmptySyncAtByAddress.delete(normalizedAddress);
    }
  });
};

const recordCommittedSingleChainRevision = (
  address: string,
  chainServerId: string,
  revision: number,
) => {
  const normalizedAddress = address.toLowerCase();
  const normalizedChain = chainServerId.toLowerCase();
  let chainRevisions =
    committedSingleChainRevisionByAddress.get(normalizedAddress);
  if (!chainRevisions) {
    chainRevisions = new Map();
    committedSingleChainRevisionByAddress.set(
      normalizedAddress,
      chainRevisions,
    );
  }
  const previous = chainRevisions.get(normalizedChain) ?? 0;
  if (revision > previous) {
    chainRevisions.set(normalizedChain, revision);
  }
};

const recordCommittedFullChainRevisions = (
  addresses: string[],
  revision: number,
) => {
  addresses.forEach(address => {
    const normalizedAddress = address.toLowerCase();
    const previous =
      committedFullChainRevisionByAddress.get(normalizedAddress) ?? 0;
    if (revision > previous) {
      committedFullChainRevisionByAddress.set(normalizedAddress, revision);
    }
  });
};

const mergePreservedSingleChainTokens = (
  address: string,
  fetchedTokens: ITokenItem[],
  fetchRevision: number,
  currentTokens: ITokenItem[] | undefined,
): ITokenItem[] => {
  const chainRevisions = committedSingleChainRevisionByAddress.get(
    address.toLowerCase(),
  );
  if (!chainRevisions?.size) {
    return fetchedTokens;
  }
  let merged = fetchedTokens;
  const latestCurrentTokens = currentTokens || [];
  chainRevisions.forEach((committedRevision, chainServerId) => {
    if (committedRevision > fetchRevision) {
      merged = replaceTokensByChain(merged, latestCurrentTokens, chainServerId);
    }
  });
  return merged;
};
const tokenProjectionPersistenceGate = new TokenProjectionPersistenceGate();

const buildTokenListMapFromEntities = (
  addresses: string[],
  tokens: TokenItemEntity[],
) => {
  const result = Object.fromEntries(
    addresses.map(address => [address, [] as ITokenItem[]]),
  );

  tokens.forEach(token => {
    const transformedToken = tokenItemEntityToTokenItem(token);
    const address = transformedToken.owner_addr.toLowerCase();
    if (result[address]) {
      result[address].push(transformedToken);
    }
  });

  return result;
};

interface TokenListState {
  tokenListMap: Record<string, ITokenItem[]>;
  sourceSnapshotReadyByAddress: AssetSourceSnapshotReadiness;
  isLoading: boolean;
  tokenDisplayMode: TokenDisplayMode;
  isLoadingByAddress: Record<
    string,
    {
      loading: boolean;
      allLoading: boolean;
    }
  >;
  initStore(): void;
  batchGetTokenList(
    addresses: string[],
    force?: boolean,
    options?: {
      preferredMultiAssetsProjectionKey?: string;
    },
  ): Promise<void>;
  getTokenList(
    address: string,
    force?: boolean,
    chainServerId?: string,
  ): Promise<void>;
  setTokenDisplayMode(mode: TokenDisplayMode): void;
}

const partitionDefaultTokenProjection = ({
  defaultProjectionCandidates,
  coreTokens,
  totalValue,
}: {
  defaultProjectionCandidates: ITokenItem[];
  coreTokens: ITokenItem[];
  totalValue: number;
}) => {
  const threshold = Math.min((totalValue || 0) / 100, 1000);
  const thresholdIndex = coreTokens.findIndex(
    token => (token.usd_value || 0) < threshold,
  );
  const hasDefaultLimit =
    coreTokens.length > 3 &&
    thresholdIndex > -1 &&
    thresholdIndex <= coreTokens.length - 4;

  const sortedTokens = defaultProjectionCandidates
    .slice()
    .sort((a, b) => (b.usd_value || 0) - (a.usd_value || 0));
  const defaultTokens: ITokenItem[] = [];
  const hiddenTokens: ITokenItem[] = [];

  sortedTokens.forEach(token => {
    const isDefaultVisible =
      !!token.is_core &&
      (!hasDefaultLimit || (token.usd_value || 0) >= threshold);
    (isDefaultVisible ? defaultTokens : hiddenTokens).push(token);
  });

  const visibleTokens = defaultTokens.slice(0, 20);
  const remainingTokens = defaultTokens
    .slice(20)
    .concat(hiddenTokens)
    .sort((a, b) => {
      const aValue = a.usd_value || 0;
      const bValue = b.usd_value || 0;
      const aRank = a.is_core ? (aValue > 0 ? 0 : 2) : 1;
      const bRank = b.is_core ? (bValue > 0 ? 0 : 2) : 1;
      return aRank === bRank ? bValue - aValue : aRank - bRank;
    });

  return { visibleTokens, remainingTokens };
};

const buildDefaultTokenProjectionSections = (
  defaultProjectionCandidates: ITokenItem[],
  deferredCandidates: ITokenItem[],
) => {
  const coreTokens = defaultProjectionCandidates.filter(token => token.is_core);
  const totalValue = coreTokens.reduce(
    (sum, token) => sum + (token.usd_value || 0),
    0,
  );
  const { visibleTokens, remainingTokens } = partitionDefaultTokenProjection({
    defaultProjectionCandidates,
    coreTokens,
    totalValue,
  });
  const defaultAdditionalTokens = remainingTokens.filter(defaultTokenFilter);
  const defaultLowValueTokens = deferredCandidates.filter(defaultTokenFilter);
  const lpAdditionalTokens = remainingTokens.filter(
    token => includeLpTokensFilter(token) && !lpTokenFilter(token, false),
  );
  const lpLowValueTokens = deferredCandidates.filter(
    token => includeLpTokensFilter(token) && !lpTokenFilter(token, false),
  );

  return {
    defaultVisibleTokens: visibleTokens,
    defaultAdditionalTokens,
    defaultLowValueTokens,
    lpAdditionalTokens,
    lpLowValueTokens,
  };
};

const buildVisibleTokenAssetsResult = (
  defaultProjectionCandidates: ITokenItem[],
  deferredCandidates: ITokenItem[],
  isLpTokenEnabled?: boolean,
): TokenAssetsProjectionResult => {
  const {
    defaultVisibleTokens,
    defaultAdditionalTokens,
    defaultLowValueTokens,
    lpAdditionalTokens,
    lpLowValueTokens,
  } = buildDefaultTokenProjectionSections(
    defaultProjectionCandidates,
    deferredCandidates,
  );
  const additionalTokens = isLpTokenEnabled
    ? lpAdditionalTokens
    : defaultAdditionalTokens;
  const lowValueTokens = isLpTokenEnabled
    ? lpLowValueTokens
    : defaultLowValueTokens;
  const hasLpTokens = lpAdditionalTokens.length + lpLowValueTokens.length > 0;

  return {
    tokens: defaultVisibleTokens.concat(additionalTokens, lowValueTokens),
    sourceSections: {
      primary: defaultVisibleTokens,
      additionalDefault: defaultAdditionalTokens,
      additionalLp: lpAdditionalTokens,
      lowValueDefault: defaultLowValueTokens,
      lowValueLp: lpLowValueTokens,
    },
    defaultVisibleTokenCount: defaultVisibleTokens.length,
    additionalTokenCount: additionalTokens.length,
    lowValueTokenCount: lowValueTokens.length,
    additionalCoreUsdValue: defaultAdditionalTokens.reduce(
      (total, token) =>
        token.is_core ? total + (token.usd_value || 0) : total,
      0,
    ),
    lowValueTokenPreviewLogoUrls: lowValueTokens
      .slice(0, 3)
      .map(token => token.logo_url),
    lpLowValueTokenPreviewLogoUrls: lpLowValueTokens
      .slice(0, 3)
      .map(token => token.logo_url),
    hasAdditionalTokens:
      defaultAdditionalTokens.length + defaultLowValueTokens.length > 0 ||
      hasLpTokens,
    hasLpTokens,
  };
};

const compareByUsdValueDesc = (a: ITokenItem, b: ITokenItem) => {
  if (a.is_core && !b.is_core) {
    return -1;
  }
  if (!a.is_core && b.is_core) {
    return 1;
  }
  const aValue = (a.price ?? 0) * (a.amount ?? 0);
  const bValue = (b.price ?? 0) * (b.amount ?? 0);
  return bValue - aValue;
};

const sortByUsdValueDesc = (list: ITokenItem[]) =>
  list.slice().sort(compareByUsdValueDesc);

const getTokenUniqueKey = (token: ITokenItem) =>
  `${token.chain.toLowerCase()}:${token.id.toLowerCase()}`;

const replacePreviousCoreTokensWithCacheTokens = (
  previousTokens: ITokenItem[],
  cacheTokens: ITokenItem[],
  cacheNoCoreTokens?: ITokenItem[],
) => {
  // 优先用内存态的noCore数据，如果内存态没有noCore数据，则用db的noCore数据
  if (
    cacheNoCoreTokens &&
    cacheNoCoreTokens.length > 0 &&
    previousTokens.every(token => token.is_core)
  ) {
    const filteredTokens = cacheNoCoreTokens.filter(token => !token.is_core);
    return uniqBy([...cacheTokens, ...filteredTokens], getTokenUniqueKey);
  }
  const previousNonCoreTokens = previousTokens.filter(token => !token.is_core);

  return uniqBy([...cacheTokens, ...previousNonCoreTokens], getTokenUniqueKey);
};

const replaceTokensByChain = (
  previousTokens: ITokenItem[],
  nextTokens: ITokenItem[],
  chainServerId: string,
) => {
  const normalizedChainServerId = chainServerId.toLowerCase();
  const previousOtherChainTokens = previousTokens.filter(
    token => token.chain.toLowerCase() !== normalizedChainServerId,
  );
  const nextChainTokens = nextTokens.filter(
    token => token.chain.toLowerCase() === normalizedChainServerId,
  );

  return [...previousOtherChainTokens, ...nextChainTokens];
};

const filterInterfaceTokenList = (tokens: ITokenItem[]) =>
  tokens.filter(commonTokenFilter);

const isDataExpired = async (address: string) => {
  const isExpired = await TokenItemEntity.isExpired(address);
  return isExpired;
};

const getDataExpirationByAddress = (addresses: string[]) =>
  TokenItemEntity.getExpirationByAddresses(addresses);

const normalizeAddress = (address: string) => address.toLowerCase();

const normalizeAddresses = (addresses: string[]) =>
  addresses.map(normalizeAddress);

const normalizeAddressSet = (addresses: string[]) =>
  new Set(normalizeAddresses(addresses));

const getAddressesKey = (addresses: string[]) =>
  normalizeAddresses(addresses).slice().sort().join('|');

const getOrderedAddressesKey = (addresses: string[]) =>
  normalizeAddresses(addresses).join('|');

export const getMultiAssetsCacheKey = (
  addresses: string[],
  chainServerId?: string,
  isLpTokenEnabled?: boolean,
  tokenDisplayMode?: TokenDisplayMode,
) =>
  `${getAddressesKey(addresses)}::${chainServerId ?? ''}::${
    isLpTokenEnabled ? '1' : '0'
  }::${tokenDisplayMode ?? 'byAddress'}`;

export const getSingleAssetsCacheKey = (
  address: string,
  chainServerId?: string,
  isLpTokenEnabled?: boolean,
) =>
  `${normalizeAddress(address)}::${chainServerId ?? ''}::${
    isLpTokenEnabled ? '1' : '0'
  }`;

export type SingleTokenAssetsProjectionInput = {
  address: string;
  chainServerId?: string;
  isLpTokenEnabled?: boolean;
};

export type MultiTokenAssetsProjectionInput = {
  addresses: string[];
  chainServerId?: string;
  isLpTokenEnabled?: boolean;
  tokenDisplayMode?: TokenDisplayMode;
};

export type TokenEntityId = string & {
  readonly __tokenEntityId: unique symbol;
};

export type TokenGroupId = string & {
  readonly __tokenGroupId: unique symbol;
};

export type TokenAssetsIndexRow =
  | {
      type: 'token';
      tokenId: TokenEntityId;
    }
  | {
      type: 'group';
      groupId: TokenGroupId;
    };

export type TokenSelectIndexRow = {
  type: 'token';
  tokenId: TokenEntityId;
};

export type TokenSelectIndexResult = {
  tokenIds: TokenEntityId[];
  rows: TokenSelectIndexRow[];
};

export type TokenStaticIndexItem = {
  tokenId: TokenEntityId;
  ownerAddr: string;
  chain: string;
  id: string;
  symbol?: string;
  isCore: boolean | null;
  isVerified?: boolean | null;
  isSuspicious?: boolean | null;
  protocolId?: string;
  searchText: string;
};

export type TokenAssetsIndexResult = {
  // In-memory restore provenance, not source completeness or freshness.
  restoredAtSyncAbortVersion?: number;
  // Display-only membership. Never populate the authoritative address index
  // from a scene projection, which can omit hidden/filtered source tokens.
  restoredTokenIdsByAddress?: Readonly<Record<string, TokenEntityId[]>>;
  rows: TokenAssetsIndexRow[];
  tokenIds: TokenEntityId[];
  defaultVisibleTokenCount: number;
  additionalTokenCount: number;
  lowValueTokenCount: number;
  additionalCoreUsdValue: number;
  lowValueTokenPreviewLogoUrls: string[];
  lpLowValueTokenPreviewLogoUrls: string[];
  hasAdditionalTokens: boolean;
  hasLpTokens: boolean;
  segments: TokenAssetsIndexSegments;
};

export type TokenAssetsIndexSegment = {
  rows: TokenAssetsIndexRow[];
  tokenIds: TokenEntityId[];
};

export type TokenAssetsIndexSegments = {
  primary: TokenAssetsIndexSegment;
  additionalDefault: TokenAssetsIndexSegment;
  additionalLp: TokenAssetsIndexSegment;
  lowValueDefault: TokenAssetsIndexSegment;
  lowValueLp: TokenAssetsIndexSegment;
};

const TOKEN_ASSETS_INDEX_SEGMENT_KEYS: Array<keyof TokenAssetsIndexSegments> = [
  'primary',
  'additionalDefault',
  'additionalLp',
  'lowValueDefault',
  'lowValueLp',
];

export type TokenGroupResourceValue = {
  groupKey: string;
  primaryTokenId: TokenEntityId;
  memberTokenIds: TokenEntityId[];
  summary: ITokenItem;
};

const TOKEN_ENTITY_RESOURCE_FAMILY = 'token.entity';
const TOKEN_GROUP_RESOURCE_FAMILY = 'token.group';
export const EMPTY_TOKEN_ENTITY_IDS: TokenEntityId[] = [];
const EMPTY_STRING_LIST: string[] = [];
const EMPTY_TOKEN_ASSETS_INDEX_ROWS: TokenAssetsIndexRow[] = [];
const EMPTY_TOKEN_SELECT_INDEX_ROWS: TokenSelectIndexRow[] = [];
const EMPTY_TOKEN_ASSETS_INDEX_SEGMENT: TokenAssetsIndexSegment = {
  rows: EMPTY_TOKEN_ASSETS_INDEX_ROWS,
  tokenIds: EMPTY_TOKEN_ENTITY_IDS,
};
export const EMPTY_TOKEN_ASSETS_INDEX_SEGMENTS: TokenAssetsIndexSegments = {
  primary: EMPTY_TOKEN_ASSETS_INDEX_SEGMENT,
  additionalDefault: EMPTY_TOKEN_ASSETS_INDEX_SEGMENT,
  additionalLp: EMPTY_TOKEN_ASSETS_INDEX_SEGMENT,
  lowValueDefault: EMPTY_TOKEN_ASSETS_INDEX_SEGMENT,
  lowValueLp: EMPTY_TOKEN_ASSETS_INDEX_SEGMENT,
};

export const EMPTY_TOKEN_ASSETS_INDEX_RESULT: TokenAssetsIndexResult = {
  rows: EMPTY_TOKEN_ASSETS_INDEX_ROWS,
  tokenIds: EMPTY_TOKEN_ENTITY_IDS,
  defaultVisibleTokenCount: 0,
  additionalTokenCount: 0,
  lowValueTokenCount: 0,
  additionalCoreUsdValue: 0,
  lowValueTokenPreviewLogoUrls: EMPTY_STRING_LIST,
  lpLowValueTokenPreviewLogoUrls: EMPTY_STRING_LIST,
  hasAdditionalTokens: false,
  hasLpTokens: false,
  segments: EMPTY_TOKEN_ASSETS_INDEX_SEGMENTS,
};

const EMPTY_TOKEN_SELECT_INDEX_RESULT: TokenSelectIndexResult = {
  tokenIds: EMPTY_TOKEN_ENTITY_IDS,
  rows: EMPTY_TOKEN_SELECT_INDEX_ROWS,
};

const createEmptyAssetsIndexResult = (): TokenAssetsIndexResult =>
  EMPTY_TOKEN_ASSETS_INDEX_RESULT;

export const buildTokenEntityId = (
  token: Pick<ITokenItem, 'owner_addr' | 'chain' | 'id'>,
): TokenEntityId =>
  [
    token.owner_addr.toLowerCase(),
    token.chain.toLowerCase(),
    token.id.toLowerCase(),
  ].join(':') as TokenEntityId;

export const getTokenEntityIdAddress = (tokenId: string) =>
  tokenId.split(':', 1)[0] || '';

const getChangedTokenKeys = (
  previousToken: ITokenItem | undefined,
  nextToken: ITokenItem,
) => {
  if (!previousToken) {
    return null;
  }
  if (previousToken === nextToken) {
    return [];
  }

  const changedKeys: Array<keyof ITokenItem> = [];
  const previousKeys = Object.keys(previousToken) as Array<keyof ITokenItem>;
  for (const key of previousKeys) {
    const before = previousToken[key];
    const after = nextToken[key];
    // Skip Object.is for matching fields except signed zero. NaN still falls through.
    if ((before !== after || before === 0) && !Object.is(before, after)) {
      changedKeys.push(key);
    }
  }
  // Most snapshots retain field order. Only check ownership for unmatched
  // keys, preserving the previous-then-new order of the enumerable key union.
  let index = 0;
  for (const field in nextToken) {
    const key = field as keyof ITokenItem;
    if (
      previousKeys[index++] !== key &&
      !Object.prototype.propertyIsEnumerable.call(previousToken, key) &&
      Object.prototype.hasOwnProperty.call(nextToken, key) &&
      !Object.is(previousToken[key], nextToken[key])
    ) {
      changedKeys.push(key);
    }
  }

  return changedKeys;
};

const getTokenListFromTokenMap = (
  tokenListMap: TokenListState['tokenListMap'],
) => Object.values(tokenListMap).flat();

class TokenEntityResourceStore extends ResourceBaseStore<ITokenItem> {
  private readonly tokenChangeListeners = new Set<
    (tokenIds: TokenEntityId[]) => void
  >();
  // Projection validation can check one address revision without scanning its tokens.
  private readonly addressVersions = new Map<string, number>();

  constructor() {
    super(TOKEN_ENTITY_RESOURCE_FAMILY, { mutative: true });
  }

  subscribeTokenChanges = (listener: (tokenIds: TokenEntityId[]) => void) => {
    this.tokenChangeListeners.add(listener);

    return () => {
      this.tokenChangeListeners.delete(listener);
    };
  };

  getAddressVersion = (address: string) =>
    this.addressVersions.get(normalizeAddress(address)) || 0;

  upsertTokens = (
    tokens: ITokenItem[],
    source: ObservableResourceValueSource = 'remote',
    options?: {
      pruneMissing?: boolean;
      pruneMissingAddresses?: Set<string>;
    },
  ) => {
    if (
      !tokens.length &&
      !options?.pruneMissing &&
      !options?.pruneMissingAddresses?.size
    ) {
      return;
    }

    const entries = new Map<TokenEntityId, ITokenItem>();
    tokens.forEach(token => {
      entries.set(buildTokenEntityId(token), token);
    });

    const now = Date.now();
    const prev = this.getState();
    // Build the two next snapshots off-store, copying each map only on its
    // first write. A large remote batch otherwise creates a draft proxy per
    // token and commits every changed field through its proxy traps.
    let valueMap = prev.valueMap;
    let metaMap = prev.metaMap;
    const changedTokenIds: TokenEntityId[] = [];

    entries.forEach((token, tokenId) => {
      const prevToken = prev.valueMap[tokenId];
      const prevMeta = prev.metaMap[tokenId];
      const changedKeys = getChangedTokenKeys(prevToken, token);
      if (prevMeta && prevToken && !changedKeys?.length) {
        return;
      }

      if (!prevToken || changedKeys?.length) {
        if (valueMap === prev.valueMap) {
          valueMap = { ...prev.valueMap };
        }
        if (!prevToken || !changedKeys) {
          valueMap[tokenId] = token;
        } else {
          // Preserve the previous field order and missing-vs-undefined
          // ownership of fields that compared equal.
          const updated = { ...prevToken };
          changedKeys.forEach(key => {
            if (Object.prototype.hasOwnProperty.call(token, key)) {
              updated[key] = token[key] as never;
            } else {
              delete updated[key];
            }
          });
          valueMap[tokenId] = updated;
        }
      }

      if (metaMap === prev.metaMap) {
        metaMap = { ...prev.metaMap };
      }
      metaMap[tokenId] = {
        family: TOKEN_ENTITY_RESOURCE_FAMILY,
        resourceKey: tokenId,
        hasValue: true,
        version: Math.max(prevMeta?.version || 0, 0) + 1,
        sourceOfCurrentValue: source,
        isHydrating: false,
        isFetchingRemote: false,
        persistStatus: prevMeta?.persistStatus || 'idle',
        localTargets: prevMeta?.localTargets || [],
        activeRemoteRequestId: undefined,
        lastHydratedAt: source === 'hydrate' ? now : prevMeta?.lastHydratedAt,
        lastRemoteAt: source === 'remote' ? now : prevMeta?.lastRemoteAt,
        lastPersistAt: prevMeta?.lastPersistAt,
        lastError: prevMeta?.lastError,
      };
      changedTokenIds.push(tokenId);
    });

    const pruneMissingAddresses = options?.pruneMissingAddresses;
    if (options?.pruneMissing || pruneMissingAddresses?.size) {
      const prune = (tokenId: string) => {
        if (
          entries.has(tokenId as TokenEntityId) ||
          (!options?.pruneMissing &&
            !pruneMissingAddresses?.has(getTokenEntityIdAddress(tokenId)))
        ) {
          return;
        }
        if (prev.valueMap[tokenId]) {
          if (valueMap === prev.valueMap) {
            valueMap = { ...prev.valueMap };
          }
          delete valueMap[tokenId];
        }
        if (prev.metaMap[tokenId]) {
          if (metaMap === prev.metaMap) {
            metaMap = { ...prev.metaMap };
          }
          delete metaMap[tokenId];
        }
        changedTokenIds.push(tokenId as TokenEntityId);
      };

      // Keep the value-first removal order, including metadata-only keys,
      // without allocating the union of both complete maps for each address.
      Object.keys(prev.valueMap).forEach(prune);
      Object.keys(prev.metaMap).forEach(tokenId => {
        if (!prev.valueMap[tokenId]) {
          prune(tokenId);
        }
      });
    }

    if (!changedTokenIds.length) {
      return;
    }

    // Update the per-address revisions before notifying store subscribers so
    // selectors that only watch address revisions observe the new value during
    // the same commit, without scanning every token in the address.
    new Set(changedTokenIds.map(getTokenEntityIdAddress)).forEach(address => {
      this.addressVersions.set(
        address,
        (this.addressVersions.get(address) || 0) + 1,
      );
    });

    this.store.setState({ valueMap, metaMap });
    this.tokenChangeListeners.forEach(listener => listener(changedTokenIds));
  };

  syncFromTokenListMap = (
    tokenListMap: TokenListState['tokenListMap'],
    source: ObservableResourceValueSource = 'remote',
  ) => {
    this.upsertTokens(getTokenListFromTokenMap(tokenListMap), source, {
      pruneMissing: true,
    });
  };

  syncAddressesFromTokenListMap = (
    tokenListMap: TokenListState['tokenListMap'],
    addresses: string[],
    source: ObservableResourceValueSource = 'remote',
  ) => {
    const addressSet = normalizeAddressSet(addresses);
    if (!addressSet.size) {
      return;
    }

    const tokens = Array.from(addressSet).flatMap(
      address => tokenListMap[address] || [],
    );
    this.upsertTokens(tokens, source, {
      pruneMissingAddresses: addressSet,
    });
  };

  syncChangedAddressesFromTokenListMap = (
    tokenListMap: TokenListState['tokenListMap'],
    changedAddresses: Set<string>,
    source: ObservableResourceValueSource = 'remote',
  ) => {
    this.syncAddressesFromTokenListMap(
      tokenListMap,
      Array.from(changedAddresses),
      source,
    );
  };
}

class TokenGroupResourceStore extends ResourceBaseStore<TokenGroupResourceValue> {
  constructor() {
    super(TOKEN_GROUP_RESOURCE_FAMILY, { mutative: true });
  }

  upsertGroups = (
    groups: Array<{ groupId: TokenGroupId; value: TokenGroupResourceValue }>,
    source: ObservableResourceValueSource = 'remote',
  ) => {
    if (!groups.length) {
      return;
    }

    const now = Date.now();
    const prev = this.getState();
    const changedGroups: Array<{
      groupId: TokenGroupId;
      value: TokenGroupResourceValue;
      meta: (typeof prev.metaMap)[string];
    }> = [];

    groups.forEach(({ groupId, value }) => {
      const prevValue = prev.valueMap[groupId];
      const prevMeta = prev.metaMap[groupId];
      const isValueChanged =
        !prevValue ||
        prevValue.groupKey !== value.groupKey ||
        prevValue.primaryTokenId !== value.primaryTokenId ||
        prevValue.memberTokenIds.length !== value.memberTokenIds.length ||
        prevValue.memberTokenIds.some(
          (tokenId, index) => tokenId !== value.memberTokenIds[index],
        ) ||
        !!getChangedTokenKeys(prevValue.summary, value.summary)?.length;

      if (!prevMeta || isValueChanged) {
        changedGroups.push({
          groupId,
          value,
          meta: {
            family: TOKEN_GROUP_RESOURCE_FAMILY,
            resourceKey: groupId,
            hasValue: true,
            version: Math.max(prevMeta?.version || 0, 0) + 1,
            sourceOfCurrentValue: source,
            isHydrating: false,
            isFetchingRemote: false,
            persistStatus: prevMeta?.persistStatus || 'idle',
            localTargets: prevMeta?.localTargets || [],
            activeRemoteRequestId: undefined,
            lastHydratedAt:
              source === 'hydrate' ? now : prevMeta?.lastHydratedAt,
            lastRemoteAt: source === 'remote' ? now : prevMeta?.lastRemoteAt,
            lastPersistAt: prevMeta?.lastPersistAt,
            lastError: prevMeta?.lastError,
          },
        });
      }
    });

    if (!changedGroups.length) {
      return;
    }

    this.mutateState(draft => {
      changedGroups.forEach(({ groupId, value, meta }) => {
        draft.valueMap[groupId] = value;
        draft.metaMap[groupId] = meta;
      });
    });
  };
}

export const tokenEntityResourceStore = new TokenEntityResourceStore();
export const tokenGroupResourceStore = new TokenGroupResourceStore();

export const useTokenEntity = (tokenId?: TokenEntityId) =>
  tokenEntityResourceStore.useValue(tokenId);

export const useTokenGroup = (groupId?: TokenGroupId) =>
  tokenGroupResourceStore.useValue(groupId);

export const getTokenAssetsIndexRowKey = (row: TokenAssetsIndexRow) => {
  if (row.type === 'group') {
    return `group-${row.groupId}`;
  }
  return `token-${row.tokenId}`;
};

export const getTokenSelectIndexRowKey = (row: TokenSelectIndexRow) =>
  `token-${row.tokenId}`;

const getTokenRuntimeGroupItems = (token: ITokenItem) =>
  (token as { groupItems?: ITokenItem[] }).groupItems;

const getTokenRuntimeGroupKey = (token: ITokenItem) =>
  (token as { groupKey?: string }).groupKey;

const stripTokenRuntimeGroupFields = (token: ITokenItem): ITokenItem => {
  const rest = {
    ...(token as ITokenItem & {
      groupItems?: ITokenItem[];
      groupKey?: string;
    }),
  };
  delete rest.groupItems;
  delete rest.groupKey;

  return rest;
};

const buildTokenGroupId = (
  listKey: string,
  token: ITokenItem,
): TokenGroupId => {
  const groupKey = getTokenRuntimeGroupKey(token) || buildTokenEntityId(token);
  return `${listKey}::${groupKey}` as TokenGroupId;
};

const buildStableTokenEntityIds = (
  tokens: ITokenItem[],
  previousIds?: TokenEntityId[],
) => {
  if (!tokens.length) {
    return previousIds?.length ? EMPTY_TOKEN_ENTITY_IDS : previousIds || [];
  }

  const canReusePrevious = previousIds?.length === tokens.length;
  let nextIds: TokenEntityId[] | undefined = canReusePrevious ? undefined : [];

  tokens.forEach((token, index) => {
    const tokenId = buildTokenEntityId(token);
    if (canReusePrevious && !nextIds) {
      if (previousIds![index] === tokenId) {
        return;
      }
      nextIds = previousIds!.slice(0, index);
    }
    nextIds!.push(tokenId);
  });

  return nextIds || previousIds!;
};

const buildStableStringList = (list: string[], previousList?: string[]) => {
  if (!list.length) {
    return previousList?.length ? EMPTY_STRING_LIST : previousList || [];
  }

  const canReusePrevious = previousList?.length === list.length;
  let nextList: string[] | undefined = canReusePrevious ? undefined : [];

  list.forEach((item, index) => {
    if (canReusePrevious && !nextList) {
      if (previousList![index] === item) {
        return;
      }
      nextList = previousList!.slice(0, index);
    }
    nextList!.push(item);
  });

  return nextList || previousList!;
};

const buildStableTokenEntityIdList = (
  tokenIds: TokenEntityId[],
  previousIds?: TokenEntityId[],
) => {
  if (!tokenIds.length) {
    return previousIds?.length ? EMPTY_TOKEN_ENTITY_IDS : previousIds || [];
  }

  const canReusePrevious = previousIds?.length === tokenIds.length;
  let nextIds: TokenEntityId[] | undefined = canReusePrevious ? undefined : [];

  tokenIds.forEach((tokenId, index) => {
    if (canReusePrevious && !nextIds) {
      if (previousIds![index] === tokenId) {
        return;
      }
      nextIds = previousIds!.slice(0, index);
    }
    nextIds!.push(tokenId);
  });

  return nextIds || previousIds!;
};

const buildTokenStaticIndexItem = (token: ITokenItem): TokenStaticIndexItem => {
  const id = token.id || '';
  const symbol = token.symbol || '';

  return {
    tokenId: buildTokenEntityId(token),
    ownerAddr: normalizeAddress(token.owner_addr),
    chain: token.chain,
    id,
    symbol,
    isCore: token.is_core,
    isVerified: token.is_verified,
    isSuspicious: token.is_suspicious,
    protocolId: token.protocol_id,
    searchText: `${id.toLowerCase()} ${symbol.toLowerCase()}`,
  };
};

const isTokenStaticIndexItemSame = (
  previousItem: TokenStaticIndexItem | undefined,
  nextItem: TokenStaticIndexItem,
) => {
  if (!previousItem) {
    return false;
  }

  return (
    previousItem.tokenId === nextItem.tokenId &&
    previousItem.ownerAddr === nextItem.ownerAddr &&
    previousItem.chain === nextItem.chain &&
    previousItem.id === nextItem.id &&
    previousItem.symbol === nextItem.symbol &&
    previousItem.isCore === nextItem.isCore &&
    previousItem.isVerified === nextItem.isVerified &&
    previousItem.isSuspicious === nextItem.isSuspicious &&
    previousItem.protocolId === nextItem.protocolId &&
    previousItem.searchText === nextItem.searchText
  );
};

type TokenIndexState = {
  addressTokenIds: Record<string, TokenEntityId[]>;
  addressVersions: Record<string, number>;
  tokenStaticMap: Record<string, TokenStaticIndexItem>;
  syncAddressTokens(address: string, tokens: ITokenItem[]): void;
  syncFromTokenListMap(
    tokenListMap: TokenListState['tokenListMap'],
    addresses?: string[],
  ): void;
};

export const useTokenIndexStore = zCreate(
  zMutative<TokenIndexState>((set, get) => ({
    addressTokenIds: {},
    addressVersions: {},
    tokenStaticMap: {},
    syncAddressTokens(address, tokens) {
      const normalizedAddress = normalizeAddress(address);
      get().syncFromTokenListMap({ [normalizedAddress]: tokens }, [
        normalizedAddress,
      ]);
    },
    syncFromTokenListMap(tokenListMap, addresses) {
      const addressSet = addresses
        ? normalizeAddressSet(addresses)
        : new Set(Object.keys(tokenListMap).map(normalizeAddress));

      const currentState = get();
      // 跳过尚未水合且未建立索引的地址，避免把空快照写入索引并清空冷启动投影
      const targetAddresses = Array.from(addressSet).filter(
        address =>
          Object.prototype.hasOwnProperty.call(tokenListMap, address) ||
          Object.prototype.hasOwnProperty.call(
            currentState.addressTokenIds,
            address,
          ),
      );
      if (!targetAddresses.length) {
        return;
      }
      const updates = new Map<
        string,
        {
          nextTokenIds: TokenEntityId[];
          nextStaticItems: Map<string, TokenStaticIndexItem>;
          removedIds: string[];
        }
      >();
      targetAddresses.forEach(address => {
        const tokens = tokenListMap[address] || [];
        const nextTokenIds = buildStableTokenEntityIds(
          sortByUsdValueDesc(tokens),
          currentState.addressTokenIds[address],
        );
        // Keep duplicate ids in the sorted list, but the last input owns the
        // static fields, just as it does in the entity store.
        const nextStaticItems = new Map<string, TokenStaticIndexItem>();
        tokens.forEach(token => {
          const item = buildTokenStaticIndexItem(token);
          nextStaticItems.set(item.tokenId, item);
        });
        updates.set(address, { nextTokenIds, nextStaticItems, removedIds: [] });
      });
      // Include orphaned static entries, scanning the original map once per batch.
      Object.keys(currentState.tokenStaticMap).forEach(tokenId => {
        const update = updates.get(getTokenEntityIdAddress(tokenId));
        if (update && !update.nextStaticItems.has(tokenId)) {
          update.removedIds.push(tokenId);
        }
      });

      set(draft => {
        updates.forEach(
          ({ nextTokenIds, nextStaticItems, removedIds }, address) => {
            let didChange = !!removedIds.length;
            // Draft arrays are proxies even when the original ids were reused.
            if (currentState.addressTokenIds[address] !== nextTokenIds) {
              draft.addressTokenIds[address] = nextTokenIds;
              didChange = true;
            }

            nextStaticItems.forEach(item => {
              if (
                !isTokenStaticIndexItemSame(
                  currentState.tokenStaticMap[item.tokenId],
                  item,
                )
              ) {
                draft.tokenStaticMap[item.tokenId] = item;
                didChange = true;
              }
            });

            removedIds.forEach(tokenId => {
              delete draft.tokenStaticMap[tokenId];
            });

            if (didChange) {
              draft.addressVersions[address] =
                (draft.addressVersions[address] || 0) + 1;
            }
          },
        );
      });
    },
  })),
);

const getTokenSelectSearchScore = (
  item: TokenStaticIndexItem,
  keyword: string,
) => {
  const idLower = item.id.toLowerCase();
  const symbolLower = item.symbol?.toLowerCase() || '';
  const isExactMatch = idLower === keyword || symbolLower === keyword;

  if (isExactMatch && item.isCore) {
    return 4;
  }
  if (isExactMatch && !item.isCore) {
    return 3;
  }
  if (!isExactMatch && item.isCore) {
    return 2;
  }
  return 1;
};

const isTokenStaticMatchedByKeyword = (
  item: TokenStaticIndexItem,
  keyword: string,
) => {
  if (item.isVerified === false) {
    return false;
  }
  if (item.isCore === false && !item.protocolId) {
    return false;
  }
  return item.searchText.includes(keyword);
};

export const selectTokenIdsForTokenSelector = (
  state: Pick<TokenIndexState, 'addressTokenIds' | 'tokenStaticMap'>,
  addresses: string[],
  chainServerId?: string,
  keyword?: string,
  isLpTokenEnabled?: boolean,
) => {
  const tokenIds = normalizeAddresses(addresses).flatMap(
    address => state.addressTokenIds[address] || EMPTY_TOKEN_ENTITY_IDS,
  );
  const normalizedKeyword = keyword?.trim().toLowerCase();
  const seen = new Set<TokenEntityId>();
  const matchedIds: TokenEntityId[] = [];

  tokenIds.forEach(tokenId => {
    if (seen.has(tokenId)) {
      return;
    }
    seen.add(tokenId);

    const item = state.tokenStaticMap[tokenId];
    if (!item) {
      return;
    }
    if (chainServerId && item.chain !== chainServerId) {
      return;
    }

    if (normalizedKeyword) {
      if (!isTokenStaticMatchedByKeyword(item, normalizedKeyword)) {
        return;
      }
      matchedIds.push(tokenId);
      return;
    }

    if (
      !lpTokenFilter(
        {
          is_core: item.isCore,
          is_verified: item.isVerified,
          is_suspicious: item.isSuspicious,
          protocol_id: item.protocolId,
        },
        isLpTokenEnabled,
      )
    ) {
      return;
    }
    matchedIds.push(tokenId);
  });

  if (!normalizedKeyword) {
    return matchedIds;
  }

  return matchedIds.sort((a, b) => {
    const aItem = state.tokenStaticMap[a]!;
    const bItem = state.tokenStaticMap[b]!;
    const aScore = getTokenSelectSearchScore(aItem, normalizedKeyword);
    const bScore = getTokenSelectSearchScore(bItem, normalizedKeyword);

    if (aScore !== bScore) {
      return bScore - aScore;
    }
    if (aItem.isSuspicious !== bItem.isSuspicious) {
      return aItem.isSuspicious ? 1 : -1;
    }
    return 0;
  });
};

export const buildTokenSelectIndexRowsFromIds = (
  tokenIds: TokenEntityId[],
): TokenSelectIndexRow[] => {
  if (!tokenIds.length) {
    return EMPTY_TOKEN_SELECT_INDEX_ROWS;
  }
  return tokenIds.map(tokenId => ({
    type: 'token',
    tokenId,
  }));
};

const buildStableTokenSelectIndexRowsFromIds = (
  tokenIds: TokenEntityId[],
  previousRows?: TokenSelectIndexRow[],
): TokenSelectIndexRow[] => {
  if (!tokenIds.length) {
    return previousRows?.length
      ? EMPTY_TOKEN_SELECT_INDEX_ROWS
      : previousRows || EMPTY_TOKEN_SELECT_INDEX_ROWS;
  }

  const canReusePrevious = previousRows?.length === tokenIds.length;
  let nextRows: TokenSelectIndexRow[] | undefined = canReusePrevious
    ? undefined
    : [];

  tokenIds.forEach((tokenId, index) => {
    if (canReusePrevious && !nextRows) {
      if (previousRows![index]?.tokenId === tokenId) {
        return;
      }
      nextRows = previousRows!.slice(0, index);
    }
    nextRows!.push({
      type: 'token',
      tokenId,
    });
  });

  return nextRows || previousRows!;
};

const buildTokenSelectIndexResultFromIds = (
  tokenIds: TokenEntityId[],
  previousResult?: TokenSelectIndexResult,
): TokenSelectIndexResult => {
  if (!tokenIds.length) {
    return previousResult?.tokenIds.length
      ? EMPTY_TOKEN_SELECT_INDEX_RESULT
      : previousResult || EMPTY_TOKEN_SELECT_INDEX_RESULT;
  }

  const stableTokenIds = buildStableTokenEntityIdList(
    tokenIds,
    previousResult?.tokenIds,
  );
  const rows = buildStableTokenSelectIndexRowsFromIds(
    stableTokenIds,
    previousResult?.rows,
  );

  if (
    previousResult &&
    previousResult.tokenIds === stableTokenIds &&
    previousResult.rows === rows
  ) {
    return previousResult;
  }

  return {
    tokenIds: stableTokenIds,
    rows,
  };
};

const getTokenSelectIndexCacheKey = ({
  addresses,
  chainServerId,
  keyword,
  isLpTokenEnabled,
}: {
  addresses: string[];
  chainServerId?: string;
  keyword?: string;
  isLpTokenEnabled?: boolean;
}) =>
  `${getOrderedAddressesKey(addresses)}::${chainServerId ?? ''}::${
    keyword?.trim().toLowerCase() ?? ''
  }::${isLpTokenEnabled ? '1' : '0'}`;

const getTokenIndexAddressVersionKey = (
  state: Pick<TokenIndexState, 'addressVersions'>,
  addresses: string[],
) =>
  normalizeAddresses(addresses)
    .map(address => `${address}:${state.addressVersions[address] || 0}`)
    .join('|');

const getMultiTokenAssetsSourceVersionKey = (
  state: Pick<TokenIndexState, 'addressVersions'>,
  addresses: string[],
) =>
  normalizeAddresses(addresses)
    .map(
      address =>
        `${address}:${
          state.addressVersions[address] || 0
        }:${tokenEntityResourceStore.getAddressVersion(address)}`,
    )
    .join('|');

const tokenSelectIndexResultCache: Record<
  string,
  {
    addressVersionKey: string;
    result: TokenSelectIndexResult;
  }
> = {};
const TOKEN_SELECT_INDEX_RESULT_CACHE_LIMIT = 80;

const setTokenSelectIndexResultCache = (
  cacheKey: string,
  value: {
    addressVersionKey: string;
    result: TokenSelectIndexResult;
  },
) => {
  tokenSelectIndexResultCache[cacheKey] = value;

  const cacheKeys = Object.keys(tokenSelectIndexResultCache);
  if (cacheKeys.length <= TOKEN_SELECT_INDEX_RESULT_CACHE_LIMIT) {
    return;
  }

  delete tokenSelectIndexResultCache[cacheKeys[0]!];
};

export const selectTokenSelectIndexResult = (
  state: Pick<
    TokenIndexState,
    'addressTokenIds' | 'addressVersions' | 'tokenStaticMap'
  >,
  addresses: string[],
  chainServerId?: string,
  keyword?: string,
  isLpTokenEnabled?: boolean,
): TokenSelectIndexResult => {
  if (!addresses.length) {
    return EMPTY_TOKEN_SELECT_INDEX_RESULT;
  }

  const cacheKey = getTokenSelectIndexCacheKey({
    addresses,
    chainServerId,
    keyword,
    isLpTokenEnabled,
  });
  const addressVersionKey = getTokenIndexAddressVersionKey(state, addresses);
  const cached = tokenSelectIndexResultCache[cacheKey];

  if (cached?.addressVersionKey === addressVersionKey) {
    return cached.result;
  }

  const tokenIds = selectTokenIdsForTokenSelector(
    state,
    addresses,
    chainServerId,
    keyword,
    isLpTokenEnabled,
  );
  const result = buildTokenSelectIndexResultFromIds(tokenIds, cached?.result);

  setTokenSelectIndexResultCache(cacheKey, {
    addressVersionKey,
    result,
  });

  return result;
};

const isTokenAssetsIndexRowSame = (
  row: TokenAssetsIndexRow | undefined,
  nextType: TokenAssetsIndexRow['type'],
  nextId: TokenEntityId | TokenGroupId,
) => {
  if (!row || row.type !== nextType) {
    return false;
  }
  return row.type === 'group' ? row.groupId === nextId : row.tokenId === nextId;
};

const buildTokenAssetsIndexRows = (
  tokens: ITokenItem[],
  listKey?: string,
  previousRows?: TokenAssetsIndexRow[],
) => {
  if (!tokens.length) {
    return previousRows?.length
      ? EMPTY_TOKEN_ASSETS_INDEX_ROWS
      : previousRows || [];
  }

  const groups: Array<{
    groupId: TokenGroupId;
    value: TokenGroupResourceValue;
  }> = [];
  const canReusePrevious = previousRows?.length === tokens.length;
  let nextRows: TokenAssetsIndexRow[] | undefined = canReusePrevious
    ? undefined
    : [];

  tokens.forEach((token, index) => {
    const groupItems = getTokenRuntimeGroupItems(token);

    if (listKey && groupItems?.length) {
      const groupId = buildTokenGroupId(listKey, token);
      const memberTokenIds = groupItems.map(buildTokenEntityId);
      groups.push({
        groupId,
        value: {
          groupKey: getTokenRuntimeGroupKey(token) || groupId,
          primaryTokenId: buildTokenEntityId(token),
          memberTokenIds,
          summary: stripTokenRuntimeGroupFields(token),
        },
      });

      if (canReusePrevious && !nextRows) {
        if (isTokenAssetsIndexRowSame(previousRows![index], 'group', groupId)) {
          return;
        }
        nextRows = previousRows!.slice(0, index);
      }

      nextRows!.push({
        type: 'group',
        groupId,
      });
      return;
    }

    const tokenId = buildTokenEntityId(token);
    if (canReusePrevious && !nextRows) {
      if (isTokenAssetsIndexRowSame(previousRows![index], 'token', tokenId)) {
        return;
      }
      nextRows = previousRows!.slice(0, index);
    }

    nextRows!.push({
      type: 'token',
      tokenId,
    });
  });

  if (groups.length) {
    const groupTokens = tokens.flatMap(token => {
      return getTokenRuntimeGroupItems(token) || [];
    });
    tokenEntityResourceStore.upsertTokens(groupTokens);
    tokenGroupResourceStore.upsertGroups(groups);
  }

  return nextRows || previousRows!;
};

const buildTokenAssetsIndexSegment = (
  tokens: ITokenItem[],
  listKey: string | undefined,
  segmentKey: keyof TokenAssetsIndexSegments,
  previousSegment?: TokenAssetsIndexSegment,
): TokenAssetsIndexSegment => {
  const rows = buildTokenAssetsIndexRows(
    tokens,
    listKey ? `${listKey}::${segmentKey}` : undefined,
    previousSegment?.rows,
  );
  const tokenIds = buildStableTokenEntityIds(tokens, previousSegment?.tokenIds);

  if (
    previousSegment &&
    previousSegment.rows === rows &&
    previousSegment.tokenIds === tokenIds
  ) {
    return previousSegment;
  }

  return { rows, tokenIds };
};

const buildTokenAssetsIndexSegments = (
  sourceSections: TokenAssetsProjectionSourceSections,
  listKey: string | undefined,
  previousSegments?: TokenAssetsIndexSegments,
): TokenAssetsIndexSegments => {
  const segments: TokenAssetsIndexSegments = {
    primary: buildTokenAssetsIndexSegment(
      sourceSections.primary,
      listKey,
      'primary',
      previousSegments?.primary,
    ),
    additionalDefault: buildTokenAssetsIndexSegment(
      sourceSections.additionalDefault,
      listKey,
      'additionalDefault',
      previousSegments?.additionalDefault,
    ),
    additionalLp: buildTokenAssetsIndexSegment(
      sourceSections.additionalLp,
      listKey,
      'additionalLp',
      previousSegments?.additionalLp,
    ),
    lowValueDefault: buildTokenAssetsIndexSegment(
      sourceSections.lowValueDefault,
      listKey,
      'lowValueDefault',
      previousSegments?.lowValueDefault,
    ),
    lowValueLp: buildTokenAssetsIndexSegment(
      sourceSections.lowValueLp,
      listKey,
      'lowValueLp',
      previousSegments?.lowValueLp,
    ),
  };

  if (
    previousSegments &&
    previousSegments.primary === segments.primary &&
    previousSegments.additionalDefault === segments.additionalDefault &&
    previousSegments.additionalLp === segments.additionalLp &&
    previousSegments.lowValueDefault === segments.lowValueDefault &&
    previousSegments.lowValueLp === segments.lowValueLp
  ) {
    return previousSegments;
  }

  return segments;
};

const buildTokenAssetsIndexResult = (
  result: TokenAssetsProjectionResult,
  listKey?: string,
  previousResult?: TokenAssetsIndexResult,
): TokenAssetsIndexResult => {
  const rows = buildTokenAssetsIndexRows(
    result.tokens,
    listKey,
    previousResult?.rows,
  );
  const segments = buildTokenAssetsIndexSegments(
    result.sourceSections,
    listKey,
    previousResult?.segments,
  );

  const nextResult = {
    rows,
    tokenIds: buildStableTokenEntityIds(
      result.tokens,
      previousResult?.tokenIds,
    ),
    defaultVisibleTokenCount: result.defaultVisibleTokenCount,
    additionalTokenCount: result.additionalTokenCount,
    lowValueTokenCount: result.lowValueTokenCount,
    additionalCoreUsdValue: result.additionalCoreUsdValue,
    lowValueTokenPreviewLogoUrls: buildStableStringList(
      result.lowValueTokenPreviewLogoUrls,
      previousResult?.lowValueTokenPreviewLogoUrls,
    ),
    lpLowValueTokenPreviewLogoUrls: buildStableStringList(
      result.lpLowValueTokenPreviewLogoUrls,
      previousResult?.lpLowValueTokenPreviewLogoUrls,
    ),
    hasAdditionalTokens: result.hasAdditionalTokens,
    hasLpTokens: result.hasLpTokens,
    segments,
  };

  if (
    previousResult &&
    previousResult.rows === nextResult.rows &&
    previousResult.tokenIds === nextResult.tokenIds &&
    previousResult.defaultVisibleTokenCount ===
      nextResult.defaultVisibleTokenCount &&
    previousResult.additionalTokenCount === nextResult.additionalTokenCount &&
    previousResult.lowValueTokenCount === nextResult.lowValueTokenCount &&
    previousResult.additionalCoreUsdValue ===
      nextResult.additionalCoreUsdValue &&
    previousResult.lowValueTokenPreviewLogoUrls ===
      nextResult.lowValueTokenPreviewLogoUrls &&
    previousResult.lpLowValueTokenPreviewLogoUrls ===
      nextResult.lpLowValueTokenPreviewLogoUrls &&
    previousResult.hasAdditionalTokens === nextResult.hasAdditionalTokens &&
    previousResult.hasLpTokens === nextResult.hasLpTokens &&
    previousResult.segments === nextResult.segments
  ) {
    return previousResult;
  }

  return nextResult;
};

type AggregatedTokenItem = ITokenItem & {
  groupKey: string;
  groupItems: ITokenItem[];
};

const getTokenGroupKey = (token: ITokenItem, mode: TokenDisplayMode) => {
  if (mode === 'bySymbol') {
    const symbolKey = getTokenSymbol(token)?.trim().toLowerCase();
    return symbolKey || `${token.chain}::${token.id}`;
  }
  return `${token.chain}::${token.id}`;
};

const aggregateTokens = (
  tokens: ITokenItem[],
  mode: TokenDisplayMode,
): AggregatedTokenItem[] => {
  const grouped = new Map<string, ITokenItem[]>();
  tokens.forEach(token => {
    const key = getTokenGroupKey(token, mode);
    const list = grouped.get(key);
    if (list) {
      list.push(token);
    } else {
      grouped.set(key, [token]);
    }
  });

  return Array.from(grouped.entries()).map(([groupKey, groupItems]) => {
    const primary = groupItems.reduce((best, item) => {
      const bestValue = best?.usd_value || 0;
      const nextValue = item.usd_value || 0;
      return nextValue > bestValue ? item : best;
    }, groupItems[0])!;

    const totalAmount = groupItems.reduce(
      (sum, item) => sum + (item.amount || 0),
      0,
    );
    const totalUsdValue = groupItems.reduce(
      (sum, item) => sum + (item.usd_value || 0),
      0,
    );

    return {
      ...primary,
      amount: totalAmount,
      usd_value: totalUsdValue,
      groupKey,
      groupItems,
    };
  });
};

const computeMultiAssetsFromTokens = (
  allTokens: ITokenItem[],
  chainServerId?: string,
  isLpTokenEnabled?: boolean,
  tokenDisplayMode?: TokenDisplayMode,
): TokenAssetsProjectionResult => {
  const tokens = chainServerId
    ? allTokens.filter(item => item.chain === chainServerId)
    : allTokens;
  const lowValueTokens: ITokenItem[] = [];
  const nonRiskTokens = tokens.filter(token => {
    const usdValue = token.usd_value || 0;
    const isLowValueToken = token.is_core === null && usdValue === 0;
    const isRiskToken = token.is_verified === false || token.is_suspicious;
    if (!isRiskToken && isLowValueToken) {
      lowValueTokens.push(token);
    }
    return !isRiskToken && !isLowValueToken;
  });
  const displayMode = tokenDisplayMode || 'byAddress';
  const aggregatedNonRiskTokens =
    displayMode === 'byAddress'
      ? nonRiskTokens
      : aggregateTokens(nonRiskTokens, displayMode);
  const aggregatedLowValueTokens =
    displayMode === 'byAddress'
      ? lowValueTokens
      : aggregateTokens(lowValueTokens, displayMode);

  return buildVisibleTokenAssetsResult(
    aggregatedNonRiskTokens,
    aggregatedLowValueTokens,
    isLpTokenEnabled,
  );
};

export const buildMultiAssetsIndexFromTokenIds = (
  tokenIds: TokenEntityId[],
  chainServerId?: string,
  isLpTokenEnabled?: boolean,
  tokenDisplayMode?: TokenDisplayMode,
  listKey?: string,
  previousResult?: TokenAssetsIndexResult,
  includeToken?: (token: ITokenItem) => boolean,
): TokenAssetsIndexResult => {
  if (!tokenIds.length) {
    return createEmptyAssetsIndexResult();
  }

  const tokens = tokenIds
    .map(tokenId => tokenEntityResourceStore.getValue(tokenId))
    .filter(
      (token): token is ITokenItem =>
        !!token && (!includeToken || includeToken(token)),
    );

  return buildTokenAssetsIndexResult(
    computeMultiAssetsFromTokens(
      tokens,
      chainServerId,
      isLpTokenEnabled,
      tokenDisplayMode,
    ),
    listKey,
    previousResult,
  );
};

const partitionSingleAssetsTokens = (
  tokens: ITokenItem[],
  chainServerId?: string,
) => {
  const filteredTokens = tokens.filter(
    token => !chainServerId || token.chain === chainServerId,
  );
  const deferredCandidates: ITokenItem[] = [];
  const defaultProjectionCandidates = filteredTokens.filter(token => {
    const usdValue = token.usd_value || 0;
    const isZeroCore = !!token.is_core && usdValue === 0;
    const shouldDefer =
      token.is_verified === false ||
      (usdValue === 0 && !isZeroCore) ||
      token.is_suspicious;
    if (shouldDefer) {
      deferredCandidates.push(token);
    }
    return !shouldDefer;
  });

  return { defaultProjectionCandidates, deferredCandidates };
};

const computeSingleAssetsFromTokens = (
  tokens: ITokenItem[],
  chainServerId?: string,
  isLpTokenEnabled?: boolean,
): TokenAssetsProjectionResult => {
  const { defaultProjectionCandidates, deferredCandidates } =
    partitionSingleAssetsTokens(tokens, chainServerId);

  return buildVisibleTokenAssetsResult(
    defaultProjectionCandidates,
    deferredCandidates,
    isLpTokenEnabled,
  );
};

export const buildSingleAssetsEligibleTokenIdsFromTokenIds = (
  tokenIds: TokenEntityId[],
  chainServerId?: string,
) => {
  const tokens = tokenIds
    .map(tokenId => tokenEntityResourceStore.getValue(tokenId))
    .filter((token): token is ITokenItem => !!token);
  const { defaultProjectionCandidates, deferredCandidates } =
    partitionSingleAssetsTokens(tokens, chainServerId);
  const {
    defaultVisibleTokens,
    defaultAdditionalTokens,
    defaultLowValueTokens,
  } = buildDefaultTokenProjectionSections(
    defaultProjectionCandidates,
    deferredCandidates,
  );

  return defaultVisibleTokens
    .concat(defaultAdditionalTokens, defaultLowValueTokens)
    .map(buildTokenEntityId);
};

export const buildSingleAssetsIndexFromTokenIds = (
  tokenIds: TokenEntityId[],
  chainServerId?: string,
  isLpTokenEnabled?: boolean,
  previousResult?: TokenAssetsIndexResult,
  includeToken?: (token: ITokenItem) => boolean,
): TokenAssetsIndexResult => {
  if (!tokenIds.length) {
    return createEmptyAssetsIndexResult();
  }

  const tokens = tokenIds
    .map(tokenId => tokenEntityResourceStore.getValue(tokenId))
    .filter(
      (token): token is ITokenItem =>
        !!token && (!includeToken || includeToken(token)),
    );

  return buildTokenAssetsIndexResult(
    computeSingleAssetsFromTokens(tokens, chainServerId, isLpTokenEnabled),
    undefined,
    previousResult,
  );
};

type TokenAssetsIndexStoreState = {
  // Keep full results for persistence; these display results only exclude removed tokens.
  singleDisplayAssetsResultByKey: Record<string, TokenAssetsIndexResult>;
  multiDisplayAssetsResultByKey: Record<string, TokenAssetsIndexResult>;
  singleAssetsResultByKey: Record<string, TokenAssetsIndexResult>;
  multiAssetsResultByKey: Record<string, TokenAssetsIndexResult>;
  singleAssetsAvailabilityByKey: Record<string, AssetProjectionAvailability>;
  multiAssetsAvailabilityByKey: Record<string, AssetProjectionAvailability>;
  singleAssetsConfigByKey: Record<string, SingleTokenAssetsIndexConfig>;
  multiAssetsConfigByKey: Record<string, MultiTokenAssetsIndexConfig>;
  syncSingleAssetsResult(input: {
    key: string;
    address: string;
    tokenIds: TokenEntityId[];
    chainServerId?: string;
    isLpTokenEnabled?: boolean;
  }): void;
  ensureSingleAssetsResult(input: SingleTokenAssetsProjectionInput): string;
  ensureMultiAssetsResult(input: MultiTokenAssetsProjectionInput): string;
  syncSingleAssetsResultsForAddresses(addresses: string[]): void;
  syncMultiAssetsResultsForAddresses(addresses: string[]): void;
  syncMultiAssetsResult(input: {
    key: string;
    addresses: string[];
    tokenIds: TokenEntityId[];
    chainServerId?: string;
    isLpTokenEnabled?: boolean;
    tokenDisplayMode?: TokenDisplayMode;
  }): void;
  syncChangedTokenAssetsResults(tokenIds: TokenEntityId[]): void;
};

type SingleTokenAssetsIndexConfig = {
  key: string;
  address: string;
  tokenIds: TokenEntityId[];
  chainServerId?: string;
  isLpTokenEnabled?: boolean;
};

type MultiTokenAssetsIndexConfig = {
  key: string;
  addresses: string[];
  tokenIds: TokenEntityId[];
  sourceVersionKey: string;
  chainServerId?: string;
  isLpTokenEnabled?: boolean;
  tokenDisplayMode?: TokenDisplayMode;
};

type TokenProjectionScene = 'single-address' | 'multi-address';
const TOKEN_ASSET_PROJECTION_RULE_VERSION = 4;
const TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_MODE = 'staged-v1';
const TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_BATCH_SIZE = 200;

const getTokenAssetsProjectionAvailability = (
  config:
    | SingleTokenAssetsIndexConfig
    | MultiTokenAssetsIndexConfig
    | undefined,
  result: TokenAssetsIndexResult | undefined,
  isRestoring = false,
) => {
  const addresses = config
    ? 'address' in config
      ? [config.address]
      : config.addresses
    : [];

  return resolveAssetProjectionAvailability({
    hasProjection: !!config && !!result,
    hasData: !!result?.rows.length || !!result?.hasLpTokens,
    hasCompleteSource:
      !!config &&
      hasConfirmedAssetProjectionSources(
        addresses,
        tokenListStore.getState().sourceSnapshotReadyByAddress,
      ),
    isRestoring,
  });
};

const getRestoredTokenProjectionAddresses = (addresses: string[]) => {
  const restoredAddresses = new Set<string>();
  if (!addresses.length) {
    return restoredAddresses;
  }

  const candidates = new Set(addresses);
  const retainAddress = (address: string) => {
    if (candidates.delete(address)) {
      restoredAddresses.add(address);
    }
  };
  const state = useTokenAssetsIndexStore.getState();
  const syncAbortVersion = getSyncAbortVersion();
  // Only inspect registered scene metadata once per cache response. Warm
  // snapshots bypass this entirely; no token rows or entity maps are scanned.
  for (const config of Object.values(state.singleAssetsConfigByKey)) {
    const result = state.singleAssetsResultByKey[config.key];
    if (result?.restoredAtSyncAbortVersion === syncAbortVersion) {
      retainAddress(config.address);
      if (!candidates.size) {
        return restoredAddresses;
      }
    }
  }
  for (const config of Object.values(state.multiAssetsConfigByKey)) {
    const result = state.multiAssetsResultByKey[config.key];
    if (result?.restoredAtSyncAbortVersion === syncAbortVersion) {
      config.addresses.forEach(retainAddress);
      if (!candidates.size) {
        return restoredAddresses;
      }
    }
  }
  return restoredAddresses;
};

export const getTokenSnapshotsForAddresses = (
  addresses: string[],
): ITokenItem[] => {
  const caredAddressSet = normalizeAddressSet(addresses);
  if (!caredAddressSet.size) {
    return [];
  }

  const tokenListMap = tokenListStore.getState().tokenListMap;
  const tokens: ITokenItem[] = [];
  const fallbackAddresses = new Set<string>();

  caredAddressSet.forEach(address => {
    const list = tokenListMap[address];
    if (Array.isArray(list)) {
      if (list.length) {
        tokens.push(...list);
      }
      return;
    }
    fallbackAddresses.add(address);
  });
  if (!fallbackAddresses.size) {
    return tokens;
  }

  const state = useTokenAssetsIndexStore.getState();
  const syncAbortVersion = getSyncAbortVersion();
  const fallbackTokenIds = new Set<TokenEntityId>();

  Object.values(state.multiAssetsConfigByKey).forEach(config => {
    if (config.chainServerId) {
      return;
    }
    const result = state.multiAssetsResultByKey[config.key];
    if (
      result?.restoredAtSyncAbortVersion !== syncAbortVersion ||
      !result.restoredTokenIdsByAddress
    ) {
      return;
    }
    config.addresses.forEach(address => {
      const normalizedAddress = normalizeAddress(address);
      if (!fallbackAddresses.has(normalizedAddress)) {
        return;
      }
      result.restoredTokenIdsByAddress?.[normalizedAddress]?.forEach(
        tokenId => {
          fallbackTokenIds.add(tokenId);
        },
      );
    });
  });

  fallbackTokenIds.forEach(tokenId => {
    const token = tokenEntityResourceStore.getValue(tokenId);
    if (token) {
      tokens.push(token);
    }
  });

  return tokens;
};

const parsePersistedStringList = (value: unknown) => {
  if (
    !Array.isArray(value) ||
    !value.every(item => item == null || typeof item === 'string')
  ) {
    return null;
  }

  // Older JSON snapshots can contain null where an in-memory optional logo
  // was undefined. The preview is cosmetic, so keep the projection usable.
  return value.filter((item): item is string => typeof item === 'string');
};

// 校验视图是否具备完整源数据：从本地恢复的当期投影本身已覆盖全部地址（含空钱包/单地址），新拼视图需全部地址均已建立内存索引
const hasCompleteTokenProjectionSources = (
  addresses: string[],
  result?: TokenAssetsIndexResult,
) => {
  if (result?.restoredAtSyncAbortVersion === getSyncAbortVersion()) {
    return true;
  }
  const addressTokenIds = useTokenIndexStore.getState().addressTokenIds;
  return addresses.every(address =>
    Object.prototype.hasOwnProperty.call(
      addressTokenIds,
      normalizeAddress(address),
    ),
  );
};

const scheduleTokenAssetsProjectionPersistence = (
  key: string,
  scene: TokenProjectionScene,
  result: TokenAssetsIndexResult,
  tokenDisplayMode: TokenDisplayMode = 'byAddress',
) => {
  const state = useTokenAssetsIndexStore.getState();
  const config =
    scene === 'single-address'
      ? state.singleAssetsConfigByKey[key]
      : state.multiAssetsConfigByKey[key];
  if (!config) {
    return;
  }
  const addresses = 'address' in config ? [config.address] : config.addresses;
  if (!hasCompleteTokenProjectionSources(addresses, result)) {
    return;
  }
  const isSourceSnapshotReady = hasConfirmedAssetProjectionSources(
    addresses,
    tokenListStore.getState().sourceSnapshotReadyByAddress,
  );
  if (!result.rows.length && !isSourceSnapshotReady) {
    return;
  }

  tokenProjectionPersistenceGate.schedule(`${scene}:${key}`, addresses, () => {
    const persistedRows = TOKEN_ASSETS_INDEX_SEGMENT_KEYS.flatMap(
      segmentKey => result.segments[segmentKey].rows,
    );
    const persistedGroups = persistedRows.flatMap(row => {
      if (row.type !== 'group') {
        return [];
      }
      const group = tokenGroupResourceStore.getValue(row.groupId);
      return group
        ? [
            {
              id: row.groupId,
              memberIds: [...group.memberTokenIds],
              primaryTokenId: group.primaryTokenId,
            },
          ]
        : [];
    });
    const groupRowCount = persistedRows.filter(
      row => row.type === 'group',
    ).length;
    if (persistedGroups.length !== groupRowCount) {
      return;
    }

    const selectedSegmentMode = config?.isLpTokenEnabled ? 'lp' : 'default';

    scheduleAssetProjectionPersistence({
      runtimeKey: key,
      kind: 'token',
      scene,
      ruleVersion: TOKEN_ASSET_PROJECTION_RULE_VERSION,
      rows: persistedRows.map(row =>
        row.type === 'group'
          ? { type: 'token-group', id: row.groupId }
          : { type: 'token', id: row.tokenId },
      ),
      groups: persistedGroups.map(group => ({
        id: group.id,
        memberIds: group.memberIds,
      })),
      metadata: {
        entityRestoreMode: TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_MODE,
        groupPrimaryTokenIds: Object.fromEntries(
          persistedGroups.map(group => [group.id, group.primaryTokenId]),
        ),
        defaultVisibleTokenCount: result.defaultVisibleTokenCount,
        additionalTokenCount: result.additionalTokenCount,
        lowValueTokenCount: result.lowValueTokenCount,
        additionalCoreUsdValue: result.additionalCoreUsdValue,
        lowValueTokenPreviewLogoUrls:
          parsePersistedStringList(result.lowValueTokenPreviewLogoUrls) || [],
        lpLowValueTokenPreviewLogoUrls:
          parsePersistedStringList(result.lpLowValueTokenPreviewLogoUrls) || [],
        hasAdditionalTokens: result.hasAdditionalTokens,
        hasLpTokens: result.hasLpTokens,
        tokenDisplayMode,
        selectedSegmentMode,
        segmentRowCounts: Object.fromEntries(
          TOKEN_ASSETS_INDEX_SEGMENT_KEYS.map(segmentKey => [
            segmentKey,
            result.segments[segmentKey].rows.length,
          ]),
        ),
      },
    });
  });
};

type StagedTokenProjectionRestoreMetadata = {
  groupPrimaryTokenIds: Record<string, TokenEntityId>;
  lowValueTokenPreviewLogoUrls: string[];
  lpLowValueTokenPreviewLogoUrls: string[];
  primaryRowCount: number;
};

const parseStagedTokenProjectionRestoreMetadata = (
  restored: RestoredAssetProjection,
): StagedTokenProjectionRestoreMetadata | null => {
  if (
    restored.metadata.entityRestoreMode !==
    TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_MODE
  ) {
    return null;
  }

  const rawGroupPrimaryTokenIds = restored.metadata.groupPrimaryTokenIds;
  const groupPrimaryTokenIds =
    rawGroupPrimaryTokenIds &&
    typeof rawGroupPrimaryTokenIds === 'object' &&
    !Array.isArray(rawGroupPrimaryTokenIds)
      ? (rawGroupPrimaryTokenIds as Record<string, unknown>)
      : null;
  const lowValueTokenPreviewLogoUrls = parsePersistedStringList(
    restored.metadata.lowValueTokenPreviewLogoUrls,
  );
  const lpLowValueTokenPreviewLogoUrls = parsePersistedStringList(
    restored.metadata.lpLowValueTokenPreviewLogoUrls,
  );
  const segmentRowCounts = restored.metadata.segmentRowCounts;
  const primaryRowCount =
    segmentRowCounts &&
    typeof segmentRowCounts === 'object' &&
    !Array.isArray(segmentRowCounts)
      ? (segmentRowCounts as Record<string, unknown>).primary
      : null;

  if (
    !groupPrimaryTokenIds ||
    !lowValueTokenPreviewLogoUrls ||
    !lpLowValueTokenPreviewLogoUrls ||
    !Number.isInteger(primaryRowCount) ||
    (primaryRowCount as number) < 0 ||
    (primaryRowCount as number) > restored.rows.length
  ) {
    return null;
  }

  const groupMembers = new Map(
    restored.groups.map(group => [group.id, group.memberIds]),
  );
  const parsedGroupPrimaryTokenIds: Record<string, TokenEntityId> = {};
  for (const row of restored.rows) {
    if (row.type !== 'token-group') {
      continue;
    }
    const primaryTokenId = groupPrimaryTokenIds[row.id];
    const memberIds = groupMembers.get(row.id) || [];
    if (
      typeof primaryTokenId !== 'string' ||
      !primaryTokenId ||
      !memberIds.includes(primaryTokenId)
    ) {
      return null;
    }
    parsedGroupPrimaryTokenIds[row.id] = primaryTokenId as TokenEntityId;
  }

  return {
    groupPrimaryTokenIds: parsedGroupPrimaryTokenIds,
    lowValueTokenPreviewLogoUrls,
    lpLowValueTokenPreviewLogoUrls,
    primaryRowCount: primaryRowCount as number,
  };
};

const collectRestoredTokenEntityIds = (
  restored: RestoredAssetProjection,
  rows: RestoredAssetProjection['rows'] = restored.rows,
) => {
  const groupMembers = new Map(
    restored.groups.map(group => [group.id, group.memberIds]),
  );
  const tokenIds = new Set<TokenEntityId>();

  rows.forEach(row => {
    if (row.type === 'token') {
      tokenIds.add(row.id as TokenEntityId);
      return;
    }
    if (row.type === 'token-group') {
      (groupMembers.get(row.id) || []).forEach(memberId => {
        tokenIds.add(memberId as TokenEntityId);
      });
    }
  });

  return tokenIds;
};

// Reader lifetime is local to this restore, never persisted as source readiness.
const pendingMultiAssetsEntityRestores = new WeakSet<
  NonNullable<TokenAssetsIndexResult['restoredTokenIdsByAddress']>
>();

const isMultiAssetsEntityRestorePending = (
  result: TokenAssetsIndexResult | undefined,
) =>
  result?.restoredAtSyncAbortVersion === getSyncAbortVersion() &&
  !!result.restoredTokenIdsByAddress &&
  pendingMultiAssetsEntityRestores.has(result.restoredTokenIdsByAddress);

const getMultiAssetsDisplayTokenIds = (
  addresses: string[],
  sourceTokenIds: TokenEntityId[],
  previousResult: TokenAssetsIndexResult | undefined,
) => {
  if (!previousResult?.restoredTokenIdsByAddress) {
    return sourceTokenIds;
  }
  const fallback =
    previousResult.restoredAtSyncAbortVersion === getSyncAbortVersion()
      ? previousResult.restoredTokenIdsByAddress
      : undefined;
  const indexes = useTokenIndexStore.getState().addressTokenIds;
  return Array.from(
    new Set(
      addresses.flatMap(address =>
        Object.prototype.hasOwnProperty.call(indexes, address)
          ? indexes[address] || []
          : fallback?.[address] || [],
      ),
    ),
  );
};

const retainUnindexedTokenProjectionSources = (
  result: TokenAssetsIndexResult,
  previousResult: TokenAssetsIndexResult | undefined,
  addresses: string[],
): TokenAssetsIndexResult => {
  const indexes = useTokenIndexStore.getState().addressTokenIds;
  if (
    previousResult?.restoredAtSyncAbortVersion !== getSyncAbortVersion() ||
    !previousResult.restoredTokenIdsByAddress
  ) {
    return result;
  }
  if (
    addresses.every(address =>
      Object.prototype.hasOwnProperty.call(indexes, address),
    )
  ) {
    if (!result.restoredTokenIdsByAddress) {
      return result;
    }
    const complete = { ...result };
    delete complete.restoredAtSyncAbortVersion;
    delete complete.restoredTokenIdsByAddress;
    return complete;
  }
  if (result === previousResult) {
    return result;
  }
  return {
    ...result,
    restoredAtSyncAbortVersion: previousResult.restoredAtSyncAbortVersion,
    restoredTokenIdsByAddress: previousResult.restoredTokenIdsByAddress,
  };
};

const buildRestoredTokenAssetsIndexResult = (
  restored: RestoredAssetProjection,
  tokenDisplayMode: TokenDisplayMode,
  options: {
    requiredEntityIds?: ReadonlySet<TokenEntityId>;
    stagedMetadata?: StagedTokenProjectionRestoreMetadata;
  } = {},
): TokenAssetsIndexResult | null => {
  const groupMembers = new Map(
    restored.groups.map(group => [group.id, group.memberIds]),
  );
  const rows: TokenAssetsIndexRow[] = [];
  const tokenIds: TokenEntityId[] = [];
  const groups: Array<{
    groupId: TokenGroupId;
    value: TokenGroupResourceValue;
  }> = [];

  for (const row of restored.rows) {
    if (row.type === 'token') {
      const tokenId = row.id as TokenEntityId;
      if (
        (!options.stagedMetadata || options.requiredEntityIds?.has(tokenId)) &&
        !tokenEntityResourceStore.getValue(tokenId)
      ) {
        return null;
      }
      rows.push({ type: 'token', tokenId });
      tokenIds.push(tokenId);
      continue;
    }

    if (row.type !== 'token-group') {
      return null;
    }
    const groupId = row.id as TokenGroupId;
    const memberTokenIds = (groupMembers.get(groupId) || []).map(
      memberId => memberId as TokenEntityId,
    );
    const memberTokens = memberTokenIds.map(tokenId =>
      tokenEntityResourceStore.getValue(tokenId),
    );
    if (!memberTokenIds.length) {
      return null;
    }
    const hasEveryMember = memberTokens.every(
      (token): token is ITokenItem => !!token,
    );
    const requiresEveryMember = memberTokenIds.some(tokenId =>
      options.requiredEntityIds?.has(tokenId),
    );
    if (!options.stagedMetadata || requiresEveryMember) {
      if (!hasEveryMember) {
        return null;
      }
    }
    const [summary] = hasEveryMember
      ? aggregateTokens(memberTokens, tokenDisplayMode)
      : [];
    const primaryTokenId = options.stagedMetadata
      ? options.stagedMetadata.groupPrimaryTokenIds[groupId]
      : summary
      ? buildTokenEntityId(summary)
      : undefined;
    if (!primaryTokenId) {
      return null;
    }
    if (hasEveryMember) {
      if (!summary || buildTokenEntityId(summary) !== primaryTokenId) {
        return null;
      }
      groups.push({
        groupId,
        value: {
          groupKey: summary.groupKey,
          primaryTokenId,
          memberTokenIds,
          summary: stripTokenRuntimeGroupFields(summary),
        },
      });
    }
    rows.push({ type: 'group', groupId });
    tokenIds.push(primaryTokenId);
  }

  tokenGroupResourceStore.upsertGroups(groups, 'hydrate');
  const defaultVisibleTokenCount =
    typeof restored.metadata.defaultVisibleTokenCount === 'number'
      ? restored.metadata.defaultVisibleTokenCount
      : -1;
  const additionalTokenCount =
    typeof restored.metadata.additionalTokenCount === 'number'
      ? restored.metadata.additionalTokenCount
      : -1;
  const lowValueTokenCount =
    typeof restored.metadata.lowValueTokenCount === 'number'
      ? restored.metadata.lowValueTokenCount
      : -1;
  const additionalCoreUsdValue =
    typeof restored.metadata.additionalCoreUsdValue === 'number'
      ? restored.metadata.additionalCoreUsdValue
      : Number.NaN;
  const hasAdditionalTokens = restored.metadata.hasAdditionalTokens;
  const hasLpTokens = restored.metadata.hasLpTokens;
  const selectedSegmentMode = restored.metadata.selectedSegmentMode;
  const rawSegmentRowCounts = restored.metadata.segmentRowCounts;
  const segmentRowCounts =
    rawSegmentRowCounts &&
    typeof rawSegmentRowCounts === 'object' &&
    !Array.isArray(rawSegmentRowCounts)
      ? (rawSegmentRowCounts as Record<string, unknown>)
      : null;
  const parsedSegmentRowCounts = segmentRowCounts
    ? TOKEN_ASSETS_INDEX_SEGMENT_KEYS.reduce<
        Partial<Record<keyof TokenAssetsIndexSegments, number>>
      >((counts, segmentKey) => {
        const count = segmentRowCounts[segmentKey];
        if (Number.isInteger(count) && (count as number) >= 0) {
          counts[segmentKey] = count as number;
        }
        return counts;
      }, {})
    : null;
  const hasCompleteSegmentRowCounts = TOKEN_ASSETS_INDEX_SEGMENT_KEYS.every(
    segmentKey => Number.isInteger(parsedSegmentRowCounts?.[segmentKey]),
  );
  const persistedRowCount = TOKEN_ASSETS_INDEX_SEGMENT_KEYS.reduce(
    (count, segmentKey) => count + (parsedSegmentRowCounts?.[segmentKey] || 0),
    0,
  );
  const selectedAdditionalTokenCount =
    selectedSegmentMode === 'lp'
      ? parsedSegmentRowCounts?.additionalLp
      : parsedSegmentRowCounts?.additionalDefault;
  const selectedLowValueTokenCount =
    selectedSegmentMode === 'lp'
      ? parsedSegmentRowCounts?.lowValueLp
      : parsedSegmentRowCounts?.lowValueDefault;
  if (
    !hasCompleteSegmentRowCounts ||
    persistedRowCount !== rows.length ||
    (selectedSegmentMode !== 'default' && selectedSegmentMode !== 'lp') ||
    !Number.isInteger(defaultVisibleTokenCount) ||
    defaultVisibleTokenCount < 0 ||
    !Number.isInteger(additionalTokenCount) ||
    additionalTokenCount < 0 ||
    !Number.isInteger(lowValueTokenCount) ||
    lowValueTokenCount < 0 ||
    defaultVisibleTokenCount !== parsedSegmentRowCounts?.primary ||
    additionalTokenCount !== selectedAdditionalTokenCount ||
    lowValueTokenCount !== selectedLowValueTokenCount ||
    !Number.isFinite(additionalCoreUsdValue) ||
    typeof hasAdditionalTokens !== 'boolean' ||
    typeof hasLpTokens !== 'boolean'
  ) {
    return null;
  }
  let segmentStart = 0;
  const segments = TOKEN_ASSETS_INDEX_SEGMENT_KEYS.reduce(
    (result, segmentKey) => {
      const count = parsedSegmentRowCounts![segmentKey]!;
      const segmentEnd = segmentStart + count;
      result[segmentKey] = {
        rows: rows.slice(segmentStart, segmentEnd),
        tokenIds: tokenIds.slice(segmentStart, segmentEnd),
      };
      segmentStart = segmentEnd;
      return result;
    },
    {} as TokenAssetsIndexSegments,
  );
  const selectedAdditionalSegment =
    selectedSegmentMode === 'lp'
      ? segments.additionalLp
      : segments.additionalDefault;
  const selectedLowValueSegment =
    selectedSegmentMode === 'lp'
      ? segments.lowValueLp
      : segments.lowValueDefault;
  const selectedRows = segments.primary.rows.concat(
    selectedAdditionalSegment.rows,
    selectedLowValueSegment.rows,
  );
  const selectedTokenIds = segments.primary.tokenIds.concat(
    selectedAdditionalSegment.tokenIds,
    selectedLowValueSegment.tokenIds,
  );
  const lowValueTokenPreviewLogoUrls = options.stagedMetadata
    ? options.stagedMetadata.lowValueTokenPreviewLogoUrls
    : segments.lowValueDefault.tokenIds
        .slice(0, 3)
        .map(
          tokenId => tokenEntityResourceStore.getValue(tokenId)?.logo_url || '',
        );
  const lpLowValueTokenPreviewLogoUrls = options.stagedMetadata
    ? options.stagedMetadata.lpLowValueTokenPreviewLogoUrls
    : segments.lowValueLp.tokenIds
        .slice(0, 3)
        .map(
          tokenId => tokenEntityResourceStore.getValue(tokenId)?.logo_url || '',
        );
  return {
    rows: selectedRows,
    tokenIds: selectedTokenIds,
    defaultVisibleTokenCount,
    additionalTokenCount,
    lowValueTokenCount,
    additionalCoreUsdValue,
    lowValueTokenPreviewLogoUrls,
    lpLowValueTokenPreviewLogoUrls,
    hasAdditionalTokens,
    hasLpTokens,
    segments,
  };
};

const tokenProjectionRestoreRequests = new Map<
  string,
  { syncAbortVersion: number; promise: Promise<boolean> }
>();

const yieldTokenProjectionEntityRestore = () =>
  new Promise<void>(resolve => setTimeout(resolve, 0));

const restoreTokenAssetsProjectionIfEmpty = (
  key: string,
  scene: TokenProjectionScene,
): Promise<boolean> => {
  if (
    isAssetProjectionPersistenceActive({
      runtimeKey: key,
      kind: 'token',
      scene,
    })
  ) {
    return Promise.resolve(false);
  }
  const requestKey = `${scene}:${key}`;
  const startedSyncAbortVersion = getSyncAbortVersion();
  const isRestoreCurrent = () =>
    getSyncAbortVersion() === startedSyncAbortVersion;
  const activeRequest = tokenProjectionRestoreRequests.get(requestKey);
  if (activeRequest?.syncAbortVersion === startedSyncAbortVersion) {
    return activeRequest.promise;
  }

  const startedState = useTokenAssetsIndexStore.getState();
  const startedResult =
    scene === 'single-address'
      ? startedState.singleAssetsResultByKey[key]
      : startedState.multiAssetsResultByKey[key];
  const startedConfig =
    scene === 'single-address'
      ? startedState.singleAssetsConfigByKey[key]
      : startedState.multiAssetsConfigByKey[key];
  if (!startedConfig) {
    return Promise.resolve(false);
  }
  const addresses =
    'address' in startedConfig
      ? [startedConfig.address]
      : startedConfig.addresses;
  if (
    startedResult?.rows.length &&
    hasCompleteTokenProjectionSources(addresses, startedResult) &&
    (startedResult.restoredAtSyncAbortVersion === undefined ||
      startedResult.restoredAtSyncAbortVersion === startedSyncAbortVersion)
  ) {
    return Promise.resolve(true);
  }
  const startedSourceMap = tokenListStore.getState().tokenListMap;
  if (
    addresses.every(address =>
      Object.prototype.hasOwnProperty.call(
        startedSourceMap,
        normalizeAddress(address),
      ),
    )
  ) {
    return Promise.resolve(true);
  }

  useTokenAssetsIndexStore.setState(draft => {
    if (scene === 'single-address') {
      draft.singleAssetsAvailabilityByKey[key] = 'restoring';
    } else {
      draft.multiAssetsAvailabilityByKey[key] = 'restoring';
    }
  });
  const trace = beginAssetDataLoadDiagnostic(
    'asset-projection-token-restore',
    scene,
    { addressCount: addresses.length },
  );

  const request = (async () => {
    const restored = await restoreAssetProjection(
      {
        runtimeKey: key,
        kind: 'token',
        scene,
      },
      {
        ruleVersion: TOKEN_ASSET_PROJECTION_RULE_VERSION,
      },
    );
    if (!restored) {
      trace.finish({ reason: 'projection-missing' });
      return false;
    }
    trace.mark('projection-restored', { itemCount: restored.rows.length });

    const usesStagedEntityRestore =
      restored.metadata.entityRestoreMode ===
      TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_MODE;
    const stagedMetadata = usesStagedEntityRestore
      ? parseStagedTokenProjectionRestoreMetadata(restored) || undefined
      : undefined;
    if (usesStagedEntityRestore && !stagedMetadata) {
      trace.finish({ reason: 'staged-metadata-invalid' });
      return false;
    }

    const beforeHydrate = useTokenAssetsIndexStore.getState();
    const beforeHydrateResult =
      scene === 'single-address'
        ? beforeHydrate.singleAssetsResultByKey[key]
        : beforeHydrate.multiAssetsResultByKey[key];
    const beforeHydrateConfig =
      scene === 'single-address'
        ? beforeHydrate.singleAssetsConfigByKey[key]
        : beforeHydrate.multiAssetsConfigByKey[key];
    if (
      !isRestoreCurrent() ||
      beforeHydrateConfig !== startedConfig ||
      beforeHydrateResult !== startedResult ||
      tokenListStore.getState().tokenListMap !== startedSourceMap
    ) {
      trace.finish({ reason: 'state-changed-before-hydrate' });
      return false;
    }

    const allTokenIds = collectRestoredTokenEntityIds(restored);
    const requiredTokenIds = stagedMetadata
      ? collectRestoredTokenEntityIds(
          restored,
          restored.rows.slice(0, stagedMetadata.primaryRowCount),
        )
      : allTokenIds;
    const missingTokenIds = Array.from(requiredTokenIds).filter(
      tokenId => !tokenEntityResourceStore.getValue(tokenId),
    );
    trace.mark('entity-selection-ready', {
      itemCount: requiredTokenIds.size,
      deferredItemCount: allTokenIds.size - requiredTokenIds.size,
      path: stagedMetadata ? 'staged' : 'legacy-full',
    });
    if (missingTokenIds.length) {
      trace.mark('entity-query-started', { itemCount: missingTokenIds.length });
      const cachedTokens =
        await TokenItemEntity.batchMultiAddressTokensByResourceIds(
          missingTokenIds,
        );
      trace.mark('entity-query-finished', { itemCount: cachedTokens.length });
      const latestBeforeEntityPublish = useTokenAssetsIndexStore.getState();
      const latestBeforeEntityResult =
        scene === 'single-address'
          ? latestBeforeEntityPublish.singleAssetsResultByKey[key]
          : latestBeforeEntityPublish.multiAssetsResultByKey[key];
      const latestBeforeEntityConfig =
        scene === 'single-address'
          ? latestBeforeEntityPublish.singleAssetsConfigByKey[key]
          : latestBeforeEntityPublish.multiAssetsConfigByKey[key];
      if (
        !isRestoreCurrent() ||
        latestBeforeEntityConfig !== startedConfig ||
        latestBeforeEntityResult !== startedResult ||
        tokenListStore.getState().tokenListMap !== startedSourceMap
      ) {
        trace.finish({ reason: 'state-changed-before-entity-publish' });
        return false;
      }
      const missingTokens = cachedTokens
        .map(token => tokenItemEntityToTokenItem(token))
        .filter(token => {
          const tokenId = buildTokenEntityId(token);
          return (
            requiredTokenIds.has(tokenId) &&
            !tokenEntityResourceStore.getValue(tokenId)
          );
        });
      tokenEntityResourceStore.upsertTokens(missingTokens, 'hydrate');
      trace.mark('entities-published', { itemCount: missingTokens.length });
    }

    const result = buildRestoredTokenAssetsIndexResult(
      restored,
      scene === 'multi-address'
        ? (startedConfig as MultiTokenAssetsIndexConfig).tokenDisplayMode ||
            'byAddress'
        : 'byAddress',
      {
        requiredEntityIds: requiredTokenIds,
        stagedMetadata,
      },
    );
    if (!result) {
      trace.finish({ reason: 'projection-invalid' });
      return false;
    }

    const latest = useTokenAssetsIndexStore.getState();
    const latestResult =
      scene === 'single-address'
        ? latest.singleAssetsResultByKey[key]
        : latest.multiAssetsResultByKey[key];
    const latestConfig =
      scene === 'single-address'
        ? latest.singleAssetsConfigByKey[key]
        : latest.multiAssetsConfigByKey[key];
    if (
      !isRestoreCurrent() ||
      latestConfig !== startedConfig ||
      latestResult !== startedResult ||
      tokenListStore.getState().tokenListMap !== startedSourceMap
    ) {
      trace.finish({ reason: 'state-changed-before-projection-publish' });
      return false;
    }

    result.restoredAtSyncAbortVersion = startedSyncAbortVersion;
    if (scene === 'multi-address') {
      result.restoredTokenIdsByAddress = Array.from(allTokenIds).reduce<
        Record<string, TokenEntityId[]>
      >((byAddress, tokenId) => {
        const address = getTokenEntityIdAddress(tokenId);
        (byAddress[address] ||= []).push(tokenId);
        return byAddress;
      }, {});
    }
    const remainingTokenIds = stagedMetadata
      ? Array.from(allTokenIds).filter(
          tokenId => !tokenEntityResourceStore.getValue(tokenId),
        )
      : [];
    if (remainingTokenIds.length && result.restoredTokenIdsByAddress) {
      pendingMultiAssetsEntityRestores.add(result.restoredTokenIdsByAddress);
    }
    useTokenAssetsIndexStore.setState(draft => {
      if (scene === 'single-address') {
        draft.singleAssetsResultByKey[key] = result;
        draft.singleAssetsAvailabilityByKey[key] = 'ready';
      } else {
        draft.multiAssetsResultByKey[key] = result;
        draft.multiAssetsAvailabilityByKey[key] = 'ready';
      }
    });
    trace.finish({
      itemCount: result.rows.length,
      restoredEntityCount: requiredTokenIds.size,
      path: stagedMetadata ? 'staged' : 'legacy-full',
    });

    const hasPartialAddressSources = () =>
      scene === 'multi-address' &&
      addresses.some(address =>
        Object.prototype.hasOwnProperty.call(
          useTokenIndexStore.getState().addressTokenIds,
          address,
        ),
      );

    if (!stagedMetadata || !remainingTokenIds.length) {
      if (hasPartialAddressSources()) {
        useTokenAssetsIndexStore
          .getState()
          .syncMultiAssetsResultsForAddresses(addresses);
      }
      return true;
    }

    const backgroundTrace = beginAssetDataLoadDiagnostic(
      'asset-projection-token-entity-background-restore',
      scene,
      {
        addressCount: addresses.length,
        itemCount: remainingTokenIds.length,
      },
    );
    const isBackgroundRestoreCurrent = () => {
      const currentState = useTokenAssetsIndexStore.getState();
      const currentConfig =
        scene === 'single-address'
          ? currentState.singleAssetsConfigByKey[key]
          : currentState.multiAssetsConfigByKey[key];
      const currentResult =
        scene === 'single-address'
          ? currentState.singleAssetsResultByKey[key]
          : currentState.multiAssetsResultByKey[key];
      return (
        isRestoreCurrent() &&
        !!currentConfig &&
        (scene === 'multi-address'
          ? currentResult?.restoredTokenIdsByAddress ===
            result.restoredTokenIdsByAddress
          : currentConfig === startedConfig &&
            currentResult === result &&
            tokenListStore.getState().tokenListMap === startedSourceMap)
      );
    };

    (async () => {
      await yieldTokenProjectionEntityRestore();
      let restoredCount = 0;
      for (
        let start = 0;
        start < remainingTokenIds.length;
        start += TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_BATCH_SIZE
      ) {
        if (!isBackgroundRestoreCurrent()) {
          backgroundTrace.finish({
            reason: 'state-changed',
            restoredEntityCount: restoredCount,
          });
          return;
        }
        const batchIds = remainingTokenIds.slice(
          start,
          start + TOKEN_ASSET_PROJECTION_ENTITY_RESTORE_BATCH_SIZE,
        );
        const cachedTokens =
          await TokenItemEntity.batchMultiAddressTokensByResourceIds(batchIds);
        if (!isBackgroundRestoreCurrent()) {
          backgroundTrace.finish({
            reason: 'state-changed-after-query',
            restoredEntityCount: restoredCount,
          });
          return;
        }
        const batchIdSet = new Set(batchIds);
        const tokens = cachedTokens
          .map(token => tokenItemEntityToTokenItem(token))
          .filter(token => {
            if (!batchIdSet.has(buildTokenEntityId(token))) {
              return false;
            }
            // A partial refresh may have replaced/cleared this owner while
            // another owner's staged display entities were still loading.
            return (
              scene !== 'multi-address' ||
              !Object.prototype.hasOwnProperty.call(
                useTokenIndexStore.getState().addressTokenIds,
                normalizeAddress(token.owner_addr),
              )
            );
          });
        tokenEntityResourceStore.upsertTokens(tokens, 'hydrate');
        restoredCount += tokens.length;
        backgroundTrace.mark('entity-batch-published', {
          batchItemCount: tokens.length,
          restoredEntityCount: restoredCount,
        });
        await yieldTokenProjectionEntityRestore();
      }

      if (!isBackgroundRestoreCurrent()) {
        backgroundTrace.finish({
          reason: 'state-changed-before-group-publish',
          restoredEntityCount: restoredCount,
        });
        return;
      }
      const completeResult = hasPartialAddressSources()
        ? useTokenAssetsIndexStore.getState().multiAssetsResultByKey[key]
        : buildRestoredTokenAssetsIndexResult(
            restored,
            scene === 'multi-address'
              ? (startedConfig as MultiTokenAssetsIndexConfig)
                  .tokenDisplayMode || 'byAddress'
              : 'byAddress',
            {
              requiredEntityIds: allTokenIds,
              stagedMetadata,
            },
          );
      if (scene === 'multi-address' && completeResult) {
        // Recheck display exclusions after deferred group members become available.
        tokenDisplayExclusion.syncRestoredMultiResult(key);
      }
      backgroundTrace.finish({
        itemCount: remainingTokenIds.length,
        restoredEntityCount: restoredCount,
        groupsReady: !!completeResult,
      });
    })()
      .catch(error => {
        backgroundTrace.fail({ reason: 'background-restore-error' });
        console.error('[tokenProjection] background restore failed', error);
      })
      .finally(() => {
        if (result.restoredTokenIdsByAddress) {
          pendingMultiAssetsEntityRestores.delete(
            result.restoredTokenIdsByAddress,
          );
        }
        // Missing cache rows and failed queries are terminal too. Rebuild
        // from available display entities plus explicit source indexes; never
        // leave later authoritative updates waiting for an ended reader.
        if (isBackgroundRestoreCurrent() && hasPartialAddressSources()) {
          useTokenAssetsIndexStore
            .getState()
            .syncMultiAssetsResultsForAddresses(addresses);
        }
      });
    return true;
  })()
    .catch(error => {
      trace.fail({ reason: 'restore-error' });
      console.error('[tokenProjection] restore failed', error);
      return false;
    })
    .finally(() => {
      if (tokenProjectionRestoreRequests.get(requestKey)?.promise !== request) {
        return;
      }
      tokenProjectionRestoreRequests.delete(requestKey);
      const state = useTokenAssetsIndexStore.getState();
      const availability =
        scene === 'single-address'
          ? state.singleAssetsAvailabilityByKey[key]
          : state.multiAssetsAvailabilityByKey[key];
      if (availability !== 'restoring') {
        return;
      }
      const config =
        scene === 'single-address'
          ? state.singleAssetsConfigByKey[key]
          : state.multiAssetsConfigByKey[key];
      const result =
        scene === 'single-address'
          ? state.singleAssetsResultByKey[key]
          : state.multiAssetsResultByKey[key];
      const nextAvailability = getTokenAssetsProjectionAvailability(
        config,
        result,
      );
      useTokenAssetsIndexStore.setState(draft => {
        if (scene === 'single-address') {
          draft.singleAssetsAvailabilityByKey[key] = nextAvailability;
        } else {
          draft.multiAssetsAvailabilityByKey[key] = nextAvailability;
        }
      });
    });

  tokenProjectionRestoreRequests.set(requestKey, {
    syncAbortVersion: startedSyncAbortVersion,
    promise: request,
  });
  return request;
};

const restoreMultiAssetsProjectionForAddresses = (
  key: string | undefined,
  addresses: string[],
) => {
  if (!key) {
    return Promise.resolve(false);
  }
  const config =
    useTokenAssetsIndexStore.getState().multiAssetsConfigByKey[key];
  if (
    !config ||
    getAddressesKey(config.addresses) !== getAddressesKey(addresses)
  ) {
    return Promise.resolve(false);
  }

  return restoreTokenAssetsProjectionIfEmpty(key, 'multi-address');
};

subscribeAssetProjectionDatabaseCommits(() => {
  const state = useTokenAssetsIndexStore.getState();
  Object.keys(state.singleAssetsConfigByKey).forEach(key => {
    restoreTokenAssetsProjectionIfEmpty(key, 'single-address');
  });
  Object.keys(state.multiAssetsConfigByKey).forEach(key => {
    restoreTokenAssetsProjectionIfEmpty(key, 'multi-address');
  });
});

const hasTokenAssetsConfigToken = (
  tokenIds: TokenEntityId[],
  changedTokenIdSet: ReadonlySet<TokenEntityId>,
) => tokenIds.some(tokenId => changedTokenIdSet.has(tokenId));

const isSingleTokenAssetsIndexConfigSame = (
  previousConfig: SingleTokenAssetsIndexConfig | undefined,
  nextConfig: SingleTokenAssetsIndexConfig,
) =>
  previousConfig?.address === nextConfig.address &&
  previousConfig.tokenIds === nextConfig.tokenIds &&
  previousConfig.chainServerId === nextConfig.chainServerId &&
  previousConfig.isLpTokenEnabled === nextConfig.isLpTokenEnabled;

const areTokenEntityIdListsSame = (
  previousTokenIds: TokenEntityId[],
  nextTokenIds: TokenEntityId[],
) =>
  previousTokenIds === nextTokenIds ||
  (previousTokenIds.length === nextTokenIds.length &&
    previousTokenIds.every(
      (tokenId, index) => tokenId === nextTokenIds[index],
    ));

const areOrderedAddressListsSame = (
  previousAddresses: string[],
  nextAddresses: string[],
) =>
  previousAddresses === nextAddresses ||
  (previousAddresses.length === nextAddresses.length &&
    previousAddresses.every(
      (address, index) =>
        normalizeAddress(address) === normalizeAddress(nextAddresses[index]!),
    ));

const isMultiTokenAssetsIndexSourceSame = (
  previousConfig: MultiTokenAssetsIndexConfig | undefined,
  nextConfig: Omit<MultiTokenAssetsIndexConfig, 'tokenIds'>,
) =>
  previousConfig?.key === nextConfig.key &&
  areOrderedAddressListsSame(previousConfig.addresses, nextConfig.addresses) &&
  previousConfig.sourceVersionKey === nextConfig.sourceVersionKey &&
  previousConfig.chainServerId === nextConfig.chainServerId &&
  previousConfig.isLpTokenEnabled === nextConfig.isLpTokenEnabled &&
  previousConfig.tokenDisplayMode === nextConfig.tokenDisplayMode;

const isMultiTokenAssetsIndexConfigSame = (
  previousConfig: MultiTokenAssetsIndexConfig | undefined,
  nextConfig: MultiTokenAssetsIndexConfig,
) => {
  if (!previousConfig) {
    return false;
  }

  return (
    isMultiTokenAssetsIndexSourceSame(previousConfig, nextConfig) &&
    areTokenEntityIdListsSame(previousConfig.tokenIds, nextConfig.tokenIds)
  );
};

export const useTokenAssetsIndexStore = zCreate(
  zMutative<TokenAssetsIndexStoreState>((set, get) => ({
    singleDisplayAssetsResultByKey: {},
    multiDisplayAssetsResultByKey: {},
    singleAssetsResultByKey: {},
    multiAssetsResultByKey: {},
    singleAssetsAvailabilityByKey: {},
    multiAssetsAvailabilityByKey: {},
    singleAssetsConfigByKey: {},
    multiAssetsConfigByKey: {},
    syncSingleAssetsResult({
      key,
      address,
      tokenIds,
      chainServerId,
      isLpTokenEnabled,
    }) {
      const nextConfig = {
        key,
        address: normalizeAddress(address),
        tokenIds,
        chainServerId,
        isLpTokenEnabled,
      };
      const previousConfig = get().singleAssetsConfigByKey[key];
      const previousResult = get().singleAssetsResultByKey[key];
      const nextResult = buildSingleAssetsIndexFromTokenIds(
        tokenIds,
        chainServerId,
        isLpTokenEnabled,
        previousResult,
      );
      const isConfigSame = isSingleTokenAssetsIndexConfigSame(
        previousConfig,
        nextConfig,
      );

      if (isConfigSame && previousResult === nextResult) {
        const availability = getTokenAssetsProjectionAvailability(
          nextConfig,
          nextResult,
        );
        if (get().singleAssetsAvailabilityByKey[key] !== availability) {
          set(draft => {
            draft.singleAssetsAvailabilityByKey[key] = availability;
          });
        }
        scheduleTokenAssetsProjectionPersistence(
          key,
          'single-address',
          nextResult,
        );
        if (!nextResult.rows.length) {
          restoreTokenAssetsProjectionIfEmpty(key, 'single-address');
        }
        return;
      }

      set(draft => {
        if (!isConfigSame) {
          draft.singleAssetsConfigByKey[key] = nextConfig;
        }
        draft.singleAssetsResultByKey[key] = nextResult;
        draft.singleAssetsAvailabilityByKey[key] =
          getTokenAssetsProjectionAvailability(nextConfig, nextResult);
      });
      scheduleTokenAssetsProjectionPersistence(
        key,
        'single-address',
        nextResult,
      );
      if (!nextResult.rows.length) {
        restoreTokenAssetsProjectionIfEmpty(key, 'single-address');
      }
    },
    ensureSingleAssetsResult({ address, chainServerId, isLpTokenEnabled }) {
      tokenDisplayExclusion.ensureBinding();
      const normalizedAddress = normalizeAddress(address);
      const key = getSingleAssetsCacheKey(
        normalizedAddress,
        chainServerId,
        isLpTokenEnabled,
      );
      const tokenIds =
        useTokenIndexStore.getState().addressTokenIds[normalizedAddress] ||
        EMPTY_TOKEN_ENTITY_IDS;
      const nextConfig = {
        key,
        address: normalizedAddress,
        tokenIds,
        chainServerId,
        isLpTokenEnabled,
      };
      const state = get();

      if (
        state.singleAssetsResultByKey[key] &&
        isSingleTokenAssetsIndexConfigSame(
          state.singleAssetsConfigByKey[key],
          nextConfig,
        )
      ) {
        const availability = getTokenAssetsProjectionAvailability(
          nextConfig,
          state.singleAssetsResultByKey[key],
        );
        if (state.singleAssetsAvailabilityByKey[key] !== availability) {
          set(draft => {
            draft.singleAssetsAvailabilityByKey[key] = availability;
          });
        }
        return key;
      }

      get().syncSingleAssetsResult(nextConfig);

      return key;
    },
    ensureMultiAssetsResult({
      addresses,
      chainServerId,
      isLpTokenEnabled,
      tokenDisplayMode,
    }) {
      tokenDisplayExclusion.ensureBinding();
      const normalizedAddresses = normalizeAddresses(addresses);
      const key = getMultiAssetsCacheKey(
        normalizedAddresses,
        chainServerId,
        isLpTokenEnabled,
        tokenDisplayMode,
      );
      const tokenIndexState = useTokenIndexStore.getState();
      const sourceVersionKey = getMultiTokenAssetsSourceVersionKey(
        tokenIndexState,
        normalizedAddresses,
      );
      const sourceConfig = {
        key,
        addresses: normalizedAddresses,
        sourceVersionKey,
        chainServerId,
        isLpTokenEnabled,
        tokenDisplayMode,
      };
      const state = get();
      const previousResult = state.multiAssetsResultByKey[key];
      // A persisted scene is usable before the complete address indexes are
      // hydrated. Re-entering that same scope (including an address reorder)
      // must not replace it with an empty projection built from missing indexes.
      // Real index/source updates still flow through syncMultiAssetsResult.
      const canReuseRestoredProjection =
        !!previousResult?.rows.length &&
        previousResult.restoredAtSyncAbortVersion === getSyncAbortVersion() &&
        normalizedAddresses.some(
          address =>
            !Object.prototype.hasOwnProperty.call(
              tokenIndexState.addressTokenIds,
              address,
            ),
        );

      // Registered projections are refreshed synchronously on entity changes;
      // this source key covers membership changes and makes mode reuse O(addresses).
      if (
        previousResult &&
        (canReuseRestoredProjection ||
          isMultiTokenAssetsIndexSourceSame(
            state.multiAssetsConfigByKey[key],
            sourceConfig,
          ))
      ) {
        const availability = getTokenAssetsProjectionAvailability(
          state.multiAssetsConfigByKey[key],
          state.multiAssetsResultByKey[key],
        );
        if (state.multiAssetsAvailabilityByKey[key] !== availability) {
          set(draft => {
            draft.multiAssetsAvailabilityByKey[key] = availability;
          });
        }
        return key;
      }

      const seen = new Set<TokenEntityId>();
      const tokenIds = normalizedAddresses.flatMap(address =>
        (
          tokenIndexState.addressTokenIds[address] || EMPTY_TOKEN_ENTITY_IDS
        ).filter(tokenId => {
          if (seen.has(tokenId)) {
            return false;
          }
          seen.add(tokenId);
          return true;
        }),
      );
      const nextConfig = {
        ...sourceConfig,
        tokenIds,
      };

      get().syncMultiAssetsResult(nextConfig);

      return key;
    },
    syncSingleAssetsResultsForAddresses(addresses) {
      const normalizedAddresses = normalizeAddressSet(addresses);
      if (!normalizedAddresses.size) {
        return;
      }

      const state = get();
      const tokenIndexState = useTokenIndexStore.getState();
      const configUpdates: Record<string, SingleTokenAssetsIndexConfig> = {};
      const resultUpdates: Record<string, TokenAssetsIndexResult> = {};
      const availabilityUpdates: Record<string, AssetProjectionAvailability> =
        {};
      const projectionResults: Record<string, TokenAssetsIndexResult> = {};

      Object.values(state.singleAssetsConfigByKey).forEach(config => {
        if (!normalizedAddresses.has(config.address)) {
          return;
        }

        const tokenIds =
          tokenIndexState.addressTokenIds[config.address] ||
          EMPTY_TOKEN_ENTITY_IDS;
        const nextConfig = {
          ...config,
          tokenIds,
        };
        const previousResult = state.singleAssetsResultByKey[config.key];
        const nextResult = buildSingleAssetsIndexFromTokenIds(
          tokenIds,
          config.chainServerId,
          config.isLpTokenEnabled,
          previousResult,
        );

        if (!isSingleTokenAssetsIndexConfigSame(config, nextConfig)) {
          configUpdates[config.key] = nextConfig;
        }
        if (previousResult !== nextResult) {
          resultUpdates[config.key] = nextResult;
        }
        const availability = getTokenAssetsProjectionAvailability(
          nextConfig,
          nextResult,
        );
        if (state.singleAssetsAvailabilityByKey[config.key] !== availability) {
          availabilityUpdates[config.key] = availability;
        }
        projectionResults[config.key] = nextResult;
      });

      if (
        Object.keys(configUpdates).length ||
        Object.keys(resultUpdates).length ||
        Object.keys(availabilityUpdates).length
      ) {
        set(draft => {
          Object.entries(configUpdates).forEach(([key, config]) => {
            draft.singleAssetsConfigByKey[key] = config;
          });
          Object.entries(resultUpdates).forEach(([key, result]) => {
            draft.singleAssetsResultByKey[key] = result;
          });
          Object.entries(availabilityUpdates).forEach(([key, availability]) => {
            draft.singleAssetsAvailabilityByKey[key] = availability;
          });
        });
      }
      Object.entries(projectionResults).forEach(([key, result]) => {
        scheduleTokenAssetsProjectionPersistence(key, 'single-address', result);
        if (!result.rows.length) {
          restoreTokenAssetsProjectionIfEmpty(key, 'single-address');
        }
      });
    },
    syncMultiAssetsResultsForAddresses(addresses) {
      const normalizedAddresses = normalizeAddressSet(addresses);
      if (!normalizedAddresses.size) {
        return;
      }

      const state = get();
      const tokenIndexState = useTokenIndexStore.getState();
      Object.values(state.multiAssetsConfigByKey).forEach(config => {
        if (
          !config.addresses.some(address =>
            normalizedAddresses.has(normalizeAddress(address)),
          )
        ) {
          return;
        }
        const seen = new Set<TokenEntityId>();
        const tokenIds = config.addresses.flatMap(address =>
          (
            tokenIndexState.addressTokenIds[normalizeAddress(address)] || []
          ).filter(tokenId => {
            if (seen.has(tokenId)) {
              return false;
            }
            seen.add(tokenId);
            return true;
          }),
        );
        get().syncMultiAssetsResult({
          ...config,
          tokenIds,
        });
      });
    },
    syncMultiAssetsResult({
      key,
      addresses,
      tokenIds,
      chainServerId,
      isLpTokenEnabled,
      tokenDisplayMode,
    }) {
      const normalizedAddresses = normalizeAddresses(addresses);
      const previousResult = get().multiAssetsResultByKey[key];
      const displayTokenIds = getMultiAssetsDisplayTokenIds(
        normalizedAddresses,
        tokenIds,
        previousResult,
      );
      // The active staged reader owns these remaining entity queries. Once
      // it ends (including missing rows/failure), available entities may rebuild.
      if (
        isMultiAssetsEntityRestorePending(previousResult) &&
        displayTokenIds.some(id => !tokenEntityResourceStore.getValue(id))
      ) {
        return;
      }
      const nextConfig = {
        key,
        addresses: normalizedAddresses,
        tokenIds: displayTokenIds,
        sourceVersionKey: getMultiTokenAssetsSourceVersionKey(
          useTokenIndexStore.getState(),
          normalizedAddresses,
        ),
        chainServerId,
        isLpTokenEnabled,
        tokenDisplayMode,
      };
      const previousConfig = get().multiAssetsConfigByKey[key];
      const isConfigSame = isMultiTokenAssetsIndexConfigSame(
        previousConfig,
        nextConfig,
      );

      if (isConfigSame && previousResult) {
        const availability = getTokenAssetsProjectionAvailability(
          nextConfig,
          previousResult,
        );
        if (get().multiAssetsAvailabilityByKey[key] !== availability) {
          set(draft => {
            draft.multiAssetsAvailabilityByKey[key] = availability;
          });
        }
        return;
      }

      const nextResult = retainUnindexedTokenProjectionSources(
        buildMultiAssetsIndexFromTokenIds(
          displayTokenIds,
          chainServerId,
          isLpTokenEnabled,
          tokenDisplayMode,
          key,
          previousResult,
        ),
        previousResult,
        normalizedAddresses,
      );

      set(draft => {
        if (!isConfigSame) {
          draft.multiAssetsConfigByKey[key] = nextConfig;
        }
        draft.multiAssetsResultByKey[key] = nextResult;
        draft.multiAssetsAvailabilityByKey[key] =
          getTokenAssetsProjectionAvailability(nextConfig, nextResult);
      });
      scheduleTokenAssetsProjectionPersistence(
        key,
        'multi-address',
        nextResult,
        tokenDisplayMode,
      );
      if (!nextResult.rows.length) {
        restoreTokenAssetsProjectionIfEmpty(key, 'multi-address');
      }
    },
    syncChangedTokenAssetsResults(tokenIds) {
      if (!tokenIds.length) {
        return;
      }

      const changedTokenIdSet = new Set(tokenIds);
      const state = get();
      const singleResultUpdates: Record<string, TokenAssetsIndexResult> = {};
      const multiResultUpdates: Record<string, TokenAssetsIndexResult> = {};
      const multiConfigUpdates: Record<string, MultiTokenAssetsIndexConfig> =
        {};
      const tokenIndexState = useTokenIndexStore.getState();

      Object.values(state.singleAssetsConfigByKey).forEach(config => {
        if (!hasTokenAssetsConfigToken(config.tokenIds, changedTokenIdSet)) {
          return;
        }

        const previousResult = state.singleAssetsResultByKey[config.key];
        const nextResult = buildSingleAssetsIndexFromTokenIds(
          config.tokenIds,
          config.chainServerId,
          config.isLpTokenEnabled,
          previousResult,
        );

        if (previousResult !== nextResult) {
          singleResultUpdates[config.key] = nextResult;
        }
      });

      Object.values(state.multiAssetsConfigByKey).forEach(config => {
        if (!hasTokenAssetsConfigToken(config.tokenIds, changedTokenIdSet)) {
          return;
        }

        const previousResult = state.multiAssetsResultByKey[config.key];
        const displayTokenIds = getMultiAssetsDisplayTokenIds(
          config.addresses,
          config.tokenIds,
          previousResult,
        );
        if (
          isMultiAssetsEntityRestorePending(previousResult) &&
          displayTokenIds.some(id => !tokenEntityResourceStore.getValue(id))
        ) {
          return;
        }
        const nextResult = retainUnindexedTokenProjectionSources(
          buildMultiAssetsIndexFromTokenIds(
            displayTokenIds,
            config.chainServerId,
            config.isLpTokenEnabled,
            config.tokenDisplayMode,
            config.key,
            previousResult,
          ),
          previousResult,
          config.addresses,
        );

        if (previousResult !== nextResult) {
          multiResultUpdates[config.key] = nextResult;
        }
        const sourceVersionKey = getMultiTokenAssetsSourceVersionKey(
          tokenIndexState,
          config.addresses,
        );
        if (config.sourceVersionKey !== sourceVersionKey) {
          multiConfigUpdates[config.key] = {
            ...config,
            tokenIds: displayTokenIds,
            sourceVersionKey,
          };
        }
      });

      if (
        !Object.keys(singleResultUpdates).length &&
        !Object.keys(multiResultUpdates).length &&
        !Object.keys(multiConfigUpdates).length
      ) {
        return;
      }

      set(draft => {
        Object.entries(singleResultUpdates).forEach(([key, result]) => {
          draft.singleAssetsResultByKey[key] = result;
        });
        Object.entries(multiResultUpdates).forEach(([key, result]) => {
          draft.multiAssetsResultByKey[key] = result;
        });
        Object.entries(multiConfigUpdates).forEach(([key, config]) => {
          draft.multiAssetsConfigByKey[key] = config;
        });
      });
      Object.entries(singleResultUpdates).forEach(([key, result]) => {
        scheduleTokenAssetsProjectionPersistence(key, 'single-address', result);
      });
      Object.entries(multiResultUpdates).forEach(([key, result]) => {
        const config = state.multiAssetsConfigByKey[key];
        scheduleTokenAssetsProjectionPersistence(
          key,
          'multi-address',
          result,
          config?.tokenDisplayMode,
        );
      });
    },
  })),
);

const tokenDisplayExclusion = createTokenDisplayExclusion({
  assetsStore: useTokenAssetsIndexStore,
  tokenEntities: tokenEntityResourceStore,
  tokenGroups: tokenGroupResourceStore,
  buildSingleAssetsIndex: buildSingleAssetsIndexFromTokenIds,
  buildMultiAssetsIndex: buildMultiAssetsIndexFromTokenIds,
});

export const prepareSingleAddressTokenAssetsProjection = (
  input: SingleTokenAssetsProjectionInput,
) => useTokenAssetsIndexStore.getState().ensureSingleAssetsResult(input);

export const prepareMultiAddressTokenAssetsProjection = (
  input: MultiTokenAssetsProjectionInput,
) => useTokenAssetsIndexStore.getState().ensureMultiAssetsResult(input);

const getChangedTokenIndexAddresses = (
  previousVersions: TokenIndexState['addressVersions'],
  nextVersions: TokenIndexState['addressVersions'],
) => {
  const changedAddresses = new Set([
    ...Object.keys(previousVersions),
    ...Object.keys(nextVersions),
  ]);

  return Array.from(changedAddresses).filter(
    address => previousVersions[address] !== nextVersions[address],
  );
};

let lastTokenIndexAddressVersions =
  useTokenIndexStore.getState().addressVersions;
useTokenIndexStore.subscribe(state => {
  if (state.addressVersions === lastTokenIndexAddressVersions) {
    return;
  }

  const previousVersions = lastTokenIndexAddressVersions;
  lastTokenIndexAddressVersions = state.addressVersions;
  const changedAddresses = getChangedTokenIndexAddresses(
    previousVersions,
    state.addressVersions,
  );

  useTokenAssetsIndexStore
    .getState()
    .syncSingleAssetsResultsForAddresses(changedAddresses);
  useTokenAssetsIndexStore
    .getState()
    .syncMultiAssetsResultsForAddresses(changedAddresses);
});

let lastTokenListMapSyncedToRuntime: TokenListState['tokenListMap'] | undefined;

const syncTokenRuntimeStoresFromTokenListMap = (
  tokenListMap: TokenListState['tokenListMap'],
  addresses: string[],
  source: ObservableResourceValueSource = 'remote',
  options?: {
    markTokenListMapSynced?: boolean;
    markPersistencePending?: boolean;
  },
) => {
  const normalizedAddresses = Array.from(normalizeAddressSet(addresses));
  const persistenceTicket = options?.markPersistencePending
    ? tokenProjectionPersistenceGate.markDirty(normalizedAddresses)
    : undefined;
  const trace = beginAssetDataLoadDiagnostic(
    'token-runtime-sync',
    normalizedAddresses.join('|'),
    {
      addressCount: normalizedAddresses.length,
      source,
    },
  );

  if (!normalizedAddresses.length) {
    if (options?.markTokenListMapSynced) {
      lastTokenListMapSyncedToRuntime = tokenListMap;
    }
    trace.finish({ path: 'empty-addresses' });
    return persistenceTicket;
  }

  tokenEntityResourceStore.syncAddressesFromTokenListMap(
    tokenListMap,
    normalizedAddresses,
    source,
  );
  trace.mark('entity-resources-synced', {
    tokenCount: normalizedAddresses.reduce(
      (count, address) => count + (tokenListMap[address]?.length || 0),
      0,
    ),
  });
  useTokenIndexStore
    .getState()
    .syncFromTokenListMap(tokenListMap, normalizedAddresses);
  trace.mark('index-and-projections-synced');

  if (options?.markTokenListMapSynced) {
    lastTokenListMapSyncedToRuntime = tokenListMap;
  }
  trace.finish();
  return persistenceTicket;
};

const settleTokenProjectionPersistence = (
  ticket: AddressPersistenceTicket | undefined,
  persistence: Promise<boolean>,
  addresses?: string[],
) => {
  persistence
    .then(success => {
      tokenProjectionPersistenceGate.settle(ticket, {
        addresses,
        success,
      });
    })
    .catch(error => {
      tokenProjectionPersistenceGate.settle(ticket, {
        addresses,
        success: false,
      });
      console.error('Token entity persistence failed:', error);
    });
};

// 暂存地址全量快照尚未水合期间收到的单币更新，待本地 DB 水合完成时一次性合并
const pendingTokenPatches = new Map<string, ITokenItem[]>();
const activeSingleTokenPatchHydrations = new Map<string, number>();

// 仅在没有单币水合在途时清理暂存队列，避免远端全量覆盖后滞留历史零余额补丁
const clearIdlePendingTokenPatches = (addresses: string[]) => {
  addresses.forEach(address => {
    const normalized = normalizeAddress(address);
    if (!activeSingleTokenPatchHydrations.get(normalized)) {
      pendingTokenPatches.delete(normalized);
    }
  });
};

// 已直接落到内存快照的新单币更新，从在途暂存队列里原地剔除同币旧补丁，避免旧水合 finally 回放将其覆盖
const dropSupersededPendingTokenPatch = (
  normalizedAddress: string,
  nextToken: ITokenItem,
) => {
  const pendingPatches = pendingTokenPatches.get(normalizedAddress);
  if (!pendingPatches) {
    return;
  }
  const nextChain = nextToken.chain.toLowerCase();
  for (let i = pendingPatches.length - 1; i >= 0; i -= 1) {
    const queued = pendingPatches[i];
    if (
      queued &&
      queued.chain.toLowerCase() === nextChain &&
      isSameAddress(queued.id, nextToken.id)
    ) {
      pendingPatches.splice(i, 1);
    }
  }
};

const tokenCacheHydrator = createAddressListSnapshotHydrator<ITokenItem>({
  load: async addresses => {
    const tokens = await TokenItemEntity.batchMultiAddressTokens(addresses);
    return buildTokenListMapFromEntities(
      addresses,
      tokens as TokenItemEntity[],
    );
  },
  apply: (snapshots, addresses) => {
    // 水合写入内存前，先叠加期间暂存的单币更新，并立即移除队列防止重复消费
    for (const address of addresses) {
      const patches = pendingTokenPatches.get(address);
      if (patches) {
        pendingTokenPatches.delete(address);
        snapshots[address] = patches.reduce(
          applyTokenPatch,
          snapshots[address] || [],
        );
      }
    }
    const nextTokenListMap = mergeAddressListSnapshots(
      tokenListStore.getState().tokenListMap,
      addresses,
      snapshots,
    );
    syncTokenRuntimeStoresFromTokenListMap(
      nextTokenListMap,
      addresses,
      'hydrate',
      {
        markTokenListMapSynced: true,
      },
    );
    tokenListStore.setState({ tokenListMap: nextTokenListMap });
  },
});

// 清缓存或重置同步时，作废所有在途水合并清空待合并单币更新，防止旧数据回写
registerSyncAbortHandler(() => {
  tokenProjectionPersistenceGate.clear();
  tokenCacheHydrator.invalidateAll();
  pendingTokenPatches.clear();
  lastFullChainEmptySyncAtByAddress.clear();
  inFlightUsedChainListByAddress.clear();
});

const tokenListStore = zCreate<TokenListState>((set, get) => ({
  tokenListMap: {},
  sourceSnapshotReadyByAddress: {},
  isLoading: false, // 整体的 loading 状态
  tokenDisplayMode: getTokenDisplayModeSnapshot(),
  // 单个地址的 loading 状态：cache token拿到loading设置false，等所有token都拿到allLoading才设置false
  isLoadingByAddress: {},
  setTokenDisplayMode(mode) {
    set(() => ({ tokenDisplayMode: mode }));
    setPreferenceTokenDisplayMode(mode).catch(console.error);
  },
  async initStore() {
    const startedAt = Date.now();
    markStartupPerf('tokenListStore', 'initStore_start');

    // 在 App 启动时执行，初始化冷备数据
    // 取 Top10 地址
    const addressesStartedAt = Date.now();
    const top10Addresses = getSelectedBalanceAddressesSnapshot();
    markStartupPerf('tokenListStore', 'selected_addresses_snapshot_end', {
      elapsedMs: Date.now() - addressesStartedAt,
      count: top10Addresses.length,
    });

    const lowerAddresses = Array.from(
      new Set(top10Addresses.map(item => item.toLowerCase())),
    );
    const loadStartedAt = Date.now();
    // 首页资产列表固定按 byAddress 展示，冷启动统一预恢该模式投影，避免老用户持久化偏好导致缓存错位
    const projectionKey = prepareMultiAddressTokenAssetsProjection({
      addresses: lowerAddresses,
      tokenDisplayMode: 'byAddress',
    });
    const projectionRestored = await restoreMultiAssetsProjectionForAddresses(
      projectionKey,
      lowerAddresses,
    );
    if (projectionRestored) {
      const projection =
        useTokenAssetsIndexStore.getState().multiAssetsResultByKey[
          projectionKey
        ];
      markStartupPerf('tokenListStore', 'load_cache_end', {
        elapsedMs: Date.now() - loadStartedAt,
        count: lowerAddresses.length,
        loadedAddressCount: 0,
        tokenCount: projection?.tokenIds.length || 0,
        path: 'projection',
      });
      markStartupPerf('tokenListStore', 'initStore_end', {
        elapsedMs: Date.now() - startedAt,
        count: lowerAddresses.length,
      });
      return;
    }
    const missingAddresses = getAddressesWithoutListSnapshot(
      lowerAddresses,
      get().tokenListMap,
    );
    await tokenCacheHydrator.hydrate(missingAddresses);
    const tokenMap = get().tokenListMap;
    markStartupPerf('tokenListStore', 'load_cache_end', {
      elapsedMs: Date.now() - loadStartedAt,
      count: lowerAddresses.length,
      loadedAddressCount: missingAddresses.length,
      tokenCount: Object.values(tokenMap).reduce(
        (acc, tokens) => acc + tokens.length,
        0,
      ),
    });

    markStartupPerf('tokenListStore', 'initStore_end', {
      elapsedMs: Date.now() - startedAt,
      count: lowerAddresses.length,
    });
  },

  async batchGetTokenList(addresses: string[], force = false, options = {}) {
    const lowerAddresses = Array.from(
      new Set(addresses.map(item => item.toLowerCase())),
    );
    const preferredProjectionKey = options.preferredMultiAssetsProjectionKey;
    return multiAddressTokenBatchRefreshes.run(
      lowerAddresses,
      force,
      async ticket => {
        const requestId = multiAddressTokenRequests.next();
        const addressRequest = tokenAddressRequests.reserve(lowerAddresses);
        const trace = beginAssetDataLoadDiagnostic(
          'multi-address-token',
          lowerAddresses.join('|'),
          {
            addressCount: lowerAddresses.length,
            force,
          },
        );
        const isCurrentRequest = () =>
          multiAddressTokenRequests.isCurrent(requestId);
        const getCurrentAddresses = () =>
          isCurrentRequest()
            ? tokenAddressRequests.getCurrentAddresses(addressRequest)
            : [];
        const isForceRequested = () => force || ticket.isForceRequested();
        const projectionRestorePromise =
          preferredProjectionKey && !force
            ? restoreMultiAssetsProjectionForAddresses(
                preferredProjectionKey,
                lowerAddresses,
              )
            : Promise.resolve(false);

        if (!lowerAddresses.length) {
          set(() => ({ isLoading: true }));
          await new Promise(resolve => setTimeout(resolve, 0));
          if (isCurrentRequest()) {
            clearIdlePendingTokenPatches(
              Array.from(pendingTokenPatches.keys()),
            );
            set(() => ({
              tokenListMap: {},
              sourceSnapshotReadyByAddress: {},
              isLoading: false,
            }));
          }
          trace.finish({ path: 'empty-addresses' });
          return;
        }

        try {
          let confirmedLocalAddresses: string[] = [];
          if (!isForceRequested()) {
            const [expirationByAddress, projectionRestored] = await Promise.all(
              [
                getDataExpirationByAddress(lowerAddresses),
                projectionRestorePromise,
              ],
            );
            const currentTokenState = get();
            const effectiveExpirationByAddress = Object.fromEntries(
              lowerAddresses.map(address => [
                address,
                Boolean(expirationByAddress[address]) &&
                  !hasFreshEmptyFullChainSnapshot(currentTokenState, address),
              ]),
            );
            const isExpired = Object.values(effectiveExpirationByAddress).some(
              Boolean,
            );
            confirmedLocalAddresses = lowerAddresses.filter(
              address => !effectiveExpirationByAddress[address],
            );
            trace.mark('expiry-resolved', {
              isExpired,
              projectionRestored,
            });
            if (!isExpired && !isForceRequested()) {
              if (projectionRestored && !ticket.isFullSnapshotRequested()) {
                set(state => ({
                  sourceSnapshotReadyByAddress: markAssetSourceSnapshotsReady(
                    state.sourceSnapshotReadyByAddress,
                    confirmedLocalAddresses,
                  ),
                }));
                const projection = preferredProjectionKey
                  ? useTokenAssetsIndexStore.getState().multiAssetsResultByKey[
                      preferredProjectionKey
                    ]
                  : undefined;
                const itemCount = projection?.tokenIds.length || 0;
                trace.mark('local-projection-loaded', { itemCount });
                trace.finish({ path: 'local-projection', itemCount });
                return;
              }
              const missingAddresses = getAddressesWithoutListSnapshot(
                lowerAddresses,
                get().tokenListMap,
              );
              await tokenCacheHydrator.hydrate(missingAddresses);
              set(state => ({
                sourceSnapshotReadyByAddress: markAssetSourceSnapshotsReady(
                  state.sourceSnapshotReadyByAddress,
                  confirmedLocalAddresses,
                ),
              }));
              const itemCount = lowerAddresses.reduce(
                (count, address) =>
                  count + (get().tokenListMap[address]?.length || 0),
                0,
              );
              trace.mark('local-db-loaded', { itemCount });
              trace.finish({
                path: missingAddresses.length ? 'local-db' : 'memory-snapshot',
                itemCount,
                loadedAddressCount: missingAddresses.length,
              });
              return;
            }
            if (!isExpired) {
              confirmedLocalAddresses = [];
              trace.mark('force-refresh-coalesced');
            }
          }

          if (
            !isCurrentRequest() ||
            !tokenAddressRequests.activate(addressRequest).length
          ) {
            trace.finish({ path: 'stale-before-remote' });
            return;
          }
          tokenCacheHydrator.invalidate(lowerAddresses);

          if (isCurrentRequest()) {
            set(() => ({ isLoading: true }));
          }

          const currentTokenListMap = get().tokenListMap;
          const hasMemorySnapshot = lowerAddresses.every(address =>
            Object.prototype.hasOwnProperty.call(currentTokenListMap, address),
          );
          const projectionRestored = await projectionRestorePromise;
          const canRetainProjectionOnly =
            projectionRestored && !ticket.isFullSnapshotRequested();
          const shouldHydrateStaleLocalDb =
            !force && !hasMemorySnapshot && !canRetainProjectionOnly;
          if (shouldHydrateStaleLocalDb) {
            const missingAddresses = getAddressesWithoutListSnapshot(
              lowerAddresses,
              get().tokenListMap,
            );
            await tokenCacheHydrator.hydrate(missingAddresses);
            const localItemCount = lowerAddresses.reduce(
              (count, address) =>
                count + (get().tokenListMap[address]?.length || 0),
              0,
            );
            trace.mark('stale-local-db-loaded', {
              itemCount: localItemCount,
              loadedAddressCount: missingAddresses.length,
            });
            if (getCurrentAddresses().length) {
              trace.mark('stale-local-store-published', {
                itemCount: localItemCount,
              });
            }
          } else {
            trace.mark('memory-snapshot-retained', {
              hasMemorySnapshot,
              projectionRestored,
            });
          }
          if (confirmedLocalAddresses.length) {
            set(state => ({
              sourceSnapshotReadyByAddress: markAssetSourceSnapshotsReady(
                state.sourceSnapshotReadyByAddress,
                confirmedLocalAddresses,
              ),
            }));
          }

          const stateBeforeCache = get();
          const missingRemoteAddresses = getAddressesWithoutListSnapshot(
            lowerAddresses,
            stateBeforeCache.tokenListMap,
          );
          const projectedRemoteAddresses = getRestoredTokenProjectionAddresses(
            missingRemoteAddresses,
          );
          // 仅对既无内存快照、又无冷启动投影且未就绪的地址发 cache_token_list，其余直接跳过
          const cacheTargetAddresses = missingRemoteAddresses.filter(
            address =>
              !stateBeforeCache.sourceSnapshotReadyByAddress[address] &&
              !projectedRemoteAddresses.has(address),
          );

          const cacheTokenMap: Record<string, ITokenItem[]> = {};
          const cacheSucceededAddresses = new Set<string>();
          if (cacheTargetAddresses.length) {
            const cacheTokenQueue = new PQueue({
              concurrency: 5,
            });
            trace.mark('cache-requests-dispatched', {
              addressCount: cacheTargetAddresses.length,
              concurrency: 5,
            });
            await Promise.allSettled(
              cacheTargetAddresses.map(address =>
                cacheTokenQueue.add(async () => {
                  const list = await queryTokensCache(address);
                  cacheTokenMap[address] = filterInterfaceTokenList(
                    list.map(item => tokenItemToITokenItem(item, address)),
                  );
                  cacheSucceededAddresses.add(address);
                }),
              ),
            );
            trace.mark('cache-responses-completed', {
              addressCount: cacheTargetAddresses.length,
              succeededAddressCount: cacheSucceededAddresses.size,
              failedAddressCount:
                cacheTargetAddresses.length - cacheSucceededAddresses.size,
              itemCount: Object.values(cacheTokenMap).reduce(
                (count, tokens) => count + tokens.length,
                0,
              ),
            });
          }
          const currentAddressesAfterCache = getCurrentAddresses();
          if (!currentAddressesAfterCache.length) {
            trace.finish({ path: 'stale-after-cache' });
            return;
          }
          const latestTokenState = get();
          const latestTokenListMap = latestTokenState.tokenListMap;
          const addressesWithoutSnapshot = currentAddressesAfterCache.filter(
            address =>
              !Object.prototype.hasOwnProperty.call(
                latestTokenListMap,
                address,
              ),
          );
          const restoredProjectionAddresses =
            getRestoredTokenProjectionAddresses(addressesWithoutSnapshot);
          const cacheApplicableAddresses = addressesWithoutSnapshot.filter(
            address =>
              cacheSucceededAddresses.has(address) &&
              !latestTokenState.sourceSnapshotReadyByAddress[address] &&
              !restoredProjectionAddresses.has(address),
          );

          if (cacheApplicableAddresses.length) {
            const mergedCacheTokenMap = { ...latestTokenListMap };
            cacheApplicableAddresses.forEach(address => {
              mergedCacheTokenMap[address] = cacheTokenMap[address] || [];
            });
            syncTokenRuntimeStoresFromTokenListMap(
              mergedCacheTokenMap,
              cacheApplicableAddresses,
              'remote',
              {
                markTokenListMapSynced: true,
                markPersistencePending: true,
              },
            );
            tokenCacheHydrator.invalidate(cacheApplicableAddresses);
            set(() => ({ tokenListMap: mergedCacheTokenMap }));
            trace.mark('cache-store-published', {
              addressCount: cacheApplicableAddresses.length,
            });
          } else {
            trace.mark('cache-store-skipped', {
              reason: 'memory-snapshot-retained',
            });
          }

          const remoteFetchRevision = ++tokenRemoteFetchRevision;
          const realTimeTokenMap: Record<string, ITokenItem[]> = {};
          const completeRealTimeTokenMap: Record<string, ITokenItem[]> = {};
          const realTimeTokenQueue = new PQueue({
            concurrency: 15,
          });
          let usedChainListSucceededAddressCount = 0;
          let requestedChainCount = 0;
          trace.mark('remote-address-requests-dispatched', {
            addressCount: lowerAddresses.length,
            chainConcurrency: 15,
          });
          const remoteAddressResults = await Promise.allSettled(
            lowerAddresses.map(async address => {
              const chains = await fetchUsedChainListDeduped(address);
              const chainIdList = chains.map(item => item.id);
              usedChainListSucceededAddressCount += 1;
              requestedChainCount += chainIdList.length;
              const res = await Promise.allSettled(
                chainIdList.map(async serverId => {
                  const tokens =
                    (await realTimeTokenQueue.add(async () => {
                      const chainTokensRes = await requestOpenApiWithChainId(
                        ({ openapi: _openapi }) =>
                          _openapi.listToken(address, serverId, true),
                        {
                          isTestnet: false,
                        },
                      );
                      return filterInterfaceTokenList(
                        chainTokensRes.map(item =>
                          tokenItemToITokenItem(item, address),
                        ),
                      );
                    })) || [];
                  return { serverId, tokens };
                }),
              );

              const fulfilledChainSnapshots = res.flatMap(result =>
                result.status === 'fulfilled' ? [result.value] : [],
              );
              const hasFailedChain = res.some(
                result => result.status === 'rejected',
              );

              // A chain failure must not invalidate the other chains of this
              // address. Keep the last usable snapshot for failed chains and only
              // mark the address fresh when every requested chain succeeded.
              if (!fulfilledChainSnapshots.length && hasFailedChain) {
                return;
              }

              if (
                hasFailedChain &&
                (canRetainProjectionOnly ||
                  restoredProjectionAddresses.has(address)) &&
                !hasMemorySnapshot
              ) {
                // Projection-first Home restores do not populate the complete
                // address map. Hydrate only this failure case so successful
                // chains can still merge with the last usable failed-chain data.
                await tokenCacheHydrator.hydrate([address]);
              }
              const nextTokens = hasFailedChain
                ? fulfilledChainSnapshots.reduce(
                    (tokens, snapshot) =>
                      replaceTokensByChain(
                        tokens,
                        snapshot.tokens,
                        snapshot.serverId,
                      ),
                    get().tokenListMap[address] || [],
                  )
                : fulfilledChainSnapshots.flatMap(snapshot => snapshot.tokens);

              realTimeTokenMap[address] = nextTokens;
              if (!hasFailedChain) {
                completeRealTimeTokenMap[address] = nextTokens;
              }
            }),
          );
          trace.mark('remote-addresses-settled', {
            addressCount: lowerAddresses.length,
            succeededAddressCount: remoteAddressResults.filter(
              result => result.status === 'fulfilled',
            ).length,
            failedAddressCount: remoteAddressResults.filter(
              result => result.status === 'rejected',
            ).length,
            usedChainListSucceededAddressCount,
            requestedChainCount,
          });

          const remoteApplicableAddresses = getCurrentAddresses().filter(
            address =>
              Object.prototype.hasOwnProperty.call(realTimeTokenMap, address),
          );
          const latestTokenListMapForRemote = get().tokenListMap;
          const applicableRealTimeTokenMap = Object.fromEntries(
            remoteApplicableAddresses.map(address => [
              address,
              mergePreservedSingleChainTokens(
                address,
                realTimeTokenMap[address] || [],
                remoteFetchRevision,
                latestTokenListMapForRemote[address],
              ),
            ]),
          );
          trace.mark('remote-responses-completed', {
            itemCount: Object.values(applicableRealTimeTokenMap).reduce(
              (count, tokens) => count + tokens.length,
              0,
            ),
          });
          if (!remoteApplicableAddresses.length) {
            trace.finish({ path: 'stale-after-remote' });
            return;
          }

          const nextTokenListMap = mergeAddressListSnapshots(
            latestTokenListMapForRemote,
            remoteApplicableAddresses,
            applicableRealTimeTokenMap,
          );
          const persistenceTicket = syncTokenRuntimeStoresFromTokenListMap(
            nextTokenListMap,
            remoteApplicableAddresses,
            'remote',
            {
              markTokenListMapSynced: true,
              markPersistencePending: true,
            },
          );
          tokenCacheHydrator.invalidate(remoteApplicableAddresses);
          clearIdlePendingTokenPatches(remoteApplicableAddresses);
          const completeApplicableAddresses = remoteApplicableAddresses.filter(
            address =>
              Object.prototype.hasOwnProperty.call(
                completeRealTimeTokenMap,
                address,
              ),
          );
          set(state => ({
            tokenListMap: nextTokenListMap,
            sourceSnapshotReadyByAddress: markAssetSourceSnapshotsReady(
              state.sourceSnapshotReadyByAddress,
              completeApplicableAddresses,
            ),
            isLoading: false,
          }));
          recordCommittedFullChainRevisions(
            completeApplicableAddresses,
            remoteFetchRevision,
          );
          const completeApplicableRealTimeTokenMap = Object.fromEntries(
            completeApplicableAddresses.map(address => [
              address,
              applicableRealTimeTokenMap[address] || [],
            ]),
          );
          recordFullChainEmptySyncTimestamps(
            completeApplicableRealTimeTokenMap,
          );
          if (Object.keys(completeApplicableRealTimeTokenMap).length) {
            settleTokenProjectionPersistence(
              persistenceTicket,
              syncRemoteTokensForAddresses(completeApplicableRealTimeTokenMap),
              completeApplicableAddresses,
            );
          }
          trace.finish({ path: 'cache-then-remote' });
        } catch (error) {
          trace.fail({ phase: 'load' });
          throw error;
        } finally {
          if (isCurrentRequest() && get().isLoading) {
            set(() => ({ isLoading: false }));
          }
        }
      },
      {
        allowProjectionOnly: !!preferredProjectionKey && !force,
      },
    );
  },

  async getTokenList(address: string, force = false, chainServerId?: string) {
    const normalizedAddress = address.toLowerCase();
    const targetChainServerId = chainServerId || undefined;
    const requestCoordinator = targetChainServerId
      ? tokenChainRequests
      : tokenAddressRequests;
    const requestKey = targetChainServerId
      ? `${normalizedAddress}::${targetChainServerId.toLowerCase()}`
      : normalizedAddress;
    const addressRequest = requestCoordinator.reserve([requestKey]);
    const isCurrentRequest = () =>
      requestCoordinator.isCurrent(addressRequest, requestKey);
    const trace = beginAssetDataLoadDiagnostic(
      'single-address-token',
      normalizedAddress,
      {
        force,
        chainServerId: targetChainServerId || null,
      },
    );
    let isExpired: boolean;
    try {
      isExpired =
        (await isDataExpired(normalizedAddress)) &&
        !hasFreshEmptyFullChainSnapshot(get(), normalizedAddress);
      trace.mark('expiry-resolved', { isExpired });
    } catch (error) {
      trace.fail({ phase: 'expiry' });
      throw error;
    }
    const currentStateTokens = get().tokenListMap[normalizedAddress] || [];
    const hasCurrentAddressTokens = currentStateTokens.length > 0;
    const hasCurrentAddressSnapshot = Object.prototype.hasOwnProperty.call(
      get().tokenListMap,
      normalizedAddress,
    );

    // 单链刷新仅需 1 次 listToken，直接跳过延迟且不完整的 cache_token_list；
    // 全链刷新若本地有有效数据，也跳过缓存接口避免闪烁。
    const isRefreshingWithValidLocalTokens =
      !!targetChainServerId ||
      (hasCurrentAddressTokens && (force || !isExpired));

    /**
     * 阶段一： 校验有效期，有效期内直接用本地数据
     */
    if (!force && !isExpired) {
      try {
        if (!hasCurrentAddressSnapshot) {
          await tokenCacheHydrator.hydrate([normalizedAddress]);
        }
        set(state => ({
          sourceSnapshotReadyByAddress: markAssetSourceSnapshotsReady(
            state.sourceSnapshotReadyByAddress,
            [normalizedAddress],
          ),
        }));
        const itemCount = get().tokenListMap[normalizedAddress]?.length || 0;
        trace.mark('local-db-loaded', { itemCount });
        trace.mark('local-store-published', { itemCount });
        trace.finish({ path: 'local-db' });
        return;
      } catch (error) {
        trace.fail({ phase: 'local-db' });
        throw error;
      }
    }

    if (!requestCoordinator.activate(addressRequest).length) {
      trace.finish({ path: 'stale-before-remote' });
      return;
    }
    // 全链刷新直接作废旧水合；单链刷新保留水合机会，避免冷启动纯投影态丢掉其他链本地快照
    if (!targetChainServerId) {
      tokenCacheHydrator.invalidate([normalizedAddress]);
    }

    set(state => ({
      isLoadingByAddress: {
        ...state.isLoadingByAddress,
        [normalizedAddress]: { loading: true, allLoading: true },
      },
    }));

    try {
      const shouldHydrateStaleLocalTokens =
        !hasCurrentAddressSnapshot &&
        (!!targetChainServerId || (!force && isExpired));
      const cacheListPromise = isRefreshingWithValidLocalTokens
        ? null
        : queryTokensCache(address);

      if (shouldHydrateStaleLocalTokens) {
        try {
          await tokenCacheHydrator.hydrate([normalizedAddress]);
          if (!isCurrentRequest()) {
            trace.finish({ path: 'stale-after-hydrate' });
            return;
          }
          const localTokens = get().tokenListMap[normalizedAddress] || [];
          trace.mark('stale-local-db-loaded', {
            itemCount: localTokens.length,
          });

          if (localTokens.length > 0) {
            set(state => ({
              isLoadingByAddress: {
                ...state.isLoadingByAddress,
                [normalizedAddress]: { loading: false, allLoading: true },
              },
            }));
            trace.mark('stale-local-store-published', {
              itemCount: localTokens.length,
            });
          }
        } catch (error) {
          trace.mark('stale-local-hydrate-failed');
          console.error('hydrate stale local token snapshot failed', error);
        }
      }

      /**
       * 阶段二： 从缓存接口中获取数据，注意缓存接口有30s延迟，且不完整（只包含核心token）
       */
      if (isRefreshingWithValidLocalTokens) {
        set(state => ({
          isLoadingByAddress: {
            ...state.isLoadingByAddress,
            [normalizedAddress]: { loading: false, allLoading: true },
          },
        }));
        trace.mark('cache-skipped', {
          itemCount: currentStateTokens.length,
        });
      } else {
        const cacheList = await cacheListPromise!;
        if (!isCurrentRequest()) {
          trace.finish({ path: 'stale-after-cache' });
          return;
        }
        trace.mark('cache-response', { itemCount: cacheList.length });
        const cacheTokens = filterInterfaceTokenList(
          cacheList.map(item => tokenItemToITokenItem(item, address)),
        );
        const currentState = get();
        const previousTokens =
          currentState.tokenListMap[normalizedAddress] || [];

        // 以此弥补cache接口数据不完整，带来的接口列表闪动
        let noCoreDBTokens: ITokenItem[] = [];
        if (!previousTokens.some(token => !token.is_core)) {
          const noCoreDBTokensList =
            await TokenItemEntity.batchQueryNoCoreTokens(normalizedAddress);
          if (!isCurrentRequest()) {
            trace.finish({ path: 'stale-after-non-core-cache' });
            return;
          }
          noCoreDBTokens = filterInterfaceTokenList(
            noCoreDBTokensList.map(tokenItemEntityToTokenItem),
          );
          trace.mark('non-core-db-loaded', {
            itemCount: noCoreDBTokens.length,
          });
        }

        const mergedCacheTokens = replacePreviousCoreTokensWithCacheTokens(
          previousTokens,
          cacheTokens,
          noCoreDBTokens,
        );
        const nextTokenListMap = {
          ...currentState.tokenListMap,
          [normalizedAddress]: mergedCacheTokens,
        };
        syncTokenRuntimeStoresFromTokenListMap(
          nextTokenListMap,
          [normalizedAddress],
          'remote',
          {
            markTokenListMapSynced: true,
            markPersistencePending: true,
          },
        );
        tokenCacheHydrator.invalidate([normalizedAddress]);
        set(state => ({
          tokenListMap: nextTokenListMap,
          isLoadingByAddress: {
            ...state.isLoadingByAddress,
            // cache已经拿到，但是不是所有token都拿到
            [normalizedAddress]: { loading: false, allLoading: true },
          },
        }));
        trace.mark('cache-store-published', {
          itemCount: mergedCacheTokens.length,
        });
      }

      /**
       * 阶段三： 从链接口中获取数据
       */
      const remoteFetchRevision = ++tokenRemoteFetchRevision;
      let chainIdList: string[] = [];
      if (targetChainServerId) {
        chainIdList = [targetChainServerId];
      } else {
        // 单地址的查询还是使用 usedChainList，不然担心 token 选择器之类的地方用户找不到自己的 token
        const chains = await fetchUsedChainListDeduped(address);
        chainIdList = chains.map(item => item.id);
      }
      if (!isCurrentRequest()) {
        trace.finish({ path: 'stale-after-chains' });
        return;
      }
      trace.mark('remote-chains-resolved', {
        chainCount: chainIdList.length,
      });
      const realTimeTokenQueue = new PQueue({
        concurrency: 15,
      });
      const res = await Promise.allSettled(
        chainIdList.map(
          async serverId =>
            await realTimeTokenQueue.add(async () => {
              const chainTokensRes = await requestOpenApiWithChainId(
                ({ openapi: _openapi }) =>
                  _openapi.listToken(address, serverId, true),
                {
                  isTestnet: false,
                },
              );
              const tokenList = filterInterfaceTokenList(
                chainTokensRes.map(item =>
                  tokenItemToITokenItem(item, address),
                ),
              );
              return tokenList;
            }),
        ),
      );
      const failed = res.find(result => result.status === 'rejected');
      if (failed?.status === 'rejected') {
        trace.fail({ phase: 'remote-chain' });
        console.error('ServiceErrorType.Token', failed.reason);
        return;
      }
      const results = res
        .map(result => (result.status === 'fulfilled' ? result.value : []))
        .flat() as ITokenItem[];
      trace.mark('remote-token-responses', { itemCount: results.length });
      if (!isCurrentRequest()) {
        trace.finish({ path: 'stale-after-remote' });
        return;
      }

      if (targetChainServerId) {
        if (
          (committedFullChainRevisionByAddress.get(normalizedAddress) ?? 0) >
          remoteFetchRevision
        ) {
          trace.finish({ path: 'stale-after-remote' });
          return;
        }
        const currentState = get();
        const previousTokens =
          currentState.tokenListMap[normalizedAddress] || [];
        const nextAddressTokens = replaceTokensByChain(
          previousTokens,
          results,
          targetChainServerId,
        );
        const nextTokenListMap = {
          ...currentState.tokenListMap,
          [normalizedAddress]: nextAddressTokens,
        };
        const persistenceTicket = syncTokenRuntimeStoresFromTokenListMap(
          nextTokenListMap,
          [normalizedAddress],
          'remote',
          {
            markTokenListMapSynced: true,
            markPersistencePending: true,
          },
        );
        tokenCacheHydrator.invalidate([normalizedAddress]);
        set(() => ({
          tokenListMap: nextTokenListMap,
        }));
        if (nextAddressTokens.length > 0) {
          lastFullChainEmptySyncAtByAddress.delete(normalizedAddress);
        }
        recordCommittedSingleChainRevision(
          normalizedAddress,
          targetChainServerId,
          remoteFetchRevision,
        );
        // 单链刷新只持久化目标链增量，避免整地址其他链 token 被重复写入 SQLite
        settleTokenProjectionPersistence(
          persistenceTicket,
          syncRemoteTokens(normalizedAddress, results, {
            cleanupStale: false,
            cleanupStaleChainServerId: targetChainServerId,
          }),
        );
      } else {
        const latestTokenListMap = get().tokenListMap;
        const mergedResults = mergePreservedSingleChainTokens(
          normalizedAddress,
          results,
          remoteFetchRevision,
          latestTokenListMap[normalizedAddress],
        );
        const nextTokenListMap = {
          ...latestTokenListMap,
          [normalizedAddress]: mergedResults,
        };
        const persistenceTicket = syncTokenRuntimeStoresFromTokenListMap(
          nextTokenListMap,
          [normalizedAddress],
          'remote',
          {
            markTokenListMapSynced: true,
            markPersistencePending: true,
          },
        );
        tokenCacheHydrator.invalidate([normalizedAddress]);
        clearIdlePendingTokenPatches([normalizedAddress]);
        set(state => ({
          tokenListMap: nextTokenListMap,
          sourceSnapshotReadyByAddress: markAssetSourceSnapshotsReady(
            state.sourceSnapshotReadyByAddress,
            [normalizedAddress],
          ),
        }));
        recordCommittedFullChainRevisions(
          [normalizedAddress],
          remoteFetchRevision,
        );
        recordFullChainEmptySyncTimestamps({
          [normalizedAddress]: mergedResults,
        });
        settleTokenProjectionPersistence(
          persistenceTicket,
          syncRemoteTokens(normalizedAddress, mergedResults),
        );
      }
      trace.mark('remote-store-published', { itemCount: results.length });
      trace.finish({ path: 'remote' });
    } catch (error) {
      trace.fail({ phase: 'refresh' });
      throw error;
    } finally {
      if (isCurrentRequest()) {
        set(state => ({
          isLoadingByAddress: {
            ...state.isLoadingByAddress,
            [normalizedAddress]: { loading: false, allLoading: false },
          },
        }));
      }
    }
  },
}));

function applyTokenPatch(currentTokens: ITokenItem[], nextToken: ITokenItem) {
  const matchedIndex = currentTokens.findIndex(
    item =>
      item.chain.toLowerCase() === nextToken.chain.toLowerCase() &&
      isSameAddress(item.id, nextToken.id),
  );
  const hasPositiveAmount = (nextToken.amount || 0) > 0;
  if (matchedIndex > -1) {
    if (hasPositiveAmount) {
      const nextTokens = currentTokens.slice();
      nextTokens[matchedIndex] = nextToken;
      return nextTokens;
    }
    return currentTokens.filter((_, index) => index !== matchedIndex);
  }
  return hasPositiveAmount ? [...currentTokens, nextToken] : currentTokens;
}

const commitPatchedTokens = (
  normalizedAddress: string,
  currentState: TokenListState,
  nextTokens: ITokenItem[],
) => {
  const nextTokenListMap = {
    ...currentState.tokenListMap,
    [normalizedAddress]: nextTokens,
  };
  syncTokenRuntimeStoresFromTokenListMap(
    nextTokenListMap,
    [normalizedAddress],
    'remote',
    {
      markTokenListMapSynced: true,
    },
  );
  tokenCacheHydrator.invalidate([normalizedAddress]);
  tokenListStore.setState({
    tokenListMap: nextTokenListMap,
  });
};

export const patchSingleTokenInStore = async (
  address: string,
  token: Parameters<typeof tokenItemToITokenItem>[0],
) => {
  const normalizedAddress = normalizeAddress(address);
  if (!normalizedAddress) {
    return;
  }
  const nextToken = tokenItemToITokenItem(token, normalizedAddress);
  const hasPositiveAmount = (nextToken.amount || 0) > 0;
  const currentState = tokenListStore.getState();
  const hasAddressSnapshot = Object.prototype.hasOwnProperty.call(
    currentState.tokenListMap,
    normalizedAddress,
  );

  if (!hasAddressSnapshot) {
    const existingEntity = tokenEntityResourceStore.getValue(
      buildTokenEntityId(nextToken),
    );
    // 冷启动投影已展示该币时，先原地刷新实体让页面无闪烁（含余额归零）
    if (existingEntity) {
      tokenEntityResourceStore.upsertTokens([nextToken], 'remote');
    }
    const patches = pendingTokenPatches.get(normalizedAddress) || [];
    patches.push(nextToken);
    pendingTokenPatches.set(normalizedAddress, patches);
    // 未展示的零余额补丁只暂存不触发读库，避免无意义 IO 并防止后续水合读出旧正余额复活
    if (!existingEntity && !hasPositiveAmount) {
      return;
    }

    const startedAbortVersion = getSyncAbortVersion();
    const activeCount =
      activeSingleTokenPatchHydrations.get(normalizedAddress) || 0;
    activeSingleTokenPatchHydrations.set(normalizedAddress, activeCount + 1);
    try {
      await tokenCacheHydrator.hydrate([normalizedAddress]);
    } finally {
      const remainingCount =
        (activeSingleTokenPatchHydrations.get(normalizedAddress) || 1) - 1;
      if (remainingCount > 0) {
        activeSingleTokenPatchHydrations.set(normalizedAddress, remainingCount);
      } else {
        activeSingleTokenPatchHydrations.delete(normalizedAddress);
      }
      if (pendingTokenPatches.get(normalizedAddress) === patches) {
        pendingTokenPatches.delete(normalizedAddress);
        const latestState = tokenListStore.getState();
        // 若等待期间并发远端写好了快照并将本次水合作废，将剩余单币补丁直接合并进内存快照
        if (
          getSyncAbortVersion() === startedAbortVersion &&
          Object.prototype.hasOwnProperty.call(
            latestState.tokenListMap,
            normalizedAddress,
          )
        ) {
          const currentLatestTokens =
            latestState.tokenListMap[normalizedAddress] || [];
          const nextLatestTokens = patches.reduce(
            applyTokenPatch,
            currentLatestTokens,
          );
          if (nextLatestTokens !== currentLatestTokens) {
            commitPatchedTokens(
              normalizedAddress,
              latestState,
              nextLatestTokens,
            );
          }
        }
      }
    }
    return;
  }

  const currentTokens = currentState.tokenListMap[normalizedAddress] || [];
  clearIdlePendingTokenPatches([normalizedAddress]);
  dropSupersededPendingTokenPatch(normalizedAddress, nextToken);
  const nextTokens = applyTokenPatch(currentTokens, nextToken);
  if (nextTokens === currentTokens) {
    return;
  }
  commitPatchedTokens(normalizedAddress, currentState, nextTokens);
};

eventBus.on(EVENT_PATCH_SINGLE_TOKEN, detail => {
  patchSingleTokenInStore(detail.address, detail.token).catch(console.error);
});

const getTokenListMapChangedAddresses = (
  previousTokenListMap: TokenListState['tokenListMap'],
  nextTokenListMap: TokenListState['tokenListMap'],
) => {
  const changedAddresses = new Set<string>();
  const addresses = new Set([
    ...Object.keys(previousTokenListMap).map(normalizeAddress),
    ...Object.keys(nextTokenListMap).map(normalizeAddress),
  ]);

  addresses.forEach(address => {
    if (previousTokenListMap[address] !== nextTokenListMap[address]) {
      changedAddresses.add(address);
    }
  });

  return changedAddresses;
};

const syncKnownTokenProjectionsForAddresses = (
  changedAddresses: Set<string>,
) => {
  const state = useTokenAssetsIndexStore.getState();
  const singleAvailabilityUpdates: Record<string, AssetProjectionAvailability> =
    {};
  const multiAvailabilityUpdates: Record<string, AssetProjectionAvailability> =
    {};
  Object.values(state.singleAssetsConfigByKey).forEach(config => {
    if (!changedAddresses.has(config.address)) {
      return;
    }
    const result = state.singleAssetsResultByKey[config.key];
    if (result) {
      const availability = getTokenAssetsProjectionAvailability(config, result);
      if (state.singleAssetsAvailabilityByKey[config.key] !== availability) {
        singleAvailabilityUpdates[config.key] = availability;
      }
      scheduleTokenAssetsProjectionPersistence(
        config.key,
        'single-address',
        result,
      );
    }
  });
  Object.values(state.multiAssetsConfigByKey).forEach(config => {
    if (
      !config.addresses.some(address =>
        changedAddresses.has(normalizeAddress(address)),
      )
    ) {
      return;
    }
    const result = state.multiAssetsResultByKey[config.key];
    if (result) {
      const availability = getTokenAssetsProjectionAvailability(config, result);
      if (state.multiAssetsAvailabilityByKey[config.key] !== availability) {
        multiAvailabilityUpdates[config.key] = availability;
      }
      scheduleTokenAssetsProjectionPersistence(
        config.key,
        'multi-address',
        result,
        config.tokenDisplayMode,
      );
    }
  });
  if (
    Object.keys(singleAvailabilityUpdates).length ||
    Object.keys(multiAvailabilityUpdates).length
  ) {
    useTokenAssetsIndexStore.setState(draft => {
      Object.entries(singleAvailabilityUpdates).forEach(
        ([key, availability]) => {
          draft.singleAssetsAvailabilityByKey[key] = availability;
        },
      );
      Object.entries(multiAvailabilityUpdates).forEach(
        ([key, availability]) => {
          draft.multiAssetsAvailabilityByKey[key] = availability;
        },
      );
    });
  }
};

let lastComputedTokenListMap = tokenListStore.getState().tokenListMap;
let lastTokenSourceSnapshotReadiness =
  tokenListStore.getState().sourceSnapshotReadyByAddress;
tokenListStore.subscribe(state => {
  if (
    state.tokenListMap === lastComputedTokenListMap &&
    state.sourceSnapshotReadyByAddress === lastTokenSourceSnapshotReadiness
  ) {
    return;
  }
  const previousTokenListMap = lastComputedTokenListMap;
  const tokenListChangedAddresses = getTokenListMapChangedAddresses(
    previousTokenListMap,
    state.tokenListMap,
  );
  const readinessChangedAddresses = getAssetSourceReadinessChangedAddresses(
    lastTokenSourceSnapshotReadiness,
    state.sourceSnapshotReadyByAddress,
  );
  const projectionChangedAddresses = new Set([
    ...tokenListChangedAddresses,
    ...readinessChangedAddresses,
  ]);
  lastComputedTokenListMap = state.tokenListMap;
  lastTokenSourceSnapshotReadiness = state.sourceSnapshotReadyByAddress;
  if (state.tokenListMap === lastTokenListMapSyncedToRuntime) {
    lastTokenListMapSyncedToRuntime = undefined;
    syncKnownTokenProjectionsForAddresses(projectionChangedAddresses);
    return;
  }
  if (!tokenListChangedAddresses.size) {
    syncKnownTokenProjectionsForAddresses(readinessChangedAddresses);
    return;
  }
  tokenEntityResourceStore.syncChangedAddressesFromTokenListMap(
    state.tokenListMap,
    tokenListChangedAddresses,
  );
  useTokenIndexStore
    .getState()
    .syncFromTokenListMap(
      state.tokenListMap,
      Array.from(tokenListChangedAddresses),
    );
  syncKnownTokenProjectionsForAddresses(projectionChangedAddresses);
});

tokenEntityResourceStore.subscribeTokenChanges(changedTokenIds => {
  tokenDisplayExclusion.syncChangedTokens(changedTokenIds, () => {
    useTokenAssetsIndexStore
      .getState()
      .syncChangedTokenAssetsResults(changedTokenIds);
  });
});

export default tokenListStore;
