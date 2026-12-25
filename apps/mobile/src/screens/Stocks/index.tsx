import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { stockApi } from '@/core/apis/stocks';
import { openApiStore } from '@/core/storage/openapiStore';
import type { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import { navigateToSimpleMarketDetail } from '@/hooks/perps/navigation/navigateToPreferredPerps';
import { prepareTransactionNavigatorForPerpsNavigation } from '@/perfs/preloads';
import { getStockListResource, STOCK_LIST_MAX_AGE } from './stockListResource';
import { stockMarketStorage } from './stockPersistence';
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
import { StockListSkeleton, StockScreenLayout } from './StockLoading';
import {
  createQuoteBook,
  publishQuotes,
  useActiveStockScreen,
  useStockResource,
  type QuoteStore,
} from './useStockMarketData';
import {
  reusableAfterResume,
  useBeforeDeadline,
  useFreshStockResponse,
  useResumeGrace,
  useRetainedWhileInactive,
  useStockNetwork,
  DIRECTORY_MAX_AGE,
  QUOTE_MAX_AGE,
} from './useStockFreshness';
import type { Company, Market, Session } from './types';

type QuoteFeedStatus = 'loading' | Session | undefined;

function QuoteFeed({
  book,
  active,
  paused,
  resumed,
  market,
  session,
  onTransition,
  since,
  onStatus,
}: {
  book: QuoteStore;
  active: boolean;
  paused: boolean;
  resumed: boolean;
  market?: Market;
  session?: Session;
  onTransition: () => void;
  since: number;
  onStatus: (status: QuoteFeedStatus) => void;
}) {
  const quotes = useStockResource('quotes', active, stockApi.quotes, 5000);
  const fresh = useFreshStockResponse(
    quotes.data?.server_time,
    quotes.received,
    active,
    since,
  );
  // After a pause the retained packet bridges the first refresh instead of
  // blanking every row; a failed refresh or another session drops it.
  const usable =
    fresh ||
    (active &&
      resumed &&
      !quotes.error &&
      (quotes.received ?? -Infinity) >= since &&
      reusableAfterResume(quotes.data, market));
  const status =
    !quotes.data && !quotes.error
      ? 'loading'
      : usable
      ? quotes.data?.session
      : undefined;
  useEffect(() => {
    onStatus(status);
  }, [status, onStatus]);
  const mismatch = useRef<string | undefined>(undefined);
  useEffect(() => {
    // A paused screen keeps its rows; they are revalidated when it resumes.
    if (paused) return;
    if (!usable) {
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
  }, [quotes.data, book, session, onTransition, usable, paused]);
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
  const { i18n } = useTranslation();
  const [book] = useState(createQuoteBook);
  const network = useStockNetwork(active);
  const online = active && !network.offline;
  const [feedStatus, setFeedStatus] = useState<QuoteFeedStatus>('loading');
  const marketStorage = useMemo(
    () => stockMarketStorage(openApiStore.host),
    [],
  );
  const market = useStockResource(
    'market',
    online,
    stockApi.market,
    v =>
      Math.min(
        45000,
        Math.max(5000, (v.session_end_at - v.server_time) * 1000),
      ),
    marketStorage.read,
  );
  // Persist only when the session window or its notices change.
  const persistedMarket = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!market.data) return;
    const window = JSON.stringify({ ...market.data, server_time: 0 });
    if (window === persistedMarket.current) return;
    persistedMarket.current = window;
    marketStorage.write(market.data);
  }, [market.data, marketStorage]);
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
  const marketValid =
    useBeforeDeadline((market.data?.session_end_at ?? 0) * 1000, online) &&
    online &&
    (market.received ?? -Infinity) >= network.since;
  const marketData = marketValid ? market.data : undefined;
  // A list persisted outside regular trading is still current until its
  // session ends, unless a fresh market response reports another session.
  const listRestored =
    useBeforeDeadline(list.restoredUntil ?? 0, online) &&
    !!list.data &&
    (!marketData ||
      (marketData.session === list.data.session &&
        list.data.server_time >= marketData.session_start_at));
  useEffect(() => {
    if (list.data && marketData) getStockListResource().retain(marketData);
  }, [list.data, marketData]);
  const resumed = useResumeGrace(active);
  const listReused =
    resumed &&
    !list.error &&
    list.received >= network.since &&
    reusableAfterResume(list.data, marketData);
  const listUsable = listFresh || listReused || listRestored;
  const displayList = directoryValid
    ? ((listCurrent || listReused || listRestored) && list.data) ||
      list.directory
    : undefined;
  const { retry: refreshList } = list;
  const previousConnection = useRef<number | undefined>(network.since);
  useEffect(() => {
    if (online && previousConnection.current !== network.since) refreshList();
    previousConnection.current = network.offline ? undefined : network.since;
  }, [online, network.offline, network.since, refreshList]);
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
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;
  const [sheetReady, setSheetReady] = useState(false);
  useStockSessionsPrefetch(
    online &&
      !observing &&
      !!list.data &&
      !!market.data &&
      !selection &&
      !hours &&
      !leaving,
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
      (feedStatus === 'loading' ? undefined : feedStatus) ??
      (listUsable ? list.data?.session : undefined)
    : undefined;
  const sessionKey = `${
    market.data?.session ?? list.data?.session ?? 'unknown'
  }:${sessionStart ?? 0}`;
  const open = useCallback(
    (company: Company) => {
      if (leavingRef.current) return;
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
    setHours(null);
    select(null);
    if (!request) {
      return;
    }
    leavingRef.current = true;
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
        leavingRef.current = false;
        setLeaving(false);
      }
    });
  }, [navigation]);
  useEffect(() => {
    if (!focused) {
      leavingRef.current = false;
      setLeaving(false);
      if (pendingTrade.current) {
        pendingTrade.current = null;
        setSheetReady(false);
        setHours(null);
        select(null);
      }
    }
  }, [focused]);
  const view = useRetainedWhileInactive(
    {
      online,
      session,
      displayList,
      listFresh: listUsable && asOf >= (marketData?.session_start_at ?? 0),
      initialQuotesPending:
        online &&
        (!list.data || listRestored) &&
        !list.error &&
        feedStatus === 'loading',
      restored: listRestored,
      sessionStart: marketData?.session_start_at,
    },
    active,
  );
  return (
    <StockScreenLayout
      session={observation?.market.session ?? view.session}
      onHours={() => {
        if (leavingRef.current) return;
        setHours(observing ? 'replay' : 'live');
      }}>
      {controls?.(() => setHours('replay'))}
      <QuoteFeed
        book={book}
        active={online && !!displayList}
        paused={!active}
        resumed={resumed}
        market={marketData}
        since={network.since}
        onStatus={setFeedStatus}
        session={session}
        onTransition={market.retry}
      />
      {view.displayList ? (
        <StockList
          data={view.displayList}
          directory={list.directory}
          listFresh={view.listFresh}
          initialQuotesPending={view.initialQuotesPending}
          restored={view.restored}
          sessionStart={view.sessionStart}
          online={view.online}
          session={view.session}
          active={active}
          sheetOpen={!!selection || !!hours || leaving}
          book={book}
          onOpen={open}
        />
      ) : (
        <StockListSkeleton
          active={online && !list.error && !selection && !hours && !leaving}
          session={view.session}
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
