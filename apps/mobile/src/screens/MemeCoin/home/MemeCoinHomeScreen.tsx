import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  RefreshControl,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { GestureDetector } from 'react-native-gesture-handler';
import { Skeleton } from '@rneui/themed';
import { useMemoizedFn } from 'ahooks';
import { useTranslation } from 'react-i18next';
import {
  AndroidSoftInputModes,
  KeyboardController,
} from 'react-native-keyboard-controller';
import { AccountSwitcherModal } from '@/components/AccountSwitcher/Modal';
import { Text } from '@/components/Typography';
import { toast } from '@/components2024/Toast';
import {
  SCROLL_TO_TOP_POLICY,
  useScrollSceneTarget,
} from '@/constant/scrollToTopPolicy';
import { IS_IOS } from '@/core/native/utils';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { useThemeTurbo } from '@/hooks/theme';
import { useHandleBackPressClosable } from '@/hooks/useAppGesture';
import { useSafeSizes } from '@/hooks/useAppLayout';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import type { Account } from '@/types/account';
import { isAccountSupportDirectSign } from '@/utils/account';
import { formatAssetUsdValue } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { BalanceCard } from '../components/BalanceCard';
import { HoldingsPill } from '../components/HoldingsPill';
import { MemeChainFilter } from '../components/MemeChainFilter';
import { MemeEmptyState } from '../components/MemeEmptyState';
import { MEME_ROW_HEIGHT, MemeTokenRow } from '../components/MemeTokenRow';
import {
  refreshMemeHoldings,
  useMemeHoldings,
} from '../data/memeHoldingsStore';
import {
  loadMemeMarketChains,
  loadMoreMemeMarket,
  refreshMemeMarket,
  resetMemeMarketChain,
  setMemeMarketChain,
  useMemeMarketStore,
} from '../data/memeMarketStore';
import { refreshMemePnl, useMemePnl } from '../data/memePnlStore';
import type { MemeMarketItem, MemeToken } from '../data/types';
import { useMemeSearch } from '../data/useMemeSearch';
import { toSellExecLegs } from '../engine/execLegs';
import { tokenKey } from '../engine/keys';
import {
  consumeMemeCoinHomeReset,
  pushMemeCoinBuy,
  pushMemeCoinExecute,
} from '../navigation';
import {
  DEFAULT_MAX_PRICE_IMPACT_PCT,
  formatMarketCapUsd,
  type MaxPriceImpactPct,
  parseBuyAmount,
  toSellHoldings,
} from '../ui/helpers';
import { getChainNativeToken } from '../ui/nativeToken';
import {
  MemeCoinHomeBottomBar,
  useKeyboardVisible,
} from './MemeCoinHomeBottomBar';
import { useEdgeSwipeBack } from '../ui/useEdgeSwipeBack';

type HomeMode = 'market' | 'holdings';

/** valueUsd is null in market mode (the row shows market cap instead) */
type HomeRow =
  | { key: string; meme: MemeMarketItem; valueUsd: null }
  | {
      key: string;
      meme: MemeToken;
      valueUsd: number;
      pnl: number | null;
    };

const SKELETON_ROWS = 6;

const NO_MARKET_SELECTION: Record<string, MemeMarketItem> = {};
const NO_HOLDING_KEYS: string[] = [];

const keyExtractor = (row: HomeRow) => row.key;

export const MemeCoinHomeScreen = () => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });
  const { safeOffHeader } = useSafeSizes();
  const columnInset = useSystemColumnInset();
  const keyboardVisible = useKeyboardVisible();
  const { finalSceneCurrentAccount: account } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });
  const address = account?.address;

  const marketItems = useMemeMarketStore(s => s.items);
  const marketLoading = useMemeMarketStore(s => s.loading);
  const marketError = useMemeMarketStore(s => s.error);
  const marketChainId = useMemeMarketStore(s => s.chainId);
  const marketChains = useMemeMarketStore(s => s.chains);
  const {
    holdings,
    totalUsd,
    loaded: holdingsLoaded,
    loadFailed: holdingsLoadFailed,
  } = useMemeHoldings(address);
  const pnl = useMemePnl(address);

  const [mode, setMode] = useState<HomeMode>('market');
  const listRef = useScrollSceneTarget<FlatList<HomeRow>>('memecoin.home');
  const [keyword, setKeyword] = useState('');
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [amountText, setAmountText] = useState('');
  const amountUsd = parseBuyAmount(amountText);
  // market picks are snapshots: search results are not in the paged list
  const [selectedMarket, setSelectedMarket] =
    useState<Record<string, MemeMarketItem>>(NO_MARKET_SELECTION);
  const [selectedHoldingKeys, setSelectedHoldingKeys] =
    useState<string[]>(NO_HOLDING_KEYS);
  const [maxPriceImpactPct, setMaxPriceImpactPct] = useState<MaxPriceImpactPct>(
    DEFAULT_MAX_PRICE_IMPACT_PCT,
  );

  const hasKeyword = !!keyword.trim();
  const {
    items: searchItems,
    loading: searchLoading,
    loadMore: loadMoreSearch,
  } = useMemeSearch(keyword, mode === 'market', marketChainId);
  const marketList = hasKeyword ? searchItems : marketItems;

  const clearSelection = useCallback(() => {
    setSelectedMarket(NO_MARKET_SELECTION);
    setSelectedHoldingKeys(NO_HOLDING_KEYS);
    setAmountText('');
  }, []);

  // leaves search too: going back to the search bar would bring its keyboard up
  const cancelSelection = useCallback(() => {
    Keyboard.dismiss();
    setKeyword('');
    setSearching(false);
    clearSelection();
  }, [clearSelection]);

  useEffect(() => {
    refreshMemeMarket();
    loadMemeMarketChains();
    return () => {
      resetMemeMarketChain();
    };
  }, []);

  const refreshHoldings = useCallback(
    () =>
      address
        ? Promise.all([refreshMemeHoldings(address), refreshMemePnl(address)])
        : Promise.resolve(),
    [address],
  );

  useEffect(() => {
    clearSelection();
    refreshHoldings();
  }, [clearSelection, refreshHoldings]);

  useFocusEffect(
    useCallback(() => {
      if (!consumeMemeCoinHomeReset()) {
        return;
      }
      Keyboard.dismiss();
      setMode('market');
      setKeyword('');
      setSearching(false);
      clearSelection();
      refreshHoldings();
    }, [clearSelection, refreshHoldings]),
  );

  // Android pans the whole window by default (header slides off). The app is
  // edge-to-edge, so the system never resizes: stop the pan and let the
  // padding KeyboardAvoidingView lift the bottom bar instead. Its Android hide
  // event leaves a navigation-bar-high padding, so padding is on only while
  // the keyboard is up.
  useFocusEffect(
    useCallback(() => {
      if (IS_IOS) {
        return;
      }
      KeyboardController.setInputMode(
        AndroidSoftInputModes.SOFT_INPUT_ADJUST_NOTHING,
      );
      return () => KeyboardController.setDefaultMode();
    }, []),
  );

  const selectedSet = useMemo(
    () =>
      new Set(
        mode === 'market' ? Object.keys(selectedMarket) : selectedHoldingKeys,
      ),
    [mode, selectedMarket, selectedHoldingKeys],
  );

  const rows = useMemo<HomeRow[]>(
    () =>
      mode === 'market'
        ? marketList.map(meme => ({
            key: tokenKey(meme),
            meme,
            valueUsd: null,
          }))
        : holdings.map(h => ({
            key: tokenKey(h.meme),
            meme: h.meme,
            valueUsd: h.valueUsd,
            pnl: pnl?.byToken[tokenKey(h.meme)] ?? null,
          })),
    [mode, marketList, holdings, pnl],
  );

  const selectedHoldings = useMemo(() => {
    const keys = new Set(selectedHoldingKeys);
    return holdings.filter(h => keys.has(tokenKey(h.meme)));
  }, [holdings, selectedHoldingKeys]);
  const selectedCount =
    mode === 'market'
      ? Object.keys(selectedMarket).length
      : selectedHoldings.length;

  const holdingAvatars = useMemo(
    () =>
      holdings.map(h => ({ key: tokenKey(h.meme), logoUrl: h.meme.logoUrl })),
    [holdings],
  );

  const toggle = useMemoizedFn((key: string) => {
    if (mode === 'holdings') {
      setSelectedHoldingKeys(prev =>
        prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key],
      );
      return;
    }
    setSelectedMarket(prev => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      const meme = marketList.find(m => tokenKey(m) === key);
      return meme ? { ...prev, [key]: meme } : prev;
    });
  });

  const switchMode = useCallback(() => {
    setMode(mode === 'market' ? 'holdings' : 'market');
    setKeyword('');
    setSearching(false);
    clearSelection();
  }, [clearSelection, mode]);

  // Holdings sits one level under the market: Android back and the iOS edge
  // swipe return there, while the header arrow still leaves the page.
  const { onHardwareBackHandler } = useHandleBackPressClosable(
    useCallback(() => {
      if (mode !== 'holdings') {
        return true;
      }
      switchMode();
      return false;
    }, [mode, switchMode]),
  );
  useFocusEffect(onHardwareBackHandler);
  const swipeBackToMarket = useEdgeSwipeBack(mode === 'holdings', switchMode);

  const startSearch = useCallback(() => setSearching(true), []);

  const cancelSearch = useCallback(() => {
    Keyboard.dismiss();
    setKeyword('');
    setSearching(false);
  }, []);

  const handlePullRefresh = useCallback(() => {
    setRefreshing(true);
    Promise.all([
      refreshHoldings(),
      mode === 'market' && !hasKeyword ? refreshMemeMarket() : undefined,
    ]).finally(() => setRefreshing(false));
  }, [hasKeyword, mode, refreshHoldings]);

  const handleEndReached = useCallback(() => {
    if (mode !== 'market') {
      return;
    }
    if (hasKeyword) {
      loadMoreSearch();
    } else {
      loadMoreMemeMarket();
    }
  }, [hasKeyword, loadMoreSearch, mode]);

  const isSupportedAccount = useCallback(() => {
    if (!account) {
      return false;
    }
    if (!isAccountSupportDirectSign(account.type)) {
      toast.error(t('page.memeCoin.unsupportedAddressType'));
      return false;
    }
    return true;
  }, [account, t]);

  const getAccountDisabledTips = useCallback(
    (item: Account) =>
      isAccountSupportDirectSign(item.type)
        ? undefined
        : t('page.memeCoin.unsupportedAddressType'),
    [t],
  );

  const handleBuy = useCallback(() => {
    if (amountUsd === null || !account || !isSupportedAccount()) {
      return;
    }
    Keyboard.dismiss();
    pushMemeCoinBuy({
      accountAddress: account.address,
      amountUsd,
      memes: Object.values(selectedMarket).map(m => ({
        id: m.id,
        chain: m.chain,
        symbol: m.symbol,
        marketCap: m.marketCap,
        logoUrl: m.logoUrl,
      })),
    });
  }, [account, amountUsd, isSupportedAccount, selectedMarket]);

  const handleSell = useCallback(() => {
    if (!account || !isSupportedAccount()) {
      return;
    }
    const legs = toSellExecLegs(
      toSellHoldings(selectedHoldings, getChainNativeToken),
    );
    if (!legs.length) {
      return;
    }
    const tokenLogos: Record<string, string> = {};
    selectedHoldings.forEach(({ meme }) => {
      tokenLogos[tokenKey(meme)] = meme.logoUrl;
      const native = getChainNativeToken(meme.chain);
      if (native) {
        tokenLogos[tokenKey(native)] = native.logoUrl;
      }
    });
    pushMemeCoinExecute({
      accountAddress: account.address,
      mode: 'sell',
      legs,
      maxPriceImpactPct,
      tokenLogos,
    });
  }, [account, isSupportedAccount, maxPriceImpactPct, selectedHoldings]);

  const renderItem = useCallback(
    ({ item }: { item: HomeRow }) => (
      <MemeTokenRow
        itemKey={item.key}
        logoUrl={item.meme.logoUrl}
        chain={item.meme.chain}
        symbol={item.meme.symbol}
        address={item.meme.id}
        valueText={
          item.valueUsd === null
            ? formatMarketCapUsd(item.meme.marketCap)
            : formatAssetUsdValue(item.valueUsd)
        }
        change24h={item.meme.change24h}
        pnl={item.valueUsd === null ? undefined : item.pnl}
        selected={selectedSet.has(item.key)}
        onPress={toggle}
      />
    ),
    [selectedSet, toggle],
  );

  const rightLabel =
    mode === 'holdings'
      ? t('page.memeCoin.valuePnl')
      : t('page.memeCoin.marketCap');
  // Figma drops the column label when a search finds nothing
  const noSearchMatch =
    hasKeyword && rows.length === 0 && !(mode === 'market' && searchLoading);

  const listHeader = (
    <View style={styles.listHeader}>
      <BalanceCard
        totalUsd={holdingsLoaded ? totalUsd : null}
        loading={!holdingsLoaded && !holdingsLoadFailed}
        pnl={pnl}
      />
      {/* holdings mode keeps the pill: it is the way back to the market */}
      {mode === 'holdings' || holdings.length > 0 ? (
        <HoldingsPill
          mode={mode}
          avatars={holdingAvatars}
          onPress={switchMode}
        />
      ) : null}
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.sectionTitle}>
            {mode === 'market'
              ? t('page.memeCoin.marketTitle')
              : t('page.memeCoin.holdingsTitle')}
          </Text>
          {mode === 'market' ? (
            <MemeChainFilter
              chainIds={marketChains}
              value={marketChainId}
              onChange={setMemeMarketChain}
              account={account ?? undefined}
            />
          ) : null}
        </View>
        {noSearchMatch ? null : (
          <Text style={styles.sectionLabel}>{rightLabel}</Text>
        )}
      </View>
    </View>
  );

  const marketEmpty =
    mode === 'market' && !hasKeyword && marketItems.length === 0;
  let listEmpty: React.ReactElement;
  if (
    mode === 'market'
      ? hasKeyword
        ? searchLoading
        : marketEmpty && marketLoading
      : !holdingsLoaded && !holdingsLoadFailed
  ) {
    listEmpty = (
      <View>
        {Array.from({ length: SKELETON_ROWS }).map((_, index) => (
          <Skeleton
            key={index}
            height={MEME_ROW_HEIGHT}
            style={styles.skeletonRow}
          />
        ))}
      </View>
    );
  } else if (marketEmpty && marketError) {
    listEmpty = (
      <MemeEmptyState
        text={t('page.memeCoin.loadFailed')}
        onPress={refreshMemeMarket}
      />
    );
  } else if (mode === 'holdings' && holdingsLoadFailed) {
    listEmpty = (
      <MemeEmptyState
        text={t('page.memeCoin.loadFailed')}
        onPress={refreshHoldings}
      />
    );
  } else {
    listEmpty = (
      <MemeEmptyState
        text={
          mode === 'holdings'
            ? t('page.memeCoin.noHoldings')
            : t('page.memeCoin.noMatch')
        }
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={[
        styles.screen,
        {
          paddingTop: safeOffHeader,
          paddingLeft: columnInset.left,
          paddingRight: columnInset.right,
        },
      ]}
      behavior={IS_IOS || keyboardVisible ? 'padding' : undefined}>
      <GestureDetector gesture={swipeBackToMarket}>
        <View style={styles.listArea}>
          <FlatList
            ref={listRef}
            data={rows}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            extraData={selectedSet}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={listEmpty}
            contentContainerStyle={styles.listContent}
            // with the keyboard up (search or amount), a tap on the list only closes it
            keyboardShouldPersistTaps="never"
            keyboardDismissMode="on-drag"
            scrollsToTop={SCROLL_TO_TOP_POLICY['memecoin.home'].statusBar}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handlePullRefresh}
              />
            }
            initialNumToRender={10}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.5}
          />
        </View>
      </GestureDetector>
      <MemeCoinHomeBottomBar
        mode={mode}
        selectedCount={selectedCount}
        searching={searching}
        onStartSearch={startSearch}
        onCancelSearch={cancelSearch}
        keyword={keyword}
        onKeywordChange={setKeyword}
        amountText={amountText}
        onChangeAmount={setAmountText}
        buyDisabled={amountUsd === null}
        maxPriceImpactPct={maxPriceImpactPct}
        onMaxPriceImpactChange={setMaxPriceImpactPct}
        onBuy={handleBuy}
        onSell={handleSell}
        onCancelSelection={cancelSelection}
      />
      <AccountSwitcherModal
        forScene="MakeTransactionAbout"
        inScreen
        getAccountDisabledTips={getAccountDisabledTips}
      />
    </KeyboardAvoidingView>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  screen: {
    flex: 1,
    backgroundColor: colorsTurbo['neutral-bg-0'],
  },
  listArea: {
    flex: 1,
  },
  listContent: {
    // lets the empty state centre itself in the space under the header
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingBottom: 16,
  },
  listHeader: {
    paddingTop: 12,
  },
  sectionHeader: {
    marginTop: 20,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionTitle: {
    paddingLeft: 8,
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
  },
  sectionLabel: {
    flexShrink: 1,
    paddingRight: 8,
    textAlign: 'right',
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 14,
    includeFontPadding: false,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
  },
  skeletonRow: {
    width: '100%',
    marginBottom: 8,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
}));
