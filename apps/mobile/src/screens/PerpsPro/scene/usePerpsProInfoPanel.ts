import {
  usePerpsTwapRecords,
  usePerpsTwapSourceState,
} from '@/hooks/perps/twap/usePerpsTwapStore';
import {
  usePerpsTwapSubscriptions,
  refreshPerpsTwaps,
} from '@/hooks/perps/twap/usePerpsTwapSubscriptions';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  USDC_TOKEN_ID,
  type WsFastAssetCtxs,
} from '@rabby-wallet/hyperliquid-sdk';

import type { PerpsProInfoTab } from '@/core/services/perpsService';
import { usePerpsRuntimeStatus } from '@/hooks/perps/runtime/usePerpsRuntimeStatus';
import { getPerpsRuntimeIdentity } from '@/hooks/perps/runtime/perpsRuntimeState';
import {
  fetchStakingSummaryHttp,
  getPerpsAccountRuntimeContext,
  isPerpsUserAbstractionReadyForAccount,
  perpsStore,
  type PerpsState,
  usePerpsStore,
} from '@/hooks/perps/usePerpsStore';
import { getPerpsPendingFundingCount } from '@/hooks/perps/funding/fundingJournal';

import {
  buildPerpsAccountViewModel,
  getPerpsAccountMarginRatio,
  getSpotPriceDependencyKeys,
  getStakedHypeAmount,
  STAKING_TOKEN_NAME,
  type PerpsAccountMarketFact,
} from '../model/account';
import {
  buildPerpsOpenOrdersFromTopology,
  filterPerpsOpenOrders,
  getPerpsOpenOrderCounts,
  type PerpsOpenOrderCategory,
} from '../model/openOrder';
import { buildPerpsOpenOrderTopology } from '../model/openOrderTopology';
import {
  resolvePerpsProCollectionPresentation,
  resolvePerpsProInfoTabPresentation,
  type PerpsProAutomaticInfoTabSelection,
} from '../model/infoPanelPresentation';
import {
  buildPerpsPositionsFromTopology,
  filterPerpsPositionsForMarket,
  type PerpsPositionViewModel,
} from '../model/position';
import { usePerpsProInfoPreferences } from './usePerpsProInfoPreferences';

export type PerpsProAccountPanelState =
  | 'noAccount'
  | 'loading'
  | 'error'
  | 'ready';

// Keep the same account facts across price ticks. Build them directly from
// the three fields consumed by the account panel when the catalogue changes.
const createMarketFactSelector = () => {
  let previous: PerpsState['marketData'] = [];
  let facts: Record<string, PerpsAccountMarketFact> = {};
  return ({ marketData }: PerpsState) => {
    if (previous === marketData) return facts;
    if (
      previous.length !== marketData.length ||
      !marketData.every((market, index) => {
        const last = previous[index]!;
        return (
          market === last ||
          (market.name === last.name &&
            market.dexId === last.dexId &&
            market.quoteAsset === last.quoteAsset)
        );
      })
    ) {
      facts = {};
      for (const { name: coin, dexId, quoteAsset } of marketData) {
        if (
          coin &&
          (quoteAsset === 'USDC' ||
            quoteAsset === 'USDT' ||
            quoteAsset === 'USDH' ||
            quoteAsset === 'USDE')
        ) {
          facts[coin] = { coin, dexId: dexId || '', quoteAsset };
        }
      }
    }
    previous = marketData;
    return facts;
  };
};

export const usePerpsProInfoPanel = (
  canonicalCoin: string,
  requestedInfoTab: PerpsProInfoTab | null = null,
  sceneActive = true,
) => {
  const preferences = usePerpsProInfoPreferences();
  const runtime = usePerpsRuntimeStatus();
  const { fetchMarketData, fetchSpotMeta } = usePerpsStore();
  const [hideOtherPositionSymbols, setHideOtherPositionSymbols] =
    useState(false);
  const [hideOtherOpenOrderSymbols, setHideOtherOpenOrderSymbols] =
    useState(false);
  const [openOrderCategory, setOpenOrderCategory] = useState<
    Exclude<PerpsOpenOrderCategory, 'unsupported'> | 'twap'
  >('basic');

  const facts = perpsStore(
    useShallow(state => ({
      clearinghouseState: state.currentClearinghouseState,
      currentAccount: state.currentPerpsAccount,
      isSpotStateReady: state.isSpotStateReady,
      isFetchAllDone: state.isFetchAllDone,
      isUserDataReady: state.isUserDataReady,
      isOpenOrdersReady: state.isOpenOrdersReady,
      marketDataStatus: state.marketDataStatus,
      openOrders: state.openOrders,
      spotMeta: state.spotMeta,
      spotMetaStatus: state.spotMetaStatus,
      spotState: state.spotState,
      stakingSummary: state.stakingSummary,
      stakingStatus: state.stakingStatus,
      userAbstraction: state.userAbstraction,
      userAbstractionReady: isPerpsUserAbstractionReadyForAccount(state),
    })),
  );
  const twapUser = facts.currentAccount?.address;
  usePerpsTwapSubscriptions(
    twapUser,
    sceneActive && runtime.status === 'ready',
    getPerpsAccountRuntimeContext().generation,
  );
  const twapRecords = usePerpsTwapRecords(twapUser);
  const activeTwaps = usePerpsTwapSourceState(twapUser, 'active');
  const twapReadiness = activeTwaps.error
    ? 'error'
    : activeTwaps.ready
    ? 'ready'
    : 'loading';
  const pendingFundingCount = perpsStore(state =>
    getPerpsPendingFundingCount(state.localLoadingHistory),
  );
  const selectMarketFacts = useMemo(createMarketFactSelector, []);
  const marketDataMap = perpsStore(selectMarketFacts);

  const allTwaps = useMemo(
    () =>
      Object.values(twapRecords)
        .filter(order => order.active && !!marketDataMap[order.state.coin])
        .sort(
          (a, b) =>
            b.state.timestamp - a.state.timestamp || b.twapId - a.twapId,
        ),
    [twapRecords, marketDataMap],
  );
  const twaps = useMemo(
    () =>
      hideOtherOpenOrderSymbols
        ? allTwaps.filter(order => order.state.coin === canonicalCoin)
        : allTwaps,
    [allTwaps, canonicalCoin, hideOtherOpenOrderSymbols],
  );
  const accountPagePrepared =
    preferences.activeInfoTab !== 'openOrders' ||
    requestedInfoTab === 'account';
  const stakingHype = useMemo(
    () => getStakedHypeAmount(facts.stakingSummary),
    [facts.stakingSummary],
  );
  const priceDependencyKeys = useMemo(
    () =>
      getSpotPriceDependencyKeys(
        [
          ...facts.spotState.rawBalances
            .filter(balance => Number(balance.total) !== 0)
            .map(balance => balance.coin),
          // Staked HYPE is priced off the same spot pair even when the spot
          // balance holds none.
          ...(Number(stakingHype) > 0 ? [STAKING_TOKEN_NAME] : []),
        ],
        facts.spotMeta,
      ),
    [facts.spotMeta, facts.spotState.rawBalances, stakingHype],
  );
  const selectSpotPriceValues = useShallow((state: PerpsState) =>
    priceDependencyKeys.map(
      key => `${key}\u0000${state.spotAssetCtxs[key]?.markPx ?? ''}`,
    ),
  );
  // The retained Account page can be revealed before a swipe commits its tab.
  // Pause price notifications, never erase the inputs to its portfolio value.
  const subscribeSpotPrices = useCallback(
    (listener: () => void) =>
      accountPagePrepared ? perpsStore.subscribe(listener) : () => {},
    [accountPagePrepared],
  );
  const getSpotPriceSnapshot = useCallback(
    () => selectSpotPriceValues(perpsStore.getState()),
    [selectSpotPriceValues],
  );
  // Read the current source on every render, including unrelated updates while
  // paused and the first reactivation render, without an effect-time catch-up.
  const spotPriceValues = useSyncExternalStore(
    subscribeSpotPrices,
    getSpotPriceSnapshot,
    getSpotPriceSnapshot,
  );
  const spotAssetCtxs = useMemo(
    () =>
      spotPriceValues.reduce((result, value) => {
        const [key, markPx] = value.split('\u0000');
        if (!key) {
          return result;
        }
        result[key] = {
          markPx: markPx || undefined,
        };
        return result;
      }, {} as WsFastAssetCtxs),
    [spotPriceValues],
  );

  useEffect(() => {
    if (
      accountPagePrepared &&
      facts.currentAccount &&
      facts.spotMetaStatus === 'idle'
    ) {
      fetchSpotMeta();
    }
  }, [
    accountPagePrepared,
    facts.currentAccount,
    facts.spotMetaStatus,
    fetchSpotMeta,
  ]);

  const account = useMemo(
    () =>
      buildPerpsAccountViewModel({
        clearinghouseState: facts.clearinghouseState,
        marketDataMap,
        spotAssetCtxs,
        spotMeta: facts.spotMeta,
        spotState: facts.spotState,
        stakingHype,
        userAbstraction: facts.userAbstraction,
      }),
    [
      facts.clearinghouseState,
      facts.spotMeta,
      facts.spotState,
      facts.userAbstraction,
      marketDataMap,
      spotAssetCtxs,
      stakingHype,
    ],
  );
  const openOrderTopology = useMemo(
    () => buildPerpsOpenOrderTopology(facts.openOrders),
    [facts.openOrders],
  );
  const allPositions = useMemo(
    () =>
      buildPerpsPositionsFromTopology(
        facts.clearinghouseState?.assetPositions || [],
        openOrderTopology,
        getPerpsAccountMarginRatio(account),
      ),
    [account, facts.clearinghouseState?.assetPositions, openOrderTopology],
  );
  const allPositionsByCoin = useMemo<
    ReadonlyMap<string, PerpsPositionViewModel>
  >(
    () => new Map(allPositions.map(position => [position.coin, position])),
    [allPositions],
  );
  const accountIdentity = facts.currentAccount
    ? facts.currentAccount.address.toLowerCase() +
      ':' +
      facts.currentAccount.type
    : 'no-account';
  const runtimeAccountIdentity = facts.currentAccount
    ? getPerpsRuntimeIdentity(facts.currentAccount)
    : null;
  const fundingAccountValue =
    account.mode === 'portfolioMargin'
      ? facts.spotState.tokenToAvailableAfterMaintenance?.find(
          ([tokenId]) => tokenId === USDC_TOKEN_ID,
        )?.[1] ?? null
      : account.mode === 'unified'
      ? facts.spotState.accountValue ?? null
      : facts.clearinghouseState?.marginSummary?.accountValue ?? null;
  const fundingAccountValueReady =
    !!runtimeAccountIdentity &&
    runtime.status === 'ready' &&
    runtime.identity === runtimeAccountIdentity &&
    facts.userAbstractionReady &&
    (account.mode === 'standard'
      ? facts.isUserDataReady
      : facts.isSpotStateReady);
  const accountFactsReady =
    !!runtimeAccountIdentity &&
    runtime.status === 'ready' &&
    runtime.identity === runtimeAccountIdentity &&
    facts.isUserDataReady &&
    facts.userAbstractionReady;
  const [automaticInfoTabSelection, setAutomaticInfoTabSelection] =
    useState<PerpsProAutomaticInfoTabSelection | null>(null);
  const infoTabPresentation = resolvePerpsProInfoTabPresentation({
    accountFactsReady,
    accountIdentity: facts.currentAccount ? accountIdentity : null,
    accountSelectionReady: facts.isFetchAllDone,
    activeInfoTabPreference: preferences.activeInfoTab,
    hasUserSelectedInfoTab: preferences.hasUserSelectedInfoTab,
    positionCount: allPositions.length,
    preferencesHydrated: preferences.hydrated,
    previousAutomaticSelection: automaticInfoTabSelection,
  });
  useLayoutEffect(() => {
    const nextSelection = infoTabPresentation.automaticSelection;
    if (!nextSelection) {
      return;
    }
    setAutomaticInfoTabSelection(current =>
      current?.accountIdentity === nextSelection.accountIdentity &&
      current.activeInfoTab === nextSelection.activeInfoTab
        ? current
        : nextSelection,
    );
  }, [infoTabPresentation.automaticSelection]);
  const activeInfoTab = infoTabPresentation.activeInfoTab;
  // Prepared neighbours are retained offscreen. Refresh only while Account
  // is displayed, including a tap before its native pager transition settles.
  const accountPageActive =
    sceneActive && (requestedInfoTab ?? activeInfoTab) === 'account';
  const currentAccountAddress = facts.currentAccount?.address;
  useEffect(() => {
    if (!accountPageActive || !currentAccountAddress) {
      return;
    }
    fetchStakingSummaryHttp(currentAccountAddress);
    const timer = setInterval(() => {
      fetchStakingSummaryHttp(currentAccountAddress);
    }, 60_000);
    return () => clearInterval(timer);
  }, [accountPageActive, currentAccountAddress]);
  const allOpenOrders = useMemo(
    () => buildPerpsOpenOrdersFromTopology(openOrderTopology),
    [openOrderTopology],
  );
  const openOrderCounts = useMemo(
    () => getPerpsOpenOrderCounts(allOpenOrders),
    [allOpenOrders],
  );
  const positions = useMemo(
    () =>
      filterPerpsPositionsForMarket(
        allPositions,
        canonicalCoin,
        hideOtherPositionSymbols,
      ),
    [allPositions, canonicalCoin, hideOtherPositionSymbols],
  );
  const openOrders = useMemo(
    () =>
      openOrderCategory === 'twap'
        ? []
        : filterPerpsOpenOrders({
            canonicalCoin,
            category: openOrderCategory,
            hideOtherSymbols: hideOtherOpenOrderSymbols,
            orders: allOpenOrders,
          }),
    [
      allOpenOrders,
      canonicalCoin,
      hideOtherOpenOrderSymbols,
      openOrderCategory,
    ],
  );
  const openOrderCommandCandidates = useMemo(
    () => allOpenOrders.filter(order => order.category === openOrderCategory),
    [allOpenOrders, openOrderCategory],
  );

  const accountState = useMemo<PerpsProAccountPanelState>(() => {
    if (!facts.currentAccount || runtime.status === 'waitingForAccount') {
      return 'noAccount';
    }
    if (runtime.status === 'error') {
      return 'error';
    }
    if (facts.spotMetaStatus === 'error' && !facts.spotMeta) {
      return 'error';
    }
    if (facts.stakingStatus === 'error') {
      return 'error';
    }
    if (
      runtime.status !== 'ready' ||
      !facts.isUserDataReady ||
      !facts.isSpotStateReady ||
      !facts.userAbstractionReady ||
      !facts.spotMeta ||
      facts.stakingStatus !== 'success'
    ) {
      return 'loading';
    }
    if (account.diagnostics.unresolvedDexes.length > 0) {
      return 'error';
    }
    if (account.diagnostics.unpricedNonZeroAssets.length > 0) {
      return 'loading';
    }
    return 'ready';
  }, [
    account,
    facts.currentAccount,
    facts.isSpotStateReady,
    facts.isUserDataReady,
    facts.spotMeta,
    facts.spotMetaStatus,
    facts.stakingStatus,
    facts.userAbstractionReady,
    runtime.status,
  ]);

  const retryAccount = useCallback(() => {
    if (runtime.status === 'error') {
      runtime.retry();
    }
    fetchMarketData();
    fetchSpotMeta(true);
    fetchStakingSummaryHttp();
  }, [fetchMarketData, fetchSpotMeta, runtime]);

  return {
    account,
    currentAccount: facts.currentAccount,
    accountIdentity: facts.currentAccount
      ? `${facts.currentAccount.address.toLowerCase()}:${
          facts.currentAccount.type
        }`
      : 'no-account',
    accountState,
    activeInfoTab,
    allOpenOrdersCount:
      openOrderCounts.basic + openOrderCounts.conditional + allTwaps.length,
    twaps,
    twapCount: allTwaps.length,
    twapReadiness,
    retryTwaps: () =>
      twapUser ? refreshPerpsTwaps(twapUser, 'active') : Promise.resolve(),
    allPositionsCount: allPositions.length,
    allPositionsByCoin,
    openOrderCollectionPresentation: resolvePerpsProCollectionPresentation({
      hasAccount: !!facts.currentAccount,
      runtimeReady: runtime.status === 'ready',
      sourceReady: facts.isOpenOrdersReady,
      totalCount: facts.openOrders.length,
      visibleCount: openOrders.length,
    }),
    positionCollectionPresentation: resolvePerpsProCollectionPresentation({
      hasAccount: !!facts.currentAccount,
      runtimeReady: runtime.status === 'ready',
      sourceReady: facts.isUserDataReady,
      totalCount: allPositions.length,
      visibleCount: positions.length,
    }),
    hideOtherOpenOrderSymbols,
    hideOtherPositionSymbols,
    fundingAccountValue,
    fundingAccountValueReady,
    hydrated: preferences.hydrated,
    openOrderCategory,
    openOrderCommandCandidates,
    openOrderCounts,
    openOrders,
    pendingFundingCount,
    positions,
    retryAccount,
    setActiveInfoTab: preferences.setActiveInfoTab,
    setHideOtherOpenOrderSymbols,
    setHideOtherPositionSymbols,
    setOpenOrderCategory,
    userAbstraction: facts.userAbstraction,
    userAbstractionReady: facts.userAbstractionReady,
  };
};
