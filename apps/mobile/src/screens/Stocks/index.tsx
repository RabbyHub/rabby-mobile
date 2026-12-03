import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { stockApi } from '@/core/apis/stocks';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { navigateToSimpleMarketDetail } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { prepareTransactionNavigatorForPerpsNavigation } from '@/perfs/preloads';
import { STOCK_LIST_MAX_AGE } from './stockListResource';
import { useStockListResource } from './useStockListResource';
import { getStockDetailResource } from './stockDetailResource';
import { getStockKlineResource } from './stockKlineResource';
import { useStockSessionsPrefetch } from './useStockSessionsResource';
import { withStockHours } from '@/devtools/stockHoursScenarios/boundary';
import type { StockHoursProps } from '@/devtools/stockHoursScenarios/contracts';
import { StockList } from './StockList';
import { MarketSessionsSheet } from './MarketSessionsSheet';
import { StockDetailSheet } from './StockDetailSheet';
import type { StockSelection } from './useStockDetail';
import { StockSheet } from './StockSheet';
import { StockText } from './visual';
import { StockListSkeleton, StockScreenLayout } from './StockLoading';
import {
  createQuoteBook,
  publishQuotes,
  useActiveStockScreen,
  useStockResource,
  type QuoteStore,
} from './useStockMarketData';
import {
  useBeforeDeadline,
  useFreshStockResponse,
  useStockNetwork,
  DIRECTORY_MAX_AGE,
  QUOTE_MAX_AGE,
} from './useStockFreshness';
import type { Company, Session } from './types';

type FeedStatus = { session?: Session; failed: boolean };
function QuoteFeed({
  book,
  active,
  session,
  onTransition,
  since,
  onStatus,
  retryRevision,
}: {
  book: QuoteStore;
  active: boolean;
  session?: Session;
  onTransition: () => void;
  since: number;
  onStatus: (value: FeedStatus) => void;
  retryRevision: number;
}) {
  const quotes = useStockResource('quotes', active, stockApi.quotes, 5000);
  const fresh = useFreshStockResponse(
    quotes.data?.server_time,
    quotes.received,
    active,
    since,
  );
  const { retry: refreshQuotes } = quotes;
  const previousRetry = useRef(retryRevision);
  useEffect(() => {
    if (previousRetry.current !== retryRevision) refreshQuotes();
    previousRetry.current = retryRevision;
  }, [retryRevision, refreshQuotes]);
  const confirmedSession = fresh ? quotes.data?.session : undefined;
  const failed = active && !fresh && (quotes.error || !!quotes.data);
  useEffect(() => {
    onStatus({ session: confirmedSession, failed });
  }, [confirmedSession, failed, onStatus]);
  const mismatch = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!fresh) {
      if (Object.keys(book.getState().rows).length) book.setState({ rows: {} });
      return;
    }
    if (quotes.data) {
      publishQuotes(book, quotes.data);
      const next =
        session && quotes.data.session !== session
          ? session + '/' + quotes.data.session
          : undefined;
      if (next && next !== mismatch.current) onTransition();
      mismatch.current = next;
    }
  }, [quotes.data, book, session, onTransition, fresh]);
  return null;
}
function StocksScreen({
  observation,
  controls,
  sheetControls,
}: StockHoursProps) {
  const navigation = useRabbyAppNavigation(),
    focused = useIsFocused(),
    active = useActiveStockScreen(focused);
  const { t, i18n } = useTranslation();
  const [book] = useState(createQuoteBook);
  const network = useStockNetwork(active);
  const online = active && !network.offline;
  const [feed, setFeed] = useState<FeedStatus>({ failed: false });
  const [retryRevision, retryFeeds] = useState(0);
  const market = useStockResource('market', online, stockApi.market, v =>
    Math.min(45000, Math.max(5000, (v.session_end_at - v.server_time) * 1000)),
  );
  const observing = !!observation;
  const previouslyObserving = useRef(observing);
  const { retry: refreshMarket } = market;
  useEffect(() => {
    if (previouslyObserving.current && !observing) refreshMarket();
    previouslyObserving.current = observing;
  }, [observing, refreshMarket]);
  const list = useStockListResource(online);
  const listFresh = useFreshStockResponse(
    list.data?.server_time,
    list.received,
    online,
    network.since,
  );
  const asOf = list.data?.server_time ?? list.directory?.server_time ?? 0;
  const directoryValid = useBeforeDeadline(
    asOf * 1000 + DIRECTORY_MAX_AGE,
    active,
  );
  const listCurrent = useBeforeDeadline(
    asOf * 1000 + STOCK_LIST_MAX_AGE + QUOTE_MAX_AGE,
    active,
  );
  const displayList = directoryValid
    ? (listCurrent && list.data) || list.directory
    : undefined;
  const marketValid =
    useBeforeDeadline((market.data?.session_end_at ?? 0) * 1000, online) &&
    online &&
    (market.received ?? -Infinity) >= network.since;
  const marketData = marketValid ? market.data : undefined;
  const { retry: refreshList } = list;
  const previousConnection = useRef(network.since);
  useEffect(() => {
    if (online && previousConnection.current !== network.since) refreshList();
    previousConnection.current = network.since;
  }, [online, network.since, refreshList]);
  const sessionStart = market.data?.session_start_at;
  const listTime = list.data?.server_time;
  const previousSession = useRef(sessionStart);
  useEffect(() => {
    if (
      previousSession.current != null &&
      sessionStart !== previousSession.current
    )
      refreshList();
    previousSession.current = sessionStart;
    if (sessionStart != null && listTime != null && listTime < sessionStart)
      refreshList();
  }, [sessionStart, refreshList, listTime]);
  const [selection, select] = useState<StockSelection | null>(null);
  const [hours, setHours] = useState<'live' | 'replay' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [sheetReady, setSheetReady] = useState(false);
  useStockSessionsPrefetch(
    online &&
      !observing &&
      !!list.data &&
      !!market.data &&
      !selection &&
      !hours,
    sessionStart,
  );
  const tradeGeneration = useRef(0);
  const canNavigate = useRef(active);
  canNavigate.current = active;
  useEffect(
    () => () => {
      canNavigate.current = false;
    },
    [],
  );
  useEffect(() => {
    if (!active) {
      tradeGeneration.current += 1;
    }
  }, [active]);
  const pendingTrade = useRef<{
    id: string;
    generation: number;
    ready: Promise<boolean>;
  } | null>(null);
  const modal = useRef<AppBottomSheetModal>(null);
  const session = online
    ? marketData?.session ??
      feed.session ??
      (listFresh ? list.data?.session : undefined)
    : undefined;
  const sessionKey = `${
    market.data?.session ?? list.data?.session ?? 'unknown'
  }:${sessionStart ?? 0}`;
  const open = useCallback(
    (company: Company) => {
      if (online) {
        void getStockDetailResource().load(
          company.symbol,
          sessionKey,
          i18n.language,
        );
        void getStockKlineResource().load(company.symbol, '1d', sessionKey);
      }
      select({ company, symbol: company.symbol, range: '1d' });
    },
    [i18n, sessionKey, online],
  );
  const trade = useCallback((id: string) => {
    if (pendingTrade.current || !canNavigate.current) return;
    const ready = prepareTransactionNavigatorForPerpsNavigation().then(
      () => true,
      () => false,
    );
    pendingTrade.current = { id, generation: ++tradeGeneration.current, ready };
    modal.current?.dismiss();
  }, []);
  const dismissed = useCallback(() => {
    const request = pendingTrade.current;
    pendingTrade.current = null;
    setSheetReady(false);
    if (!request) {
      setHours(null);
      select(null);
      return;
    }
    setLeaving(true);
    void navigateToSimpleMarketDetail({
      navigation,
      canonicalMarket: request.id,
      prepareNavigator: async () => {
        const ready = await request.ready;
        if (
          !ready ||
          !canNavigate.current ||
          request.generation !== tradeGeneration.current
        )
          throw new Error('Stock navigation is no longer ready');
      },
    }).then(result => {
      if (result === false) {
        setLeaving(false);
      }
    });
  }, [navigation]);
  // The route and its selection survive the single Perps push. Mount a fresh
  // sheet after returning, even if the old native modal was already dismissed.
  useEffect(() => {
    if (!focused) setLeaving(false);
  }, [focused]);
  return (
    <StockScreenLayout
      session={observation?.market.session ?? session}
      onHours={() => setHours(observing ? 'replay' : 'live')}>
      {controls?.(() => setHours('replay'))}
      <QuoteFeed
        book={book}
        active={online && !!displayList}
        since={network.since}
        onStatus={setFeed}
        retryRevision={retryRevision}
        session={session}
        onTransition={market.retry}
      />
      {(network.offline ||
        list.error ||
        feed.failed ||
        (!!displayList && !list.data)) && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            gap: 8,
          }}>
          <StockText size={12} style={{ flexShrink: 1 }}>
            {displayList
              ? t('page.stocks.cachedAt', {
                  time: new Date(asOf * 1000).toLocaleString(i18n.language),
                })
              : t('page.stocks.connectionIssue')}
          </StockText>
          <StockText
            size={12}
            accessibilityRole="button"
            onPress={() => {
              refreshList();
              refreshMarket();
              retryFeeds(v => v + 1);
            }}>
            {t('page.stocks.retry')}
          </StockText>
        </View>
      )}
      {displayList ? (
        <StockList
          data={displayList}
          directory={list.directory}
          listFresh={listFresh && asOf >= (marketData?.session_start_at ?? 0)}
          sessionStart={marketData?.session_start_at}
          online={online}
          session={session}
          active={active}
          sheetOpen={!!selection || !!hours}
          book={book}
          onOpen={open}
        />
      ) : (
        <StockListSkeleton
          active={online && !list.error && !selection && !hours}
          session={session}
        />
      )}
      {focused && !leaving && (selection || hours) && (
        <StockSheet
          modal={modal}
          detailKind={
            selection
              ? selection.company.siblings.length
                ? 'multi'
                : 'single'
              : undefined
          }
          onDismiss={dismissed}
          onReadyChange={setSheetReady}>
          {selection ? (
            <StockDetailSheet
              selection={selection}
              select={select}
              book={book}
              active={online}
              since={network.since}
              session={session ?? 'closed'}
              sessionKey={sessionKey}
              onTrade={trade}
              settled={sheetReady}
            />
          ) : (
            <>
              {hours === 'replay' && sheetControls?.(() => setHours('live'))}
              <MarketSessionsSheet
                active={online}
                market={marketData}
                observation={observation}
              />
            </>
          )}
        </StockSheet>
      )}
    </StockScreenLayout>
  );
}

export default withStockHours(StocksScreen);
