import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useMemoizedFn } from 'ahooks';
import type {
  AssetCtx,
  AssetPosition,
  ClearinghouseState,
  MarginSummary,
  OpenOrder,
  PerpDexsResponse,
  SpotMeta,
  UserNonFundingLedgerUpdates,
  WsFastAssetCtxs,
  WsFill,
} from '@rabby-wallet/hyperliquid-sdk';
import { UserAbstractionResp } from '@rabby-wallet/hyperliquid-sdk';
// import { ApproveSignatures } from '@/background/service/perps';
import type { Account } from '@/core/startupServices/preference';
import type {
  ApproveSignatures,
  PerpsMarketDataCache,
} from '@/core/services/perpsService';
import {
  DEFAULT_TOP_ASSET,
  DEFAULT_TOKEN_CATEGORY,
  HYPE_CORE_DEPOSIT_WALLET,
} from '@/constant/perps';
import type { PerpsMarketMarginMode } from '@/constant/perps';
import { apisPerps } from '@/core/apis/perps';
import {
  formatAllDexsClearinghouseState,
  formatMarkData,
  formatPositionPnl,
  formatSpotState,
  getPxDecimals,
  mergeFastAssetCtxs,
  type AggregatedClearinghouseState,
  type RawSpotBalance,
} from '@/utils/perps';
import { eventBus, EVENTS } from '@/utils/events';
import { openapi } from '@/core/request';
import { unionBy } from 'lodash';
import { zCreate } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import { STARTUP_TASKS } from '@/core/utils/startupTaskManifest';
import {
  runStartupTask,
  scheduleStartupTask,
} from '@/core/utils/startupScheduler';
import { AppState } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { perpsServiceApi } from '@/core/serviceApi/perps';
import type {
  PerpTopTokenV3,
  PerpTopTokenCategory,
} from '@rabby-wallet/rabby-api/dist/types';
import BigNumber from 'bignumber.js';
import { mergeUserFills, reconcileHttpFills } from './userFills';
import { publishPerpsProHistoryEvent } from './history/perpsHistoryEvents';
import { traceStartupDiagnostic } from '@/core/utils/startupDiagnostics';
import type { PerpsMaintenanceMarginTier } from '@/utils/perpsMargin';
import { confirmPerpsFundingJournalEntry } from './funding/fundingJournal';
import { getPerpsFundingLedgerSettlementNonce } from './funding/fundingHistoryIdentity';
import {
  getSimpleLedgerKey,
  getSimpleWithdrawalBridgeAsset,
  mergeSimpleLedgerHistory,
} from './funding/simpleWithdrawalHistory';
import {
  createPerpsFundingLedgerQuery,
  fetchLatestPerpsFundingLedger,
  fetchPendingPerpsFundingLedger,
  type PerpsFundingLedgerResult,
} from './funding/fundingHistoryLedgerQuery';
import {
  reconcilePerpsFundingHistory,
  type PerpsFundingHistoryObservation,
} from './funding/fundingHistoryReconciliation';
import type {
  AccountHistoryItem,
  PerpsFundingConfirmation,
} from './funding/types';
import { createPerpsUserAbstractionLifecycle } from './userAbstractionLifecycle';
import {
  decidePerpsMarketRefresh,
  fetchPerpsRemoteList,
} from './marketDataRefresh';

export type { AccountHistoryItem } from './funding/types';

let perpsTopTokenCache: PerpTopTokenV3[] = [];
let perpsCategoryCache: PerpTopTokenCategory[] = [];

// Meta-only marketData snapshot: ticker fields are blanked (stale prices must
// never render as current). Bump the version on MarketData shape changes.
const MARKET_DATA_CACHE_VERSION = 3;
const MARKET_DATA_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const EMPTY_MARKET_TICKER = {
  dayBaseVlm: '0',
  dayNtlVlm: '0',
  funding: '0',
  markPx: '',
  midPx: '',
  openInterest: '0',
  oraclePx: '',
  premium: '0',
  prevDayPx: '',
} satisfies Partial<MarketData>;

// A blanket `{ ...item, ...EMPTY_MARKET_TICKER }` would persist undeclared
// extras riding along from `applyAssetCtxsToList`'s ctx spread (e.g.
// `impactPxs`, a live price pair) — stale prices must never hit the disk.
const toCachedMarketData = (item: MarketData): MarketData => ({
  index: item.index,
  logoUrl: item.logoUrl,
  name: item.name,
  displayName: item.displayName,
  quoteAsset: item.quoteAsset,
  maxLeverage: item.maxLeverage,
  minLeverage: item.minLeverage,
  maxUsdValueSize: item.maxUsdValueSize,
  maintenanceMarginTiers: item.maintenanceMarginTiers,
  szDecimals: item.szDecimals,
  pxDecimals: item.pxDecimals,
  marginMode: item.marginMode,
  onlyIsolated: item.onlyIsolated,
  dexId: item.dexId,
  category: item.category,
  categoryId: item.categoryId,
  brief: item.brief,
  description: item.description,
  ...EMPTY_MARKET_TICKER,
});

// Per-dex raw snapshots, source of truth for rebuilding the aggregated
// `currentClearinghouseState`. Stale frames (older `time`) never win.
// Key '' === hyper native dex.
const dexClearinghouseStatesCache = new Map<string, ClearinghouseState>();

// Open orders have no server snapshot time. Accept HTTP only within the same
// account/cache session, with no intervening WS frame or newer same-dex request.
const dexOpenOrdersCache = new Map<string, OpenOrder[]>();
let openOrdersEpoch = 0;
let openOrdersWsRevision = 0;
const openOrdersRequestSequences = new Map<string, number>();

function invalidateOpenOrdersRequests() {
  openOrdersEpoch += 1;
  openOrdersRequestSequences.clear();
}

function resetOpenOrdersCache() {
  invalidateOpenOrdersRequests();
  dexOpenOrdersCache.clear();
}

// HIP-3 dex roster, populated lazily by fetchMarketData.
let perpDexsCache: PerpDexsResponse | null = null;

// Falls back to hyper ('') when marketDataMap hasn't loaded yet.
export const getDexByCoin = (coin: string): string =>
  perpsStore.getState().marketDataMap[coin]?.dexId ?? '';

// 保持原有的接口定义
export interface PositionAndOpenOrder extends AssetPosition {
  openOrders: OpenOrder[];
}

export interface AccountSummary extends MarginSummary {
  withdrawable: string;
}

export interface MarketData {
  index: number;
  logoUrl: string;
  name: string;
  displayName: string;
  quoteAsset: 'USDC' | 'USDT' | 'USDH' | 'USDE'; // derived from Meta.collateralToken
  maxLeverage: number;
  minLeverage: number;
  maxUsdValueSize: string;
  maintenanceMarginTiers: PerpsMaintenanceMarginTier[];
  szDecimals: number;
  pxDecimals: number;
  marginMode?: PerpsMarketMarginMode;
  onlyIsolated?: boolean;
  dayBaseVlm: string;
  dayNtlVlm: string;
  funding: string;
  markPx: string;
  midPx: string;
  openInterest: string;
  oraclePx: string;
  premium: string;
  prevDayPx: string;
  dexId: string;
  category?: string;
  categoryId?: string;
  brief?: string;
  description?: string;
}

export type MarketDataMap = Record<string, MarketData>;
export type MaintenanceMarginTiersByCoin = Record<
  string,
  PerpsMaintenanceMarginTier[]
>;

export type AllDexsClearinghouseState = [string, ClearinghouseState][];

export interface SpotBalance {
  coin: string;
  token: number;
  total: string;
  hold: string;
  available: string;
}

export type MarketDataStatus = 'idle' | 'loading' | 'success' | 'error';

/** HYPE amounts in the staking account (REST `delegatorSummary`). */
export type PerpsStakingSummary = {
  delegated: string;
  undelegated: string;
  totalPendingWithdrawal: string;
};

export interface PerpsState {
  // positionAndOpenOrders: PositionAndOpenOrder[];
  currentClearinghouseState: AggregatedClearinghouseState | null;
  spotState: {
    accountValue: string;
    availableToTrade: string;
    balances: SpotBalance[];
    balancesMap: Record<string, SpotBalance>;
    rawBalances: RawSpotBalance[];
    rawBalancesMap: Record<string, RawSpotBalance>;
    rawBalancesByToken: Record<number, RawSpotBalance>;
    tokenToAvailableAfterMaintenance: [number, string][] | null;
    portfolioMarginEnabled?: boolean;
    portfolioMarginRatio?: string;
    tokenToPortfolioBorrowRatio?: [number, string][];
  };
  spotMeta: SpotMeta | null;
  spotMetaStatus: MarketDataStatus;
  spotAssetCtxs: WsFastAssetCtxs;
  userAbstraction: UserAbstractionResp;
  userAbstractionReady: boolean;
  userAbstractionOwnerAddress: string | null;
  // Address whose abstraction value came from the MMKV cache (or a resolved
  // fetch). Compared against the current account, so it self-invalidates.
  userAbstractionCachedAddress: string | null;
  openOrders: OpenOrder[];
  // A complete open-orders snapshot has been received for the current account.
  isOpenOrdersReady: boolean;
  currentPerpsAccount: Account | null;
  clearinghouseStateMap: Record<string, AggregatedClearinghouseState | null>;
  isFetchAllDone: boolean; // init ClearinghouseStateMap has done
  accountNeedApproveAgent: boolean; // 账户是否需要重新approve agent
  accountNeedApproveBuilderFee: boolean; // 账户是否需要重新approve builder fee
  marketData: MarketData[];
  marketDataMap: MarketDataMap;
  maintenanceMarginTiersByCoin: MaintenanceMarginTiersByCoin;
  marketDataStatus: MarketDataStatus;
  categories: PerpTopTokenCategory[];
  hasPermission: boolean;
  // Lowercased address ('' = IP only) that hasPermission was checked for;
  // null while unknown or after a failed check. Execution gates read
  // hasCurrentPerpPermission instead of the display flag.
  permissionAddress: string | null;
  perpFee: number;
  isLogin: boolean;
  isInitialized: boolean;
  // First WS snapshot received for the current account's clearinghouse state.
  isUserDataReady: boolean;
  // First WS snapshot received for the current account's spot state.
  isSpotStateReady: boolean;
  // Staking-account HYPE for the current account. REST only (no WS feed).
  // Staked HYPE is outside spotState, yet the official portfolio series
  // counts it — the live Portfolio Value needs it to match.
  stakingSummary: PerpsStakingSummary | null;
  stakingStatus: MarketDataStatus;
  // First WS push received for global asset ticker (AllDexsAssetCtxs).
  isMarketTickerReady: boolean;
  approveSignatures: ApproveSignatures;
  userFills: WsFill[];
  userAccountHistory: AccountHistoryItem[];
  /**
   * Pending funding operations that outlived the presentation TTL. They stay
   * available to strict ledger/source reconciliation but are never published
   * to History UI or counted by pending indicators.
   */
  hiddenLocalFundingHistory: AccountHistoryItem[];
  localLoadingHistory: AccountHistoryItem[];
  wsSubscriptions: (() => void)[];
  pollingTimer: NodeJS.Timeout | null;
  fillsOrderTpOrSl: Record<string, 'tp' | 'sl'>;
  favoriteMarkets: string[];
  marginModeByCoin: Record<string, 'cross' | 'isolated'>;
  homePositionPnl: {
    pnl: number;
    show: boolean;
    type: 'pnl' | 'accountValue';
    accountValue: number;
  };
}

const buildMarketDataMap = (list: MarketData[]): MarketDataMap => {
  return list.reduce((acc, item) => {
    acc[item.name] = item;
    return acc;
  }, {} as MarketDataMap);
};

const buildMaintenanceMarginTiersByCoin = (
  list: MarketData[],
): MaintenanceMarginTiersByCoin =>
  list.reduce((result, market) => {
    result[market.name] = market.maintenanceMarginTiers;
    return result;
  }, {} as MaintenanceMarginTiersByCoin);

export const initialState: PerpsState = {
  // positionAndOpenOrders: [],
  openOrders: [],
  currentClearinghouseState: null,
  isFetchAllDone: false,
  spotState: {
    accountValue: '0',
    availableToTrade: '0',
    balances: [],
    balancesMap: {},
    rawBalances: [],
    rawBalancesMap: {},
    rawBalancesByToken: {},
    tokenToAvailableAfterMaintenance: null,
    portfolioMarginEnabled: undefined,
    portfolioMarginRatio: undefined,
    tokenToPortfolioBorrowRatio: undefined,
  },
  spotMeta: null,
  spotMetaStatus: 'idle',
  spotAssetCtxs: {},
  userAbstraction: UserAbstractionResp.default,
  userAbstractionReady: false,
  userAbstractionOwnerAddress: null,
  userAbstractionCachedAddress: null,
  isOpenOrdersReady: false,
  hasPermission: true,
  permissionAddress: null,
  perpFee: 0.00045,
  currentPerpsAccount: null,
  clearinghouseStateMap: {},
  accountNeedApproveAgent: false,
  accountNeedApproveBuilderFee: false,
  marketData: [],
  maintenanceMarginTiersByCoin: {},
  userAccountHistory: [],
  hiddenLocalFundingHistory: [],
  localLoadingHistory: [],
  marketDataMap: {},
  marketDataStatus: 'idle',
  isLogin: false,
  isInitialized: false,
  isUserDataReady: false,
  isSpotStateReady: false,
  stakingSummary: null,
  stakingStatus: 'idle',
  isMarketTickerReady: false,
  userFills: [],
  approveSignatures: [],
  wsSubscriptions: [],
  pollingTimer: null,
  favoriteMarkets: [],
  marginModeByCoin: {},
  homePositionPnl: {
    pnl: 0,
    accountValue: 0,
    show: false,
    type: 'pnl',
  },
  fillsOrderTpOrSl: {},
  categories: DEFAULT_TOKEN_CATEGORY,
};

const isSamePerpsAccountIdentity = (
  prev: Account | null,
  next: Account | null,
): boolean => {
  if (!prev || !next) {
    return prev === next;
  }
  return isSameAddress(prev.address, next.address) && prev.type === next.type;
};

const isSamePerpsOrdersOwner = (
  prev: Account | null,
  next: Account | null,
): boolean => !!prev && !!next && isSameAddress(prev.address, next.address);

export const perpsStore = zCreate<PerpsState>(() => ({ ...initialState }));

export type PerpsAccountRuntimeContext = Readonly<{
  account: Account | null;
  generation: number;
  isInitialized: boolean;
}>;

let perpsAccountRuntimeGeneration = 0;

// Zustand listeners run synchronously with setState. This epoch therefore
// changes before a stale Runtime promise can resume in the microtask queue,
// including during the Store -> React effect gap on account switch/logout.
perpsStore.subscribe((state, previousState) => {
  if (
    !isSamePerpsAccountIdentity(
      previousState.currentPerpsAccount,
      state.currentPerpsAccount,
    )
  ) {
    perpsAccountRuntimeGeneration += 1;
    // Orders belong to the Hyperliquid user, not the signer type: a
    // same-address switch keeps the reused stream's orders valid.
    if (
      !isSamePerpsOrdersOwner(
        previousState.currentPerpsAccount,
        state.currentPerpsAccount,
      )
    ) {
      resetOpenOrdersCache();
    }
  }
});

export const getPerpsAccountRuntimeContext = (): PerpsAccountRuntimeContext => {
  const state = perpsStore.getState();
  return {
    account: state.currentPerpsAccount,
    generation: perpsAccountRuntimeGeneration,
    isInitialized: state.isInitialized,
  };
};

type ActiveUserDataSubscription = {
  address: string;
  ordersContext: OpenOrdersContext;
};

let activeUserDataSubscription: ActiveUserDataSubscription | null = null;
let homeSpotSubscription: {
  address: string;
  unsubscribe: () => void;
} | null = null;
let marketSnapshotUnsubscribe: (() => void) | null = null;
let fastMarketUnsubscribe: (() => void) | null = null;
let fastMarketSubscriptionGeneration = 0;

const canReuseUserDataSubscription = (address: string) =>
  !!activeUserDataSubscription &&
  isSameAddress(activeUserDataSubscription.address, address) &&
  isOpenOrdersContextCurrent(activeUserDataSubscription.ordersContext);

function setPerpsState(valOrFunc: UpdaterOrPartials<PerpsState>) {
  perpsStore.setState(prev => {
    const { newVal, changed } = resolveValFromUpdater(prev, valOrFunc, {
      strict: true,
    });
    if (!changed) {
      return prev;
    }

    return newVal;
  });
}

const isKnownUserAbstraction = (value: unknown): value is UserAbstractionResp =>
  value === UserAbstractionResp.default ||
  value === UserAbstractionResp.disabled ||
  value === UserAbstractionResp.unifiedAccount ||
  value === UserAbstractionResp.portfolioMargin ||
  value === UserAbstractionResp.dexAbstraction;

export const isPerpsUserAbstractionReadyForAccount = (
  state: Pick<
    PerpsState,
    | 'currentPerpsAccount'
    | 'userAbstractionOwnerAddress'
    | 'userAbstractionReady'
  >,
  account: Account | null = state.currentPerpsAccount,
) =>
  !!account?.address &&
  state.userAbstractionReady &&
  !!state.userAbstractionOwnerAddress &&
  isSameAddress(state.userAbstractionOwnerAddress, account.address);

// Known = resolved from the network this session, or restored from the MMKV
// cache for this very address. A failed refresh keeps the cached mode usable
// instead of parking readers on a permanent skeleton. The cached marker
// travels with the mode value: every account switch that resets the value
// to `default` clears the marker too, so a stale marker can never vouch for
// a reset value.
export const isPerpsUserAbstractionModeKnown = (
  state: Pick<
    PerpsState,
    | 'currentPerpsAccount'
    | 'userAbstractionCachedAddress'
    | 'userAbstractionReady'
  >,
) => {
  const address = state.currentPerpsAccount?.address;
  if (!address) {
    return false;
  }
  return (
    state.userAbstractionReady ||
    (!!state.userAbstractionCachedAddress &&
      isSameAddress(state.userAbstractionCachedAddress, address))
  );
};

export const queryUserAbstraction = async (
  address: string,
): Promise<UserAbstractionResp> => {
  if (!address.trim()) {
    throw new Error('Perps abstraction address is required');
  }
  return apisPerps.getPerpsSDK().info.getUserAbstraction(address);
};

export const reconcileUserAbstractionSnapshot = ({
  account,
  generation,
  userAbstraction,
}: {
  account: Account;
  generation: number;
  userAbstraction: unknown;
}): boolean => {
  const runtime = getPerpsAccountRuntimeContext();
  if (
    runtime.generation !== generation ||
    !isSamePerpsAccountIdentity(runtime.account, account)
  ) {
    return false;
  }

  setPerpsState(prev => {
    if (!isSamePerpsAccountIdentity(prev.currentPerpsAccount, account)) {
      return prev;
    }
    if (!isKnownUserAbstraction(userAbstraction)) {
      return {
        ...prev,
        userAbstractionReady: false,
        userAbstractionOwnerAddress: null,
      };
    }
    return {
      ...prev,
      userAbstraction,
      userAbstractionReady: true,
      userAbstractionOwnerAddress: account.address,
      userAbstractionCachedAddress: account.address,
    };
  });
  // Persist for the next cold start: the mode only changes when the user opts
  // into Unified Account / Portfolio Margin, and that path refetches.
  void perpsServiceApi
    .setUserAbstractionForAddress(account.address, String(userAbstraction))
    .catch(error => {
      console.error('[perps] persist user abstraction failed', error);
    });
  return true;
};

const userAbstractionLifecycle = createPerpsUserAbstractionLifecycle<
  Account,
  UserAbstractionResp
>({
  getRuntimeContext: getPerpsAccountRuntimeContext,
  isSameAccount: isSamePerpsAccountIdentity,
  onLoading: request => {
    const runtime = getPerpsAccountRuntimeContext();
    if (
      runtime.generation !== request.generation ||
      !isSamePerpsAccountIdentity(runtime.account, request.account)
    ) {
      return;
    }
    setPerpsState(prev =>
      isSamePerpsAccountIdentity(prev.currentPerpsAccount, request.account)
        ? {
            ...prev,
            userAbstractionReady: false,
            userAbstractionOwnerAddress: null,
          }
        : prev,
    );
  },
  onResolved: (request, userAbstraction) => {
    reconcileUserAbstractionSnapshot({
      account: request.account,
      generation: request.generation,
      userAbstraction,
    });
  },
  query: queryUserAbstraction,
});

const hydrateUserAbstractionFromCache = async (
  account: Account,
): Promise<UserAbstractionResp | null> => {
  try {
    const cached = await perpsServiceApi.getUserAbstractionForAddress(
      account.address,
    );
    if (!isKnownUserAbstraction(cached)) {
      return null;
    }
    setPerpsState(prev => {
      // Never downgrade a value the network already resolved for this account.
      if (
        !isSamePerpsAccountIdentity(prev.currentPerpsAccount, account) ||
        (prev.userAbstractionReady &&
          !!prev.userAbstractionOwnerAddress &&
          isSameAddress(prev.userAbstractionOwnerAddress, account.address))
      ) {
        return prev;
      }
      return {
        ...prev,
        userAbstraction: cached,
        userAbstractionCachedAddress: account.address,
      };
    });
    return cached;
  } catch (error) {
    console.error('[perps] read cached user abstraction failed', error);
    return null;
  }
};

/**
 * Drop the cached mode for an address. MUST be called before refetching after
 * the user changes the mode (enabling Unified Account / Portfolio Margin):
 * otherwise a failed refetch would restore the pre-change value and route
 * balances and withdrawals through the wrong accounting.
 */
export const invalidateUserAbstractionCache = async (address: string) => {
  setPerpsState(prev =>
    prev.userAbstractionCachedAddress &&
    isSameAddress(prev.userAbstractionCachedAddress, address)
      ? { ...prev, userAbstractionCachedAddress: null }
      : prev,
  );
  try {
    await perpsServiceApi.clearUserAbstractionForAddress(address);
  } catch (error) {
    console.error('[perps] clear cached user abstraction failed', error);
  }
};

// One network read per account entry. The MMKV cache covers the gap before it
// lands AND the failure case (no retry loop): callers still get a usable mode
// so they can start the right subscriptions.
export const fetchUserAbstraction = async (account: Account) => {
  const cachedPromise = hydrateUserAbstractionFromCache(account);
  try {
    return await userAbstractionLifecycle.refresh({ ...account });
  } catch (error) {
    const cached = await cachedPromise;
    if (cached) {
      return cached;
    }
    throw error;
  }
};

function stopHomeSpotSubscription() {
  if (!homeSpotSubscription) {
    return;
  }
  try {
    homeSpotSubscription.unsubscribe();
  } catch (error) {
    console.error('[perpsHomeSpot] unsubscribe failed', error);
  }
  homeSpotSubscription = null;
}

function stopAccountSubscriptions() {
  invalidateOpenOrdersRequests();
  activeUserDataSubscription = null;
  clearAccountReadinessFallback();
  stopHomeSpotSubscription();
  setPerpsState(prev => {
    prev.wsSubscriptions.forEach(unsubscribe => {
      try {
        unsubscribe();
      } catch (e) {
        console.error('unsubscribe error', e);
      }
    });

    return {
      ...prev,
      wsSubscriptions: [],
    };
  });
}

function setWsSubscriptions(
  valOrFunc: UpdaterOrPartials<PerpsState['wsSubscriptions']>,
) {
  setPerpsState(prev => {
    const { newVal } = resolveValFromUpdater(prev.wsSubscriptions, valOrFunc, {
      strict: false,
    });
    return { ...prev, wsSubscriptions: newVal };
  });
}

const setInitialized = (payload: boolean) => {
  setPerpsState(prev => ({ ...prev, isInitialized: payload }));
};

// Wait until both WS first frames have arrived (user clearinghouseState + global asset ticker).
// Falls through on timeout so init never hangs forever (e.g. brand-new account, flaky WS).
export const waitForInitialWsData = (timeoutMs = 5000): Promise<void> => {
  return new Promise(resolve => {
    const isReady = (s: PerpsState) =>
      s.isUserDataReady && s.isMarketTickerReady;
    if (isReady(perpsStore.getState())) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) {
        return;
      }
      done = true;
      unsubscribe();
      clearTimeout(timer);
      resolve();
    };
    const unsubscribe = perpsStore.subscribe(state => {
      if (isReady(state)) {
        finish();
      }
    });
    const timer = setTimeout(finish, timeoutMs);
  });
};

const setHasPermission = (payload: boolean) => {
  setPerpsState(prev => ({ ...prev, hasPermission: payload }));
};

const getPermissionTarget = (state: PerpsState) =>
  state.currentPerpsAccount?.address.toLowerCase() ?? '';

const PERP_PERMISSION_TIMEOUT = 5000;
const pendingPermissionChecks = new Map<string, Promise<void>>();
let permissionRequestSeq = 0;
const appliedPermissionSeq = new Map<string, number>();

const applyPerpPermission = (target: string, seq: number, granted: boolean) => {
  // Drop results for an address that is no longer current, and results
  // older than one already applied for it.
  if (
    getPermissionTarget(perpsStore.getState()) !== target ||
    seq <= (appliedPermissionSeq.get(target) ?? 0)
  ) {
    return;
  }
  appliedPermissionSeq.set(target, seq);
  setPerpsState(prev => ({
    ...prev,
    hasPermission: granted,
    permissionAddress: target,
  }));
};

const fetchPerpPermission = (address: string): Promise<void> => {
  const target = address.toLowerCase();
  const pending = pendingPermissionChecks.get(target);
  if (pending) {
    return pending;
  }
  const seq = ++permissionRequestSeq;
  // The timeout only bounds the waiters; a slow response still applies.
  const response = openapi
    .getPerpPermission({ id: address })
    .then(({ has_permission }) => {
      applyPerpPermission(target, seq, has_permission === true);
    });
  // openapi has no axios timeout; a stalled check must not block retries.
  const request = withTimeout(
    response,
    PERP_PERMISSION_TIMEOUT,
    'getPerpPermission',
  )
    .catch(error => {
      console.error('[perps] fetch permission failed', error);
      if (getPermissionTarget(perpsStore.getState()) === target) {
        setPerpsState(prev => ({ ...prev, permissionAddress: null }));
      }
    })
    .finally(() => {
      pendingPermissionChecks.delete(target);
    });
  pendingPermissionChecks.set(target, request);
  return request;
};

/** Permission confirmed for the current account; unknown or failed denies. */
export const hasCurrentPerpPermission = (
  state: PerpsState = perpsStore.getState(),
) =>
  !!state.currentPerpsAccount &&
  state.hasPermission &&
  state.permissionAddress === state.currentPerpsAccount.address.toLowerCase();

/**
 * Re-checks the region permission for the current target in both directions.
 * The result depends on the network (e.g. VPN), so neither a granted nor a
 * restricted result may be kept for the whole runtime.
 */
export const refreshPerpPermission = () =>
  fetchPerpPermission(getPermissionTarget(perpsStore.getState()));

/** Resolves the current account's permission, re-checking when unknown. */
export const ensureCurrentPerpPermission = async (
  account: Pick<Account, 'address'>,
) => {
  const isCurrent = () => {
    const current = perpsStore.getState().currentPerpsAccount;
    return !!current && isSameAddress(current.address, account.address);
  };
  if (!isCurrent()) {
    return false;
  }
  if (
    perpsStore.getState().permissionAddress !== account.address.toLowerCase()
  ) {
    await fetchPerpPermission(account.address);
  }
  return isCurrent() && hasCurrentPerpPermission();
};

const setIsFetchAllDone = (payload: boolean) => {
  setPerpsState(prev => ({ ...prev, isFetchAllDone: payload }));
};

const setHomePositionPnl = (payload: {
  pnl: number;
  show: boolean;
  type: 'pnl' | 'accountValue';
  accountValue: number;
}) => {
  setPerpsState(prev => ({ ...prev, homePositionPnl: payload }));
};

const setClearinghouseStateMap = (payload: {
  address: string;
  data: AggregatedClearinghouseState | null;
}) => {
  const address = payload.address.toLowerCase();
  const { data } = payload;

  if (!data) {
    return;
  }

  setPerpsState(prev => {
    const previous = prev.clearinghouseStateMap[address];
    if (previous && (data.time ?? 0) <= (previous.time ?? 0)) {
      return prev;
    }
    const isCurrentAccount =
      !!prev.currentPerpsAccount?.address &&
      isSameAddress(prev.currentPerpsAccount.address, payload.address);
    const shouldUpdateCurrentAccount =
      isCurrentAccount &&
      (!prev.currentClearinghouseState ||
        (data.time ?? 0) >= (prev.currentClearinghouseState.time ?? 0));
    return {
      ...prev,
      clearinghouseStateMap: { ...prev.clearinghouseStateMap, [address]: data },
      ...(shouldUpdateCurrentAccount
        ? {
            currentClearinghouseState: data,
            homePositionPnl: formatPositionPnl(data),
            isUserDataReady: true,
          }
        : {}),
    };
  });
};

export const getClearinghouseStateByMap = (address: string) => {
  return perpsStore.getState().clearinghouseStateMap[address.toLowerCase()];
};

const isSamePerpsAccount = (prev: Account | null, next: Account): boolean =>
  isSamePerpsAccountIdentity(prev, next);

const isCurrentPerpsAccountAddress = (address: string) => {
  const currentAddress = perpsStore.getState().currentPerpsAccount?.address;
  return !!currentAddress && isSameAddress(currentAddress, address);
};

const setCurrentPerpsAccount = (payload: Account) => {
  // A live stream for this address only pushes on change, so its orders must
  // survive a signer-type switch instead of waiting for the next change.
  const keepsLiveOrders = canReuseUserDataSubscription(payload.address);
  setPerpsState(prev => {
    const sameAccount = isSamePerpsAccount(prev.currentPerpsAccount, payload);
    const keepsOrders = sameAccount || keepsLiveOrders;
    const cachedClearinghouseState = sameAccount
      ? prev.currentClearinghouseState
      : prev.clearinghouseStateMap[payload.address.toLowerCase()] ?? null;
    return {
      ...prev,
      currentPerpsAccount: payload,
      isLogin: !!payload,
      currentClearinghouseState: cachedClearinghouseState,
      homePositionPnl: cachedClearinghouseState
        ? formatPositionPnl(cachedClearinghouseState)
        : initialState.homePositionPnl,
      isUserDataReady: sameAccount
        ? prev.isUserDataReady
        : !!cachedClearinghouseState,
      isSpotStateReady: sameAccount ? prev.isSpotStateReady : false,
      stakingSummary: sameAccount ? prev.stakingSummary : null,
      stakingStatus: sameAccount ? prev.stakingStatus : 'idle',
      userAbstractionReady: sameAccount ? prev.userAbstractionReady : false,
      userAbstractionOwnerAddress: sameAccount
        ? prev.userAbstractionOwnerAddress
        : null,
      spotState: sameAccount ? prev.spotState : initialState.spotState,
      openOrders: keepsOrders ? prev.openOrders : [],
      isOpenOrdersReady: keepsOrders ? prev.isOpenOrdersReady : false,
      userAbstraction: sameAccount
        ? prev.userAbstraction
        : UserAbstractionResp.default,
      userAbstractionCachedAddress: sameAccount
        ? prev.userAbstractionCachedAddress
        : null,
      userAccountHistory: sameAccount ? prev.userAccountHistory : [],
      hiddenLocalFundingHistory: sameAccount
        ? prev.hiddenLocalFundingHistory
        : [],
      localLoadingHistory: sameAccount ? prev.localLoadingHistory : [],
      // Fills are merged (not overwritten) on WS snapshots, so a stale
      // account's list must be cleared explicitly on switch.
      userFills: sameAccount ? prev.userFills : [],
    };
  });
  void perpsServiceApi.setCurrentAccount(payload).catch(error => {
    console.error('[perpsService] persist current account failed', error);
  });
};

export const switchPerpsAccountBeforeNavigate = (payload: Account) => {
  const clearinghouseState =
    perpsStore.getState().clearinghouseStateMap[payload.address.toLowerCase()];
  const pnl = clearinghouseState
    ? formatPositionPnl(clearinghouseState)
    : initialState.homePositionPnl;
  // Otherwise the next HTTP refresh rebuilds the aggregate with the
  // previous account's sub-dex data still in the cache.
  dexClearinghouseStatesCache.clear();
  resetOpenOrdersCache();
  // Tear down only the old account's streams. Global market feeds have their
  // own lifecycle and remain warm while the Perps screen initializes.
  stopAccountSubscriptions();
  setPerpsState(prev => {
    const sameAccount = isSamePerpsAccount(prev.currentPerpsAccount, payload);
    return {
      ...prev,
      currentPerpsAccount: payload,
      isLogin: !!payload,
      isInitialized: false,
      isUserDataReady: false,
      isSpotStateReady: false,
      stakingSummary: sameAccount ? prev.stakingSummary : null,
      stakingStatus: sameAccount ? prev.stakingStatus : 'idle',
      userAbstraction: sameAccount
        ? prev.userAbstraction
        : UserAbstractionResp.default,
      userAbstractionCachedAddress: sameAccount
        ? prev.userAbstractionCachedAddress
        : null,
      userAbstractionReady: false,
      userAbstractionOwnerAddress: null,
      currentClearinghouseState: null,
      spotState: initialState.spotState,
      openOrders: [],
      isOpenOrdersReady: false,
      homePositionPnl: pnl,
      accountNeedApproveAgent: false,
      accountNeedApproveBuilderFee: false,
      userAccountHistory: sameAccount ? prev.userAccountHistory : [],
      hiddenLocalFundingHistory: sameAccount
        ? prev.hiddenLocalFundingHistory
        : [],
      localLoadingHistory: sameAccount ? prev.localLoadingHistory : [],
      userFills: sameAccount ? prev.userFills : [],
    };
  });
  void perpsServiceApi.setCurrentAccount(payload).catch(error => {
    console.error('[perpsService] persist current account failed', error);
  });
};

// Cache of the latest WS-pushed asset ctxs keyed by dex name.
// WS pushes are full-dex snapshots, so we always keep the latest one.
// Used to backfill ticker fields (markPx / midPx / funding ...) whenever
// fetchMarketData writes a fresh meta list — otherwise ticker updates
// pushed during the fetch window would be lost.
let lastCtxsByDex: Record<string, AssetCtx[]> | null = null;
// Lower-priority HTTP fallback cache populated only when entering Perps while
// WS `allDexsAssetCtxs` has not delivered a first frame. Cleared as soon as WS
// delivers or market subscriptions stop.
let httpFallbackCtxsByDex: Record<string, AssetCtx[]> | null = null;
// Latest merged live `fastAssetCtxs` prices (markPx/midPx). Higher priority
// than HTTP fallback snapshots so fallback, metadata refresh, and cache
// hydration never roll back live fast-stream prices before `allDexsAssetCtxs`.
let lastFastAssetCtxs: WsFastAssetCtxs | null = null;

const applyAssetCtxsToList = (
  list: MarketData[],
  ctxsByDex: Record<string, AssetCtx[]>,
): MarketData[] => {
  return list.map(item => {
    const dexName = item.dexId ? item.dexId : 'hyperliquid';
    const ctx = ctxsByDex[dexName]?.[item.index];
    if (!ctx) {
      return item;
    }
    return {
      ...item,
      ...ctx,
      // Tick precision follows the price magnitude (5-sig-figs rule).
      pxDecimals: getPxDecimals(item.szDecimals, ctx.markPx ?? item.markPx),
    };
  });
};

const applyFallbackCtxsToList = (
  list: MarketData[],
  ctxsByDex: Record<string, AssetCtx[]>,
): MarketData[] => {
  const applied = applyAssetCtxsToList(list, ctxsByDex);
  return lastFastAssetCtxs
    ? overlayFastCtxsToMarketData(applied, lastFastAssetCtxs)
    : applied;
};

const applyEffectiveMarketCtxsToList = (list: MarketData[]): MarketData[] => {
  if (lastCtxsByDex) {
    return applyAssetCtxsToList(list, lastCtxsByDex);
  }
  const withFallback = httpFallbackCtxsByDex
    ? applyAssetCtxsToList(list, httpFallbackCtxsByDex)
    : list;
  return lastFastAssetCtxs
    ? overlayFastCtxsToMarketData(withFallback, lastFastAssetCtxs)
    : withFallback;
};

const setMarketData = (
  payload: MarketData[] | [],
  categories: PerpTopTokenCategory[],
) => {
  const base = payload || [];
  // Merge any WS (or fallback HTTP + fast-stream) ticker data that arrived during the fetch window.
  const list = applyEffectiveMarketCtxsToList(base);
  setPerpsState(prev => ({
    ...prev,
    categories,
    maintenanceMarginTiersByCoin: buildMaintenanceMarginTiersByCoin(list),
    marketData: list,
    marketDataMap: buildMarketDataMap(list),
  }));
};

const setMarketDataStatus = (status: MarketDataStatus) => {
  setPerpsState(prev =>
    prev.marketDataStatus === status
      ? prev
      : { ...prev, marketDataStatus: status },
  );
};

// Retry with exponential backoff. Returns undefined if all attempts fail.
async function withRetry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; baseMs?: number; label?: string } = {},
): Promise<T | undefined> {
  const { retries = 2, baseMs = 500, label = 'task' } = options;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        const delay = baseMs * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  console.error(`[fetchMarketData] ${label} failed after retries:`, lastError);
  return undefined;
}

// Single-flight: concurrent callers await the same in-flight fetch, so an
// awaited fetchMarketData() resolves only when data is loaded.
let marketDataPromise: Promise<void> | null = null;
let spotMetaPromise: Promise<SpotMeta | null> | null = null;

export const fetchSpotMeta = (force = false): Promise<SpotMeta | null> => {
  const current = perpsStore.getState();
  if (!force && current.spotMetaStatus === 'success' && current.spotMeta) {
    return Promise.resolve(current.spotMeta);
  }
  if (spotMetaPromise) {
    return spotMetaPromise;
  }

  setPerpsState(prev => ({
    ...prev,
    spotMetaStatus: 'loading',
  }));
  const sdk = apisPerps.getPerpsSDK();
  spotMetaPromise = sdk.info
    .getSpotMeta()
    .then(spotMeta => {
      if (
        !spotMeta ||
        !Array.isArray(spotMeta.tokens) ||
        !Array.isArray(spotMeta.universe)
      ) {
        throw new Error('Invalid spot meta response');
      }
      setPerpsState(prev => ({
        ...prev,
        spotMeta,
        spotMetaStatus: 'success',
      }));
      return spotMeta;
    })
    .catch(error => {
      console.error('[perpsSpotMeta] fetch failed', error);
      setPerpsState(prev => ({
        ...prev,
        spotMetaStatus: 'error',
      }));
      return null;
    })
    .finally(() => {
      spotMetaPromise = null;
    });

  return spotMetaPromise;
};

// The boot-time fetch races network/VPN readiness and can fail before any
// screen is around to retry it. Reschedule from the store itself: first retry
// fires immediately (the failed round is already over), then capped backoff.
let marketDataRetryTimer: ReturnType<typeof setTimeout> | null = null;
let marketDataRetryCount = 0;

const clearMarketDataRetry = () => {
  if (marketDataRetryTimer) {
    clearTimeout(marketDataRetryTimer);
    marketDataRetryTimer = null;
  }
};

const scheduleMarketDataRetry = () => {
  if (marketDataRetryTimer) {
    return;
  }
  const delay =
    marketDataRetryCount === 0
      ? 0
      : Math.min(30_000, 1_000 * 2 ** marketDataRetryCount);
  marketDataRetryTimer = setTimeout(() => {
    marketDataRetryTimer = null;
    marketDataRetryCount += 1;
    // Don't burn requests in background — reschedule so the chain survives
    // an early-boot 'unknown' state; on resume the AppState 'active'
    // listener refetches anyway (deduped by single-flight).
    if (AppState.currentState === 'active') {
      fetchMarketData();
    } else {
      scheduleMarketDataRetry();
    }
  }, delay);
};

// These openapi endpoints have no axios timeout — a stalled connection would
// hang fetchMarketData forever. Cap them and fall back to last-good memory,
// then bundled defaults, on timeout.
const MARKET_DATA_FETCH_TIMEOUT = 10000;

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`[fetchMarketData] ${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

const runFetchMarketData = async () => {
  const startedAt = Date.now();
  traceStartupDiagnostic('perps', 'market_fetch_start', {
    cachedCount: perpsStore.getState().marketData.length,
  });
  const prevStatus = perpsStore.getState().marketDataStatus;
  // Only show loading if we don't already have data; avoid UI flicker on silent refresh.
  if (prevStatus !== 'success') {
    setMarketDataStatus('loading');
  }

  const sdk = apisPerps.getPerpsSDK();

  try {
    // SDK metadata is the trade-safe identity source and must be available.
    // Rabby catalogue data degrades to last-good/static display metadata.
    const [topAssetsResult, categoriesResult, allMetas, perpDexs] =
      await Promise.all([
        fetchPerpsRemoteList<PerpTopTokenV3>({
          fallback: DEFAULT_TOP_ASSET,
          label: 'getPerpTopTokenListV3',
          memory: perpsTopTokenCache,
          request: () =>
            withTimeout(
              openapi.getPerpTopTokenListV3({ dex_id: 'all' }),
              MARKET_DATA_FETCH_TIMEOUT,
              'getPerpTopTokenListV3',
            ),
        }),
        fetchPerpsRemoteList<PerpTopTokenCategory>({
          fallback: DEFAULT_TOKEN_CATEGORY,
          label: 'getPerpTokenCategories',
          memory: perpsCategoryCache,
          request: () =>
            withTimeout(
              openapi.getPerpTokenCategories({ lang: 'en-US' }),
              MARKET_DATA_FETCH_TIMEOUT,
              'getPerpTokenCategories',
            ),
        }),
        withRetry(() => sdk.info.getPerpsAllMetas(), {
          label: 'getPerpsAllMetas',
        }),
        withRetry(() => sdk.info.getPerpDexs(), { label: 'getPerpDexs' }),
      ]);

    if (topAssetsResult.source === 'remote') {
      perpsTopTokenCache = topAssetsResult.items;
    } else {
      console.error('Failed to fetch top assets:', topAssetsResult.error);
    }
    if (categoriesResult.source === 'remote') {
      perpsCategoryCache = categoriesResult.items;
    } else {
      console.error(
        'Failed to fetch token categories:',
        categoriesResult.error,
      );
    }

    if (!allMetas || allMetas.length === 0) {
      // Core data unavailable — mark error for retry
      setMarketDataStatus('error');
      return;
    }

    // perpDexs failure falls back to the last known roster — an empty
    // dexIdMap would fail the whole round in formatMarkData.
    if (perpDexs) {
      perpDexsCache = perpDexs;
    }
    const effectivePerpDexs = perpDexs ?? perpDexsCache ?? [];
    const dexIdMap: Record<number, string> = {};
    effectivePerpDexs.forEach((dex, idx) => {
      dexIdMap[idx] = dex?.name ?? '';
    });

    const marketData = formatMarkData(
      allMetas,
      topAssetsResult.items,
      dexIdMap,
    );
    const decision = decidePerpsMarketRefresh({
      categoriesSource: categoriesResult.source,
      hasCurrentMarketData: perpsStore.getState().marketData.length > 0,
      hasFormattedMarketData: marketData.length > 0,
      topAssetsSource: topAssetsResult.source,
    });
    if (decision.publish) {
      setMarketData(marketData, categoriesResult.items);
    }
    setMarketDataStatus(decision.status);
    if (decision.persist) {
      void perpsServiceApi
        .setMarketDataCache({
          v: MARKET_DATA_CACHE_VERSION,
          updatedAt: Date.now(),
          // Blank the ticker; read from the store (WS-merged) so the cached
          // pxDecimals is the price-informed one.
          list: perpsStore.getState().marketData.map(toCachedMarketData),
        })
        .catch(error => {
          console.error(
            '[perpsService] persist market data cache failed',
            error,
          );
        });
    }
  } catch (error) {
    console.error('Failed to fetch market data:', error);
    setMarketDataStatus('error');
  } finally {
    const state = perpsStore.getState();
    traceStartupDiagnostic('perps', 'market_fetch_settled', {
      durationMs: Date.now() - startedAt,
      status: state.marketDataStatus,
      marketCount: state.marketData.length,
    });
  }
};

export const fetchMarketData = (): Promise<void> => {
  if (marketDataPromise) {
    traceStartupDiagnostic('perps', 'market_fetch_reused');
    return marketDataPromise;
  }
  // Any fetch (boot, AppState resume, Perps screen init, pull-to-refresh)
  // doubles as the pending retry.
  clearMarketDataRetry();
  marketDataPromise = runFetchMarketData().finally(() => {
    marketDataPromise = null;
    if (perpsStore.getState().marketDataStatus === 'success') {
      marketDataRetryCount = 0;
    } else {
      scheduleMarketDataRetry();
    }
  });
  return marketDataPromise;
};

const fetchFavoriteMarkets = async () => {
  const favoriteMarkets = await perpsServiceApi.getFavoriteMarkets();
  setPerpsState(prev => ({ ...prev, favoriteMarkets }));
};

export const addFavoriteMarket = (market: string) => {
  const normalizedMarket = market.toUpperCase();
  if (perpsStore.getState().favoriteMarkets.includes(normalizedMarket)) {
    return;
  }
  setPerpsState(prev => ({
    ...prev,
    favoriteMarkets: [...prev.favoriteMarkets, normalizedMarket.toUpperCase()],
  }));
  void perpsServiceApi.addFavoriteMarket(normalizedMarket).catch(error => {
    console.error('[perpsService] persist favorite market failed', error);
  });
};

const fetchMarginModeByCoin = async () => {
  const marginModeByCoin = await perpsServiceApi.getMarginModeByCoin();
  setPerpsState(prev => ({ ...prev, marginModeByCoin }));
};

export const setMarginModeForCoin = (
  coin: string,
  mode: 'cross' | 'isolated',
) => {
  if (!coin) {
    return;
  }
  setPerpsState(prev => {
    if (prev.marginModeByCoin[coin] === mode) {
      return prev;
    }
    return {
      ...prev,
      marginModeByCoin: { ...prev.marginModeByCoin, [coin]: mode },
    };
  });
  void perpsServiceApi.setMarginModeForCoin(coin, mode).catch(error => {
    console.error('[perpsService] persist margin mode failed', error);
  });
};

export const removeFavoriteMarket = (market: string) => {
  const normalizedMarket = market.toUpperCase();
  setPerpsState(prev => ({
    ...prev,
    favoriteMarkets: prev.favoriteMarkets.filter(m => m !== normalizedMarket),
  }));
  void perpsServiceApi.removeFavoriteMarket(normalizedMarket).catch(error => {
    console.error('[perpsService] remove favorite market failed', error);
  });
};

const startHomeSpotSubscription = (address: string) => {
  if (
    canReuseUserDataSubscription(address) ||
    (homeSpotSubscription &&
      isSameAddress(homeSpotSubscription.address, address))
  ) {
    return;
  }

  stopHomeSpotSubscription();
  const sdk = apisPerps.getPerpsSDK();
  const { unsubscribe } = sdk.ws.subscribeToSpotState(data => {
    const { spotState, user } = data;
    const currentAddress = perpsStore.getState().currentPerpsAccount?.address;
    if (
      !currentAddress ||
      !isSameAddress(currentAddress, address) ||
      !isSameAddress(user, address) ||
      !spotState
    ) {
      return;
    }
    setPerpsState(prev => ({
      ...prev,
      spotState: formatSpotState(spotState),
      isSpotStateReady: true,
    }));
  });
  homeSpotSubscription = { address, unsubscribe };
  traceStartupDiagnostic('perps', 'home_spot_subscription_registered');
};

const prepareHomePerpsAccount = async (account: Account) => {
  const reusesFullSubscription = canReuseUserDataSubscription(account.address);
  if (!reusesFullSubscription) {
    stopAccountSubscriptions();
    // Otherwise the Home HTTP fallback would rebuild the aggregate with the
    // previous account's sub-dex data still in the cache.
    dexClearinghouseStatesCache.clear();
    resetOpenOrdersCache();
  }

  const cachedClearinghouseState =
    perpsStore.getState().clearinghouseStateMap[
      account.address.toLowerCase()
    ] ?? null;
  setCurrentPerpsAccount(account);
  setPerpsState(prev => {
    // The selector map is only a seed. When the account is already live
    // (full subscription reused, or a newer aggregate in place) keep that —
    // downgrading isUserDataReady here parked the Perps screens on their
    // skeleton until the next WS push, which for an idle account never came.
    const seeded =
      prev.currentClearinghouseState &&
      (!cachedClearinghouseState ||
        (prev.currentClearinghouseState.time ?? 0) >=
          (cachedClearinghouseState.time ?? 0))
        ? prev.currentClearinghouseState
        : cachedClearinghouseState;
    return {
      ...prev,
      currentClearinghouseState: seeded,
      homePositionPnl: seeded
        ? formatPositionPnl(seeded)
        : initialState.homePositionPnl,
      isUserDataReady: prev.isUserDataReady || !!seeded,
    };
  });

  const sdk = apisPerps.getPerpsSDK();
  if (!reusesFullSubscription) {
    sdk.initAccount(account.address);
  }
  const userAbstraction = await fetchUserAbstraction(account);
  if (
    !userAbstraction ||
    !isSameAddress(
      perpsStore.getState().currentPerpsAccount?.address || '',
      account.address,
    )
  ) {
    return;
  }

  const needsSpotState =
    userAbstraction === UserAbstractionResp.unifiedAccount ||
    userAbstraction === UserAbstractionResp.portfolioMargin;
  if (needsSpotState && !reusesFullSubscription) {
    startHomeSpotSubscription(account.address);
  } else if (!needsSpotState) {
    stopHomeSpotSubscription();
  }
};

const handleSelectDefaultAccount = async (accounts: Account[]) => {
  setInitialized(false);
  try {
    const currentAccount = await apisPerps.getPerpsCurrentAccount();
    const lastUsedAccount = await apisPerps.getPerpsLastUsedAccount();
    const recentlyAccount = currentAccount || lastUsedAccount;
    const selectedItem =
      accounts.find(
        item =>
          isSameAddress(item.address, recentlyAccount?.address || '') &&
          item.type === recentlyAccount?.type,
      ) ||
      accounts.find(item =>
        isSameAddress(item.address, recentlyAccount?.address || ''),
      );
    const perpsState = perpsStore.getState();

    const handleDoneSelectAccount = (account: Account) => {
      void prepareHomePerpsAccount(account).catch(error => {
        console.error('[perpsHomePosition] prepare account failed', error);
      });
    };

    if (recentlyAccount && selectedItem) {
      handleDoneSelectAccount(selectedItem);
    } else {
      if (accounts.length > 0) {
        const res = accounts.map(item => {
          const info =
            perpsState.clearinghouseStateMap[item.address.toLowerCase()];
          return { account: item, clearinghouseState: info };
        });
        const best = res.sort((a, b) => {
          return (
            Number(b.clearinghouseState?.marginSummary.accountValue) -
            Number(a.clearinghouseState?.marginSummary.accountValue)
          );
        })[0];
        if (
          best &&
          Number(best.clearinghouseState?.marginSummary.accountValue) > 0
        ) {
          handleDoneSelectAccount(best.account);
        } else {
          handleDoneSelectAccount(accounts[0]!);
        }
      }
    }
  } catch (e) {
    setCurrentPerpsAccount(accounts[0]!);
    setHomePositionPnl(initialState.homePositionPnl);
    console.error('Error selecting only show account', e);
  }
};

export const setAccountNeedApproveAgent = (payload: boolean) => {
  setPerpsState(prev => ({ ...prev, accountNeedApproveAgent: payload }));
};

// Module-level no-op placeholders; callers can import without subscribing to state
export const fetchClearinghouseStateAction = async () => {};
export const fetchPositionOpenOrdersAction = async () => {};

export const setAccountNeedApproveBuilderFee = (payload: boolean) => {
  setPerpsState(prev => ({ ...prev, accountNeedApproveBuilderFee: payload }));
};

const resetAccountState = () => {
  setPerpsState(prev => ({
    ...prev,
    // positionAndOpenOrders: [],
    currentPerpsAccount: null,
    isLogin: false,
    userAbstraction: UserAbstractionResp.default,
    userAbstractionCachedAddress: null,
    userAbstractionOwnerAddress: null,
    userAccountHistory: [],
    hiddenLocalFundingHistory: [],
    localLoadingHistory: [],
    userFills: [],
    perpFee: 0.00045,
    approveSignatures: [],
    fillsOrderTpOrSl: {},
    hasPermission: true,
    permissionAddress: null,
    homePositionPnl: {
      pnl: 0,
      show: false,
      type: 'accountValue',
      accountValue: 0,
    },
    accountNeedApproveAgent: false,
    accountNeedApproveBuilderFee: false,
    isUserDataReady: false,
    isSpotStateReady: false,
    stakingSummary: null,
    stakingStatus: 'idle',
    userAbstractionReady: false,
    currentClearinghouseState: null,
    spotState: initialState.spotState,
    openOrders: [],
    isOpenOrdersReady: false,
  }));
};

let userFillHistoryRequest: {
  address: string;
  promise: Promise<void>;
} | null = null;

// Login and the WS snapshot both ask for the same history; share the request
// while it is in flight.
const fetchUserFillHistory = (): Promise<void> => {
  const expectedAddress = perpsStore.getState().currentPerpsAccount?.address;
  if (!expectedAddress) {
    return Promise.resolve();
  }
  if (
    userFillHistoryRequest &&
    isSameAddress(userFillHistoryRequest.address, expectedAddress)
  ) {
    return userFillHistoryRequest.promise;
  }
  const request = async () => {
    try {
      // Bind the request to THIS address: the SDK default is its
      // masterAddress, which a login branch that skips initAccount never sets.
      const res = await apisPerps
        .getPerpsSDK()
        .info.getUserFills(expectedAddress);
      // Account switched during the await — drop the response.
      if (!isCurrentPerpsAccountAddress(expectedAddress)) {
        return;
      }
      setPerpsState(prev => ({
        ...prev,
        userFills: reconcileHttpFills(
          res as unknown as WsFill[],
          prev.userFills,
        ),
      }));
    } catch (error) {
      console.error('Failed to fetch user fill history:', error);
    }
  };
  const promise = request().finally(() => {
    if (userFillHistoryRequest?.promise === promise) {
      userFillHistoryRequest = null;
    }
  });
  userFillHistoryRequest = { address: expectedAddress, promise };
  return promise;
};

const addUserFills = (payload: {
  fills: WsFill[];
  isSnapshot?: boolean;
  user: string;
}) => {
  const { fills, isSnapshot } = payload;
  // The subscription callback filters by its own account; also check the
  // store's CURRENT account so a not-yet-unsubscribed old subscription can't
  // pollute the list right after a switch (merge never self-heals).
  const currentAddress = perpsStore.getState().currentPerpsAccount?.address;
  if (!currentAddress || !isSameAddress(payload.user, currentAddress)) {
    return;
  }
  if (isSnapshot) {
    fetchUserFillHistory();
  }

  setPerpsState(prev => ({
    ...prev,
    userFills: mergeUserFills(fills, prev.userFills),
  }));
};

const mapLedgerUpdatesToHistory = (
  list: UserNonFundingLedgerUpdates[],
  currentAddress?: string,
): AccountHistoryItem[] => {
  return list
    .filter(item => {
      return (
        item.delta.type === 'deposit' ||
        item.delta.type === 'withdraw' ||
        item.delta.type === 'send' ||
        item.delta.type === 'internalTransfer' ||
        item.delta.type === 'accountClassTransfer'
      );
    })
    .map(item => {
      if (item.delta.type === 'internalTransfer') {
        const fee = (item.delta as any).fee as string;
        const realUsdValue = Number(item.delta.usdc) - Number(fee || '0');
        return {
          time: item.time,
          hash: item.hash,
          amount: Math.abs(realUsdValue).toString(),
          asset: 'USDC',
          assetAmountSource: 'legacyUsdc' as const,
          type: 'receive' as const,
          status: 'success' as const,
          usdValue: realUsdValue.toString(),
        };
      }

      const {
        destination = '',
        usdcValue = '0',
        user = '',
        destinationDex,
      } = item.delta;
      const bridgeAsset =
        item.delta.type === 'send'
          ? getSimpleWithdrawalBridgeAsset(destination)
          : undefined;
      if (bridgeAsset) {
        const rawAmount = item.delta.amount ?? usdcValue;
        return {
          ledgerKey: getSimpleLedgerKey(item, currentAddress, bridgeAsset),
          time: item.time,
          hash: item.hash,
          amount: new BigNumber(rawAmount || 0).abs().toString(),
          asset:
            item.delta.amount != null && item.delta.token
              ? item.delta.token
              : 'USDC',
          assetAmountSource:
            item.delta.amount != null && item.delta.token
              ? ('explicit' as const)
              : ('legacyUsdc' as const),
          settlementNonce: getPerpsFundingLedgerSettlementNonce(item.delta),
          type: 'withdraw' as const,
          status: 'success' as const,
          usdValue: usdcValue?.toString() || '0',
        };
      }
      if (
        item.delta.type === 'send' &&
        currentAddress &&
        isSameAddress(destination, currentAddress)
      ) {
        const ledgerKey = getSimpleLedgerKey(item, currentAddress);
        if (user && destination && isSameAddress(user, destination)) {
          return {
            ledgerKey,
            time: item.time,
            hash: item.hash,
            amount: new BigNumber(usdcValue || 0).abs().toString(),
            asset: 'USDC',
            assetAmountSource: 'legacyUsdc' as const,
            destinationDex,
            type: 'transfer' as const,
            status: 'success' as const,
            usdValue: usdcValue.toString(),
          };
        } else {
          return {
            ledgerKey,
            time: item.time,
            hash: item.hash,
            amount: new BigNumber(usdcValue || 0).abs().toString(),
            asset: 'USDC',
            assetAmountSource: 'legacyUsdc' as const,
            type: 'receive' as const,
            status: 'success' as const,
            usdValue: usdcValue.toString(),
          };
        }
      }

      const type =
        item.delta.type === 'accountClassTransfer'
          ? item.delta.toPerp
            ? 'deposit'
            : 'withdraw'
          : item.delta.type;

      const rawAmount =
        item.delta.amount || item.delta.usdc || (item.delta as any).usdcValue;
      return {
        time: item.time,
        hash: item.hash,
        amount: new BigNumber(rawAmount || 0).abs().toString(),
        asset:
          item.delta.amount != null && item.delta.token
            ? item.delta.token
            : 'USDC',
        assetAmountSource:
          item.delta.amount != null && item.delta.token
            ? ('explicit' as const)
            : ('legacyUsdc' as const),
        settlementNonce: getPerpsFundingLedgerSettlementNonce(item.delta),
        ledgerKey:
          item.delta.type === 'withdraw' || item.delta.type === 'deposit'
            ? getSimpleLedgerKey(item, currentAddress)
            : undefined,
        type: type as 'deposit' | 'withdraw',
        status: 'success' as const,
        usdValue: item.delta.usdc || (item.delta as any).usdcValue || '0',
      };
    });
};

type PerpsFundingRemoteWrite = 'prepend' | 'preserve' | 'replace';

export const confirmPerpsFundingOperations = (
  confirmations: readonly PerpsFundingConfirmation[],
) => {
  if (confirmations.length === 0) {
    return;
  }
  const operationIds = confirmations.map(item => item.operationId);
  const operationIdSet = new Set(operationIds);
  setPerpsState(prev => {
    const localLoadingHistory = prev.localLoadingHistory.filter(
      item => !item.operationId || !operationIdSet.has(item.operationId),
    );
    const hiddenLocalFundingHistory = prev.hiddenLocalFundingHistory.filter(
      item => !item.operationId || !operationIdSet.has(item.operationId),
    );
    return localLoadingHistory.length === prev.localLoadingHistory.length &&
      hiddenLocalFundingHistory.length === prev.hiddenLocalFundingHistory.length
      ? prev
      : { ...prev, hiddenLocalFundingHistory, localLoadingHistory };
  });
  confirmations.forEach(confirmation => {
    void confirmPerpsFundingJournalEntry(confirmation);
  });
};

export const reconcilePerpsFundingHistoryObservation = ({
  confirmedHistory,
  localHistory,
  observation,
  remoteReplaceFrom,
  remoteWrite = 'preserve',
}: {
  confirmedHistory: readonly AccountHistoryItem[];
  localHistory?: readonly AccountHistoryItem[];
  observation: PerpsFundingHistoryObservation;
  /** Ledger start time a `replace` observed; defaults to its oldest row. */
  remoteReplaceFrom?: number;
  remoteWrite?: PerpsFundingRemoteWrite;
}) => {
  let confirmations: PerpsFundingConfirmation[] = [];
  // Read the clock once: the updater can run more than once per commit, and a
  // drifting `now` would make the TTL cut non-deterministic within one write.
  const now = Date.now();
  setPerpsState(prev => {
    const reconciled = reconcilePerpsFundingHistory({
      localHistory: localHistory ?? [
        ...prev.localLoadingHistory,
        ...prev.hiddenLocalFundingHistory,
      ],
      now,
      observation,
      remoteHistory: confirmedHistory,
    });
    confirmations = reconciled.confirmations;
    const userAccountHistory =
      remoteWrite === 'preserve'
        ? prev.userAccountHistory
        : mergeSimpleLedgerHistory(
            reconciled.history,
            prev.userAccountHistory,
            remoteWrite,
            remoteReplaceFrom,
          );
    return {
      ...prev,
      hiddenLocalFundingHistory: reconciled.hiddenLocal,
      localLoadingHistory: reconciled.local,
      userAccountHistory,
    };
  });
  confirmPerpsFundingOperations(confirmations);
  return confirmations;
};

type PerpsFundingLedgerQueryScope = Readonly<{
  account: Account;
  generation: number;
}>;

const getPerpsFundingLedgerQueryScope =
  (): PerpsFundingLedgerQueryScope | null => {
    const runtime = getPerpsAccountRuntimeContext();
    return runtime.account
      ? { account: runtime.account, generation: runtime.generation }
      : null;
  };

const getPerpsFundingLedgerQueryScopeKey = (
  scope: PerpsFundingLedgerQueryScope,
) =>
  `${scope.account.address.toLowerCase()}::${scope.account.type}::${
    scope.generation
  }`;

// Scopes whose full ledger exceeds one response; their oldest page is useless.
const overflowingFundingLedgerScopes = new Set<string>();

export const fetchUserNonFundingLedgerUpdates = createPerpsFundingLedgerQuery<
  PerpsFundingLedgerQueryScope,
  readonly PerpsFundingLedgerResult<UserNonFundingLedgerUpdates>[]
>({
  // Each segment replaces only its own observed range, oldest first.
  applyLedger: (segments, scope) => {
    segments.forEach(({ items, startTime }) => {
      reconcilePerpsFundingHistoryObservation({
        confirmedHistory: mapLedgerUpdatesToHistory(
          [...items],
          scope.account.address,
        ),
        observation: 'baseline',
        remoteReplaceFrom: startTime,
        remoteWrite: 'replace',
      });
    });
  },
  fetchLedger: async (scope, request) => {
    const fetchPage = (startTime: number) =>
      apisPerps
        .getPerpsSDK()
        .info.getUserNonFundingLedgerUpdates(scope.account.address, startTime);
    if (request.startTimes) {
      return fetchPendingPerpsFundingLedger({
        fetchPage,
        startTimes: request.startTimes,
      });
    }
    const scopeKey = getPerpsFundingLedgerQueryScopeKey(scope);
    const result = await fetchLatestPerpsFundingLedger({
      fetchPage,
      now: Date.now(),
      skipFullHistory: overflowingFundingLedgerScopes.has(scopeKey),
    });
    if (result.startTime > 0) {
      overflowingFundingLedgerScopes.add(scopeKey);
    }
    return [result];
  },
  getScope: getPerpsFundingLedgerQueryScope,
  getScopeKey: getPerpsFundingLedgerQueryScopeKey,
  onError: error => {
    console.error('Failed to fetch user non-funding ledger updates:', error);
  },
});

const setUserNonFundingLedgerUpdates = (payload: {
  list: UserNonFundingLedgerUpdates[];
  isSnapshot?: boolean;
}) => {
  const { list, isSnapshot } = payload;
  const newList = mapLedgerUpdatesToHistory(
    list,
    perpsStore.getState().currentPerpsAccount?.address,
  );

  if (isSnapshot) {
    void fetchUserNonFundingLedgerUpdates();
    reconcilePerpsFundingHistoryObservation({
      confirmedHistory: newList,
      observation: 'baseline',
      remoteWrite: 'replace',
    });
    return;
  }

  reconcilePerpsFundingHistoryObservation({
    confirmedHistory: newList,
    observation: 'incremental',
    remoteWrite: 'prepend',
  });
};

const updateMarketData = (payload: [string, AssetCtx[]][]) => {
  if (payload.length === 0) {
    return;
  }

  const marketByDexName: Record<string, AssetCtx[]> = {};
  payload.forEach(item => {
    const [dexId, assetCtx] = item;
    const dexName = dexId ? dexId : 'hyperliquid';
    marketByDexName[dexName] = assetCtx;
  });

  // Always cache the latest ticker snapshot — fetchMarketData will merge it in
  // when it writes the next meta list, so pushes during the fetch window are
  // not lost.
  lastCtxsByDex = marketByDexName;
  httpFallbackCtxsByDex = null;
  clearMarketTickerFallback();

  setPerpsState(prev => {
    if (prev.marketData.length === 0) {
      return prev.isMarketTickerReady
        ? prev
        : { ...prev, isMarketTickerReady: true };
    }
    const newMarketData = applyAssetCtxsToList(
      prev.marketData,
      marketByDexName,
    );
    return {
      ...prev,
      isMarketTickerReady: true,
      marketData: newMarketData,
      marketDataMap: buildMarketDataMap(newMarketData),
    };
  });
};

// Overlay fresh markPx/midPx from fastAssetCtxs onto perp marketData (by coin
// name). This feed supersedes the throttled allDexsAssetCtxs for PRICES only;
// other ctx fields still come from allDexsAssetCtxs. Spot coins in the combined
// feed match no perp name here and are retained separately in spotAssetCtxs.
// Same ref when unchanged so the map rebuild + re-render is skipped.
const overlayFastCtxsToMarketData = (
  list: MarketData[],
  fastCtxs: WsFastAssetCtxs,
): MarketData[] => {
  let changed = false;
  const next = list.map(item => {
    const fc = fastCtxs[item.name];
    if (!fc) {
      return item;
    }
    // Delta frames omit unchanged fields, so keep the prior value when absent.
    const markPx = fc.markPx != null ? fc.markPx : item.markPx;
    const midPx = fc.midPx != null ? fc.midPx : item.midPx;
    if (markPx === item.markPx && midPx === item.midPx) {
      return item;
    }
    changed = true;
    return {
      ...item,
      markPx,
      midPx,
      pxDecimals: getPxDecimals(item.szDecimals, markPx ?? item.markPx),
    };
  });
  return changed ? next : list;
};

const updateMarketDataByFastCtxs = (
  payload: WsFastAssetCtxs,
  replaceSpotSnapshot = false,
) => {
  if (!payload) {
    return;
  }
  lastFastAssetCtxs = mergeFastAssetCtxs(
    replaceSpotSnapshot || !lastFastAssetCtxs ? {} : lastFastAssetCtxs,
    payload,
  );
  setPerpsState(prev => {
    const nextSpotAssetCtxs = mergeFastAssetCtxs(
      replaceSpotSnapshot ? {} : prev.spotAssetCtxs,
      payload,
    );
    const nextMarketData = overlayFastCtxsToMarketData(
      prev.marketData,
      payload,
    );
    if (
      nextMarketData === prev.marketData &&
      nextSpotAssetCtxs === prev.spotAssetCtxs
    ) {
      return prev;
    }
    return {
      ...prev,
      spotAssetCtxs: nextSpotAssetCtxs,
      marketData: nextMarketData,
      marketDataMap:
        nextMarketData === prev.marketData
          ? prev.marketDataMap
          : buildMarketDataMap(nextMarketData),
    };
  });
};

const startMarketSnapshotSubscription = () => {
  if (marketSnapshotUnsubscribe) {
    return false;
  }
  const startedAt = Date.now();
  let receivedFirstFrame = false;
  const sdk = apisPerps.getPerpsSDK();
  const { unsubscribe } = sdk.ws.subscribeToAllDexsAssetCtxs(data => {
    if (!receivedFirstFrame) {
      receivedFirstFrame = true;
      traceStartupDiagnostic('perps', 'market_snapshot_first_frame', {
        durationMs: Date.now() - startedAt,
      });
    }
    updateMarketData(data.ctxs);
  });
  marketSnapshotUnsubscribe = unsubscribe;
  traceStartupDiagnostic('perps', 'market_snapshot_registered');
  return true;
};

let hasFastMarketSnapshot = false;

const startFastMarketSubscription = () => {
  if (fastMarketUnsubscribe) {
    return false;
  }
  const generation = ++fastMarketSubscriptionGeneration;
  const sdk = apisPerps.getPerpsSDK();
  const { unsubscribe } = sdk.ws.subscribeToFastAssetCtxs(data => {
    if (generation !== fastMarketSubscriptionGeneration) {
      return;
    }
    const replaceSpotSnapshot = !hasFastMarketSnapshot;
    hasFastMarketSnapshot = true;
    updateMarketDataByFastCtxs(data, replaceSpotSnapshot);
  });
  fastMarketUnsubscribe = unsubscribe;
  traceStartupDiagnostic('perps', 'market_fast_registered');
  return true;
};

const MARKET_TICKER_FALLBACK_DELAYS_MS = [5_000, 15_000, 30_000, 60_000];
let marketTickerFallbackTimer: ReturnType<typeof setTimeout> | null = null;
let marketTickerFallbackGeneration = 0;
let marketTickerFallbackInFlight = false;

const getMarketDexKey = (dex: string) => (dex ? dex : 'hyperliquid');

const clearMarketTickerFallback = () => {
  marketTickerFallbackGeneration += 1;
  marketTickerFallbackInFlight = false;
  if (marketTickerFallbackTimer) {
    clearTimeout(marketTickerFallbackTimer);
    marketTickerFallbackTimer = null;
  }
};

const collectMarketTickerFallbackDexes = (): string[] => {
  const dexes = new Set<string>(['']);
  const state = perpsStore.getState();
  const positions = state.currentClearinghouseState?.assetPositions ?? [];
  for (const item of positions) {
    const coin = item.position?.coin;
    if (!coin) {
      continue;
    }
    const mappedDex = state.marketDataMap[coin]?.dexId;
    if (mappedDex) {
      dexes.add(mappedDex);
      continue;
    }
    const separatorIndex = coin.indexOf(':');
    if (separatorIndex > 0) {
      dexes.add(coin.slice(0, separatorIndex));
    }
  }
  return Array.from(dexes);
};

const getMissingMarketTickerFallbackDexes = (): string[] =>
  collectMarketTickerFallbackDexes().filter(
    dex => !httpFallbackCtxsByDex?.[getMarketDexKey(dex)],
  );

const runMarketTickerFallback = async (attempt: number, generation: number) => {
  if (
    generation !== marketTickerFallbackGeneration ||
    lastCtxsByDex !== null ||
    perpsStore.getState().isMarketTickerReady
  ) {
    return;
  }
  const appState = AppState.currentState;
  if (appState === 'background' || appState === 'inactive') {
    scheduleMarketTickerFallback(attempt);
    return;
  }
  const missingDexes = getMissingMarketTickerFallbackDexes();
  if (missingDexes.length === 0) {
    return;
  }
  const sdk = apisPerps.getPerpsSDK();
  if (typeof sdk.info?.metaAndAssetCtxs !== 'function') {
    return;
  }
  marketTickerFallbackInFlight = true;
  try {
    const results = await Promise.allSettled(
      missingDexes.map(async dex => {
        const res = await sdk.info.metaAndAssetCtxs(dex || undefined);
        const ctxs =
          Array.isArray(res) && Array.isArray(res[1]) ? res[1] : null;
        if (!ctxs) {
          throw new Error(`Invalid metaAndAssetCtxs response for dex "${dex}"`);
        }
        return [getMarketDexKey(dex), ctxs] as const;
      }),
    );
    if (
      generation !== marketTickerFallbackGeneration ||
      lastCtxsByDex !== null ||
      perpsStore.getState().isMarketTickerReady
    ) {
      return;
    }
    const fetchedByDex: Record<string, AssetCtx[]> = {};
    let hasUpdates = false;
    results.forEach(result => {
      if (result.status === 'fulfilled') {
        const [dexKey, ctxs] = result.value;
        fetchedByDex[dexKey] = ctxs;
        hasUpdates = true;
      } else {
        console.warn('[perpsMarketTicker] http fallback failed', result.reason);
      }
    });
    if (hasUpdates) {
      httpFallbackCtxsByDex = {
        ...(httpFallbackCtxsByDex ?? {}),
        ...fetchedByDex,
      };
      setPerpsState(prev => {
        if (
          lastCtxsByDex !== null ||
          prev.isMarketTickerReady ||
          prev.marketData.length === 0
        ) {
          return prev;
        }
        // Apply only the newly fetched dex(es) so unrelated markets are not
        // re-applied from cached fallback snapshots, and preserve live
        // fastAssetCtxs prices on top.
        const newMarketData = applyFallbackCtxsToList(
          prev.marketData,
          fetchedByDex,
        );
        return {
          ...prev,
          marketData: newMarketData,
          marketDataMap: buildMarketDataMap(newMarketData),
        };
      });
    }
  } finally {
    if (generation === marketTickerFallbackGeneration) {
      marketTickerFallbackInFlight = false;
    }
  }
  if (
    generation !== marketTickerFallbackGeneration ||
    lastCtxsByDex !== null ||
    perpsStore.getState().isMarketTickerReady
  ) {
    return;
  }
  if (getMissingMarketTickerFallbackDexes().length > 0) {
    scheduleMarketTickerFallback(attempt + 1);
  }
};

const scheduleMarketTickerFallback = (attempt = 0) => {
  if (
    lastCtxsByDex !== null ||
    perpsStore.getState().isMarketTickerReady ||
    marketTickerFallbackTimer !== null
  ) {
    return;
  }
  const generation = marketTickerFallbackGeneration;
  const delay =
    MARKET_TICKER_FALLBACK_DELAYS_MS[
      Math.min(attempt, MARKET_TICKER_FALLBACK_DELAYS_MS.length - 1)
    ];
  marketTickerFallbackTimer = setTimeout(() => {
    marketTickerFallbackTimer = null;
    void runMarketTickerFallback(attempt, generation);
  }, delay);
};

const scheduleMissingMarketTickerFallbackDexes = () => {
  if (
    !fastMarketUnsubscribe ||
    lastCtxsByDex !== null ||
    perpsStore.getState().isMarketTickerReady ||
    marketTickerFallbackTimer !== null ||
    marketTickerFallbackInFlight
  ) {
    return;
  }
  if (getMissingMarketTickerFallbackDexes().length > 0) {
    void runMarketTickerFallback(0, marketTickerFallbackGeneration);
  }
};

const ensureMarketTickerFallbackScheduled = () => {
  if (
    lastCtxsByDex === null &&
    !perpsStore.getState().isMarketTickerReady &&
    getMissingMarketTickerFallbackDexes().length > 0
  ) {
    scheduleMarketTickerFallback();
  }
};

const startMarketSubscriptions = ({ fast = false } = {}) => {
  startMarketSnapshotSubscription();
  if (fast) {
    startFastMarketSubscription();
    ensureMarketTickerFallbackScheduled();
  }
};

const stopMarketSubscriptions = () => {
  clearMarketTickerFallback();
  const subscriptions = [
    marketSnapshotUnsubscribe,
    fastMarketUnsubscribe,
  ].filter((unsubscribe): unsubscribe is () => void => !!unsubscribe);
  marketSnapshotUnsubscribe = null;
  fastMarketUnsubscribe = null;
  fastMarketSubscriptionGeneration += 1;
  hasFastMarketSnapshot = false;
  subscriptions.forEach(unsubscribe => {
    try {
      unsubscribe();
    } catch (error) {
      console.error('[perpsMarket] unsubscribe failed', error);
    }
  });
  lastCtxsByDex = null;
  httpFallbackCtxsByDex = null;
  lastFastAssetCtxs = null;
  setPerpsState(prev =>
    prev.isMarketTickerReady ? { ...prev, isMarketTickerReady: false } : prev,
  );
};

export const subscribeToUserData = (account: Account) => {
  startMarketSubscriptions({ fast: true });
  if (canReuseUserDataSubscription(account.address)) {
    traceStartupDiagnostic('perps', 'user_subscription_reused');
    return false;
  }

  const startedAt = Date.now();
  let receivedUserFrame = false;
  traceStartupDiagnostic('perps', 'user_subscription_start');
  const sdk = apisPerps.getPerpsSDK();
  const address = account.address;
  stopAccountSubscriptions();
  const ordersContext = captureOpenOrdersContext(address);
  // Staking has no WS feed: one REST snapshot per fresh subscription. The
  // Simple card's poll and Pro's Account page refresh it afterwards.
  fetchStakingSummaryHttp(address);
  const { unsubscribe: unsubscribeClearinghouseState } =
    sdk.ws.subscribeToAllDexsClearinghouseState(address, data => {
      const { clearinghouseStates, user } = data;
      if (!isSameAddress(user, address)) {
        return;
      }
      if (!receivedUserFrame) {
        receivedUserFrame = true;
        traceStartupDiagnostic('perps', 'user_subscription_first_frame', {
          durationMs: Date.now() - startedAt,
        });
      }
      // Cache is the single source of truth — both WS and HTTP funnel
      // through here, time-guarded per dex. Rebuild + commit aggregate via
      // the shared flush so the React state write also gets the guard.
      let touched = false;
      for (const [dexName, state] of clearinghouseStates) {
        if (!isCurrentPerpsAccountAddress(address)) {
          return;
        }
        if (!state) {
          continue;
        }
        const prevDex = dexClearinghouseStatesCache.get(dexName);
        if (prevDex && (state.time ?? 0) <= (prevDex.time ?? 0)) {
          continue;
        }
        dexClearinghouseStatesCache.set(dexName, state);
        touched = true;
      }
      if (touched) {
        flushAggregatedClearinghouseState(address);
        // Reconcile newly discovered HIP-3 position dexes arriving over the
        // Perps user WS stream when `allDexsAssetCtxs` is still missing.
        scheduleMissingMarketTickerFallbackDexes();
      }
    });

  const { unsubscribe: unsubscribeSpotState } = sdk.ws.subscribeToSpotState(
    data => {
      const { spotState, user } = data;
      if (
        !isSameAddress(user, address) ||
        !isCurrentPerpsAccountAddress(address) ||
        !spotState
      ) {
        return;
      }
      setPerpsState(prev =>
        prev.currentPerpsAccount &&
        isSameAddress(prev.currentPerpsAccount.address, address)
          ? {
              ...prev,
              spotState: formatSpotState(spotState),
              isSpotStateReady: true,
            }
          : prev,
      );
    },
    // Bind every user stream to THIS address. The SDK default is its
    // masterAddress, which only initAccount sets — a login branch that skips
    // it (locked wallet) or a rebuilt SDK would stream another account, and
    // the guards above would drop every frame, so the ready flags never set.
    address,
  );

  const { unsubscribe: unsubscribeOpenOrders } = sdk.ws.subscribeToOpenOrders(
    data => {
      const { orders, user } = data;
      if (
        !isSameAddress(user, address) ||
        !isOpenOrdersContextCurrent(ordersContext) ||
        !orders
      ) {
        return;
      }
      // Bucket by dex so a single-dex HTTP refresh can overwrite just its
      // bucket without losing other dexes' orders.
      const marketDataMap = perpsStore.getState().marketDataMap;
      const buckets = new Map<string, OpenOrder[]>();
      for (const order of orders) {
        const dexName = marketDataMap[order.coin]?.dexId ?? '';
        const list = buckets.get(dexName);
        if (list) {
          list.push(order);
        } else {
          buckets.set(dexName, [order]);
        }
      }
      openOrdersWsRevision += 1;
      dexOpenOrdersCache.clear();
      for (const [dexName, list] of buckets) {
        dexOpenOrdersCache.set(dexName, list);
      }

      setPerpsState(prev =>
        prev.currentPerpsAccount &&
        isSameAddress(prev.currentPerpsAccount.address, address)
          ? { ...prev, isOpenOrdersReady: true, openOrders: orders }
          : prev,
      );
    },
    address,
  );

  const { unsubscribe: unsubscribeFills } = sdk.ws.subscribeToUserFills(
    data => {
      // Only process data when app is active
      console.log('User fills update:', data.fills.length);
      const { fills, isSnapshot, user } = data;
      if (
        !isSameAddress(user, address) ||
        !isCurrentPerpsAccountAddress(address)
      ) {
        return;
      }

      addUserFills({
        fills,
        isSnapshot: isSnapshot || false,
        user,
      });
      publishPerpsProHistoryEvent({
        accountAddress: user,
        isSnapshot: isSnapshot || false,
        items: fills,
        kind: 'fills',
      });
    },
    address,
  );

  const { unsubscribe: unsubscribeUserNonFundingLedgerUpdates } =
    sdk.ws.subscribeToUserNonFundingLedgerUpdates(data => {
      const { nonFundingLedgerUpdates, user, isSnapshot } = data;
      if (
        !isSameAddress(user, address) ||
        !isCurrentPerpsAccountAddress(address)
      ) {
        return;
      }

      setUserNonFundingLedgerUpdates({
        list: nonFundingLedgerUpdates,
        isSnapshot: isSnapshot || false,
      });
      publishPerpsProHistoryEvent({
        accountAddress: user,
        isSnapshot: isSnapshot || false,
        items: nonFundingLedgerUpdates,
        kind: 'ledger',
      });
    }, address);

  setWsSubscriptions(prev => {
    return [
      ...prev,
      // unsubscribeWebData2,
      unsubscribeClearinghouseState,
      unsubscribeSpotState,
      unsubscribeOpenOrders,
      unsubscribeFills,
      unsubscribeUserNonFundingLedgerUpdates,
    ];
  });
  activeUserDataSubscription = {
    address,
    ordersContext,
  };
  scheduleAccountReadinessFallback(address);
  traceStartupDiagnostic('perps', 'user_subscription_registered', {
    durationMs: Date.now() - startedAt,
  });
  return true;
};

type ClearinghouseRefreshResult = 'failed' | 'unchanged' | 'updated';

// Distinguish a successful unchanged response from a transport failure so
// transaction preflights can fail closed without forcing redundant renders.
const fetchAndCacheClearinghouseForDex = async (
  dex: string,
  expectedAddress: string,
): Promise<ClearinghouseRefreshResult> => {
  const sdk = apisPerps.getPerpsSDK();
  let state: ClearinghouseState;
  try {
    state = await sdk.info.getClearingHouseState(
      expectedAddress,
      dex || undefined,
    );
  } catch (e) {
    console.error('[fetchClearinghouseStateHttp] failed', dex, e);
    return 'failed';
  }
  // Account switched during the await — drop the response.
  if (!isCurrentPerpsAccountAddress(expectedAddress)) {
    return 'failed';
  }
  const prevDex = dexClearinghouseStatesCache.get(dex);
  if (prevDex && (state.time ?? 0) <= (prevDex.time ?? 0)) {
    return 'unchanged';
  }
  dexClearinghouseStatesCache.set(dex, state);
  return 'updated';
};

const flushAggregatedClearinghouseState = (expectedAddress: string) => {
  if (!isCurrentPerpsAccountAddress(expectedAddress)) {
    return;
  }
  const entries = Array.from(dexClearinghouseStatesCache.entries());
  const aggregated = formatAllDexsClearinghouseState(entries);
  if (!aggregated) {
    return;
  }
  setPerpsState(prev => {
    if (
      !prev.currentPerpsAccount ||
      !isSameAddress(prev.currentPerpsAccount.address, expectedAddress)
    ) {
      return prev;
    }
    // Freshness is guarded per dex before each cache write. Aggregate time is
    // only the maximum diagnostic timestamp: one dex can legitimately advance
    // while another dex keeps that maximum unchanged.
    return {
      ...prev,
      currentClearinghouseState: aggregated,
      homePositionPnl: formatPositionPnl(aggregated),
      isUserDataReady: true,
    };
  });
};

export const fetchClearinghouseStateHttp = async (
  dex: string,
  expectedAddress?: string,
) => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (
    !account?.address ||
    (expectedAddress && !isSameAddress(account.address, expectedAddress))
  ) {
    return false;
  }
  const address = expectedAddress || account.address;
  const result = await fetchAndCacheClearinghouseForDex(dex, address);
  if (result === 'updated') {
    flushAggregatedClearinghouseState(address);
  }
  return result !== 'failed';
};

/**
 * Seeds the current account's positions from the Home stream, which covers
 * every dex, unless the account already holds a newer state.
 */
export const seedClearinghouseStateFromHome = (address: string) => {
  setPerpsState(prev => {
    const seed = prev.clearinghouseStateMap[address.toLowerCase()];
    if (
      !seed ||
      !prev.currentPerpsAccount ||
      !isSameAddress(prev.currentPerpsAccount.address, address) ||
      (prev.currentClearinghouseState &&
        (prev.currentClearinghouseState.time ?? 0) >= (seed.time ?? 0))
    ) {
      return prev;
    }
    return {
      ...prev,
      currentClearinghouseState: seed,
      homePositionPnl: formatPositionPnl(seed),
      isUserDataReady: true,
    };
  });
};

export const fetchSpotStateHttp = async (expectedAddress?: string) => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (
    !account?.address ||
    (expectedAddress && !isSameAddress(account.address, expectedAddress))
  ) {
    return false;
  }
  const address = expectedAddress || account.address;
  const spotState = await apisPerps
    .getPerpsSDK()
    .info.getSpotClearingHouseState(address);
  if (!isCurrentPerpsAccountAddress(address)) {
    return false;
  }
  setPerpsState(prev =>
    prev.currentPerpsAccount &&
    isSameAddress(prev.currentPerpsAccount.address, address)
      ? {
          ...prev,
          isSpotStateReady: true,
          spotState: formatSpotState(spotState),
        }
      : prev,
  );
  return true;
};

const toStakingSummary = (raw: {
  delegated?: unknown;
  undelegated?: unknown;
  totalPendingWithdrawal?: unknown;
}): PerpsStakingSummary => ({
  delegated: String(raw?.delegated ?? '0'),
  undelegated: String(raw?.undelegated ?? '0'),
  totalPendingWithdrawal: String(raw?.totalPendingWithdrawal ?? '0'),
});

const isSameStakingSummary = (a: PerpsStakingSummary, b: PerpsStakingSummary) =>
  a.delegated === b.delegated &&
  a.undelegated === b.undelegated &&
  a.totalPendingWithdrawal === b.totalPendingWithdrawal;

// Single-flight per address: the account start, the Simple card's poll and
// Pro's Account page can all ask at once.
const stakingSummaryInFlight = new Map<string, Promise<boolean>>();

/**
 * REST snapshot of the current account's staking-account HYPE. Same guards
 * as fetchSpotStateHttp: a response landing after the account switched away
 * is dropped. A refresh over existing data keeps `success` (and the object
 * identity when nothing changed) so subscribers do not churn every poll.
 */
export const fetchStakingSummaryHttp = (
  expectedAddress?: string,
): Promise<boolean> => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (
    !account?.address ||
    (expectedAddress && !isSameAddress(account.address, expectedAddress))
  ) {
    return Promise.resolve(false);
  }
  const address = expectedAddress || account.address;
  const key = address.toLowerCase();
  const existing = stakingSummaryInFlight.get(key);
  if (existing) {
    return existing;
  }
  setPerpsState(prev =>
    prev.stakingStatus === 'success' || prev.stakingStatus === 'loading'
      ? prev
      : { ...prev, stakingStatus: 'loading' },
  );
  const task = (async () => {
    try {
      const raw = await apisPerps
        .getPerpsSDK()
        .info.getDelegatorSummary(address);
      if (!isCurrentPerpsAccountAddress(address)) {
        return false;
      }
      const next = toStakingSummary(raw);
      setPerpsState(prev => {
        if (
          !prev.currentPerpsAccount ||
          !isSameAddress(prev.currentPerpsAccount.address, address)
        ) {
          return prev;
        }
        const unchanged =
          !!prev.stakingSummary &&
          isSameStakingSummary(prev.stakingSummary, next);
        if (unchanged && prev.stakingStatus === 'success') {
          return prev;
        }
        return {
          ...prev,
          stakingStatus: 'success',
          stakingSummary: unchanged ? prev.stakingSummary : next,
        };
      });
      return true;
    } catch (error) {
      console.error('[perpsStaking] fetch failed', error);
      if (isCurrentPerpsAccountAddress(address)) {
        setPerpsState(prev =>
          prev.stakingStatus === 'success'
            ? prev
            : { ...prev, stakingStatus: 'error' },
        );
      }
      return false;
    } finally {
      stakingSummaryInFlight.delete(key);
    }
  })();
  stakingSummaryInFlight.set(key, task);
  return task;
};

// Scoped to the Hyperliquid user: address changes, resets and stream
// teardown bump the epoch; a same-address signer-type switch does not.
type OpenOrdersContext = {
  address: string;
  epoch: number;
};

const captureOpenOrdersContext = (address: string): OpenOrdersContext => ({
  address,
  epoch: openOrdersEpoch,
});

const isOpenOrdersContextCurrent = (context: OpenOrdersContext) =>
  context.epoch === openOrdersEpoch &&
  isCurrentPerpsAccountAddress(context.address);

const fetchAndCacheOpenOrdersForDex = async (
  dex: string,
  context: OpenOrdersContext,
): Promise<boolean> => {
  if (!isOpenOrdersContextCurrent(context)) {
    return false;
  }
  const sequence = (openOrdersRequestSequences.get(dex) ?? 0) + 1;
  openOrdersRequestSequences.set(dex, sequence);
  const wsRevision = openOrdersWsRevision;
  const sdk = apisPerps.getPerpsSDK();
  let orders: OpenOrder[];
  try {
    orders = await sdk.info.getFrontendOpenOrders(
      context.address,
      dex || undefined,
    );
  } catch (e) {
    console.error('[fetchPositionOpenOrdersHttp] failed', dex, e);
    return false;
  }
  if (
    !isOpenOrdersContextCurrent(context) ||
    sequence !== openOrdersRequestSequences.get(dex) ||
    wsRevision !== openOrdersWsRevision
  ) {
    return false;
  }
  dexOpenOrdersCache.set(dex, orders);
  return true;
};

const flushAggregatedOpenOrders = (
  context: OpenOrdersContext,
  markReady = false,
) => {
  if (!isOpenOrdersContextCurrent(context)) {
    return;
  }
  const flattened = Array.from(dexOpenOrdersCache.values()).flat();
  setPerpsState(prev =>
    isOpenOrdersContextCurrent(context)
      ? {
          ...prev,
          isOpenOrdersReady: prev.isOpenOrdersReady || markReady,
          openOrders: flattened,
        }
      : prev,
  );
};

export const fetchPositionOpenOrdersHttp = async (dex: string) => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (!account?.address) {
    return;
  }
  const context = captureOpenOrdersContext(account.address);
  const touched = await fetchAndCacheOpenOrdersForDex(dex, context);
  if (touched) {
    flushAggregatedOpenOrders(context);
  }
};

// For multi-dex callers (cancel-all on Home): one flush, not N renders.
export const fetchPositionOpenOrdersHttpForDexes = async (dexes: string[]) => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (!account?.address) {
    return;
  }
  const unique = Array.from(new Set(dexes));
  if (unique.length === 0) {
    return;
  }
  const context = captureOpenOrdersContext(account.address);
  const results = await Promise.all(
    unique.map(dex => fetchAndCacheOpenOrdersForDex(dex, context)),
  );
  if (results.some(Boolean)) {
    flushAggregatedOpenOrders(context);
  }
};

const collectAllDexes = (): string[] => {
  const dexes = (perpDexsCache ?? []).map(d => d?.name ?? '');
  if (dexes.length === 0) {
    dexes.push('');
  }
  return dexes;
};

// One flush, not N renders.
export const fetchAllDexsClearinghouseStateHttp = async () => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (!account?.address) {
    return;
  }
  const address = account.address;
  const results = await Promise.all(
    collectAllDexes().map(dex =>
      fetchAndCacheClearinghouseForDex(dex, address),
    ),
  );
  if (results.some(result => result === 'updated')) {
    flushAggregatedClearinghouseState(address);
  }
};

/**
 * Refreshes the current account over HTTP and hands the result to the Home
 * cards too, which otherwise only follow the Home stream. The cards keep what
 * they have unless every dex answered with something newer: a missing dex
 * would drop its positions, an older one would bring closed ones back.
 */
export const refreshHomePositionsHttp = async (address: string) => {
  if (!isCurrentPerpsAccountAddress(address)) {
    return;
  }
  const dexes = perpDexsCache?.length ? collectAllDexes() : [];
  const previous = new Map(
    dexes.map(dex => [dex, dexClearinghouseStatesCache.get(dex)]),
  );
  await fetchAllDexsClearinghouseStateHttp();
  if (!isCurrentPerpsAccountAddress(address)) {
    return;
  }

  const entries: [string, ClearinghouseState][] = [];
  for (const dex of dexes) {
    const state = dexClearinghouseStatesCache.get(dex);
    if (!state || state === previous.get(dex)) {
      return;
    }
    entries.push([dex, state]);
  }
  const data = formatAllDexsClearinghouseState(entries);
  const shown = getClearinghouseStateByMap(address);
  const isDexMissing = Object.keys(shown?.perDexSummaries ?? {}).some(
    dex => !dexes.includes(dex),
  );
  // The aggregate's own time is its newest dex; only the oldest one tells
  // whether all of it is newer, and lets any later stream update through.
  const time = Math.min(...entries.map(([, state]) => state.time ?? 0));
  if (!data || isDexMissing || time <= (shown?.time ?? 0)) {
    return;
  }
  setClearinghouseStateMap({ address, data: { ...data, time } });
};

// Readiness watchdog for the Perps screens. Both the Simple card and the Pro
// account panel gate "Available" on the first WS frames (clearinghouse, spot)
// and on a resolved account mode. Each of those can silently never arrive:
// a subscribe answered with "Already subscribed" (no snapshot), a mode read
// that failed once with no cache, a frame dropped by the address guard — and
// nothing retried, so the skeleton stayed until an account switch or a
// restart. Pull HTTP snapshots for whatever is still missing, with capped
// backoff while the account stays current; stops as soon as all are ready.
const ACCOUNT_READINESS_FALLBACK_DELAYS_MS = [8_000, 15_000, 30_000, 60_000];
let accountReadinessTimer: ReturnType<typeof setTimeout> | null = null;
let accountReadinessGeneration = 0;

const clearAccountReadinessFallback = () => {
  accountReadinessGeneration += 1;
  if (accountReadinessTimer) {
    clearTimeout(accountReadinessTimer);
    accountReadinessTimer = null;
  }
};

const getMissingAccountReadiness = (state: PerpsState, address: string) => {
  if (
    !state.currentPerpsAccount ||
    !isSameAddress(state.currentPerpsAccount.address, address)
  ) {
    return null;
  }
  const modeKnown = isPerpsUserAbstractionModeKnown(state);
  const isSpotCollateralMode =
    state.userAbstraction === UserAbstractionResp.unifiedAccount ||
    state.userAbstraction === UserAbstractionResp.portfolioMargin;
  return {
    mode: !modeKnown,
    userData: !state.isUserDataReady,
    // An unresolved mode may still turn out to be spot-collateral.
    spot: (!modeKnown || isSpotCollateralMode) && !state.isSpotStateReady,
  };
};

const runAccountReadinessFallback = async (
  address: string,
  attempt: number,
  generation: number,
) => {
  if (generation !== accountReadinessGeneration) {
    return;
  }
  const state = perpsStore.getState();
  const missing = getMissingAccountReadiness(state, address);
  if (!missing) {
    return;
  }
  // Don't burn requests in the background; the next tick re-checks.
  const appState = AppState.currentState;
  if (appState === 'background' || appState === 'inactive') {
    scheduleAccountReadinessFallback(address, attempt);
    return;
  }
  if (!missing.mode && !missing.userData && !missing.spot) {
    scheduleMissingMarketTickerFallbackDexes();
    return;
  }
  const account = state.currentPerpsAccount!;
  const tasks: Promise<unknown>[] = [];
  if (missing.mode) {
    tasks.push(fetchUserAbstraction(account));
  }
  if (missing.userData) {
    tasks.push(fetchAllDexsClearinghouseStateHttp());
  }
  if (missing.spot) {
    tasks.push(fetchSpotStateHttp(address));
  }
  const results = await Promise.allSettled(tasks);
  results.forEach(result => {
    if (result.status === 'rejected') {
      console.warn('[perpsReadiness] http fallback failed', result.reason);
    }
  });
  if (generation !== accountReadinessGeneration) {
    return;
  }
  scheduleMissingMarketTickerFallbackDexes();
  const still = getMissingAccountReadiness(perpsStore.getState(), address);
  if (still && (still.mode || still.userData || still.spot)) {
    scheduleAccountReadinessFallback(address, attempt + 1);
  }
};

const scheduleAccountReadinessFallback = (address: string, attempt = 0) => {
  clearAccountReadinessFallback();
  const generation = accountReadinessGeneration;
  const delay =
    ACCOUNT_READINESS_FALLBACK_DELAYS_MS[
      Math.min(attempt, ACCOUNT_READINESS_FALLBACK_DELAYS_MS.length - 1)
    ];
  accountReadinessTimer = setTimeout(() => {
    accountReadinessTimer = null;
    void runAccountReadinessFallback(address, attempt, generation);
  }, delay);
};

// Home badge fallback for when the WS first frames never arrive: pull one
// HTTP snapshot of whatever the badge still waits on. Always resolves — the
// caller drops its skeleton either way, and a later WS frame still lands
// through the normal time-guarded path.
export const fetchHomePerpsSnapshotHttp = async (address: string) => {
  const state = perpsStore.getState();
  if (
    !state.currentPerpsAccount ||
    !isSameAddress(state.currentPerpsAccount.address, address)
  ) {
    return;
  }
  // This is the only fallback, and an unresolved mode may still turn out to
  // be spot-collateral: skip the spot slice only for a known manual mode.
  const isSpotCollateralMode =
    state.userAbstraction === UserAbstractionResp.unifiedAccount ||
    state.userAbstraction === UserAbstractionResp.portfolioMargin;
  const needsSpotState =
    !isPerpsUserAbstractionModeKnown(state) || isSpotCollateralMode;
  const requests: Promise<unknown>[] = [];
  if (!state.isUserDataReady) {
    requests.push(fetchAllDexsClearinghouseStateHttp());
  }
  if (needsSpotState && !state.isSpotStateReady) {
    requests.push(fetchSpotStateHttp(state.currentPerpsAccount.address));
  }
  const results = await Promise.allSettled(requests);
  results.forEach(result => {
    if (result.status === 'rejected') {
      console.error('[perpsHomePnl] http snapshot failed', result.reason);
    }
  });
};

export const fetchAllDexsPositionOpenOrdersHttp = async () => {
  const account = perpsStore.getState().currentPerpsAccount;
  if (!account?.address) {
    return;
  }
  const context = captureOpenOrdersContext(account.address);
  const results = await Promise.all(
    collectAllDexes().map(dex => fetchAndCacheOpenOrdersForDex(dex, context)),
  );
  if (results.some(Boolean)) {
    flushAggregatedOpenOrders(context, results.every(Boolean));
  }
};

// Mirrors isMyAccount (core/apis/account); local copy because its parameter
// type rejects the persisted StoreAccount. Keep the excluded types in sync.
const canSubscribePerpsPosition = (type: string) =>
  type !== KEYRING_CLASS.WATCH &&
  type !== KEYRING_CLASS.GNOSIS &&
  type !== KEYRING_CLASS.WALLETCONNECT;

type HomePositionSubscriptionState = {
  key: string;
  fetchedAddresses: Set<string>;
  hasSelectedDefaultAccount: boolean;
  timeout: ReturnType<typeof setTimeout> | null;
  unsubscribe: () => void;
};

let homePositionTopAccounts: Account[] = [];
let homePositionPersistedAddress: string | null = null;
let homePositionExtraAddresses: string[] = [];
let homePositionSubscription: HomePositionSubscriptionState | null = null;
let homePositionSubscriptionGeneration = 0;

const getHomePositionTargetAddresses = () =>
  unionBy(
    [
      ...homePositionTopAccounts.map(account => account.address),
      ...(homePositionPersistedAddress ? [homePositionPersistedAddress] : []),
      ...homePositionExtraAddresses,
    ],
    address => address.toLowerCase(),
  );

const selectDefaultHomePerpsAccount = (
  subscription: HomePositionSubscriptionState,
) => {
  if (
    subscription !== homePositionSubscription ||
    subscription.hasSelectedDefaultAccount ||
    homePositionTopAccounts.length === 0
  ) {
    return;
  }
  subscription.hasSelectedDefaultAccount = true;
  handleSelectDefaultAccount(homePositionTopAccounts).catch(error => {
    console.error('[perpsHomePosition] select default account failed', error);
  });
};

const hasFetchedAllHomeAccounts = (
  subscription: HomePositionSubscriptionState,
) =>
  homePositionTopAccounts.every(account =>
    subscription.fetchedAddresses.has(account.address.toLowerCase()),
  );

const settleHomePositionSubscriptionIfReady = (
  subscription: HomePositionSubscriptionState,
) => {
  if (!hasFetchedAllHomeAccounts(subscription)) {
    return;
  }
  setIsFetchAllDone(true);
  if (subscription.timeout) {
    clearTimeout(subscription.timeout);
    subscription.timeout = null;
  }
  selectDefaultHomePerpsAccount(subscription);
};

const reconcileHomePositionSubscription = () => {
  const addresses = getHomePositionTargetAddresses();
  if (addresses.length === 0) {
    return;
  }

  const key = addresses
    .map(address => address.toLowerCase())
    .sort()
    .join(',');
  if (homePositionSubscription?.key === key) {
    settleHomePositionSubscriptionIfReady(homePositionSubscription);
    return;
  }

  const generation = homePositionSubscriptionGeneration;
  if (homePositionSubscription?.timeout) {
    clearTimeout(homePositionSubscription.timeout);
  }
  homePositionSubscription?.unsubscribe();

  const subscription: HomePositionSubscriptionState = {
    key,
    fetchedAddresses: new Set(
      addresses
        .filter(address => getClearinghouseStateByMap(address))
        .map(address => address.toLowerCase()),
    ),
    hasSelectedDefaultAccount: false,
    timeout: null,
    unsubscribe: () => undefined,
  };
  homePositionSubscription = subscription;
  setIsFetchAllDone(false);

  if (homePositionTopAccounts.length > 0) {
    subscription.timeout = setTimeout(() => {
      selectDefaultHomePerpsAccount(subscription);
    }, 5 * 1000);
  }

  const sdk = apisPerps.getPerpsSDK();
  const { unsubscribe } = sdk.ws.subscribeToAllDexsClearinghouseState(
    addresses,
    data => {
      if (
        generation !== homePositionSubscriptionGeneration ||
        subscription !== homePositionSubscription
      ) {
        return;
      }
      subscription.fetchedAddresses.add(data.user.toLowerCase());
      setClearinghouseStateMap({
        address: data.user,
        data: formatAllDexsClearinghouseState(data.clearinghouseStates),
      });
      settleHomePositionSubscriptionIfReady(subscription);
    },
  );
  if (
    generation === homePositionSubscriptionGeneration &&
    subscription === homePositionSubscription
  ) {
    subscription.unsubscribe = unsubscribe;
    settleHomePositionSubscriptionIfReady(subscription);
  } else {
    unsubscribe();
  }
};

const setHomePositionAccounts = (accounts: Account[]) => {
  homePositionTopAccounts = accounts;
  reconcileHomePositionSubscription();
};

const addHomePositionAddresses = (addresses: string[]) => {
  homePositionExtraAddresses = unionBy(
    [...homePositionExtraAddresses, ...addresses],
    address => address.toLowerCase(),
  );
  reconcileHomePositionSubscription();
};

const resetHomePositionSubscription = () => {
  homePositionSubscriptionGeneration += 1;
  if (homePositionSubscription?.timeout) {
    clearTimeout(homePositionSubscription.timeout);
  }
  try {
    homePositionSubscription?.unsubscribe();
  } catch (error) {
    console.error('[perpsHomePosition] unsubscribe failed', error);
  }
  homePositionSubscription = null;
  homePositionTopAccounts = [];
  homePositionPersistedAddress = null;
  homePositionExtraAddresses = [];
  setIsFetchAllDone(false);
};

export const apisPerpsStore = {
  logout: () => {
    stopAccountSubscriptions();
    stopMarketSubscriptions();
    resetHomePositionSubscription();
    resetAccountState();
    // The SDK singleton is torn down on lock (destroyPerpsSDK), so force the
    // init effect to run again on next entry and reinstall the signer
    // (externalSign for self-sign, or the agent vault). Without this, the stale
    // isInitialized=true would skip initIsLogin and a self-sign account could
    // not sign after an unlock.
    setInitialized(false);
    void fetchPerpPermission('');
  },
};

export const usePerpsStore = () => {
  const setFillsOrderTpOrSl = useMemoizedFn(
    (payload: Record<string, 'tp' | 'sl'>) => {
      setPerpsState(prev => ({ ...prev, fillsOrderTpOrSl: payload }));
    },
  );

  // Reducers 转换为 setState 操作
  const setLocalLoadingHistory = useMemoizedFn(
    (payload: AccountHistoryItem[], isReset: boolean = false) => {
      let confirmations: PerpsFundingConfirmation[] = [];
      const now = Date.now();
      setPerpsState(prev => {
        if (isReset) {
          return {
            ...prev,
            hiddenLocalFundingHistory: [],
            localLoadingHistory: payload,
          };
        }
        // A ledger event may arrive before the signing flow persists its local
        // pending item. Re-run the same exact-first/baseline reconciliation so
        // the already-settled operation is never reinserted as pending.
        const reconciled = reconcilePerpsFundingHistory({
          localHistory: [
            ...payload,
            ...prev.localLoadingHistory,
            ...prev.hiddenLocalFundingHistory,
          ],
          now,
          observation: 'baseline',
          remoteHistory: prev.userAccountHistory,
        });
        confirmations = reconciled.confirmations;
        return {
          ...prev,
          hiddenLocalFundingHistory: reconciled.hiddenLocal,
          localLoadingHistory: reconciled.local,
          userAccountHistory: reconciled.history,
        };
      });
      confirmPerpsFundingOperations(confirmations);
    },
  );

  const setUserAccountHistory = useMemoizedFn(
    (payload: AccountHistoryItem[]) => {
      setPerpsState(prev => ({ ...prev, userAccountHistory: payload }));
    },
  );

  const setUserFills = useMemoizedFn((payload: WsFill[]) => {
    setPerpsState(prev => ({ ...prev, userFills: payload }));
  });

  const setPerpFee = useMemoizedFn((payload: number) => {
    setPerpsState(prev => ({ ...prev, perpFee: payload }));
  });

  const setApproveSignatures = useMemoizedFn((payload: ApproveSignatures) => {
    setPerpsState(prev => ({ ...prev, approveSignatures: payload }));
  });

  const loginPerpsAccount = useMemoizedFn(async (account: Account) => {
    const canReuseSubscription = canReuseUserDataSubscription(account.address);
    const cachedClearinghouseState =
      perpsStore.getState().clearinghouseStateMap[
        account.address.toLowerCase()
      ] ?? null;
    // Otherwise the first HTTP refresh would rebuild the aggregate with
    // the previous account's sub-dex data still in the cache.
    if (!canReuseSubscription) {
      dexClearinghouseStatesCache.clear();
      resetOpenOrdersCache();
    }
    apisPerps.setPerpsCurrentAccount(account);
    setPerpsState(prev => {
      const sameAccount = isSamePerpsAccount(prev.currentPerpsAccount, account);
      // A reused stream pushes orders only on change; keep its snapshot.
      const keepsOrders = sameAccount || canReuseSubscription;
      const previousClearinghouseState = sameAccount
        ? prev.currentClearinghouseState
        : null;
      const seededClearinghouseState =
        previousClearinghouseState &&
        (!cachedClearinghouseState ||
          (previousClearinghouseState.time ?? 0) >=
            (cachedClearinghouseState.time ?? 0))
          ? previousClearinghouseState
          : cachedClearinghouseState;
      return {
        ...prev,
        currentPerpsAccount: account,
        isLogin: !!account,
        currentClearinghouseState: seededClearinghouseState,
        homePositionPnl: seededClearinghouseState
          ? formatPositionPnl(seededClearinghouseState)
          : initialState.homePositionPnl,
        isUserDataReady: canReuseSubscription
          ? prev.isUserDataReady
          : !!seededClearinghouseState,
        isSpotStateReady: sameAccount ? prev.isSpotStateReady : false,
        stakingSummary: sameAccount ? prev.stakingSummary : null,
        stakingStatus: sameAccount ? prev.stakingStatus : 'idle',
        spotState: sameAccount ? prev.spotState : initialState.spotState,
        openOrders: keepsOrders ? prev.openOrders : [],
        isOpenOrdersReady: keepsOrders ? prev.isOpenOrdersReady : false,
        userAbstraction: sameAccount
          ? prev.userAbstraction
          : UserAbstractionResp.default,
        userAbstractionCachedAddress: sameAccount
          ? prev.userAbstractionCachedAddress
          : null,
        userAbstractionReady: sameAccount ? prev.userAbstractionReady : false,
        userAbstractionOwnerAddress: sameAccount
          ? prev.userAbstractionOwnerAddress
          : null,
        userAccountHistory: sameAccount ? prev.userAccountHistory : [],
        localLoadingHistory: [],
        hiddenLocalFundingHistory: [],
        userFills: sameAccount ? prev.userFills : [],
      };
    });
    fetchUserHistoricalOrders();
    // The WS snapshot only carries recent fills and a reused stream sends
    // none at all, so the history must not wait for it.
    void fetchUserFillHistory();
    if (!canReuseSubscription) {
      subscribeToUserData(account);
    } else {
      // Reused streams push only on change: if a reset left a readiness
      // flag false, nothing else would ever set it again.
      scheduleAccountReadinessFallback(account.address);
      ensureMarketTickerFallbackScheduled();
    }
    fetchUserNonFundingLedgerUpdates();
    void fetchPerpPermission(account.address);
    void fetchUserAbstraction(account).catch(error => {
      console.error('[perps] fetch user abstraction failed', error);
    });

    setTimeout(() => {
      fetchPerpFee();
    }, 1000);
    console.log('loginPerpsAccount success', account.address);
  });

  const fetchClearinghouseState = useMemoizedFn((dex: string = '') =>
    fetchClearinghouseStateHttp(dex),
  );

  const fetchPositionOpenOrders = useMemoizedFn((dex: string = '') =>
    fetchPositionOpenOrdersHttp(dex),
  );

  const fetchUserHistoricalOrders = useMemoizedFn(async () => {
    const expectedAddress = perpsStore.getState().currentPerpsAccount?.address;
    if (!expectedAddress) {
      return;
    }
    try {
      const sdk = apisPerps.getPerpsSDK();
      const res = await sdk.info.getUserHistoricalOrders(
        expectedAddress,
        Date.now() - 1000 * 60 * 60 * 24 * 7, // 7 days ago
        0,
      );
      // Account switched during the await — drop the response.
      if (!isCurrentPerpsAccountAddress(expectedAddress)) {
        return;
      }
      const listOrderTpOrSl = {} as Record<string, 'tp' | 'sl'>;
      res.forEach(item => {
        if (item.status !== 'triggered') {
          return null;
        }
        if (item.order.reduceOnly && item.order.isTrigger) {
          if (
            item.order.orderType === 'Take Profit Market' ||
            item.order.orderType === 'Stop Market'
          ) {
            listOrderTpOrSl[item.order.oid] =
              item.order.orderType === 'Stop Market' ? 'sl' : 'tp';
          }
        }
      });

      setFillsOrderTpOrSl(listOrderTpOrSl);
    } catch (error) {
      console.error('Failed to fetch user historical orders:', error);
    }
  });

  const refreshData = useMemoizedFn(async () => {
    // await is login is too low
    fetchMarketData();

    await fetchUserHistoricalOrders();
  });

  const fetchPerpFee = useMemoizedFn(async () => {
    const sdk = apisPerps.getPerpsSDK();
    try {
      const res = await sdk.info.getUsersFees();
      const perpFee =
        Number(res.userCrossRate) * (1 - Number(res.activeReferralDiscount));
      const fee = perpFee.toFixed(6);
      setPerpFee(Number(fee));
      return Number(fee);
    } catch (error) {
      console.error('Failed to fetch perp fee:', error);
      return 0.00045;
    }
  });

  return {
    // State
    setState: setPerpsState,

    // Reducers
    setFillsOrderTpOrSl,
    setHomePositionPnl,
    setHasPermission,
    setLocalLoadingHistory,
    setUserAccountHistory,
    setUserFills,
    addUserFills,
    setPerpFee,
    setMarketData,
    setCurrentPerpsAccount,
    setAccountNeedApproveAgent,
    setAccountNeedApproveBuilderFee,
    setInitialized,
    setApproveSignatures,
    resetAccountState,

    // Effects
    // fetchPositionAndOpenOrders,
    fetchPerpPermission,
    loginPerpsAccount,
    fetchClearinghouseState,
    fetchPositionOpenOrders,
    fetchUserHistoricalOrders,
    refreshData,
    fetchMarketData,
    fetchSpotMeta,
    fetchPerpFee,
  };
};

// Hydrate last-known metadata after Home is usable so the Perps route can
// render names, logos, and decimals before its first network refresh lands.
const hydrateMarketDataCache = async () => {
  try {
    const cache =
      (await perpsServiceApi.getMarketDataCache()) as PerpsMarketDataCache<MarketData> | null;
    if (
      !cache ||
      cache.v !== MARKET_DATA_CACHE_VERSION ||
      Date.now() - cache.updatedAt > MARKET_DATA_CACHE_TTL ||
      !Array.isArray(cache.list) ||
      cache.list.length === 0
    ) {
      return;
    }
    setPerpsState(prev => {
      // A fetch already landed — never overwrite fresh data with cache.
      if (prev.marketData.length > 0) {
        return prev;
      }
      const list = applyEffectiveMarketCtxsToList(cache.list);
      return {
        ...prev,
        maintenanceMarginTiersByCoin: buildMaintenanceMarginTiersByCoin(list),
        marketData: list,
        marketDataMap: buildMarketDataMap(list),
      };
    });
  } catch (error) {
    console.error('Failed to hydrate market data cache:', error);
  }
};

const fetchMarketDataIfNeeded = () => {
  const { marketData, marketDataStatus } = perpsStore.getState();
  if (marketDataStatus === 'success' && marketData.length > 0) {
    return Promise.resolve();
  }
  return fetchMarketData();
};

const startPersistedPositionSubscription = async () => {
  const startedAt = Date.now();
  const generation = homePositionSubscriptionGeneration;
  traceStartupDiagnostic('perps', 'persisted_position_subscription_start');
  try {
    const [currentAccount, lastUsedAccount] = await Promise.all([
      apisPerps.getPerpsCurrentAccount(),
      apisPerps.getPerpsLastUsedAccount(),
    ]);
    const cached = currentAccount || lastUsedAccount;
    if (
      generation !== homePositionSubscriptionGeneration ||
      !cached?.address ||
      !canSubscribePerpsPosition(cached.type)
    ) {
      traceStartupDiagnostic(
        'perps',
        'persisted_position_subscription_skipped',
        {
          reason:
            generation !== homePositionSubscriptionGeneration
              ? 'stopped'
              : cached?.address
              ? 'unsupported_account'
              : 'missing_account',
        },
      );
      return;
    }

    homePositionPersistedAddress = cached.address;
    reconcileHomePositionSubscription();
    traceStartupDiagnostic(
      'perps',
      'persisted_position_subscription_registered',
      {
        durationMs: Date.now() - startedAt,
        accountType: cached.type,
      },
    );
  } catch (error) {
    traceStartupDiagnostic('perps', 'persisted_position_subscription_error', {
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    });
    console.error('[perpsHomePosition] persisted subscription failed', error);
  }
};

runStartupTask(
  hydrateMarketDataCache,
  STARTUP_TASKS.perpsHydrateMarketDataCache,
);
runStartupTask(
  startMarketSnapshotSubscription,
  STARTUP_TASKS.perpsMarketSnapshotSubscription,
);
runStartupTask(fetchMarketDataIfNeeded, STARTUP_TASKS.perpsFetchMarketData);
runStartupTask(fetchFavoriteMarkets, STARTUP_TASKS.perpsFetchFavoriteMarkets);
runStartupTask(fetchMarginModeByCoin, STARTUP_TASKS.perpsFetchMarginModeByCoin);
runStartupTask(
  startPersistedPositionSubscription,
  STARTUP_TASKS.perpsPersistedPositionSubscription,
);

export function startSubscribePerpsOnAppState() {
  const subscription = AppState.addEventListener('change', nextAppState => {
    // Pass the state string ('active', 'background', 'inactive') directly
    apisPerps.getPerpsSDKSnapshot()?.ws.handleAppStateChange(nextAppState);

    // When app returns to active, retry market data if it previously failed or never loaded.
    if (nextAppState === 'active') {
      const { marketDataStatus, marketData } = perpsStore.getState();
      if (marketDataStatus === 'error' || marketData.length === 0) {
        fetchMarketData();
      }
    }
  });

  return () => {
    subscription.remove();
  };
}

export const useSubscribePosition = (sortedAccounts: Account[]) => {
  const { top10Accounts } = useMemo(() => {
    const unionAddresses = unionBy(sortedAccounts, account =>
      account.address.toLowerCase(),
    );
    return {
      top10Accounts: unionAddresses.slice(0, 10),
    };
  }, [sortedAccounts]);

  useEffect(() => {
    eventBus.on(EVENTS.PERPS.LOG_OUT, (account: Account | null) => {
      const remainAccounts = top10Accounts.filter(
        item =>
          !(
            isSameAddress(item.address, account?.address || '') &&
            item.type === account?.type
          ),
      );
      handleSelectDefaultAccount(remainAccounts);
    });
    return () => {
      eventBus.removeAllListeners(EVENTS.PERPS.LOG_OUT);
    };
  }, [top10Accounts]);

  useEffect(() => {
    eventBus.on('PERPS_ADD_ADDRESSES', (addresses: string[]) => {
      addHomePositionAddresses(addresses);
    });

    return () => {
      eventBus.removeAllListeners('PERPS_ADD_ADDRESSES');
    };
  }, []);

  useEffect(() => {
    if (top10Accounts.length === 0) {
      return;
    }
    scheduleStartupTask(
      () => setHomePositionAccounts(top10Accounts),
      STARTUP_TASKS.perpsHomePositionSubscription,
    );
  }, [top10Accounts]);
};
